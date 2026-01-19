# Smart Payments System

Complete billing solution for schools with ACH/Card choice, automatic fee calculation, Stripe Connect integration, and GoHighLevel sync.

## What This System Does

- **Parent Checkout**: Parents choose ACH (free) or Card (surcharge applied)
- **Payment Plans**: Pay-in-full, Monthly autopay, 2-pay autopay, or custom plans
- **Agency Setup Fee**: $25 one-time fee on all tuition payments (goes to you)
- **School Payouts**: Direct deposit to each school's connected Stripe account
- **Parent Portal**: Parents manage subscriptions, view history, update payment methods
- **Admin Dashboard**: Track schools, payments, subscriptions across all locations
- **GoHighLevel Sync**: All payments tracked in GHL contact records
- **Universal Billing**: Works for tuition, events, pizza orders, anything

## Architecture

```
Parent → Checkout Page → Backend API → Stripe Connect → School Bank Account
                              ↓
                         PostgreSQL
                              ↓
                      GoHighLevel API
```

**Stack:**
- Backend: Node.js + Express + PostgreSQL
- Frontend: React + Vite + TailwindCSS
- Payments: Stripe Connect (Standard)
- CRM: GoHighLevel API
- Hosting: Railway (backend) + Vercel (frontend)

## Quick Start (Local Development)

### Prerequisites
```bash
# Install Node.js 18+ and PostgreSQL 14+
node --version  # Should be 18+
psql --version  # Should be 14+
```

### 1. Database Setup

```bash
# Create database
createdb smart_payments

# Run migrations (see backend/migrations/001_initial_schema.sql)
psql smart_payments < backend/migrations/001_initial_schema.sql
```

### 2. Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Create .env file
cp .env.example .env

# Edit .env with your keys:
# - STRIPE_SECRET_KEY (from Stripe Dashboard)
# - STRIPE_CONNECT_CLIENT_ID (from Stripe Connect settings)
# - STRIPE_WEBHOOK_SECRET (from Stripe webhook config)
# - GHL_API_KEY (from GoHighLevel)
# - DATABASE_URL (postgres connection string)
# - AGENCY_STRIPE_ACCOUNT_ID (your Stripe account ID for the $25 fee)
# - JWT_SECRET (generate with: openssl rand -base64 32)
# - FRONTEND_URL (http://localhost:5173 for dev)

# Start server
npm run dev
```

Backend runs on `http://localhost:3000`

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Create .env file
cp .env.example .env

# Edit .env:
# - VITE_API_URL=http://localhost:3000
# - VITE_STRIPE_PUBLISHABLE_KEY (from Stripe Dashboard)

# Start dev server
npm run dev
```

Frontend runs on `http://localhost:5173`

### 4. Stripe Webhook Setup (Local Testing)

```bash
# Install Stripe CLI
brew install stripe/stripe-cli/stripe

# Login to Stripe
stripe login

# Forward webhooks to local backend
stripe listen --forward-to localhost:3000/webhooks/stripe

# Copy the webhook signing secret to your .env file
```

## Testing the System

### Generate a Checkout Link

```bash
# Using curl
curl -X POST http://localhost:3000/api/admin/generate-checkout \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "school_id": "ghl_location_id",
    "contact_id": "ghl_contact_id",
    "student_name": "John Smith",
    "amount": 10000,
    "description": "2024-25 Tuition",
    "item_type": "tuition"
  }'

# Response includes secure checkout URL
```

### Test Checkout Flow

1. Open the checkout URL
2. Select payment plan (pay-in-full, monthly, 2-pay, custom)
3. Choose ACH or Card
4. See surcharge calculation (if card)
5. See $25 setup fee disclosure (if tuition)
6. Complete payment
7. Verify in admin dashboard

### Test Parent Portal

1. Generate portal link: `POST /api/parent/portal-link`
2. Open portal
3. View payment history
4. Manage subscriptions
5. Update payment methods

