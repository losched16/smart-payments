import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import stripe, { verifyWebhookSignature, cancelSubscription } from '../services/stripe.js';
import {
  webhookQueries,
  transactionQueries,
  subscriptionQueries,
  setupFeeQueries
} from '../models/database.js';
import { logPaymentTransaction, logSubscriptionCompletion } from '../services/ghl.js';

const router = express.Router();

// Webhook endpoint (raw body required)
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  
  let event;
  try {
    event = verifyWebhookSignature(req.body, sig);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  
  // Store webhook event
  const webhookId = uuidv4();
  try {
    webhookQueries.create.run(
      webhookId,
      event.id,
      event.type,
      JSON.stringify(event.data.object)
    );
  } catch (err) {
    // Duplicate event - already processed
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.json({ received: true, duplicate: true });
    }
  }
  
  // Process event
  try {
    await handleWebhookEvent(event, webhookId);
    webhookQueries.markProcessed.run(webhookId);
    res.json({ received: true });
  } catch (err) {
    console.error('Webhook processing error:', err);
    res.status(500).json({ error: err.message });
  }
});

async function handleWebhookEvent(event, webhookId) {
  const data = event.data.object;
  
  switch (event.type) {
    case 'payment_intent.succeeded':
      await handlePaymentSucceeded(data);
      break;
      
    case 'payment_intent.payment_failed':
      await handlePaymentFailed(data);
      break;
      
    case 'invoice.paid':
      await handleInvoicePaid(data);
      break;
      
    case 'invoice.payment_failed':
      await handleInvoicePaymentFailed(data);
      break;
      
    case 'customer.subscription.deleted':
      await handleSubscriptionDeleted(data);
      break;
      
    default:
      console.log(`Unhandled event type: ${event.type}`);
  }
}

async function handlePaymentSucceeded(paymentIntent) {
  const transaction = transactionQueries.findByPaymentIntent.get(paymentIntent.id);
  
  if (transaction) {
    // Update transaction status
    transactionQueries.updateStatus.run(
      'succeeded',
      paymentIntent.charges.data[0]?.id,
      transaction.id
    );
    
    // If part of subscription, update payment count
    if (transaction.subscription_id) {
      const subscription = subscriptionQueries.findById.get(transaction.subscription_id);
      
      if (subscription) {
        subscriptionQueries.updatePaymentComplete.run(subscription.id);
        
        // Check if subscription is now complete
        const updatedSub = subscriptionQueries.findById.get(subscription.id);
        if (updatedSub.status === 'completed') {
          // Cancel Stripe subscription
          try {
            await cancelSubscription(
              updatedSub.stripe_subscription_id,
              paymentIntent.on_behalf_of
            );
            
            // Log completion to GHL
            await logSubscriptionCompletion(
              updatedSub.ghl_contact_id,
              updatedSub
            );
          } catch (err) {
            console.error('Error completing subscription:', err);
          }
        }
      }
    }
    
    // Log to GHL
    try {
      await logPaymentTransaction(transaction.ghl_contact_id, {
        ...transaction,
        status: 'succeeded'
      });
    } catch (err) {
      console.error('GHL logging error:', err);
    }
  }
}

async function handlePaymentFailed(paymentIntent) {
  const transaction = transactionQueries.findByPaymentIntent.get(paymentIntent.id);
  
  if (transaction) {
    transactionQueries.updateStatus.run(
      'failed',
      null,
      transaction.id
    );
    
    // Log to GHL
    try {
      await logPaymentTransaction(transaction.ghl_contact_id, {
        ...transaction,
        status: 'failed'
      });
    } catch (err) {
      console.error('GHL logging error:', err);
    }
  }
}

async function handleInvoicePaid(invoice) {
  // Find subscription by Stripe subscription ID
  const subscriptionId = invoice.subscription;
  // This will be logged through payment_intent.succeeded
  console.log(`Invoice paid for subscription: ${subscriptionId}`);
}

async function handleInvoicePaymentFailed(invoice) {
  console.log(`Invoice payment failed for subscription: ${invoice.subscription}`);
  // Additional retry logic can be added here
}

async function handleSubscriptionDeleted(subscription) {
  // Find internal subscription record
  // Update status if needed
  console.log(`Subscription deleted: ${subscription.id}`);
}

export default router;
