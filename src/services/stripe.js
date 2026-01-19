import Stripe from 'stripe';
import dotenv from 'dotenv';

dotenv.config();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

export default stripe;

// Calculate surcharge for card payments
export function calculateSurcharge(amount) {
  const surchargePercent = parseFloat(process.env.CARD_SURCHARGE_PERCENT || '3.0');
  return Math.round((amount * surchargePercent) / 100);
}

// Create Stripe Connect account link for school onboarding
export async function createAccountLink(accountId, schoolId) {
  const accountLink = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${process.env.BASE_URL}/onboarding/refresh?school_id=${schoolId}`,
    return_url: `${process.env.BASE_URL}/onboarding/complete?school_id=${schoolId}`,
    type: 'account_onboarding',
  });
  
  return accountLink.url;
}

// Create or retrieve Stripe customer
export async function createOrGetCustomer(email, ghlContactId, schoolStripeAccount) {
  try {
    // Search for existing customer
    const customers = await stripe.customers.list(
      { email, limit: 1 },
      { stripeAccount: schoolStripeAccount }
    );
    
    if (customers.data.length > 0) {
      return customers.data[0];
    }
    
    // Create new customer
    const customer = await stripe.customers.create(
      {
        email,
        metadata: {
          ghl_contact_id: ghlContactId
        }
      },
      { stripeAccount: schoolStripeAccount }
    );
    
    return customer;
  } catch (error) {
    console.error('Error creating/getting customer:', error);
    throw error;
  }
}

// Create payment intent with connected account
export async function createPaymentIntent(amount, schoolStripeAccount, customerId, metadata) {
  const agencyFee = parseInt(process.env.AGENCY_SETUP_FEE || '2500');
  
  const paymentIntent = await stripe.paymentIntents.create(
    {
      amount,
      currency: 'usd',
      customer: customerId,
      payment_method_types: ['card', 'us_bank_account'],
      application_fee_amount: metadata.is_tuition ? agencyFee : 0,
      metadata,
      transfer_data: {
        destination: schoolStripeAccount,
      },
    },
    { stripeAccount: schoolStripeAccount }
  );
  
  return paymentIntent;
}

// Create subscription with connected account
export async function createSubscription(customerId, priceId, schoolStripeAccount, metadata) {
  const subscription = await stripe.subscriptions.create(
    {
      customer: customerId,
      items: [{ price: priceId }],
      payment_behavior: 'default_incomplete',
      payment_settings: {
        payment_method_types: ['card', 'us_bank_account'],
      },
      expand: ['latest_invoice.payment_intent'],
      metadata,
      application_fee_percent: metadata.is_tuition ? 0 : 0, // Setup fee handled separately
    },
    { stripeAccount: schoolStripeAccount }
  );
  
  return subscription;
}

// Create one-time price for subscription
export async function createPrice(amount, schoolStripeAccount, interval, intervalCount = 1) {
  const price = await stripe.prices.create(
    {
      currency: 'usd',
      unit_amount: amount,
      recurring: {
        interval,
        interval_count: intervalCount,
      },
      product_data: {
        name: 'Payment Plan',
      },
    },
    { stripeAccount: schoolStripeAccount }
  );
  
  return price;
}

// Charge agency setup fee to platform account
export async function chargeSetupFee(paymentMethodId, amount, metadata) {
  try {
    const charge = await stripe.charges.create({
      amount,
      currency: 'usd',
      payment_method: paymentMethodId,
      confirm: true,
      description: 'Tuition Plan Setup Fee',
      metadata,
    });
    
    return charge;
  } catch (error) {
    console.error('Error charging setup fee:', error);
    throw error;
  }
}

// Cancel subscription
export async function cancelSubscription(subscriptionId, schoolStripeAccount) {
  const subscription = await stripe.subscriptions.cancel(
    subscriptionId,
    {},
    { stripeAccount: schoolStripeAccount }
  );
  
  return subscription;
}

// Get subscription details
export async function getSubscription(subscriptionId, schoolStripeAccount) {
  const subscription = await stripe.subscriptions.retrieve(
    subscriptionId,
    {},
    { stripeAccount: schoolStripeAccount }
  );
  
  return subscription;
}

// Update subscription payment method
export async function updateSubscriptionPaymentMethod(subscriptionId, paymentMethodId, schoolStripeAccount) {
  const subscription = await stripe.subscriptions.update(
    subscriptionId,
    {
      default_payment_method: paymentMethodId,
    },
    { stripeAccount: schoolStripeAccount }
  );
  
  return subscription;
}

// Verify webhook signature
export function verifyWebhookSignature(payload, signature) {
  return stripe.webhooks.constructEvent(
    payload,
    signature,
    process.env.STRIPE_WEBHOOK_SECRET
  );
}
