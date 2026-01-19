import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const db = new Database(join(__dirname, '../../database.db'));
db.pragma('journal_mode = WAL');

export default db;

// School queries
export const schoolQueries = {
  create: db.prepare(`
    INSERT INTO schools (id, ghl_location_id, school_name, stripe_account_id, onboarding_complete)
    VALUES (?, ?, ?, ?, ?)
  `),
  
  findByLocationId: db.prepare(`
    SELECT * FROM schools WHERE ghl_location_id = ?
  `),
  
  findById: db.prepare(`
    SELECT * FROM schools WHERE id = ?
  `),
  
  updateStripeAccount: db.prepare(`
    UPDATE schools 
    SET stripe_account_id = ?, onboarding_complete = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  
  getAll: db.prepare(`
    SELECT * FROM schools ORDER BY created_at DESC
  `)
};

// Payment item queries
export const paymentItemQueries = {
  create: db.prepare(`
    INSERT INTO payment_items (id, school_id, item_type, item_name, base_amount)
    VALUES (?, ?, ?, ?, ?)
  `),
  
  findById: db.prepare(`
    SELECT * FROM payment_items WHERE id = ?
  `),
  
  findBySchool: db.prepare(`
    SELECT * FROM payment_items WHERE school_id = ? AND is_active = 1
    ORDER BY created_at DESC
  `),
  
  deactivate: db.prepare(`
    UPDATE payment_items SET is_active = 0 WHERE id = ?
  `)
};

// Subscription queries
export const subscriptionQueries = {
  create: db.prepare(`
    INSERT INTO subscriptions (
      id, school_id, ghl_contact_id, student_name, payment_item_id,
      stripe_subscription_id, stripe_customer_id, plan_type, payment_method_type,
      total_payments, amount_per_payment, next_payment_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  
  findById: db.prepare(`
    SELECT * FROM subscriptions WHERE id = ?
  `),
  
  findActiveByStudent: db.prepare(`
    SELECT * FROM subscriptions 
    WHERE school_id = ? AND student_name = ? AND status = 'active'
  `),
  
  findByContact: db.prepare(`
    SELECT s.*, pi.item_name, pi.item_type
    FROM subscriptions s
    JOIN payment_items pi ON s.payment_item_id = pi.id
    WHERE s.ghl_contact_id = ? AND s.status = 'active'
    ORDER BY s.created_at DESC
  `),
  
  findBySchool: db.prepare(`
    SELECT s.*, pi.item_name, pi.item_type
    FROM subscriptions s
    JOIN payment_items pi ON s.payment_item_id = pi.id
    WHERE s.school_id = ?
    ORDER BY s.created_at DESC
  `),
  
  updatePaymentComplete: db.prepare(`
    UPDATE subscriptions 
    SET payments_completed = payments_completed + 1,
        status = CASE WHEN payments_completed + 1 >= total_payments THEN 'completed' ELSE status END,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  
  cancel: db.prepare(`
    UPDATE subscriptions 
    SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `)
};

// Transaction queries
export const transactionQueries = {
  create: db.prepare(`
    INSERT INTO transactions (
      id, school_id, ghl_contact_id, student_name, payment_item_id,
      subscription_id, stripe_payment_intent_id, amount, surcharge_amount,
      payment_method_type, status, payment_type, description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  
  findById: db.prepare(`
    SELECT * FROM transactions WHERE id = ?
  `),
  
  findByPaymentIntent: db.prepare(`
    SELECT * FROM transactions WHERE stripe_payment_intent_id = ?
  `),
  
  findByContact: db.prepare(`
    SELECT t.*, pi.item_name, pi.item_type
    FROM transactions t
    JOIN payment_items pi ON t.payment_item_id = pi.id
    WHERE t.ghl_contact_id = ?
    ORDER BY t.created_at DESC
  `),
  
  findBySchool: db.prepare(`
    SELECT t.*, pi.item_name, pi.item_type
    FROM transactions t
    JOIN payment_items pi ON t.payment_item_id = pi.id
    WHERE t.school_id = ?
    ORDER BY t.created_at DESC
    LIMIT 100
  `),
  
  updateStatus: db.prepare(`
    UPDATE transactions 
    SET status = ?, stripe_charge_id = ?
    WHERE id = ?
  `)
};

// Setup fee queries
export const setupFeeQueries = {
  create: db.prepare(`
    INSERT INTO setup_fees (id, transaction_id, amount, status)
    VALUES (?, ?, ?, ?)
  `),
  
  findByTransaction: db.prepare(`
    SELECT * FROM setup_fees WHERE transaction_id = ?
  `),
  
  updateStatus: db.prepare(`
    UPDATE setup_fees 
    SET status = ?, stripe_charge_id = ?
    WHERE id = ?
  `)
};

// Checkout token queries
export const checkoutTokenQueries = {
  create: db.prepare(`
    INSERT INTO checkout_tokens (
      id, school_id, ghl_contact_id, student_name, payment_item_id, amount, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `),
  
  findById: db.prepare(`
    SELECT * FROM checkout_tokens WHERE id = ? AND used = 0 AND expires_at > datetime('now')
  `),
  
  markUsed: db.prepare(`
    UPDATE checkout_tokens SET used = 1 WHERE id = ?
  `)
};

// Webhook event queries
export const webhookQueries = {
  create: db.prepare(`
    INSERT INTO webhook_events (id, stripe_event_id, event_type, payload)
    VALUES (?, ?, ?, ?)
  `),
  
  markProcessed: db.prepare(`
    UPDATE webhook_events SET processed = 1 WHERE id = ?
  `)
};