## Production Deployment

### 1. Database (Railway PostgreSQL)

```bash
# Create Railway project
railway init

# Add PostgreSQL
railway add postgresql

# Run migrations
railway run psql $DATABASE_URL < backend/migrations/001_initial_schema.sql
```

### 2. Backend (Railway)

```bash
# Deploy backend
cd backend
railway up

# Set environment variables in Railway dashboard
# Add all .env values as Railway variables

# Get your backend URL (e.g., https://smart-payments.railway.app)
```

### 3. Frontend (Vercel)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy frontend
cd frontend
vercel

# Set environment variables in Vercel dashboard:
# - VITE_API_URL (your Railway backend URL)
# - VITE_STRIPE_PUBLISHABLE_KEY
```

### 4. Stripe Webhooks (Production)

```bash
# In Stripe Dashboard → Developers → Webhooks
# Add endpoint: https://your-backend-url.railway.app/webhooks/stripe
# Select events:
# - payment_intent.succeeded
# - payment_intent.payment_failed
# - invoice.paid
# - invoice.payment_failed
# - customer.subscription.created
# - customer.subscription.updated
# - customer.subscription.deleted
# - account.updated (for Connect)

# Copy webhook signing secret to Railway environment variables
```

### 5. Domain Setup

```bash
# Backend: Point api.yourpayments.com to Railway
# Frontend: Point payments.yourpayments.com to Vercel

# Update FRONTEND_URL in Railway env vars
# Update VITE_API_URL in Vercel env vars
```

## GoHighLevel Integration

### Setup Steps

1. Get GHL API Key from Agency Settings
2. Add to backend .env: `GHL_API_KEY=your_key`
3. System automatically:
   - Syncs payments to contact records
   - Updates custom fields (payment_status, next_payment_date, etc.)
   - Creates opportunities for tuition plans
   - Adds tags (paid, payment_plan_active, etc.)

### Custom Fields Created

The system creates these custom fields in GHL:
- `payment_status` (paid, pending, failed)
- `payment_plan_type` (pay_in_full, monthly, 2_pay, custom)
- `total_paid` (running total)
- `next_payment_date` (for subscriptions)
- `payments_remaining` (for subscriptions)
- `last_payment_amount`
- `last_payment_date`

## Stripe Connect Onboarding

### School Onboarding Flow

```bash
# 1. School admin clicks "Connect Payouts"
# 2. System generates Stripe Connect link
POST /api/schools/:schoolId/connect-link

