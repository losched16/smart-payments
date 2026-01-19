// This file now uses PostgreSQL instead of SQLite
// Import from src/db.js for all database operations
import { pool } from '../db.js';

export default pool;

// Helper function to run queries
export async function query(text, params) {
  const result = await pool.query(text, params);
  return result.rows;
}

// Helper function to get single row
export async function queryOne(text, params) {
  const result = await pool.query(text, params);
  return result.rows[0];
}

// School queries
export const schoolQueries = {
  async create(id, ghlLocationId, schoolName, stripeAccountId, onboardingComplete) {
    const result = await pool.query(
      `INSERT INTO schools (id, ghl_location_id, name, stripe_account_id, stripe_onboarding_complete)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, ghlLocationId, schoolName, stripeAccountId, onboardingComplete]
    );
    return result.rows[0];
  },

  async findByLocationId(locationId) {
    const result = await pool.query(
      'SELECT * FROM schools WHERE ghl_location_id = $1',
      [locationId]
    );
    return result.rows[0];
  },

  async findById(id) {
    const result = await pool.query(
      'SELECT * FROM schools WHERE id = $1',
      [id]
    );
    return result.rows[0];
  },

  async updateStripeAccount(id, stripeAccountId, onboardingComplete) {
    const result = await pool.query(
      `UPDATE schools SET stripe_account_id = $2, stripe_onboarding_complete = $3, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id, stripeAccountId, onboardingComplete]
    );
    return result.rows[0];
  },

  async getAll() {
    const result = await pool.query('SELECT * FROM schools ORDER BY created_at DESC');
    return result.rows;
  }
};

