-- Smart Payments Database Schema
-- PostgreSQL 14+

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Schools (GHL Locations)
CREATE TABLE schools (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ghl_location_id VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    
    -- Stripe Connect
    stripe_account_id VARCHAR(255) UNIQUE,
    stripe_account_status VARCHAR(50) DEFAULT 'pending', -- pending, active, restricted
    connect_onboarding_complete BOOLEAN DEFAULT FALSE,
    
    -- Settings
    card_surcharge_percent DECIMAL(5,4) DEFAULT 0.029, -- 2.9%
    card_surcharge_fixed INTEGER DEFAULT 30, -- $0.30 in cents
    allow_ach BOOLEAN DEFAULT TRUE,
    allow_card BOOLEAN DEFAULT TRUE,
    
    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT valid_surcharge_percent CHECK (card_surcharge_percent >= 0 AND card_surcharge_percent <= 0.1),
    CONSTRAINT valid_surcharge_fixed CHECK (card_surcharge_fixed >= 0)
);

-- Students (linked to GHL contacts)
CREATE TABLE students (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    ghl_contact_id VARCHAR(255) NOT NULL,
    
    -- Student info
    student_name VARCHAR(255) NOT NULL,
    parent_email VARCHAR(255),
    parent_phone VARCHAR(50),
    
    -- Payment tracking
    has_active_subscription BOOLEAN DEFAULT FALSE,
    total_paid INTEGER DEFAULT 0, -- in cents
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(school_id, ghl_contact_id, student_name)
);

-- Payment Plans (configurable per school)
CREATE TABLE payment_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    
    -- Plan details
    plan_name VARCHAR(255) NOT NULL, -- "Pay in Full", "Monthly (10 payments)", "2-Pay"
    plan_type VARCHAR(50) NOT NULL, -- pay_in_full, monthly, two_pay, custom
    
    -- Configuration
    number_of_payments INTEGER NOT NULL DEFAULT 1,
    interval_days INTEGER, -- days between payments (30 for monthly, 90 for 2-pay, etc.)
    
    -- Display
    is_active BOOLEAN DEFAULT TRUE,
    display_order INTEGER DEFAULT 0,
    description TEXT,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT valid_number_of_payments CHECK (number_of_payments > 0),
    CONSTRAINT valid_interval CHECK (interval_days IS NULL OR interval_days > 0)
);

-- Default payment plans for each school
CREATE INDEX idx_payment_plans_school ON payment_plans(school_id, is_active);

-- Checkout Sessions (secure, tamper-proof links)
CREATE TABLE checkout_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    token VARCHAR(255) UNIQUE NOT NULL, -- URL-safe token
    signature VARCHAR(255) NOT NULL, -- HMAC signature
    
    -- Linked entities
    school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    student_id UUID REFERENCES students(id) ON DELETE CASCADE,
    ghl_contact_id VARCHAR(255) NOT NULL,
    
    -- Payment details
    student_name VARCHAR(255) NOT NULL,
    amount INTEGER NOT NULL, -- in cents
    description TEXT NOT NULL,
    item_type VARCHAR(50) NOT NULL, -- tuition, event, merchandise, other
    
    -- Discounts
    discount_amount INTEGER DEFAULT 0,
    discount_reason VARCHAR(255),
    
    -- Status
    status VARCHAR(50) DEFAULT 'pending', -- pending, completed, expired, cancelled
    completed_at TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    
    -- Metadata
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT valid_amount CHECK (amount > 0),
    CONSTRAINT valid_discount CHECK (discount_amount >= 0 AND discount_amount < amount)
);

CREATE INDEX idx_checkout_sessions_token ON checkout_sessions(token);
CREATE INDEX idx_checkout_sessions_status ON checkout_sessions(status, expires_at);

-- Payments
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Linked entities
    school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    checkout_session_id UUID REFERENCES checkout_sessions(id),
    subscription_id UUID, -- FK added later
    
    -- Stripe
    stripe_payment_intent_id VARCHAR(255) UNIQUE,
    stripe_charge_id VARCHAR(255),
    stripe_customer_id VARCHAR(255),
    
    -- Payment details
    amount INTEGER NOT NULL, -- in cents
    surcharge_amount INTEGER DEFAULT 0,
    net_amount INTEGER NOT NULL, -- amount + surcharge
    payment_method_type VARCHAR(50) NOT NULL, -- card, us_bank_account
    payment_method_last4 VARCHAR(4),
    
    -- Agency fee (for tuition)
    agency_fee_amount INTEGER DEFAULT 0, -- $25 setup fee in cents
    agency_fee_charged BOOLEAN DEFAULT FALSE,
    
    -- Status
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, succeeded, failed, refunded
    failure_reason TEXT,
    
    -- Metadata
    description TEXT,
    item_type VARCHAR(50),
    metadata JSONB,
    
    -- Timestamps
    paid_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT valid_amount CHECK (amount > 0),
    CONSTRAINT valid_net_amount CHECK (net_amount >= amount)
);

CREATE INDEX idx_payments_school ON payments(school_id, created_at DESC);
CREATE INDEX idx_payments_student ON payments(student_id, created_at DESC);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_payments_stripe_pi ON payments(stripe_payment_intent_id);