# 3. School completes Stripe onboarding
# 4. Stripe redirects back to success page
# 5. Webhook confirms account is active
# 6. School can now receive payments
```

### Testing Connect (Development)

Use Stripe test mode:
- Test account creation is instant
- Use test bank account: routing `110000000`, account `000123456789`
- Test card: `4242 4242 4242 4242`

## Security Features

### Checkout Link Security

- Links are signed with HMAC-SHA256
- Signature expires after 24 hours
- Amount/student cannot be tampered with
- One-time use tokens optional

### Payment Security

- PCI compliance through Stripe Elements
- No card data touches your servers
- Webhook signature verification
- HTTPS required in production

### Data Protection

- Encrypted database fields
- No PII in URLs
- Secure session management
- Rate limiting on all endpoints

## Key Features Detail

### 1. Payment Plans

**Pay-in-Full**: Single payment, immediate processing
**Monthly**: N payments, configurable frequency (30 days default)
**2-Pay**: 2 payments, configurable gap (3 months default)
**Custom**: School-defined plans (e.g., "10 monthly payments")

### 2. Surcharge Calculation

```javascript
// Configurable per school
// Default: 2.9% + $0.30 for cards
if (paymentMethod === 'card') {
  surcharge = (amount * 0.029) + 30; // cents
}
```

### 3. Agency Setup Fee

- $25 charged via Stripe Application Fee
- Automatically routed to agency account
- Disclosed clearly on checkout page
- Only for tuition payments
- One-time per student per plan

### 4. Subscription Management

- One subscription per student (enforced)
- Auto-cancels after N payments
- Handles payment failures gracefully
- Retry logic for failed ACH
- Email notifications

### 5. Duplicate Prevention

- Check for active subscriptions before creating new ones
- Lock at database level (unique constraint)
- User-friendly error messages
- Option to cancel existing and create new

### 6. Financial Aid / Discounts

```javascript
// Checkout link generation
{
  "amount": 10000, // $100.00
  "discount_amount": 2000, // $20.00 sibling discount
  "discount_reason": "Sibling discount",
  "final_amount": 8000 // What parent pays
}
```

### 7. Parent Portal Features

- View all payments (past and upcoming)
- Manage active subscriptions
- Update payment methods
- Download receipts
- Cancel subscriptions
- View payment history per student

## API Endpoints

### Checkout
- `POST /api/checkout/create` - Generate secure checkout
- `GET /api/checkout/:token` - Retrieve checkout details
- `POST /api/checkout/:token/process` - Process payment

### Schools
- `POST /api/schools/:id/connect` - Start Stripe Connect
- `GET /api/schools/:id/status` - Check connection status
- `PATCH /api/schools/:id/settings` - Update surcharge, plans

### Parent Portal
- `POST /api/parent/authenticate` - Login with magic link
- `GET /api/parent/payments` - List all payments
- `GET /api/parent/subscriptions` - List subscriptions
- `POST /api/parent/subscription/:id/cancel` - Cancel subscription
- `POST /api/parent/payment-method/update` - Update payment method

### Admin
- `GET /api/admin/dashboard` - Overview stats
- `GET /api/admin/schools` - List all schools
- `GET /api/admin/payments` - All payments
- `GET /api/admin/subscriptions` - All subscriptions
- `POST /api/admin/generate-checkout` - Create checkout link

### Webhooks
- `POST /webhooks/stripe` - Stripe events
- `POST /webhooks/ghl` - GoHighLevel events (future)

## Database Schema

See `backend/migrations/001_initial_schema.sql` for complete schema.

Key tables:
- `schools` - GHL locations with Stripe Connect accounts
- `students` - Student records linked to GHL contacts
- `payment_plans` - Available plans per school
- `payments` - All payment records
- `subscriptions` - Active payment plans
- `checkout_sessions` - Secure checkout tokens

## Monitoring & Logging

### Health Checks
```bash
curl http://localhost:3000/health
```

### Logs
```bash
# Backend logs (Railway)
railway logs

# View specific errors
railway logs --error
```

### Stripe Dashboard
- Monitor all payments in real-time
- View Connect account status
- Check webhook delivery
- Analyze payment failures

## Troubleshooting

### Payment Failed
1. Check Stripe Dashboard for error details
2. Verify webhook delivery
3. Check database for payment record
4. Review backend logs
5. Verify GHL sync status

### Subscription Not Creating
1. Check for existing subscription (duplicate prevention)
2. Verify Stripe Connect account is active
3. Check payment method is valid
4. Review webhook logs

### GHL Sync Issues
1. Verify API key is valid
2. Check contact exists in GHL
3. Review custom field mappings
4. Check rate limits

### Connect Account Issues
1. Verify account completed onboarding
2. Check account is not restricted
3. Verify webhook receives account.updated
4. Check payout schedule settings

## Support

### Test Cards
- Success: `4242 4242 4242 4242`
- Decline: `4000 0000 0000 0002`
- Requires 3DS: `4000 0025 0000 3155`

### Test ACH
- Routing: `110000000`
- Account: `000123456789`

### Webhook Testing
```bash
stripe trigger payment_intent.succeeded
stripe trigger customer.subscription.created
```

## License

Proprietary - Built for [Your Agency Name]

## Contact

Questions? Contact: [your-email@agency.com]