// Payment item queries
export const paymentItemQueries = {
  async create(id, schoolId, itemType, itemName, baseAmount) {
    const result = await pool.query(
      `INSERT INTO payment_items (id, school_id, item_type, item_name, base_amount)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, schoolId, itemType, itemName, baseAmount]
    );
    return result.rows[0];
  },

  async findById(id) {
    const result = await pool.query('SELECT * FROM payment_items WHERE id = $1', [id]);
    return result.rows[0];
  },

  async findBySchool(schoolId) {
    const result = await pool.query(
      'SELECT * FROM payment_items WHERE school_id = $1 AND is_active = true ORDER BY created_at DESC',
      [schoolId]
    );
    return result.rows;
  },

  async deactivate(id) {
    await pool.query('UPDATE payment_items SET is_active = false WHERE id = $1', [id]);
  }
};

// Subscription queries
export const subscriptionQueries = {
  async create(id, schoolId, ghlContactId, studentName, paymentItemId, stripeSubscriptionId, stripeCustomerId, planType, paymentMethodType, totalPayments, amountPerPayment, nextPaymentDate) {
    const result = await pool.query(
      `INSERT INTO subscriptions (id, school_id, ghl_contact_id, student_name, payment_item_id, stripe_subscription_id, stripe_customer_id, plan_type, payment_method, total_payments, amount_per_payment, next_payment_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
      [id, schoolId, ghlContactId, studentName, paymentItemId, stripeSubscriptionId, stripeCustomerId, planType, paymentMethodType, totalPayments, amountPerPayment, nextPaymentDate]
    );
    return result.rows[0];
  },

  async findById(id) {
    const result = await pool.query('SELECT * FROM subscriptions WHERE id = $1', [id]);
    return result.rows[0];
  },

  async findActiveByStudent(schoolId, studentName) {
    const result = await pool.query(
      "SELECT * FROM subscriptions WHERE school_id = $1 AND student_name = $2 AND status = 'ACTIVE'",
      [schoolId, studentName]
    );
    return result.rows[0];
  },

  async findByContact(ghlContactId) {
    const result = await pool.query(
      `SELECT s.*, pi.item_name, pi.item_type
       FROM subscriptions s
       LEFT JOIN payment_items pi ON s.payment_item_id = pi.id
       WHERE s.ghl_contact_id = $1 AND s.status = 'ACTIVE'
       ORDER BY s.created_at DESC`,
      [ghlContactId]
    );
    return result.rows;
  },

  async findBySchool(schoolId) {
    const result = await pool.query(
      `SELECT s.*, pi.item_name, pi.item_type
       FROM subscriptions s
       LEFT JOIN payment_items pi ON s.payment_item_id = pi.id
       WHERE s.school_id = $1
       ORDER BY s.created_at DESC`,
      [schoolId]
    );
    return result.rows;
  },

  async updatePaymentComplete(id) {
    const result = await pool.query(
      `UPDATE subscriptions
       SET payments_completed = payments_completed + 1,
           status = CASE WHEN payments_completed + 1 >= total_payments THEN 'COMPLETED' ELSE status END,
           updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id]
    );
    return result.rows[0];
  },

  async cancel(id) {
    await pool.query(
      "UPDATE subscriptions SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1",
      [id]
    );
  }
};

// Transaction queries
export const transactionQueries = {
  async create(id, schoolId, ghlContactId, studentName, paymentItemId, subscriptionId, stripePaymentIntentId, amount, surchargeAmount, paymentMethodType, status, paymentType, description) {
    const result = await pool.query(
      `INSERT INTO transactions (id, school_id, ghl_contact_id, student_name, payment_item_id, subscription_id, stripe_payment_intent_id, amount, surcharge_amount, payment_method, status, payment_type, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
      [id, schoolId, ghlContactId, studentName, paymentItemId, subscriptionId, stripePaymentIntentId, amount, surchargeAmount, paymentMethodType, status, paymentType, description]
    );
    return result.rows[0];
  },

  async findById(id) {
    const result = await pool.query('SELECT * FROM transactions WHERE id = $1', [id]);
    return result.rows[0];
  },

  async findByPaymentIntent(stripePaymentIntentId) {
    const result = await pool.query(
      'SELECT * FROM transactions WHERE stripe_payment_intent_id = $1',
      [stripePaymentIntentId]
    );
    return result.rows[0];
  },

  async findByContact(ghlContactId) {
    const result = await pool.query(
      `SELECT t.*, pi.item_name, pi.item_type
       FROM transactions t
       LEFT JOIN payment_items pi ON t.payment_item_id = pi.id
       WHERE t.ghl_contact_id = $1
       ORDER BY t.created_at DESC`,
      [ghlContactId]
    );
    return result.rows;
  },

  async findBySchool(schoolId) {
    const result = await pool.query(
      `SELECT t.*, pi.item_name, pi.item_type
       FROM transactions t
       LEFT JOIN payment_items pi ON t.payment_item_id = pi.id
       WHERE t.school_id = $1
       ORDER BY t.created_at DESC
       LIMIT 100`,
      [schoolId]
    );
    return result.rows;
  },

  async updateStatus(id, status, stripeChargeId) {
    await pool.query(
      'UPDATE transactions SET status = $2, stripe_charge_id = $3 WHERE id = $1',
      [id, status, stripeChargeId]
    );
  }
};

// Setup fee queries
export const setupFeeQueries = {
  async create(id, transactionId, amount, status) {
    const result = await pool.query(
      'INSERT INTO setup_fees (id, transaction_id, amount, status) VALUES ($1, $2, $3, $4) RETURNING *',
      [id, transactionId, amount, status]
    );
    return result.rows[0];
  },

  async findByTransaction(transactionId) {
    const result = await pool.query(
      'SELECT * FROM setup_fees WHERE transaction_id = $1',
      [transactionId]
    );
    return result.rows[0];
  },

  async updateStatus(id, status, stripeChargeId) {
    await pool.query(
      'UPDATE setup_fees SET status = $2, stripe_charge_id = $3 WHERE id = $1',
      [id, status, stripeChargeId]
    );
  }
};

// Checkout token queries
export const checkoutTokenQueries = {
  async create(id, schoolId, ghlContactId, studentName, paymentItemId, amount, expiresAt) {
    const result = await pool.query(
      `INSERT INTO checkout_tokens (id, school_id, ghl_contact_id, student_name, payment_item_id, amount, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [id, schoolId, ghlContactId, studentName, paymentItemId, amount, expiresAt]
    );
    return result.rows[0];
  },

  async findById(id) {
    const result = await pool.query(
      "SELECT * FROM checkout_tokens WHERE id = $1 AND used = false AND expires_at > NOW()",
      [id]
    );
    return result.rows[0];
  },

  async markUsed(id) {
    await pool.query('UPDATE checkout_tokens SET used = true WHERE id = $1', [id]);
  }
};

// Webhook event queries
export const webhookQueries = {
  async create(id, stripeEventId, eventType, payload) {
    const result = await pool.query(
      'INSERT INTO webhook_events (id, stripe_event_id, event_type, payload) VALUES ($1, $2, $3, $4) RETURNING *',
      [id, stripeEventId, eventType, JSON.stringify(payload)]
    );
    return result.rows[0];
  },

  async markProcessed(id) {
    await pool.query('UPDATE webhook_events SET processed = true WHERE id = $1', [id]);
  }
};

export { pool };
