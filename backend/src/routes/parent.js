const express = require('express');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const stripeService = require('../services/stripe');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * Generate portal access token
 */
function generatePortalToken() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * POST /api/parent/portal-link
 * Generate magic link for parent portal access
 */
router.post('/portal-link',
  [
    body('school_id').isUUID(),
    body('ghl_contact_id').notEmpty(),
    body('email').isEmail()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const { school_id, ghl_contact_id, email } = req.body;

      // Verify school exists
      const schoolResult = await db.query(
        'SELECT * FROM schools WHERE id = $1',
        [school_id]
      );

      if (schoolResult.rows.length === 0) {
        return res.status(404).json({ error: 'School not found' });
      }

      // Generate token
      const token = generatePortalToken();
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24); // 24 hour expiry

      // Create or update session
      await db.query(
        `INSERT INTO parent_portal_sessions (token, school_id, ghl_contact_id, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [token, school_id, ghl_contact_id, expiresAt]
      );

      const portalUrl = `${process.env.FRONTEND_URL}/parent/portal/${token}`;

      logger.info('Generated portal link:', {
        schoolId: school_id,
        contactId: ghl_contact_id
      });

      // TODO: Send email with portal link
      // For now, just return the URL

      res.json({
        success: true,
        portal_url: portalUrl,
        expires_at: expiresAt
      });

    } catch (error) {
      logger.error('Error generating portal link:', error);
      res.status(500).json({
        error: 'Failed to generate portal link',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/parent/portal/:token
 * Validate token and get portal access
 */
router.get('/portal/:token', async (req, res) => {
  try {
    const { token } = req.params;

    const result = await db.query(
      `SELECT pps.*, s.name as school_name
       FROM parent_portal_sessions pps
       JOIN schools s ON pps.school_id = s.id
       WHERE pps.token = $1 AND pps.expires_at > CURRENT_TIMESTAMP`,
      [token]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        error: 'Invalid or expired portal link',
        message: 'Please request a new portal access link.'
      });
    }

    const session = result.rows[0];

    // Update last accessed
    await db.query(
      'UPDATE parent_portal_sessions SET last_accessed_at = CURRENT_TIMESTAMP WHERE id = $1',
      [session.id]
    );

    res.json({
      success: true,
      session: {
        school_id: session.school_id,
        school_name: session.school_name,
        ghl_contact_id: session.ghl_contact_id,
        expires_at: session.expires_at
      }
    });

  } catch (error) {
    logger.error('Error validating portal token:', error);
    res.status(500).json({
      error: 'Failed to validate portal access',
      message: error.message
    });
  }
});

/**
 * GET /api/parent/payments
 * Get all payments for a parent (requires token)
 */
router.get('/payments', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided' });
    }

    // Validate token
    const sessionResult = await db.query(
      `SELECT * FROM parent_portal_sessions
       WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP`,
      [token]
    );

    if (sessionResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const session = sessionResult.rows[0];

    // Get all payments for this parent's students
    const paymentsResult = await db.query(
      `SELECT p.*, st.student_name, sub.plan_type, sub.number_of_payments, sub.payments_completed
       FROM payments p
       JOIN students st ON p.student_id = st.id
       LEFT JOIN subscriptions sub ON p.subscription_id = sub.id
       WHERE st.school_id = $1 AND st.ghl_contact_id = $2
       ORDER BY p.created_at DESC`,
      [session.school_id, session.ghl_contact_id]
    );

    res.json({
      success: true,
      payments: paymentsResult.rows.map(p => ({
        id: p.id,
        student_name: p.student_name,
        amount: p.amount,
        surcharge_amount: p.surcharge_amount,
        net_amount: p.net_amount,
        payment_method_type: p.payment_method_type,
        payment_method_last4: p.payment_method_last4,
        status: p.status,
        description: p.description,
        paid_at: p.paid_at,
        created_at: p.created_at,
        is_subscription_payment: !!p.subscription_id,
        plan_type: p.plan_type,
        payment_number: p.payments_completed ? `${p.payments_completed}/${p.number_of_payments}` : null
      }))
    });

  } catch (error) {
    logger.error('Error getting parent payments:', error);
    res.status(500).json({
      error: 'Failed to get payments',
      message: error.message
    });
  }
});

/**
 * GET /api/parent/subscriptions
 * Get all active subscriptions for a parent
 */
router.get('/subscriptions', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided' });
    }

    // Validate token
    const sessionResult = await db.query(
      `SELECT * FROM parent_portal_sessions
       WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP`,
      [token]
    );

    if (sessionResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const session = sessionResult.rows[0];

    // Get all subscriptions
    const subsResult = await db.query(
      `SELECT sub.*, st.student_name, pp.plan_name
       FROM subscriptions sub
       JOIN students st ON sub.student_id = st.id
       LEFT JOIN payment_plans pp ON sub.payment_plan_id = pp.id
       WHERE st.school_id = $1 AND st.ghl_contact_id = $2
       ORDER BY sub.created_at DESC`,
      [session.school_id, session.ghl_contact_id]
    );

    res.json({
      success: true,
      subscriptions: subsResult.rows.map(s => ({
        id: s.id,
        student_name: s.student_name,
        plan_name: s.plan_name,
        plan_type: s.plan_type,
        total_amount: s.total_amount,
        payment_amount: s.payment_amount,
        number_of_payments: s.number_of_payments,
        payments_completed: s.payments_completed,
        next_payment_date: s.next_payment_date,
        payment_method_type: s.payment_method_type,
        payment_method_last4: s.payment_method_last4,
        status: s.status,
        description: s.description,
        started_at: s.started_at,
        completed_at: s.completed_at,
        progress_percent: Math.round((s.payments_completed / s.number_of_payments) * 100)
      }))
    });

  } catch (error) {
    logger.error('Error getting parent subscriptions:', error);
    res.status(500).json({
      error: 'Failed to get subscriptions',
      message: error.message
    });
  }
});

/**
 * POST /api/parent/subscription/:id/cancel
 * Cancel a subscription
 */
router.post('/subscription/:id/cancel',
  [
    body('reason').optional().isString()
  ],
  async (req, res) => {
    try {
      const token = req.headers.authorization?.replace('Bearer ', '');
      const { id: subscriptionId } = req.params;
      const { reason } = req.body;

      if (!token) {
        return res.status(401).json({ error: 'No authorization token provided' });
      }

      // Validate token
      const sessionResult = await db.query(
        `SELECT * FROM parent_portal_sessions
         WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP`,
        [token]
      );

      if (sessionResult.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid or expired token' });
      }

      const session = sessionResult.rows[0];

      // Get subscription and verify ownership
      const subResult = await db.query(
        `SELECT sub.*, st.ghl_contact_id, s.stripe_account_id
         FROM subscriptions sub
         JOIN students st ON sub.student_id = st.id
         JOIN schools s ON sub.school_id = s.id
         WHERE sub.id = $1`,
        [subscriptionId]
      );

      if (subResult.rows.length === 0) {
        return res.status(404).json({ error: 'Subscription not found' });
      }

      const subscription = subResult.rows[0];

      if (subscription.ghl_contact_id !== session.ghl_contact_id) {
        return res.status(403).json({ error: 'Access denied' });
      }

      if (subscription.status !== 'active') {
        return res.status(400).json({
          error: 'Subscription cannot be cancelled',
          message: `Subscription is already ${subscription.status}`
        });
      }

      // Cancel in Stripe
      await stripeService.cancelSubscription(
        subscription.stripe_subscription_id,
        subscription.stripe_account_id
      );

      // Update database
      await db.query(
        `UPDATE subscriptions
         SET status = 'cancelled',
             cancelled_at = CURRENT_TIMESTAMP,
             cancellation_reason = $1
         WHERE id = $2`,
        [reason || 'Cancelled by parent', subscriptionId]
      );

      logger.info('Subscription cancelled by parent:', {
        subscriptionId,
        contactId: session.ghl_contact_id
      });

      res.json({
        success: true,
        message: 'Subscription cancelled successfully'
      });

    } catch (error) {
      logger.error('Error cancelling subscription:', error);
      res.status(500).json({
        error: 'Failed to cancel subscription',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/parent/payment-method/update
 * Update payment method for subscriptions
 */
router.post('/payment-method/update',
  [
    body('subscription_id').isUUID(),
    body('payment_method_id').notEmpty()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const token = req.headers.authorization?.replace('Bearer ', '');
      const { subscription_id, payment_method_id } = req.body;

      if (!token) {
        return res.status(401).json({ error: 'No authorization token provided' });
      }

      // Validate token
      const sessionResult = await db.query(
        `SELECT * FROM parent_portal_sessions
         WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP`,
        [token]
      );

      if (sessionResult.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid or expired token' });
      }

      const session = sessionResult.rows[0];

      // Get subscription and verify ownership
      const subResult = await db.query(
        `SELECT sub.*, st.ghl_contact_id, s.stripe_account_id
         FROM subscriptions sub
         JOIN students st ON sub.student_id = st.id
         JOIN schools s ON sub.school_id = s.id
         WHERE sub.id = $1`,
        [subscription_id]
      );

      if (subResult.rows.length === 0) {
        return res.status(404).json({ error: 'Subscription not found' });
      }

      const subscription = subResult.rows[0];

      if (subscription.ghl_contact_id !== session.ghl_contact_id) {
        return res.status(403).json({ error: 'Access denied' });
      }

      // Update payment method in Stripe
      await stripeService.updateSubscriptionPaymentMethod(
        subscription.stripe_subscription_id,
        payment_method_id,
        subscription.stripe_account_id
      );

      // Update database
      await db.query(
        `UPDATE subscriptions
         SET stripe_payment_method_id = $1
         WHERE id = $2`,
        [payment_method_id, subscription_id]
      );

      logger.info('Payment method updated:', {
        subscriptionId: subscription_id
      });

      res.json({
        success: true,
        message: 'Payment method updated successfully'
      });

    } catch (error) {
      logger.error('Error updating payment method:', error);
      res.status(500).json({
        error: 'Failed to update payment method',
        message: error.message
      });
    }
  }
);

module.exports = router;
