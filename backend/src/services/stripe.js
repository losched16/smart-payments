const Stripe = require('stripe');
const logger = require('../utils/logger');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16',
});

/**
 * Create a Connect account link for school onboarding
 */
async function createConnectAccountLink(accountId, schoolId) {
  try {
    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${process.env.FRONTEND_URL}/schools/${schoolId}/connect?refresh=true`,
      return_url: `${process.env.FRONTEND_URL}/schools/${schoolId}/connect-success`,
      type: 'account_onboarding',
    });

    return accountLink.url;
  } catch (error) {
    logger.error('Error creating Connect account link:', error);
    throw error;
  }
}

/**
 * Create or retrieve a Stripe Connect account for a school
 */
async function createConnectAccount(school) {
  try {
    const account = await stripe.accounts.create({
      type: 'standard',
      country: 'US',
      email: school.email,
      business_type: 'company',
      metadata: {
        school_id: school.id,
        ghl_location_id: school.ghl_location_id,
        school_name: school.name
      }
    });

    logger.info('Created Stripe Connect account:', {
      accountId: account.id,
      schoolId: school.id
    });

    return account.id;
  } catch (error) {
    logger.error('Error creating Connect account:', error);
    throw error;
  }
}

/**
 * Retrieve Connect account details
 */
async function getConnectAccount(accountId) {
  try {
    return await stripe.accounts.retrieve(accountId);
  } catch (error) {
    logger.error('Error retrieving Connect account:', error);
    throw error;
  }
}

/**
 * Calculate surcharge for card payments
 */
function calculateSurcharge(amount, surchargePercent, surchargeFix) {
  // Convert percentage to decimal (e.g., 0.029 for 2.9%)
  const percentAmount = Math.round(amount * surchargePercent);
  const fixedAmount = surchargeFix;
  
  return percentAmount + fixedAmount;
}

/**
 * Create a payment intent for checkout
 */
async function createPaymentIntent({
  amount,
  paymentMethodType,
  schoolStripeAccountId,
  customerId,
  description,
  metadata,
  agencyFee = 0
}) {
  try {
    const paymentIntentData = {
      amount,
      currency: 'usd',
      payment_method_types: [paymentMethodType === 'ach' ? 'us_bank_account' : 'card'],
      description,
      metadata,
      ...(customerId && { customer: customerId })
    };

    // Add application fee if specified (agency setup fee)
    if (agencyFee > 0) {
      paymentIntentData.application_fee_amount = agencyFee;
    }

    // Create on connected account
    const paymentIntent = await stripe.paymentIntents.create(
      paymentIntentData,
      {
        stripeAccount: schoolStripeAccountId
      }
    );

    logger.info('Created payment intent:', {
      paymentIntentId: paymentIntent.id,
      amount,
      schoolAccount: schoolStripeAccountId
    });

    return paymentIntent;
  } catch (error) {
    logger.error('Error creating payment intent:', error);
    throw error;
  }
}

/**
 * Create a customer on the connected account
 */
async function createCustomer({
  email,
  name,
  phone,
  schoolStripeAccountId,
  metadata
}) {
  try {
    const customer = await stripe.customers.create(
      {
        email,
        name,
        phone,
        metadata
      },
      {
        stripeAccount: schoolStripeAccountId
      }
    );

    return customer;
  } catch (error) {
    logger.error('Error creating customer:', error);
    throw error;
  }
}

/**
 * Create a subscription for payment plans
 */
async function createSubscription({
  customerId,
  paymentMethodId,
  amount,
  intervalDays,
  numberOfPayments,
  schoolStripeAccountId,
  description,
  metadata,
  agencyFee = 0
}) {
  try {
    // Create a price for the subscription
    const price = await stripe.prices.create(
      {
        unit_amount: amount,
        currency: 'usd',
        recurring: {
          interval: 'day',
          interval_count: intervalDays
        },
        product_data: {
          name: description
        }
      },
      {
        stripeAccount: schoolStripeAccountId
      }
    );

    // Create subscription
    const subscriptionData = {
      customer: customerId,
      items: [{ price: price.id }],
      default_payment_method: paymentMethodId,
      metadata: {
        ...metadata,
        total_payments: numberOfPayments.toString(),
        payments_made: '0'
      }
    };

    // Add application fee if specified
    if (agencyFee > 0) {
      subscriptionData.application_fee_percent = (agencyFee / amount) * 100;
    }

    const subscription = await stripe.subscriptions.create(
      subscriptionData,
      {
        stripeAccount: schoolStripeAccountId
      }
    );

    logger.info('Created subscription:', {
      subscriptionId: subscription.id,
      customerId,
      amount
    });

    return subscription;
  } catch (error) {
    logger.error('Error creating subscription:', error);
    throw error;
  }
}

/**
 * Cancel a subscription
 */
async function cancelSubscription(subscriptionId, schoolStripeAccountId) {
  try {
    const subscription = await stripe.subscriptions.cancel(
      subscriptionId,
      {},
      {
        stripeAccount: schoolStripeAccountId
      }
    );

    logger.info('Cancelled subscription:', { subscriptionId });
    return subscription;
  } catch (error) {
    logger.error('Error cancelling subscription:', error);
    throw error;
  }
}

/**
 * Update subscription payment method
 */
async function updateSubscriptionPaymentMethod(
  subscriptionId,
  paymentMethodId,
  schoolStripeAccountId
) {
  try {
    const subscription = await stripe.subscriptions.update(
      subscriptionId,
      {
        default_payment_method: paymentMethodId
      },
      {
        stripeAccount: schoolStripeAccountId
      }
    );

    logger.info('Updated subscription payment method:', {
      subscriptionId,
      paymentMethodId
    });

    return subscription;
  } catch (error) {
    logger.error('Error updating subscription payment method:', error);
    throw error;
  }
}

/**
 * Retrieve payment intent
 */
async function getPaymentIntent(paymentIntentId, schoolStripeAccountId) {
  try {
    return await stripe.paymentIntents.retrieve(
      paymentIntentId,
      {},
      {
        stripeAccount: schoolStripeAccountId
      }
    );
  } catch (error) {
    logger.error('Error retrieving payment intent:', error);
    throw error;
  }
}

/**
 * Construct webhook event from request
 */
function constructWebhookEvent(payload, signature) {
  try {
    return stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    logger.error('Error constructing webhook event:', error);
    throw error;
  }
}

module.exports = {
  stripe,
  createConnectAccount,
  createConnectAccountLink,
  getConnectAccount,
  calculateSurcharge,
  createPaymentIntent,
  createCustomer,
  createSubscription,
  cancelSubscription,
  updateSubscriptionPaymentMethod,
  getPaymentIntent,
  constructWebhookEvent
};
