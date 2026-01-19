-- Smart Payments Database Schema for PostgreSQL/Supabase
-- Run this in your Supabase SQL Editor

-- Schools table
CREATE TABLE IF NOT EXISTS schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ghl_location_id VARCHAR(255) UNIQUE,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(50),
  logo_url TEXT,
  primary_color VARCHAR(10) DEFAULT '#6D5DF3',
  stripe_account_id VARCHAR(255),
  stripe_onboarding_complete BOOLEAN DEFAULT false,
  card_surcharge_percent DECIMAL(5,2) DEFAULT 3.00,
  late_fee_enabled BOOLEAN DEFAULT false,
  late_fee_grace_days INTEGER DEFAULT 7,
  late_fee_type VARCHAR(20) DEFAULT 'FIXED',
  late_fee_amount INTEGER DEFAULT 2500,
  late_fee_max_amount INTEGER,
  late_fee_add_to_next BOOLEAN DEFAULT true,
  ghl_field_payment_status VARCHAR(255),
  ghl_field_balance_remaining VARCHAR(255),
  ghl_field_next_payment_date VARCHAR(255),
  ghl_field_payments_completed VARCHAR(255),
  confirmation_redirect_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Parents table
CREATE TABLE IF NOT EXISTS parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  ghl_contact_id VARCHAR(255),
  first_name VARCHAR(255),
  last_name VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(50),
  stripe_customer_id VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Students table
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  parent_id UUID REFERENCES parents(id),
  first_name VARCHAR(255) NOT NULL,
  last_name VARCHAR(255) NOT NULL,
  grade VARCHAR(20),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tuition Plans table
CREATE TABLE IF NOT EXISTS tuition_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  plan_type VARCHAR(50) NOT NULL,
  total_amount INTEGER NOT NULL,
  number_of_payments INTEGER NOT NULL DEFAULT 1,
  months_between_payments INTEGER DEFAULT 1,
  requires_deposit BOOLEAN DEFAULT false,
  deposit_amount INTEGER,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Products table (for non-tuition items)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category VARCHAR(50) DEFAULT 'OTHER',
  amount INTEGER NOT NULL,
  allow_custom_amount BOOLEAN DEFAULT false,
  min_amount INTEGER,
  max_amount INTEGER,
  allow_quantity BOOLEAN DEFAULT false,
  max_quantity_per_order INTEGER,
  charge_setup_fee BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Discounts table
CREATE TABLE IF NOT EXISTS discounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  code VARCHAR(50),
  discount_type VARCHAR(20) NOT NULL,
  percent_off DECIMAL(5,2),
  amount_off INTEGER,
  max_uses INTEGER,
  uses_count INTEGER DEFAULT 0,
  max_uses_per_contact INTEGER,
  valid_until TIMESTAMP WITH TIME ZONE,
  applies_to_tuition BOOLEAN DEFAULT true,
  applies_to_products BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Payment Items table (legacy support)
