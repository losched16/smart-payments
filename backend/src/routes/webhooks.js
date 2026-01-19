const express = require('express');
const db = require('../config/database');
const stripeService = require('../services/stripe');
const ghlService = require('../services/ghl');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * POST /webhooks/stripe
 * Handle Stripe webhook events
 */
router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripeService.constructWebhookEvent(req.body, sig);
  } catch (err) {
    logger.error('Webhook signature verification failed:', err);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Check if event already processed (idempotency)
  const existingEvent = await db.query(
    'SELECT * FROM webhook_events WHERE event_id = $1',
    [event.id]
  );

  if (existingEvent.rows.length > 0 && existingEvent.rows[0].processed) {
    logger.info('Webhook event already processed:', event.id);
    return res.json({ received: true });
  }

  // Store event
  await db.query(
    `INSERT INTO webhook_events (event_id, event_type, payload, processed)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (event_id) DO NOTHING`,
    [event.id, event.type, JSON.stringify(event), false]
  );

  try {
    // Handle event
    switch (event.type) {
      case 'payment_intent.succeeded':
        await handlePaymentIntentSucceeded(event.data.object);
        break;

      case 'payment_intent.payment_failed':
        await handlePaymentIntentFailed(event.data.object);
        break;

      case 'invoice.paid':
        await handleInvoicePaid(event.data.object);
        break;

      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event.data.object);
        break;

      case 'customer.subscription.created':
        await handleSubscriptionCreated(event.data.object);
        break;

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object);
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object);
        break;

      case 'account.updated':
        await handleAccountUpdated(event.data.object, event.account);
        break;

      default:
        logger.debug('Unhandled event type:', event.type);
    }

    // Mark event as processed
    await db.query(
      'UPDATE webhook_events SET processed = true, processed_at = CURRENT_TIMESTAMP WHERE event_id = $1',
      [event.id]
    );

    res.json({ received: true });
  } catch (error) {
    logger.error('Error processing webhook:', {
      eventType: event.type,
      eventId: event.id,
      error: error.message
    });

    // Store error
    await db.query(
      'UPDATE webhook_events SET error = $1 WHERE event_id = $2',
      [error.message, event.id]
    );

    // Still return 200 to prevent retries for unrecoverable errors
    res.json({ received: true, error: error.message });
  }
});

/**
 * Handle successful one-time payment
 */
async function handlePaymentIntentSucceeded(paymentIntent) {
  try {
    // Update payment record
    const result = await db.query(
      `UPDATE payments
       SET status = 'succeeded',
           paid_at = CURRENT_TIMESTAMP,
           stripe_charge_id = $1
       WHERE stripe_payment_intent_id = $2
       RETURNING *`,
      [paymentIntent.charges?.data[0]?.id, paymentIntent.id]
    );

    if (result.rows.length === 0) {
      logger.warn('Payment record not found for payment intent:', paymentIntent.id);
      return;
    }

    const payment = result.rows[0];

    // Update student total
    await db.query(
      `UPDATE students
       SET total_paid = total_paid + $1
       WHERE id = $2`,
      [payment.net_amount, payment.student_id]
    );

    // Get student for GHL sync
    const studentResult = await db.query(
      'SELECT * FROM students WHERE id = $1',
      [payment.student_id]
    );

    // Sync to GHL
    if (studentResult.rows.length > 0) {
      await ghlService.syncPaymentToContact(payment, studentResult.rows[0]);
    }

    logger.info('Payment succeeded:', {
      paymentId: payment.id,
      amount: payment.net_amount
    });

  } catch (error) {
    logger.error('Error handling payment_intent.succeeded:', error);
    throw error;
  }
}

/**
 * Handle failed payment
 */
async function handlePaymentIntentFailed(paymentIntent) {
  try {
    await db.query(
      `UPDATE payments
       SET status = 'failed',
           failure_reason = $1
       WHERE stripe_payment_intent_id = $2`,
      [paymentIntent.last_payment_error?.message, paymentIntent.id]
    );

    logger.info('Payment failed:', {
      paymentIntentId: paymentIntent.id,
      reason: paymentIntent.last_payment_error?.message
    });

  } catch (error) {
    logger.error('Error handling payment_intent.payment_failed:', error);
    throw error;
  }
}

/**
 * Handle subscription invoice paid
 */
