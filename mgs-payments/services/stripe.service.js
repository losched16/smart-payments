const Stripe = require('stripe');
const { generateIdempotencyKey } = require('../utils/crypto');

class StripeService {
  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    this.agencyAccountId = process.env.AGENCY_STRIPE_ACCOUNT_ID;
    this.cardSurchargePercent = parseFloat(process.env.CARD_SURCHARGE_PERCENT || '3.0');
    this.setupFee = parseInt(process.env.TUITION_SETUP_FEE || '2500');
  }

  /**
   * Calculate surcharge for card payments
   */
  calculateSurcharge(amount) {
    return Math.round(amount * (this.cardSurchargePercent / 100));
  }

  /**
   * Create or retrieve a Stripe customer
   */
  async getOrCreateCustomer(email, name, metadata, stripeAccountId) {
    try {
      // Search for existing customer
      const customers = await this.stripe.customers.list(
        {
          email: email,
          limit: 1
        },
        {
          stripeAccount: stripeAccountId
        }
      );

      if (customers.data.length > 0) {
        return customers.data[0];
      }

      // Create new customer
      const customer = await this.stripe.customers.create(
        {
          email,
          name,
          metadata
        },
        {
          stripeAccount: stripeAccountId
        }
      );

      return customer;
    } catch (err) {
      console.error('Error creating/getting customer:', err);
      throw err;
    }
  }

  /**
   * Create a setup intent for saving payment method
   */
  async createSetupIntent(customerId, stripeAccountId) {
    try {
      const setupIntent = await this.stripe.setupIntents.create(
        {
          customer: customerId,
          payment_method_types: ['card', 'us_bank_account']
        },
        {
          stripeAccount: stripeAccountId
        }
      );

      return setupIntent;
    } catch (err) {
      console.error('Error creating setup intent:', err);
      throw err;
    }
  }

  /**
   * Create a one-time payment intent
   */
  async createPaymentIntent(amount, customerId, paymentMethodId, metadata, stripeAccountId, applySetupFee = false) {
    try {
      const paymentIntentData = {
        amount,
        currency: 'usd',
        customer: customerId,
        payment_method: paymentMethodId,
        confirm: true,
        metadata,
        return_url: `${process.env.APP_URL}/payment/success`
      };

      // For tuition payments, we need to split the setup fee
      if (applySetupFee) {
        paymentIntentData.application_fee_amount = this.setupFee;
      }

      const paymentIntent = await this.stripe.paymentIntents.create(
        paymentIntentData,
        {
          stripeAccount: stripeAccountId,
          idempotencyKey: generateIdempotencyKey('pi')
        }
      );

      return paymentIntent;
    } catch (err) {
      console.error('Error creating payment intent:', err);
      throw err;
    }
  }

  /**
   * Create a subscription for payment plans
   */
  async createSubscription(customerId, priceId, metadata, stripeAccountId, setupFeeAmount = 0) {
    try {
      const subscriptionData = {
        customer: customerId,
        items: [{ price: priceId }],
        metadata,
        expand: ['latest_invoice.payment_intent']
      };

      // Add setup fee as an invoice item if applicable
      if (setupFeeAmount > 0) {
        subscriptionData.add_invoice_items = [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: 'Tuition Plan Setup Fee',
                description: 'One-time setup fee for tuition payment plan'
              },
              unit_amount: setupFeeAmount
            }
          }
        ];
        
        subscriptionData.application_fee_percent = (setupFeeAmount / subscriptionData.items[0].price.unit_amount) * 100;
      }

      const subscription = await this.stripe.subscriptions.create(
        subscriptionData,
        {
          stripeAccount: stripeAccountId,
          idempotencyKey: generateIdempotencyKey('sub')
        }
      );

      return subscription;
    } catch (err) {
      console.error('Error creating subscription:', err);
      throw err;
    }
  }

  /**
   * Create a price for subscription
   */
  async createPrice(amount, interval, intervalCount, productName, stripeAccountId) {
    try {
      // First, create or get the product
      const products = await this.stripe.products.search(
        {
          query: `name:"${productName}"`,
          limit: 1
        },
        {
          stripeAccount: stripeAccountId
        }
      );

      let product;
      if (products.data.length > 0) {
        product = products.data[0];
      } else {
        product = await this.stripe.products.create(
          {
            name: productName
          },
          {
            stripeAccount: stripeAccountId
          }
        );
      }

      // Create the price
      const price = await this.stripe.prices.create(
        {
          product: product.id,
          unit_amount: amount,
          currency: 'usd',
          recurring: {
            interval: interval,
            interval_count: intervalCount
          }
        },
        {
          stripeAccount: stripeAccountId
        }
      );

      return price;
    } catch (err) {
      console.error('Error creating price:', err);
      throw err;
    }
  }

  /**
   * Cancel a subscription
   */
  async cancelSubscription(subscriptionId, stripeAccountId) {
    try {
      const subscription = await this.stripe.subscriptions.cancel(
        subscriptionId,
        {},
        {
          stripeAccount: stripeAccountId
        }
      );

      return subscription;
    } catch (err) {
      console.error('Error canceling subscription:', err);
      throw err;
    }
  }

  /**
   * Get subscription details
   */
  async getSubscription(subscriptionId, stripeAccountId) {
    try {
      const subscription = await this.stripe.subscriptions.retrieve(
        subscriptionId,
        {
          stripeAccount: stripeAccountId
        }
      );

      return subscription;
    } catch (err) {
      console.error('Error retrieving subscription:', err);
      throw err;
    }
  }

  /**
   * List customer payment methods
   */
  async listPaymentMethods(customerId, stripeAccountId) {
    try {
      const paymentMethods = await this.stripe.paymentMethods.list(
        {
          customer: customerId,
          type: 'card'
        },
        {
          stripeAccount: stripeAccountId
        }
      );

      const achPaymentMethods = await this.stripe.paymentMethods.list(
        {
          customer: customerId,
          type: 'us_bank_account'
        },
        {
          stripeAccount: stripeAccountId
        }
      );

      return [...paymentMethods.data, ...achPaymentMethods.data];
    } catch (err) {
      console.error('Error listing payment methods:', err);
      throw err;
    }
  }

  /**
   * Detach a payment method
   */
  async detachPaymentMethod(paymentMethodId, stripeAccountId) {
    try {
      const paymentMethod = await this.stripe.paymentMethods.detach(
        paymentMethodId,
        {},
        {
          stripeAccount: stripeAccountId
        }
      );

      return paymentMethod;
    } catch (err) {
      console.error('Error detaching payment method:', err);
      throw err;
    }
  }

  /**
   * Create Stripe Connect account link for onboarding
   */
  async createAccountLink(accountId, refreshUrl, returnUrl) {
    try {
      const accountLink = await this.stripe.accountLinks.create({
        account: accountId,
        refresh_url: refreshUrl,
        return_url: returnUrl,
        type: 'account_onboarding'
      });

      return accountLink;
    } catch (err) {
      console.error('Error creating account link:', err);
      throw err;
    }
  }

  /**
   * Create a connected account for a school
   */
  async createConnectedAccount(email, businessName, metadata) {
    try {
      const account = await this.stripe.accounts.create({
        type: 'express',
        email,
        business_type: 'company',
        company: {
          name: businessName
        },
        metadata,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
          us_bank_account_ach_payments: { requested: true }
        }
      });

      return account;
    } catch (err) {
      console.error('Error creating connected account:', err);
      throw err;
    }
  }

  /**
   * Get account details
   */
  async getAccount(accountId) {
    try {
      const account = await this.stripe.accounts.retrieve(accountId);
      return account;
    } catch (err) {
      console.error('Error retrieving account:', err);
      throw err;
    }
  }

  /**
   * Verify webhook signature
   */
  verifyWebhookSignature(payload, signature) {
    try {
      const event = this.stripe.webhooks.constructEvent(
        payload,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET
      );
      return event;
    } catch (err) {
      console.error('Webhook signature verification failed:', err.message);
      return null;
    }
  }
}

module.exports = new StripeService();