CREATE TABLE IF NOT EXISTS payment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  item_type VARCHAR(50),
  item_name VARCHAR(255),
  base_amount INTEGER,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Subscriptions table
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  parent_id UUID REFERENCES parents(id),
  student_id UUID REFERENCES students(id),
  tuition_plan_id UUID REFERENCES tuition_plans(id),
  payment_item_id UUID REFERENCES payment_items(id),
  ghl_contact_id VARCHAR(255),
  student_name VARCHAR(255),
  stripe_subscription_id VARCHAR(255),
  stripe_customer_id VARCHAR(255),
  plan_type VARCHAR(50),
  payment_method VARCHAR(20),
  total_payments INTEGER NOT NULL,
  payments_completed INTEGER DEFAULT 0,
  amount_per_payment INTEGER NOT NULL,
  next_payment_date DATE,
  status VARCHAR(20) DEFAULT 'ACTIVE',
  has_late_fee BOOLEAN DEFAULT false,
  late_fee_amount INTEGER DEFAULT 0,
  credit_balance INTEGER DEFAULT 0,
  pause_until DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Payments table
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  parent_id UUID REFERENCES parents(id),
  subscription_id UUID REFERENCES subscriptions(id),
  stripe_payment_intent_id VARCHAR(255),
  stripe_charge_id VARCHAR(255),
  amount INTEGER NOT NULL,
  surcharge_amount INTEGER DEFAULT 0,
  refunded_amount INTEGER DEFAULT 0,
  payment_method VARCHAR(20),
  status VARCHAR(20) DEFAULT 'PENDING',
  payment_number INTEGER,
  description TEXT,
  reference_number VARCHAR(255),
  notes TEXT,
  is_manual BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Transactions table (legacy support)
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  ghl_contact_id VARCHAR(255),
  student_name VARCHAR(255),
  payment_item_id UUID REFERENCES payment_items(id),
  subscription_id UUID REFERENCES subscriptions(id),
  stripe_payment_intent_id VARCHAR(255),
  stripe_charge_id VARCHAR(255),
  amount INTEGER NOT NULL,
  surcharge_amount INTEGER DEFAULT 0,
  payment_method VARCHAR(20),
  status VARCHAR(20) DEFAULT 'PENDING',
  payment_type VARCHAR(50),
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Setup Fees table
CREATE TABLE IF NOT EXISTS setup_fees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID REFERENCES transactions(id),
  payment_id UUID REFERENCES payments(id),
  amount INTEGER NOT NULL DEFAULT 2500,
  status VARCHAR(20) DEFAULT 'PENDING',
  stripe_charge_id VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Invoices table
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  parent_id UUID REFERENCES parents(id),
  student_id UUID REFERENCES students(id),
  invoice_number VARCHAR(50) NOT NULL,
  total_amount INTEGER NOT NULL,
  paid_amount INTEGER DEFAULT 0,
  due_date DATE,
  status VARCHAR(20) DEFAULT 'DRAFT',
  notes TEXT,
  checkout_link_token VARCHAR(255),
  sent_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Invoice Items table
CREATE TABLE IF NOT EXISTS invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID REFERENCES invoices(id),
  description TEXT NOT NULL,
  quantity INTEGER DEFAULT 1,
  unit_amount INTEGER NOT NULL,
  total_amount INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Checkout Links table
CREATE TABLE IF NOT EXISTS checkout_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  token VARCHAR(255) UNIQUE NOT NULL,
  tuition_plan_id UUID REFERENCES tuition_plans(id),
  product_id UUID REFERENCES products(id),
  invoice_id UUID REFERENCES invoices(id),
  parent_id UUID REFERENCES parents(id),
  student_id UUID REFERENCES students(id),
  amount INTEGER,
  description TEXT,
  allow_payment_plan_choice BOOLEAN DEFAULT true,
  expires_at TIMESTAMP WITH TIME ZONE,
  used_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Checkout Tokens table (legacy support)
CREATE TABLE IF NOT EXISTS checkout_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  ghl_contact_id VARCHAR(255),
  student_name VARCHAR(255),
  payment_item_id UUID REFERENCES payment_items(id),
  amount INTEGER,
  expires_at TIMESTAMP WITH TIME ZONE,
  used BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Webhook Events table
CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id VARCHAR(255) UNIQUE,
  event_type VARCHAR(100),
  payload JSONB,
  processed BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_schools_ghl_location ON schools(ghl_location_id);
CREATE INDEX IF NOT EXISTS idx_parents_school ON parents(school_id);
CREATE INDEX IF NOT EXISTS idx_parents_ghl_contact ON parents(ghl_contact_id);
CREATE INDEX IF NOT EXISTS idx_students_school ON students(school_id);
CREATE INDEX IF NOT EXISTS idx_students_parent ON students(parent_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_school ON subscriptions(school_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_parent ON subscriptions(parent_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_student ON subscriptions(student_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_payments_school ON payments(school_id);
CREATE INDEX IF NOT EXISTS idx_payments_subscription ON payments(subscription_id);
CREATE INDEX IF NOT EXISTS idx_checkout_links_token ON checkout_links(token);
CREATE INDEX IF NOT EXISTS idx_webhook_events_stripe ON webhook_events(stripe_event_id);
