const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'data', 'smart-payments.db');
const db = new Database(dbPath);

console.log('Initializing database...');

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Schools table - stores connected accounts
db.exec(`
  CREATE TABLE IF NOT EXISTS schools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ghl_location_id TEXT UNIQUE NOT NULL,
    school_name TEXT NOT NULL,
    stripe_account_id TEXT UNIQUE,
    onboarding_complete BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE INDEX IF NOT EXISTS idx_schools_ghl_location ON schools(ghl_location_id);
  CREATE INDEX IF NOT EXISTS idx_schools_stripe_account ON schools(stripe_account_id);
`);

// Payment items table - for generating secure checkout links
db.exec(`
  CREATE TABLE IF NOT EXISTS payment_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT UNIQUE NOT NULL,
    school_id INTEGER NOT NULL,
    ghl_contact_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    description TEXT NOT NULL,
    amount INTEGER NOT NULL,
    is_tuition BOOLEAN DEFAULT 0,
    payment_type TEXT CHECK(payment_type IN ('one-time', 'tuition', 'other')) DEFAULT 'other',
    expires_at DATETIME,
    used BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id)
  );
  
  CREATE INDEX IF NOT EXISTS idx_payment_items_token ON payment_items(token);
  CREATE INDEX IF NOT EXISTS idx_payment_items_school ON payment_items(school_id);
`);

// Subscriptions table - tracks active payment plans
db.exec(`
  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER NOT NULL,
    ghl_contact_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    stripe_subscription_id TEXT UNIQUE,
    stripe_customer_id TEXT NOT NULL,
    payment_method_type TEXT CHECK(payment_method_type IN ('card', 'ach')) NOT NULL,
    plan_type TEXT CHECK(plan_type IN ('monthly', '2-pay')) NOT NULL,
    total_payments INTEGER NOT NULL,
    payments_completed INTEGER DEFAULT 0,
    amount_per_payment INTEGER NOT NULL,
    status TEXT CHECK(status IN ('active', 'cancelled', 'completed')) DEFAULT 'active',
    setup_fee_paid BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME,
    FOREIGN KEY (school_id) REFERENCES schools(id)
  );
  
  CREATE INDEX IF NOT EXISTS idx_subscriptions_school ON subscriptions(school_id);
  CREATE INDEX IF NOT EXISTS idx_subscriptions_contact ON subscriptions(ghl_contact_id);
  CREATE INDEX IF NOT EXISTS idx_subscriptions_student ON subscriptions(student_name);
  CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_active_subscription_per_student 
    ON subscriptions(school_id, student_name, status) 
    WHERE status = 'active';
`);

// Transactions table - all payment records
db.exec(`
  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER NOT NULL,
    ghl_contact_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    stripe_payment_intent_id TEXT UNIQUE,
    stripe_charge_id TEXT,
    subscription_id INTEGER,
    amount INTEGER NOT NULL,
    surcharge_amount INTEGER DEFAULT 0,
    setup_fee_amount INTEGER DEFAULT 0,
    payment_method_type TEXT CHECK(payment_method_type IN ('card', 'ach')) NOT NULL,
    payment_type TEXT NOT NULL,
    description TEXT,
    status TEXT CHECK(status IN ('pending', 'succeeded', 'failed', 'refunded')) DEFAULT 'pending',
    metadata TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    FOREIGN KEY (subscription_id) REFERENCES subscriptions(id)
  );
  
  CREATE INDEX IF NOT EXISTS idx_transactions_school ON transactions(school_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_contact ON transactions(ghl_contact_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_subscription ON transactions(subscription_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
  CREATE INDEX IF NOT EXISTS idx_transactions_payment_intent ON transactions(stripe_payment_intent_id);
`);

// Webhook events table - for idempotency and debugging
db.exec(`
  CREATE TABLE IF NOT EXISTS webhook_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stripe_event_id TEXT UNIQUE NOT NULL,
    event_type TEXT NOT NULL,
    processed BOOLEAN DEFAULT 0,
    error TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE INDEX IF NOT EXISTS idx_webhook_events_stripe_id ON webhook_events(stripe_event_id);
`);

// Customer payment methods table - for parent portal
db.exec(`
  CREATE TABLE IF NOT EXISTS customer_payment_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER NOT NULL,
    ghl_contact_id TEXT NOT NULL,
    stripe_customer_id TEXT NOT NULL,
    stripe_payment_method_id TEXT UNIQUE NOT NULL,
    payment_method_type TEXT CHECK(payment_method_type IN ('card', 'ach')) NOT NULL,
    last4 TEXT,
    brand TEXT,
    is_default BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id)
  );
  
  CREATE INDEX IF NOT EXISTS idx_customer_pm_contact ON customer_payment_methods(ghl_contact_id);
  CREATE INDEX IF NOT EXISTS idx_customer_pm_stripe_customer ON customer_payment_methods(stripe_customer_id);
`);

console.log('Database initialized successfully!');
console.log('Tables created:');
console.log('  - schools');
console.log('  - payment_items');
console.log('  - subscriptions');
console.log('  - transactions');
console.log('  - webhook_events');
console.log('  - customer_payment_methods');

db.close();