-- Subscriptions (payment plans)
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Linked entities
    school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    payment_plan_id UUID REFERENCES payment_plans(id),
    
    -- Stripe
    stripe_subscription_id VARCHAR(255) UNIQUE,
    stripe_customer_id VARCHAR(255),
    stripe_payment_method_id VARCHAR(255),
    
    -- Plan details
    plan_type VARCHAR(50) NOT NULL,
    total_amount INTEGER NOT NULL, -- total tuition
    payment_amount INTEGER NOT NULL, -- amount per payment
    number_of_payments INTEGER NOT NULL,
    payments_completed INTEGER DEFAULT 0,
    
    -- Payment method
    payment_method_type VARCHAR(50) NOT NULL, -- card, us_bank_account
    payment_method_last4 VARCHAR(4),
    
    -- Schedule
    interval_days INTEGER NOT NULL,
    next_payment_date DATE,
    
    -- Status
    status VARCHAR(50) NOT NULL DEFAULT 'active', -- active, completed, cancelled, failed
    cancellation_reason TEXT,
    
    -- Metadata
    description TEXT,
    metadata JSONB,
    
    -- Timestamps
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    cancelled_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT valid_total_amount CHECK (total_amount > 0),
    CONSTRAINT valid_payment_amount CHECK (payment_amount > 0),
    CONSTRAINT valid_number_of_payments CHECK (number_of_payments > 0),
    CONSTRAINT valid_payments_completed CHECK (payments_completed >= 0 AND payments_completed <= number_of_payments),
    CONSTRAINT one_subscription_per_student UNIQUE(student_id, status) -- Only one active subscription
);

-- Add FK from payments to subscriptions
ALTER TABLE payments ADD CONSTRAINT fk_payments_subscription 
    FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE SET NULL;

CREATE INDEX idx_subscriptions_school ON subscriptions(school_id, status);
CREATE INDEX idx_subscriptions_student ON subscriptions(student_id, status);
CREATE INDEX idx_subscriptions_next_payment ON subscriptions(next_payment_date) WHERE status = 'active';
CREATE INDEX idx_subscriptions_stripe ON subscriptions(stripe_subscription_id);

-- Webhook Events (for idempotency and debugging)
CREATE TABLE webhook_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Event details
    event_id VARCHAR(255) UNIQUE NOT NULL, -- Stripe event ID
    event_type VARCHAR(100) NOT NULL,
    
    -- Processing
    processed BOOLEAN DEFAULT FALSE,
    processed_at TIMESTAMP,
    error TEXT,
    
    -- Raw data
    payload JSONB NOT NULL,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_webhook_events_type ON webhook_events(event_type, processed);
CREATE INDEX idx_webhook_events_processed ON webhook_events(processed, created_at);

-- Parent Portal Sessions
CREATE TABLE parent_portal_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    token VARCHAR(255) UNIQUE NOT NULL,
    
    -- Linked entities
    school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    ghl_contact_id VARCHAR(255) NOT NULL,
    
    -- Session
    expires_at TIMESTAMP NOT NULL,
    last_accessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT valid_token CHECK (LENGTH(token) >= 32)
);

CREATE INDEX idx_portal_sessions_token ON parent_portal_sessions(token, expires_at);

-- Admin Users (for generating checkout links, viewing dashboard)
CREATE TABLE admin_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    
    -- Permissions
    role VARCHAR(50) NOT NULL DEFAULT 'admin', -- admin, super_admin
    
    -- Session
    last_login_at TIMESTAMP,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Activity Log (audit trail)
CREATE TABLE activity_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Actor
    actor_type VARCHAR(50) NOT NULL, -- admin, parent, system
    actor_id VARCHAR(255),
    
    -- Action
    action VARCHAR(100) NOT NULL, -- payment_created, subscription_cancelled, etc.
    entity_type VARCHAR(50) NOT NULL, -- payment, subscription, school
    entity_id UUID,
    
    -- Details
    description TEXT,
    metadata JSONB,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_activity_log_entity ON activity_log(entity_type, entity_id, created_at DESC);
CREATE INDEX idx_activity_log_actor ON activity_log(actor_type, actor_id, created_at DESC);

-- GHL Sync Status (track syncing state)
CREATE TABLE ghl_sync_status (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Linked entity
    entity_type VARCHAR(50) NOT NULL, -- payment, subscription
    entity_id UUID NOT NULL,
    
    -- Sync status
    sync_status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, synced, failed
    sync_attempts INTEGER DEFAULT 0,
    last_sync_attempt_at TIMESTAMP,
    last_synced_at TIMESTAMP,
    error_message TEXT,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(entity_type, entity_id)
);

CREATE INDEX idx_ghl_sync_pending ON ghl_sync_status(sync_status, last_sync_attempt_at) 
    WHERE sync_status IN ('pending', 'failed');

-- Functions and Triggers

-- Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply to all tables with updated_at
CREATE TRIGGER update_schools_updated_at BEFORE UPDATE ON schools
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_students_updated_at BEFORE UPDATE ON students
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_subscriptions_updated_at BEFORE UPDATE ON subscriptions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_admin_users_updated_at BEFORE UPDATE ON admin_users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ghl_sync_updated_at BEFORE UPDATE ON ghl_sync_status
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Update student subscription status when subscription changes
CREATE OR REPLACE FUNCTION update_student_subscription_status()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' AND NEW.status = 'active' THEN
        UPDATE students 
        SET has_active_subscription = TRUE 
        WHERE id = NEW.student_id;
    ELSIF TG_OP = 'UPDATE' AND OLD.status = 'active' AND NEW.status != 'active' THEN
        UPDATE students 
        SET has_active_subscription = FALSE 
        WHERE id = NEW.student_id
        AND NOT EXISTS (
            SELECT 1 FROM subscriptions 
            WHERE student_id = NEW.student_id 
            AND status = 'active' 
            AND id != NEW.id
        );
    ELSIF TG_OP = 'DELETE' AND OLD.status = 'active' THEN
        UPDATE students 
        SET has_active_subscription = FALSE 
        WHERE id = OLD.student_id
        AND NOT EXISTS (
            SELECT 1 FROM subscriptions 
            WHERE student_id = OLD.student_id 
            AND status = 'active' 
            AND id != OLD.id
        );
    END IF;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER subscription_status_change AFTER INSERT OR UPDATE OR DELETE ON subscriptions
    FOR EACH ROW EXECUTE FUNCTION update_student_subscription_status();

-- Views for common queries

-- Dashboard stats view
CREATE VIEW dashboard_stats AS
SELECT
    (SELECT COUNT(*) FROM schools WHERE stripe_account_status = 'active') as active_schools,
    (SELECT COUNT(*) FROM students) as total_students,
    (SELECT COUNT(*) FROM subscriptions WHERE status = 'active') as active_subscriptions,
    (SELECT COALESCE(SUM(net_amount), 0) FROM payments WHERE status = 'succeeded') as total_revenue,
    (SELECT COALESCE(SUM(net_amount), 0) FROM payments WHERE status = 'succeeded' AND DATE(paid_at) >= CURRENT_DATE - INTERVAL '30 days') as revenue_last_30_days,
    (SELECT COUNT(*) FROM payments WHERE status = 'succeeded') as total_payments,
    (SELECT COUNT(*) FROM payments WHERE status = 'succeeded' AND DATE(paid_at) >= CURRENT_DATE - INTERVAL '7 days') as payments_last_7_days;

-- School payment stats view
CREATE VIEW school_payment_stats AS
SELECT
    s.id as school_id,
    s.name as school_name,
    s.ghl_location_id,
    COUNT(DISTINCT st.id) as total_students,
    COUNT(DISTINCT CASE WHEN sub.status = 'active' THEN sub.id END) as active_subscriptions,
    COUNT(p.id) as total_payments,
    COALESCE(SUM(CASE WHEN p.status = 'succeeded' THEN p.net_amount END), 0) as total_revenue,
    COALESCE(SUM(CASE WHEN p.status = 'succeeded' AND DATE(p.paid_at) >= CURRENT_DATE - INTERVAL '30 days' THEN p.net_amount END), 0) as revenue_last_30_days
FROM schools s
LEFT JOIN students st ON st.school_id = s.id
LEFT JOIN subscriptions sub ON sub.student_id = st.id
LEFT JOIN payments p ON p.student_id = st.id
GROUP BY s.id, s.name, s.ghl_location_id;

-- Seed data for testing

-- Insert default payment plans
INSERT INTO payment_plans (school_id, plan_name, plan_type, number_of_payments, interval_days, display_order)
SELECT 
    id,
    'Pay in Full',
    'pay_in_full',
    1,
    NULL,
    1
FROM schools;

INSERT INTO payment_plans (school_id, plan_name, plan_type, number_of_payments, interval_days, display_order)
SELECT 
    id,
    'Monthly Payments (10 months)',
    'monthly',
    10,
    30,
    2
FROM schools;

INSERT INTO payment_plans (school_id, plan_name, plan_type, number_of_payments, interval_days, display_order)
SELECT 
    id,
    '2-Pay Plan',
    'two_pay',
    2,
    90,
    3
FROM schools;

-- Grant permissions (adjust as needed)
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO your_app_user;
-- GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO your_app_user;

COMMENT ON TABLE schools IS 'Schools (GHL locations) with Stripe Connect accounts';
COMMENT ON TABLE students IS 'Students linked to GHL contacts and parents';
COMMENT ON TABLE payment_plans IS 'Configurable payment plans per school';
COMMENT ON TABLE checkout_sessions IS 'Secure, tamper-proof checkout links';
COMMENT ON TABLE payments IS 'All payment transactions';
COMMENT ON TABLE subscriptions IS 'Active payment plans (one per student)';
COMMENT ON TABLE webhook_events IS 'Stripe webhook events for idempotency';
COMMENT ON TABLE parent_portal_sessions IS 'Parent portal authentication sessions';
COMMENT ON TABLE activity_log IS 'Audit trail for all actions';
COMMENT ON TABLE ghl_sync_status IS 'GoHighLevel sync tracking';
