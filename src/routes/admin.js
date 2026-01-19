import express from 'express';
import {
  schoolQueries,
  subscriptionQueries,
  transactionQueries,
  setupFeeQueries
} from '../models/database.js';
import db from '../models/database.js';

const router = express.Router();

// Get dashboard overview
router.get('/overview', async (req, res) => {
  try {
    // Get all schools
    const schools = schoolQueries.getAll.all();
    
    // Get counts
    const stats = db.prepare(`
      SELECT 
        (SELECT COUNT(*) FROM schools WHERE onboarding_complete = 1) as connected_schools,
        (SELECT COUNT(*) FROM subscriptions WHERE status = 'active') as active_subscriptions,
        (SELECT COUNT(*) FROM transactions WHERE status = 'succeeded') as successful_transactions,
        (SELECT SUM(amount) FROM transactions WHERE status = 'succeeded') as total_revenue,
        (SELECT SUM(amount) FROM setup_fees WHERE status = 'succeeded') as total_setup_fees
    `).get();
    
    // Recent transactions
    const recentTransactions = db.prepare(`
      SELECT 
        t.id,
        t.amount,
        t.surcharge_amount,
        t.payment_method_type,
        t.status,
        t.created_at,
        s.school_name,
        t.student_name,
        pi.item_name
      FROM transactions t
      JOIN schools s ON t.school_id = s.id
      JOIN payment_items pi ON t.payment_item_id = pi.id
      ORDER BY t.created_at DESC
      LIMIT 20
    `).all();
    
    res.json({
      success: true,
      stats: {
        connected_schools: stats.connected_schools,
        active_subscriptions: stats.active_subscriptions,
        successful_transactions: stats.successful_transactions,
        total_revenue: stats.total_revenue || 0,
        total_setup_fees: stats.total_setup_fees || 0
      },
      schools: schools.map(school => ({
        id: school.id,
        name: school.school_name,
        ghl_location_id: school.ghl_location_id,
        onboarding_complete: school.onboarding_complete === 1,
        created_at: school.created_at
      })),
      recent_transactions: recentTransactions.map(txn => ({
        id: txn.id,
        school_name: txn.school_name,
        student_name: txn.student_name,
        item_name: txn.item_name,
        amount: txn.amount / 100,
        surcharge: txn.surcharge_amount / 100,
        total: (txn.amount + txn.surcharge_amount) / 100,
        payment_method: txn.payment_method_type.toUpperCase(),
        status: txn.status,
        date: txn.created_at
      }))
    });
    
  } catch (error) {
    console.error('Dashboard overview error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get school details
router.get('/school/:school_id', async (req, res) => {
  try {
    const { school_id } = req.params;
    const school = schoolQueries.findById.get(school_id);
    
    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }
    
    // Get school subscriptions
    const subscriptions = subscriptionQueries.findBySchool.all(school_id);
    
    // Get school transactions
    const transactions = transactionQueries.findBySchool.all(school_id);
    
    // Calculate school stats
    const stats = db.prepare(`
      SELECT 
        (SELECT COUNT(*) FROM subscriptions WHERE school_id = ? AND status = 'active') as active_subs,
        (SELECT COUNT(*) FROM transactions WHERE school_id = ? AND status = 'succeeded') as successful_txns,
        (SELECT SUM(amount) FROM transactions WHERE school_id = ? AND status = 'succeeded') as total_revenue
    `).get(school_id, school_id, school_id);
    
    res.json({
      success: true,
      school: {
        id: school.id,
        name: school.school_name,
        ghl_location_id: school.ghl_location_id,
        stripe_account_id: school.stripe_account_id,
        onboarding_complete: school.onboarding_complete === 1,
        created_at: school.created_at
      },
      stats: {
        active_subscriptions: stats.active_subs,
        successful_transactions: stats.successful_txns,
        total_revenue: stats.total_revenue || 0
      },
      subscriptions: subscriptions.map(sub => ({
        id: sub.id,
        student_name: sub.student_name,
        item_name: sub.item_name,
        plan_type: sub.plan_type,
        payment_method: sub.payment_method_type,
        amount_per_payment: sub.amount_per_payment / 100,
        payments_completed: sub.payments_completed,
        total_payments: sub.total_payments,
        status: sub.status,
        created_at: sub.created_at
      })),
      transactions: transactions.map(txn => ({
        id: txn.id,
        student_name: txn.student_name,
        item_name: txn.item_name,
        amount: txn.amount / 100,
        payment_method: txn.payment_method_type,
        status: txn.status,
        payment_type: txn.payment_type,
        created_at: txn.created_at
      }))
    });
    
  } catch (error) {
    console.error('School details error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all active subscriptions
router.get('/subscriptions', async (req, res) => {
  try {
    const subscriptions = db.prepare(`
      SELECT 
        s.*,
        sc.school_name,
        pi.item_name,
        pi.item_type
      FROM subscriptions s
      JOIN schools sc ON s.school_id = sc.id
      JOIN payment_items pi ON s.payment_item_id = pi.id
      WHERE s.status = 'active'
      ORDER BY s.created_at DESC
    `).all();
    
    res.json({
      success: true,
      subscriptions: subscriptions.map(sub => ({
        id: sub.id,
        school_name: sub.school_name,
        student_name: sub.student_name,
        item_name: sub.item_name,
        item_type: sub.item_type,
        plan_type: sub.plan_type,
        payment_method: sub.payment_method_type,
        amount_per_payment: sub.amount_per_payment / 100,
        payments_completed: sub.payments_completed,
        total_payments: sub.total_payments,
        next_payment_date: sub.next_payment_date,
        created_at: sub.created_at
      }))
    });
    
  } catch (error) {
    console.error('Subscriptions list error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
