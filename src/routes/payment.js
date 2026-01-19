import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import stripe, {
  calculateSurcharge,
  createOrGetCustomer,
  createPaymentIntent,
  createPrice,
  createSubscription,
  chargeSetupFee
} from '../services/stripe.js';
import {
  transactionQueries,
  subscriptionQueries,
  setupFeeQueries,
  checkoutTokenQueries,
  schoolQueries,
  paymentItemQueries
} from '../models/database.js';
import { getContact, logPaymentTransaction, logSubscriptionCreation } from '../services/ghl.js';

const router = express.Router();

// Process one-time payment
router.post('/one-time', async (req, res) => {
  try {
    const {
      token,
      payment_method_id,
      payment_method_type, // 'card' or 'ach'
      email
    } = req.body;
    
    // Verify token (reuse verification logic)
    const tokenData = checkoutTokenQueries.findById.get(token);
    if (!tokenData || tokenData.used) {
      return res.status(400).json({ error: 'Invalid or used checkout token' });
    }
    
    const school = schoolQueries.findById.get(tokenData.school_id);
    const paymentItem = paymentItemQueries.findById.get(tokenData.payment_item_id);
    const isTuition = paymentItem.item_type === 'tuition';
    
    // Calculate amount with surcharge if card
    let totalAmount = tokenData.amount;
    let surchargeAmount = 0;
    
    if (payment_method_type === 'card') {
      surchargeAmount = calculateSurcharge(tokenData.amount);
      totalAmount = tokenData.amount + surchargeAmount;
    }
    
    // Get or create customer
    const customer = await createOrGetCustomer(
      email,
      tokenData.ghl_contact_id,
      school.stripe_account_id
    );
    
    // Attach payment method to customer
    await stripe.paymentMethods.attach(
      payment_method_id,
      { customer: customer.id },
      { stripeAccount: school.stripe_account_id }
    );
    
    // Create payment intent
    const paymentIntent = await createPaymentIntent(
      totalAmount,
      school.stripe_account_id,
      customer.id,
      {
        school_id: school.id,
        ghl_location_id: school.ghl_location_id,
        ghl_contact_id: tokenData.ghl_contact_id,
        student_name: tokenData.student_name,
        item_name: paymentItem.item_name,
        is_tuition: isTuition
      }
    );
    
    // Confirm payment
    const confirmedPayment = await stripe.paymentIntents.confirm(
      paymentIntent.id,
      { payment_method: payment_method_id },
      { stripeAccount: school.stripe_account_id }
    );
    
    // Create transaction record
    const transactionId = uuidv4();
    transactionQueries.create.run(
      transactionId,
      school.id,
      tokenData.ghl_contact_id,
      tokenData.student_name,
      paymentItem.id,
      null, // no subscription for one-time
      confirmedPayment.id,
      totalAmount,
      surchargeAmount,
      payment_method_type,
      confirmedPayment.status,
      'one-time',
      paymentItem.item_name
    );
    
    // Handle setup fee for tuition
    let setupFeeCharged = false;
    if (isTuition) {
      try {
        const setupFeeAmount = parseInt(process.env.AGENCY_SETUP_FEE || '2500');
        const setupFeeCharge = await chargeSetupFee(
          payment_method_id,
          setupFeeAmount,
          {
            transaction_id: transactionId,
            student_name: tokenData.student_name,
            school_name: school.school_name
          }
        );
        
        const setupFeeId = uuidv4();
        setupFeeQueries.create.run(
          setupFeeId,
          transactionId,
          setupFeeAmount,
          setupFeeCharge.status
        );
        
        setupFeeQueries.updateStatus.run(
          setupFeeCharge.status,
          setupFeeCharge.id,
          setupFeeId
        );
        
        setupFeeCharged = true;
      } catch (setupFeeError) {
        console.error('Setup fee charge error:', setupFeeError);
        // Continue even if setup fee fails - main payment succeeded
      }
    }
    
    // Mark token as used
    checkoutTokenQueries.markUsed.run(token);
    
    // Log to GHL
    try {
      await logPaymentTransaction(tokenData.ghl_contact_id, {
        ...transactionQueries.findById.get(transactionId),
        item_name: paymentItem.item_name
      });
    } catch (ghlError) {
      console.error('GHL logging error:', ghlError);
    }
    
    res.json({
      success: true,
      transaction_id: transactionId,
      payment_intent_id: confirmedPayment.id,
      amount: totalAmount,
      surcharge: surchargeAmount,
      setup_fee_charged: setupFeeCharged,
      status: confirmedPayment.status
    });
    
  } catch (error) {
    console.error('One-time payment error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create subscription (payment plan)
router.post('/subscription', async (req, res) => {
  try {
    const {
      token,
      payment_method_id,
      payment_method_type,
      plan_type, // 'monthly' or '2-pay'
      total_payments, // number of payments
      email
    } = req.body;
    
    // Verify token
    const tokenData = checkoutTokenQueries.findById.get(token);
    if (!tokenData || tokenData.used) {
      return res.status(400).json({ error: 'Invalid or used checkout token' });
    }
    
    const school = schoolQueries.findById.get(tokenData.school_id);
    const paymentItem = paymentItemQueries.findById.get(tokenData.payment_item_id);
    const isTuition = paymentItem.item_type === 'tuition';
    
    // Check for existing active subscription for this student
    const existingSub = subscriptionQueries.findActiveByStudent.get(
      school.id,
      tokenData.student_name
    );
    
    if (existingSub) {
      return res.status(400).json({
        error: `${tokenData.student_name} already has an active payment plan. Please cancel the existing plan before creating a new one.`,
        existing_subscription_id: existingSub.id
      });
    }
    
    // Calculate amount per payment
    let amountPerPayment = Math.round(tokenData.amount / total_payments);
    let surchargePerPayment = 0;
    
    if (payment_method_type === 'card') {
      surchargePerPayment = calculateSurcharge(amountPerPayment);
      amountPerPayment = amountPerPayment + surchargePerPayment;
    }
    
    // Get or create customer
    const customer = await createOrGetCustomer(
      email,
      tokenData.ghl_contact_id,
      school.stripe_account_id
    );
    
    // Attach payment method
    await stripe.paymentMethods.attach(
      payment_method_id,
      { customer: customer.id },
      { stripeAccount: school.stripe_account_id }
    );
    
    // Set as default payment method
    await stripe.customers.update(
      customer.id,
      { invoice_settings: { default_payment_method: payment_method_id } },
      { stripeAccount: school.stripe_account_id }
    );
    
    // Determine interval
    const interval = plan_type === 'monthly' ? 'month' : 'month';
    const intervalCount = plan_type === '2-pay' ? 6 : 1; // 2-pay = 6 months apart
    
    // Create price
    const price = await createPrice(
      amountPerPayment,
      school.stripe_account_id,
      interval,
      intervalCount
    );
    
    // Create subscription
    const subscription = await createSubscription(
      customer.id,
      price.id,
      school.stripe_account_id,
      {
        school_id: school.id,
        ghl_contact_id: tokenData.ghl_contact_id,
        student_name: tokenData.student_name,
        plan_type,
        total_payments,
        is_tuition: isTuition
      }
    );
    
    // Calculate next payment date
    const nextPaymentDate = new Date();
    if (plan_type === 'monthly') {
      nextPaymentDate.setMonth(nextPaymentDate.getMonth() + 1);
    } else {
      nextPaymentDate.setMonth(nextPaymentDate.getMonth() + 6);
    }
    
    // Save subscription to database
    const subscriptionId = uuidv4();
    subscriptionQueries.create.run(
      subscriptionId,
      school.id,
      tokenData.ghl_contact_id,
      tokenData.student_name,
      paymentItem.id,
      subscription.id,
      customer.id,
      plan_type,
      payment_method_type,
      total_payments,
      amountPerPayment,
      nextPaymentDate.toISOString()
    );
    
    // Create initial transaction record
    const transactionId = uuidv4();
    transactionQueries.create.run(
      transactionId,
      school.id,
      tokenData.ghl_contact_id,
      tokenData.student_name,
      paymentItem.id,
      subscriptionId,
      subscription.latest_invoice.payment_intent.id,
      amountPerPayment,
      surchargePerPayment,
      payment_method_type,
      'pending',
      'subscription',
      `${paymentItem.item_name} - Payment 1 of ${total_payments}`
    );
    
    // Handle setup fee for tuition
    let setupFeeCharged = false;
    if (isTuition) {
      try {
        const setupFeeAmount = parseInt(process.env.AGENCY_SETUP_FEE || '2500');
        const setupFeeCharge = await chargeSetupFee(
          payment_method_id,
          setupFeeAmount,
          {
            transaction_id: transactionId,
            subscription_id: subscriptionId,
            student_name: tokenData.student_name,
            school_name: school.school_name
          }
        );
        
        const setupFeeId = uuidv4();
        setupFeeQueries.create.run(
          setupFeeId,
          transactionId,
          setupFeeAmount,
          setupFeeCharge.status
        );
        
        setupFeeQueries.updateStatus.run(
          setupFeeCharge.status,
          setupFeeCharge.id,
          setupFeeId
        );
        
        setupFeeCharged = true;
      } catch (setupFeeError) {
        console.error('Setup fee charge error:', setupFeeError);
      }
    }
    
    // Mark token as used
    checkoutTokenQueries.markUsed.run(token);
    
    // Log to GHL
    try {
      await logSubscriptionCreation(tokenData.ghl_contact_id, {
        ...subscriptionQueries.findById.get(subscriptionId),
        item_name: paymentItem.item_name
      });
    } catch (ghlError) {
      console.error('GHL logging error:', ghlError);
    }
    
    res.json({
      success: true,
      subscription_id: subscriptionId,
      stripe_subscription_id: subscription.id,
      transaction_id: transactionId,
      amount_per_payment: amountPerPayment,
      total_payments,
      setup_fee_charged: setupFeeCharged,
      next_payment_date: nextPaymentDate.toISOString()
    });
    
  } catch (error) {
    console.error('Subscription creation error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