async function handleInvoicePaid(invoice) {
  try {
    const subscriptionId = invoice.subscription;
    if (!subscriptionId) return;

    // Get subscription from database
    const subResult = await db.query(
      'SELECT * FROM subscriptions WHERE stripe_subscription_id = $1',
      [subscriptionId]
    );

    if (subResult.rows.length === 0) {
      logger.warn('Subscription not found:', subscriptionId);
      return;
    }

    const subscription = subResult.rows[0];

    // Create payment record for this installment
    await db.query(
      `INSERT INTO payments (
        school_id, student_id, subscription_id,
        stripe_payment_intent_id, stripe_charge_id,
        amount, surcharge_amount, net_amount,
        payment_method_type, status, description, item_type,
        paid_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        subscription.school_id,
        subscription.student_id,
        subscription.id,
        invoice.payment_intent,
        invoice.charge,
        subscription.payment_amount,
        0, // Surcharge calculated during subscription creation
        invoice.amount_paid,
        subscription.payment_method_type,
        'succeeded',
        subscription.description,
        'tuition',
        new Date(invoice.status_transitions.paid_at * 1000)
      ]
    );

    // Update subscription progress
    const newPaymentsCompleted = subscription.payments_completed + 1;
    const isCompleted = newPaymentsCompleted >= subscription.number_of_payments;

    // Calculate next payment date if not completed
    let nextPaymentDate = null;
    if (!isCompleted) {
      nextPaymentDate = new Date();
      nextPaymentDate.setDate(nextPaymentDate.getDate() + subscription.interval_days);
    }

    await db.query(
      `UPDATE subscriptions
       SET payments_completed = $1,
           status = $2,
           next_payment_date = $3,
           completed_at = $4
       WHERE id = $5`,
      [
        newPaymentsCompleted,
        isCompleted ? 'completed' : 'active',
        nextPaymentDate,
        isCompleted ? new Date() : null,
        subscription.id
      ]
    );

    // Cancel Stripe subscription if completed
    if (isCompleted) {
      const schoolResult = await db.query(
        'SELECT stripe_account_id FROM schools WHERE id = $1',
        [subscription.school_id]
      );

      if (schoolResult.rows.length > 0) {
        await stripeService.cancelSubscription(
          subscriptionId,
          schoolResult.rows[0].stripe_account_id
        );
      }
    }

    // Update student total
    await db.query(
      `UPDATE students
       SET total_paid = total_paid + $1
       WHERE id = $2`,
      [invoice.amount_paid, subscription.student_id]
    );

    // Sync to GHL
    const studentResult = await db.query(
      'SELECT * FROM students WHERE id = $1',
      [subscription.student_id]
    );

    if (studentResult.rows.length > 0) {
      const updatedSub = { ...subscription, payments_completed: newPaymentsCompleted, status: isCompleted ? 'completed' : 'active' };
      await ghlService.syncSubscriptionToContact(updatedSub, studentResult.rows[0]);
    }

    logger.info('Subscription payment processed:', {
      subscriptionId: subscription.id,
      paymentsCompleted: newPaymentsCompleted,
      isCompleted
    });

  } catch (error) {
    logger.error('Error handling invoice.paid:', error);
    throw error;
  }
}

/**
 * Handle subscription invoice payment failed
 */
async function handleInvoicePaymentFailed(invoice) {
  try {
    const subscriptionId = invoice.subscription;
    if (!subscriptionId) return;

    logger.error('Subscription payment failed:', {
      subscriptionId,
      invoiceId: invoice.id,
      attemptCount: invoice.attempt_count
    });

    // After 3 failed attempts, mark subscription as failed
    if (invoice.attempt_count >= 3) {
      await db.query(
        `UPDATE subscriptions
         SET status = 'failed'
         WHERE stripe_subscription_id = $1`,
        [subscriptionId]
      );
    }

  } catch (error) {
    logger.error('Error handling invoice.payment_failed:', error);
    throw error;
  }
}

/**
 * Handle subscription created
 */
async function handleSubscriptionCreated(subscription) {
  logger.info('Subscription created:', {
    subscriptionId: subscription.id,
    customerId: subscription.customer
  });
}

/**
 * Handle subscription updated
 */
async function handleSubscriptionUpdated(subscription) {
  logger.info('Subscription updated:', {
    subscriptionId: subscription.id,
    status: subscription.status
  });
}

/**
 * Handle subscription deleted/cancelled
 */
async function handleSubscriptionDeleted(subscription) {
  try {
    await db.query(
      `UPDATE subscriptions
       SET status = 'cancelled',
           cancelled_at = CURRENT_TIMESTAMP,
           cancellation_reason = 'Cancelled via Stripe'
       WHERE stripe_subscription_id = $1`,
      [subscription.id]
    );

    logger.info('Subscription cancelled:', {
      subscriptionId: subscription.id
    });

  } catch (error) {
    logger.error('Error handling customer.subscription.deleted:', error);
    throw error;
  }
}

/**
 * Handle Connect account updated
 */
async function handleAccountUpdated(account, accountId) {
  try {
    // Determine account status
    let status = 'pending';
    if (account.charges_enabled && account.payouts_enabled) {
      status = 'active';
    } else if (account.requirements?.disabled_reason) {
      status = 'restricted';
    }

    await db.query(
      `UPDATE schools
       SET stripe_account_status = $1,
           connect_onboarding_complete = $2
       WHERE stripe_account_id = $3`,
      [status, account.details_submitted, accountId]
    );

    logger.info('Connect account updated:', {
      accountId,
      status
    });

  } catch (error) {
    logger.error('Error handling account.updated:', error);
    throw error;
  }
}

module.exports = router;
