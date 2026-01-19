import express from 'express';
import jwt from 'jsonwebtoken';
import {
  subscriptionQueries,
  transactionQueries,
  schoolQueries
} from '../models/database.js';
import { cancelSubscription, updateSubscriptionPaymentMethod } from '../services/stripe.js';

const router = express.Router();

// Generate portal access token
router.post('/auth', async (req, res) => {
  try {
    const { ghl_contact_id, school_id } = req.body;
    
    if (!ghl_contact_id || !school_id) {
      return res.status(400).json({
        error: 'Missing required fields: ghl_contact_id, school_id'
      });
    }
    
    // Generate JWT token for portal access
    const token = jwt.sign(
      { ghl_contact_id, school_id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    const portalUrl = `${process.env.BASE_URL}/portal?token=${token}`;
    
    res.json({
      success: true,
      portal_url: portalUrl,
      token
    });
    
  } catch (error) {
    console.error('Portal auth error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get parent's subscriptions and transactions
router.get('/data', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided' });
    }
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { ghl_contact_id, school_id } = decoded;
    
    // Get school info
    const school = schoolQueries.findById.get(school_id);
    
    // Get subscriptions
    const subscriptions = subscriptionQueries.findByContact.all(ghl_contact_id);
    
    // Get transactions
    const transactions = transactionQueries.findByContact.all(ghl_contact_id);
    
    res.json({
      success: true,
      school: {
        name: school.school_name,
        id: school.id
      },
      subscriptions: subscriptions.map(sub => ({
        id: sub.id,
        student_name: sub.student_name,
        item_name: sub.item_name,
        item_type: sub.item_type,
        plan_type: sub.plan_type === 'monthly' ? 'Monthly Autopay' : '2-Pay Plan',
        payment_method: sub.payment_method_type.toUpperCase(),
        amount_per_payment: sub.amount_per_payment / 100,
        payments_completed: sub.payments_completed,
        total_payments: sub.total_payments,
        payments_remaining: sub.total_payments - sub.payments_completed,
        status: sub.status,
        next_payment_date: sub.next_payment_date,
        created_at: sub.created_at
      })),
      transactions: transactions.map(txn => ({
        id: txn.id,
        student_name: txn.student_name,
        item_name: txn.item_name,
        item_type: txn.item_type,
        amount: txn.amount / 100,
        surcharge: txn.surcharge_amount / 100,
        total: (txn.amount + txn.surcharge_amount) / 100,
        payment_method: txn.payment_method_type.toUpperCase(),
        status: txn.status,
        payment_type: txn.payment_type === 'subscription' ? 'Payment Plan' : 'One-Time',
        date: txn.created_at
      }))
    });
    
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' });
    }
    console.error('Portal data error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Cancel subscription
router.post('/cancel-subscription', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const { subscription_id } = req.body;
    
    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided' });
    }
    
    if (!subscription_id) {
      return res.status(400).json({ error: 'Missing subscription_id' });
    }
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { ghl_contact_id } = decoded;
    
    // Get subscription and verify ownership
    const subscription = subscriptionQueries.findById.get(subscription_id);
    
    if (!subscription) {
      return res.status(404).json({ error: 'Subscription not found' });
    }
    
    if (subscription.ghl_contact_id !== ghl_contact_id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    if (subscription.status !== 'active') {
      return res.status(400).json({ error: 'Subscription is not active' });
    }
    
    // Get school for Stripe account
    const school = schoolQueries.findById.get(subscription.school_id);
    
    // Cancel in Stripe
    await cancelSubscription(
      subscription.stripe_subscription_id,
      school.stripe_account_id
    );
    
    // Update database
    subscriptionQueries.cancel.run(subscription_id);
    
    res.json({
      success: true,
      message: 'Subscription cancelled successfully'
    });
    
  } catch (error) {
    console.error('Cancel subscription error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update payment method (future enhancement)
router.post('/update-payment-method', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const { subscription_id, new_payment_method_id } = req.body;
    
    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided' });
    }
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { ghl_contact_id } = decoded;
    
    // Get subscription and verify ownership
    const subscription = subscriptionQueries.findById.get(subscription_id);
    
    if (!subscription || subscription.ghl_contact_id !== ghl_contact_id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    // Get school for Stripe account
    const school = schoolQueries.findById.get(subscription.school_id);
    
    // Update in Stripe
    await updateSubscriptionPaymentMethod(
      subscription.stripe_subscription_id,
      new_payment_method_id,
      school.stripe_account_id
    );
    
    res.json({
      success: true,
      message: 'Payment method updated successfully'
    });
    
  } catch (error) {
    console.error('Update payment method error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
