const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const stripeService = require('../services/stripe');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * POST /api/schools
 * Create a new school
 */
router.post('/',
  [
    body('ghl_location_id').notEmpty(),
    body('name').notEmpty(),
    body('email').isEmail()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const { ghl_location_id, name, email } = req.body;

      // Check if school already exists
      const existing = await db.query(
        'SELECT * FROM schools WHERE ghl_location_id = $1',
        [ghl_location_id]
      );

      if (existing.rows.length > 0) {
        return res.status(409).json({
          error: 'School already exists',
          school_id: existing.rows[0].id
        });
      }

      // Create school
      const result = await db.query(
        `INSERT INTO schools (ghl_location_id, name)
         VALUES ($1, $2)
         RETURNING *`,
        [ghl_location_id, name]
      );

      const school = result.rows[0];

      // Create default payment plans
      await db.query(
        `INSERT INTO payment_plans (school_id, plan_name, plan_type, number_of_payments, interval_days, display_order)
         VALUES
         ($1, 'Pay in Full', 'pay_in_full', 1, NULL, 1),
         ($1, 'Monthly Payments (10 months)', 'monthly', 10, 30, 2),
         ($1, '2-Pay Plan', 'two_pay', 2, 90, 3)`,
        [school.id]
      );

      logger.info('Created school:', { schoolId: school.id, name });

      res.json({
        success: true,
        school: {
          id: school.id,
          name: school.name,
          ghl_location_id: school.ghl_location_id
        }
      });

    } catch (error) {
      logger.error('Error creating school:', error);
      res.status(500).json({
        error: 'Failed to create school',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/schools/:id/connect
 * Start Stripe Connect onboarding
 */
router.post('/:id/connect', async (req, res) => {
  try {
    const { id: schoolId } = req.params;

    // Get school
    const result = await db.query(
      'SELECT * FROM schools WHERE id = $1',
      [schoolId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'School not found' });
    }

    const school = result.rows[0];

    // Create or get Stripe Connect account
    let stripeAccountId = school.stripe_account_id;

    if (!stripeAccountId) {
      stripeAccountId = await stripeService.createConnectAccount({
        id: school.id,
        ghl_location_id: school.ghl_location_id,
        name: school.name,
        email: req.body.email
      });

      // Save account ID
      await db.query(
        'UPDATE schools SET stripe_account_id = $1 WHERE id = $2',
        [stripeAccountId, schoolId]
      );
    }

    // Create account link
    const accountLinkUrl = await stripeService.createConnectAccountLink(
      stripeAccountId,
      schoolId
    );

    logger.info('Created Connect account link:', { schoolId, stripeAccountId });

    res.json({
      success: true,
      onboarding_url: accountLinkUrl,
      stripe_account_id: stripeAccountId
    });

  } catch (error) {
    logger.error('Error creating Connect link:', error);
    res.status(500).json({
      error: 'Failed to create Connect link',
      message: error.message
    });
  }
});

/**
 * GET /api/schools/:id/status
 * Get school and Connect account status
 */
router.get('/:id/status', async (req, res) => {
  try {
    const { id: schoolId } = req.params;

    const result = await db.query(
      'SELECT * FROM schools WHERE id = $1',
      [schoolId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'School not found' });
    }

    const school = result.rows[0];

    let connectDetails = null;
    if (school.stripe_account_id) {
      try {
        const account = await stripeService.getConnectAccount(school.stripe_account_id);
        connectDetails = {
          charges_enabled: account.charges_enabled,
          payouts_enabled: account.payouts_enabled,
          details_submitted: account.details_submitted,
          requirements: account.requirements
        };
      } catch (error) {
        logger.error('Error fetching Connect account:', error);
      }
    }

    res.json({
      success: true,
      school: {
        id: school.id,
        name: school.name,
        ghl_location_id: school.ghl_location_id,
        stripe_account_id: school.stripe_account_id,
        stripe_account_status: school.stripe_account_status,
        connect_onboarding_complete: school.connect_onboarding_complete
      },
      connect_details: connectDetails
    });

  } catch (error) {
    logger.error('Error getting school status:', error);
    res.status(500).json({
      error: 'Failed to get school status',
      message: error.message
    });
  }
});

/**
 * PATCH /api/schools/:id/settings
 * Update school settings
 */
router.patch('/:id/settings',
  [
    body('card_surcharge_percent').optional().isFloat({ min: 0, max: 0.1 }),
    body('card_surcharge_fixed').optional().isInt({ min: 0 }),
    body('allow_ach').optional().isBoolean(),
    body('allow_card').optional().isBoolean()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const { id: schoolId } = req.params;
      const updates = req.body;

      // Build update query
      const fields = [];
      const values = [];
      let index = 1;

      for (const [key, value] of Object.entries(updates)) {
        fields.push(`${key} = $${index}`);
        values.push(value);
        index++;
      }

      values.push(schoolId);

      const result = await db.query(
        `UPDATE schools
         SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
         WHERE id = $${index}
         RETURNING *`,
        values
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'School not found' });
      }

      logger.info('Updated school settings:', { schoolId });

      res.json({
        success: true,
        school: result.rows[0]
      });

    } catch (error) {
      logger.error('Error updating school settings:', error);
      res.status(500).json({
        error: 'Failed to update settings',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/schools/:id/payment-plans
 * Get payment plans for a school
 */
router.get('/:id/payment-plans', async (req, res) => {
  try {
    const { id: schoolId } = req.params;

    const result = await db.query(
      `SELECT * FROM payment_plans
       WHERE school_id = $1
       ORDER BY display_order, created_at`,
      [schoolId]
    );

    res.json({
      success: true,
      payment_plans: result.rows
    });

  } catch (error) {
    logger.error('Error getting payment plans:', error);
    res.status(500).json({
      error: 'Failed to get payment plans',
      message: error.message
    });
  }
});

/**
 * POST /api/schools/:id/payment-plans
 * Create custom payment plan
 */
router.post('/:id/payment-plans',
  [
    body('plan_name').notEmpty(),
    body('plan_type').isIn(['pay_in_full', 'monthly', 'two_pay', 'custom']),
    body('number_of_payments').isInt({ min: 1 }),
    body('interval_days').optional().isInt({ min: 1 })
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const { id: schoolId } = req.params;
      const { plan_name, plan_type, number_of_payments, interval_days, description } = req.body;

      const result = await db.query(
        `INSERT INTO payment_plans (
          school_id, plan_name, plan_type, number_of_payments, interval_days, description
        ) VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *`,
        [schoolId, plan_name, plan_type, number_of_payments, interval_days || null, description || null]
      );

      logger.info('Created payment plan:', { schoolId, planId: result.rows[0].id });

      res.json({
        success: true,
        payment_plan: result.rows[0]
      });

    } catch (error) {
      logger.error('Error creating payment plan:', error);
      res.status(500).json({
        error: 'Failed to create payment plan',
        message: error.message
      });
    }
  }
);

module.exports = router;
