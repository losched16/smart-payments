const express = require('express');
const crypto = require('crypto');
const { nanoid } = require('nanoid');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const stripeService = require('../services/stripe');
const ghlService = require('../services/ghl');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * Generate HMAC signature for checkout link
 */
function generateSignature(data, secret) {
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(JSON.stringify(data));
  return hmac.digest('hex');
}

/**
 * Verify checkout link signature
 */
function verifySignature(data, signature, secret) {
  const expected = generateSignature(data, secret);
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected)
  );
}

/**
 * POST /api/checkout/create
 * Create a secure checkout session
 */
router.post('/create',
  [
    body('school_id').isUUID(),
    body('ghl_contact_id').notEmpty(),
    body('student_name').notEmpty(),
    body('amount').isInt({ min: 100 }), // Minimum $1.00
    body('description').notEmpty(),
    body('item_type').isIn(['tuition', 'event', 'merchandise', 'other']),
    body('discount_amount').optional().isInt({ min: 0 }),
    body('discount_reason').optional().isString()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const {
        school_id,
        ghl_contact_id,
        student_name,
        amount,
        description,
        item_type,
        discount_amount = 0,
        discount_reason,
        metadata = {}
      } = req.body;

      // Verify school exists and has Connect account
      const schoolResult = await db.query(
        'SELECT * FROM schools WHERE id = $1',
        [school_id]
      );

      if (schoolResult.rows.length === 0) {
        return res.status(404).json({ error: 'School not found' });
      }

      const school = schoolResult.rows[0];

      if (!school.stripe_account_id || school.stripe_account_status !== 'active') {
        return res.status(400).json({
          error: 'School payment account not configured',
          message: 'Please complete payment setup before creating checkout links'
        });
      }

      // Get or create student
      let student;
      const studentResult = await db.query(
        `INSERT INTO students (school_id, ghl_contact_id, student_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (school_id, ghl_contact_id, student_name)
         DO UPDATE SET updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [school_id, ghl_contact_id, student_name]
      );
      student = studentResult.rows[0];

      // Generate secure token
      const token = nanoid(32);

      // Create signature payload
      const signatureData = {
        school_id,
        student_id: student.id,
        amount,
        token,
        timestamp: Date.now()
      };

      const signature = generateSignature(
        signatureData,
        process.env.CHECKOUT_LINK_SECRET
      );

      // Set expiration (24 hours)
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      // Create checkout session
      const sessionResult = await db.query(
        `INSERT INTO checkout_sessions (
          token, signature, school_id, student_id, ghl_contact_id,
          student_name, amount, description, item_type,
          discount_amount, discount_reason, expires_at, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING *`,
        [
          token,
          signature,
          school_id,
          student.id,
          ghl_contact_id,
          student_name,
          amount,
          description,
          item_type,
          discount_amount,
          discount_reason,
          expiresAt,
          JSON.stringify(metadata)
        ]
      );

      const session = sessionResult.rows[0];

      // Generate checkout URL
      const checkoutUrl = `${process.env.FRONTEND_URL}/checkout/${token}`;

      logger.info('Created checkout session:', {
        sessionId: session.id,
        schoolId: school_id,
        amount
      });

      res.json({
        success: true,
        checkout_url: checkoutUrl,
        session_id: session.id,
        expires_at: expiresAt
      });

    } catch (error) {
      logger.error('Error creating checkout session:', error);
      res.status(500).json({
        error: 'Failed to create checkout session',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/checkout/:token
 * Retrieve checkout session details
 */
router.get('/:token', async (req, res) => {
  try {
    const { token } = req.params;

    // Get session
    const sessionResult = await db.query(
      `SELECT cs.*, s.name as school_name,
        s.card_surcharge_percent, s.card_surcharge_fixed,
        s.allow_ach, s.allow_card,
        st.has_active_subscription
       FROM checkout_sessions cs
       JOIN schools s ON cs.school_id = s.id
       JOIN students st ON cs.student_id = st.id
       WHERE cs.token = $1`,
      [token]
    );

    if (sessionResult.rows.length === 0) {
      return res.status(404).json({ error: 'Checkout session not found' });
    }

    const session = sessionResult.rows[0];

    // Check expiration
    if (new Date() > new Date(session.expires_at)) {
      return res.status(410).json({
        error: 'Checkout session expired',
        message: 'This checkout link has expired. Please request a new one.'
      });
    }

    // Check if already completed
    if (session.status === 'completed') {
      return res.status(410).json({
        error: 'Checkout already completed',
        message: 'This checkout link has already been used.'
      });
    }

    // Verify signature
    const signatureData = {
      school_id: session.school_id,
      student_id: session.student_id,
      amount: session.amount,
      token: session.token,
      timestamp: new Date(session.created_at).getTime()
    };

    const isValid = verifySignature(
      signatureData,
      session.signature,
      process.env.CHECKOUT_LINK_SECRET
    );

    if (!isValid) {
      return res.status(400).json({
        error: 'Invalid checkout link',
        message: 'This checkout link appears to be tampered with.'
      });
    }

    // Get available payment plans
    const plansResult = await db.query(
      `SELECT * FROM payment_plans
       WHERE school_id = $1 AND is_active = true
       ORDER BY display_order`,
      [session.school_id]
    );

    // Calculate final amount after discount
    const finalAmount = session.amount - (session.discount_amount || 0);

    // Determine if agency fee applies
    const includesAgencyFee = session.item_type === 'tuition' &&
      process.env.ENABLE_AGENCY_FEE === 'true';

    const agencyFeeAmount = includesAgencyFee
      ? parseInt(process.env.AGENCY_FEE_AMOUNT || '2500')
      : 0;

    res.json({
      success: true,
      session: {
        id: session.id,
        student_name: session.student_name,
        amount: session.amount,
        discount_amount: session.discount_amount,
        discount_reason: session.discount_reason,
        final_amount: finalAmount,
        description: session.description,
        item_type: session.item_type,
        school_name: session.school_name,
        expires_at: session.expires_at,
        has_active_subscription: session.has_active_subscription
      },
      payment_options: {
        allow_ach: session.allow_ach,
        allow_card: session.allow_card,
        card_surcharge_percent: parseFloat(session.card_surcharge_percent),
        card_surcharge_fixed: session.card_surcharge_fixed
      },
      payment_plans: plansResult.rows,
      agency_fee: {
        applies: includesAgencyFee,
        amount: agencyFeeAmount
      }
    });

  } catch (error) {
    logger.error('Error retrieving checkout session:', error);
    res.status(500).json({
      error: 'Failed to retrieve checkout session',
      message: error.message
    });
  }
});

/**
 * POST /api/checkout/:token/process
 * Process payment for checkout session
 */
router.post('/:token/process',
  [
    body('payment_plan_id').optional().isUUID(),
    body('payment_method_type').isIn(['card', 'ach']),
    body('payment_method_id').notEmpty(),
    body('save_payment_method').optional().isBoolean()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const client = await db.getClient();

    try {
      await client.query('BEGIN');

      const { token } = req.params;
      const {
        payment_plan_id,
        payment_method_type,
        payment_method_id,
        save_payment_method = true
      } = req.body;

      // Get session with lock
      const sessionResult = await client.query(
        `SELECT cs.*, s.stripe_account_id, s.card_surcharge_percent, s.card_surcharge_fixed,
          st.id as student_id, st.has_active_subscription
         FROM checkout_sessions cs
         JOIN schools s ON cs.school_id = s.id
         JOIN students st ON cs.student_id = st.id
         WHERE cs.token = $1
         FOR UPDATE`,
        [token]
      );

      if (sessionResult.rows.length === 0) {
        throw new Error('Checkout session not found');
      }

      const session = sessionResult.rows[0];

      // Validate session status
      if (session.status !== 'pending') {
        throw new Error('Checkout session already processed');
      }

      if (new Date() > new Date(session.expires_at)) {
        throw new Error('Checkout session expired');
      }

      // Calculate amounts
      const finalAmount = session.amount - (session.discount_amount || 0);
      let surcharge = 0;

      if (payment_method_type === 'card') {
        surcharge = stripeService.calculateSurcharge(
          finalAmount,
          parseFloat(session.card_surcharge_percent),
          session.card_surcharge_fixed
        );
      }

      const netAmount = finalAmount + surcharge;

      // Check for subscription conflicts
      if (payment_plan_id) {
        if (session.has_active_subscription) {
          throw new Error('Student already has an active payment plan. Please cancel the existing plan first.');
        }

        // Get payment plan
        const planResult = await client.query(
          'SELECT * FROM payment_plans WHERE id = $1',
          [payment_plan_id]
        );

        if (planResult.rows.length === 0) {
          throw new Error('Payment plan not found');
        }

        const plan = planResult.rows[0];

        // Create or get customer
        const customer = await stripeService.createCustomer({
          email: req.body.customer_email,
          name: session.student_name,
          phone: req.body.customer_phone,
          schoolStripeAccountId: session.stripe_account_id,
          metadata: {
            student_id: session.student_id,
            school_id: session.school_id,
            ghl_contact_id: session.ghl_contact_id
          }
        });

        // Calculate payment amount per installment
        const paymentAmount = Math.round(finalAmount / plan.number_of_payments);

        // Determine agency fee
        const agencyFeeAmount = session.item_type === 'tuition' &&
          process.env.ENABLE_AGENCY_FEE === 'true'
          ? parseInt(process.env.AGENCY_FEE_AMOUNT || '2500')
          : 0;

        // Create subscription
        const stripeSubscription = await stripeService.createSubscription({
          customerId: customer.id,
          paymentMethodId: payment_method_id,
          amount: paymentAmount + (payment_method_type === 'card' ? Math.round(surcharge / plan.number_of_payments) : 0),
          intervalDays: plan.interval_days || 30,
          numberOfPayments: plan.number_of_payments,
          schoolStripeAccountId: session.stripe_account_id,
          description: session.description,
          metadata: {
            student_id: session.student_id,
            school_id: session.school_id,
            payment_plan_id: plan.id,
            session_id: session.id
          },
          agencyFee: agencyFeeAmount
        });

        // Calculate next payment date
        const nextPaymentDate = new Date();
        nextPaymentDate.setDate(nextPaymentDate.getDate() + plan.interval_days);

        // Create subscription record
        const subscriptionResult = await client.query(
          `INSERT INTO subscriptions (
            school_id, student_id, payment_plan_id,
            stripe_subscription_id, stripe_customer_id, stripe_payment_method_id,
            plan_type, total_amount, payment_amount, number_of_payments,
            payment_method_type, payment_method_last4,
            interval_days, next_payment_date, status, description
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
          RETURNING *`,
          [
            session.school_id,
            session.student_id,
            plan.id,
            stripeSubscription.id,
            customer.id,
            payment_method_id,
            plan.plan_type,
            finalAmount,
            paymentAmount,
            plan.number_of_payments,
            payment_method_type,
            req.body.payment_method_last4,
            plan.interval_days,
            nextPaymentDate,
            'active',
            session.description
          ]
        );

        const subscription = subscriptionResult.rows[0];

        // Update session status
        await client.query(
          `UPDATE checkout_sessions
           SET status = 'completed', completed_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [session.id]
        );

        await client.query('COMMIT');

        // Sync to GHL (async, don't wait)
        const studentData = await db.query('SELECT * FROM students WHERE id = $1', [session.student_id]);
        ghlService.syncSubscriptionToContact(subscription, studentData.rows[0]).catch(err =>
          logger.error('GHL sync failed:', err)
        );

        logger.info('Created subscription:', {
          subscriptionId: subscription.id,
          studentId: session.student_id
        });

        res.json({
          success: true,
          type: 'subscription',
          subscription: {
            id: subscription.id,
            stripe_subscription_id: subscription.stripe_subscription_id,
            total_amount: subscription.total_amount,
            payment_amount: subscription.payment_amount,
            number_of_payments: subscription.number_of_payments,
            next_payment_date: subscription.next_payment_date
          },
          agency_fee_charged: agencyFeeAmount > 0
        });

      } else {
        // One-time payment
        const agencyFeeAmount = session.item_type === 'tuition' &&
          process.env.ENABLE_AGENCY_FEE === 'true'
          ? parseInt(process.env.AGENCY_FEE_AMOUNT || '2500')
          : 0;

        // Create payment intent
        const paymentIntent = await stripeService.createPaymentIntent({
          amount: netAmount,
          paymentMethodType: payment_method_type === 'ach' ? 'ach' : 'card',
          schoolStripeAccountId: session.stripe_account_id,
          description: session.description,
          metadata: {
            student_id: session.student_id,
            school_id: session.school_id,
            session_id: session.id,
            item_type: session.item_type
          },
          agencyFee: agencyFeeAmount
        });

        // Confirm payment intent with payment method
        const confirmedIntent = await stripeService.stripe.paymentIntents.confirm(
          paymentIntent.id,
          {
            payment_method: payment_method_id,
            return_url: `${process.env.FRONTEND_URL}/checkout/${token}/success`
          },
          {
            stripeAccount: session.stripe_account_id
          }
        );

        // Create payment record
        const paymentResult = await client.query(
          `INSERT INTO payments (
            school_id, student_id, checkout_session_id,
            stripe_payment_intent_id, stripe_charge_id,
            amount, surcharge_amount, net_amount,
            payment_method_type, payment_method_last4,
            agency_fee_amount, agency_fee_charged,
            status, description, item_type
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          RETURNING *`,
          [
            session.school_id,
            session.student_id,
            session.id,
            paymentIntent.id,
            confirmedIntent.charges?.data[0]?.id,
            finalAmount,
            surcharge,
            netAmount,
            payment_method_type,
            req.body.payment_method_last4,
            agencyFeeAmount,
            agencyFeeAmount > 0,
            confirmedIntent.status === 'succeeded' ? 'succeeded' : 'pending',
            session.description,
            session.item_type
          ]
        );

        const payment = paymentResult.rows[0];

        // Update session
        await client.query(
          `UPDATE checkout_sessions
           SET status = 'completed', completed_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [session.id]
        );

        await client.query('COMMIT');

        // Sync to GHL (async)
        const studentData = await db.query('SELECT * FROM students WHERE id = $1', [session.student_id]);
        ghlService.syncPaymentToContact(payment, studentData.rows[0]).catch(err =>
          logger.error('GHL sync failed:', err)
        );

        logger.info('Created payment:', {
          paymentId: payment.id,
          amount: netAmount,
          status: payment.status
        });

        res.json({
          success: true,
          type: 'payment',
          payment: {
            id: payment.id,
            stripe_payment_intent_id: payment.stripe_payment_intent_id,
            amount: payment.amount,
            surcharge_amount: payment.surcharge_amount,
            net_amount: payment.net_amount,
            status: payment.status,
            client_secret: paymentIntent.client_secret
          },
          agency_fee_charged: agencyFeeAmount > 0
        });
      }

    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Error processing checkout:', error);
      res.status(500).json({
        error: 'Payment processing failed',
        message: error.message
      });
    } finally {
      client.release();
    }
  }
);

module.exports = router;
