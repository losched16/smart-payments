# Smart Payments - Demo Mode Setup

Run the complete system **without Stripe or GoHighLevel** to see the full UI and flow.

## Quick Start (5 Minutes)

### 1. Install Dependencies

```bash
# Backend
cd backend
npm install

# Frontend (new terminal)
cd frontend
npm install
```

### 2. Setup Database

```bash
# Create database
createdb smart_payments

# Run migrations
psql smart_payments < backend/migrations/001_initial_schema.sql

# Seed demo data
cd backend
node src/scripts/seed-demo.js
```

You should see:
```
✨ Demo data seeded successfully!

📋 Demo URLs:
   Tuition Checkout: http://localhost:5173/checkout/demo_token_tuition
   Event Checkout:   http://localhost:5173/checkout/demo_token_event
```

### 3. Configure Environment

**Backend:**
```bash
cd backend
cp .env.demo .env
```

Edit `.env` and update `DATABASE_URL` with your username:
```
DATABASE_URL=postgresql://YOUR_USERNAME@localhost:5432/smart_payments
```

**Frontend:**
```bash
cd frontend
cp .env.demo .env
```

No changes needed for frontend!

### 4. Start Servers

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
```

Wait for: `Smart Payments API running on port 3000`

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

Wait for: `Local: http://localhost:5173`

### 5. Test Demo Checkout

Open in your browser:
- **Tuition:** http://localhost:5173/checkout/demo_token_tuition
- **Event:** http://localhost:5173/checkout/demo_token_event

## What You Can Test

### ✅ Full UI Experience
- See the complete checkout page design
- Toggle between ACH and Card
- View real-time surcharge calculation
- Select different payment plans
- See agency fee disclosure
- Mobile responsive design

### ✅ Payment Flow
- Enter any email/phone
- Select payment plan
- Choose payment method
- "Pay" button processes instantly
- Success page with receipt
- All data saved to database

### ✅ Payment Plans
- Pay in Full (1 payment)
- Monthly Plan (10 payments)
- 2-Pay Plan (2 payments)
- Quarterly Plan (4 payments)

### ✅ Features Working
- Surcharge calculation for cards
- Discount application
- $25 agency setup fee (shown, not charged)
- One subscription per student check
- Payment history tracking

### ✅ Parent Portal
Generate a portal link:
```bash
curl -X POST http://localhost:3000/api/parent/portal-link \
  -H "Content-Type: application/json" \
  -d '{
    "school_id": "YOUR_SCHOOL_ID",
    "ghl_contact_id": "contact_001",
    "email": "parent@demo.com"
  }'
```

Use the returned URL to access the portal.

## Demo Data Included

### School
- **Name:** Springfield Elementary School
- **Status:** Active (simulated)
- **Payment Options:** ACH and Card enabled

### Students
- Emma Johnson
- Liam Smith
- Olivia Brown

### Payment Plans
- Pay in Full
- Monthly (10 payments)
- 2-Pay Plan
- Quarterly (4 payments)

### Checkout Links
- **Tuition:** Token `demo_token_tuition`
  - Amount: $500.00
  - Discount: $50.00 (Sibling discount)
  - Final: $450.00

- **Event:** Token `demo_token_event`
  - Amount: $25.00
  - No discount
  - Final: $25.00

### Payment History
- 2 past tuition payments (ACH)
- 1 event ticket payment (Card with surcharge)

## What's Simulated in Demo Mode

### Backend
- ✅ All API endpoints work
- ✅ Database operations are real
- ✅ Payment records created
- ✅ Subscriptions tracked
- ❌ No actual Stripe charges
- ❌ No actual GoHighLevel syncing

### Frontend
- ✅ All pages render
- ✅ Forms validate
- ✅ Calculations work
- ✅ Navigation works
- ❌ Stripe Elements not loaded
- ✅ Simple card input fields instead

## Testing Different Scenarios

### Test Tuition Payment
1. Open: http://localhost:5173/checkout/demo_token_tuition
2. Select "Monthly Plan (10 payments)"
3. Choose "Card"
4. See surcharge: ~$13.35
5. Enter email/phone
6. Enter any card number (e.g., 4242424242424242)
7. Accept terms
8. Click Pay
9. See success page!

### Test One-Time Payment
1. Open: http://localhost:5173/checkout/demo_token_event
2. Select "Pay in Full"
3. Choose "ACH"
4. See: No surcharge
5. Complete payment
6. Success!

### Test Parent Portal
1. Get school ID from database:
   ```bash
   psql smart_payments -c "SELECT id FROM schools LIMIT 1;"
   ```

2. Generate portal link:
   ```bash
   curl -X POST http://localhost:3000/api/parent/portal-link \
     -H "Content-Type: application/json" \
     -d '{
       "school_id": "SCHOOL_ID_HERE",
       "ghl_contact_id": "contact_001",
       "email": "parent@demo.com"
     }'
   ```

3. Open the portal URL
4. View payment history
5. See active subscriptions

## View Data in Database

```bash
# View all payments
psql smart_payments -c "SELECT student_name, amount, status, created_at FROM payments ORDER BY created_at DESC;"

# View subscriptions
psql smart_payments -c "SELECT student_name, plan_type, status, payments_completed, number_of_payments FROM subscriptions s JOIN students st ON s.student_id = st.id;"

# View checkout sessions
psql smart_payments -c "SELECT token, student_name, amount, status FROM checkout_sessions;"
```

## Create Your Own Demo Checkout

```bash
curl -X POST http://localhost:3000/api/checkout/create \
  -H "Content-Type: application/json" \
  -d '{
    "school_id": "YOUR_SCHOOL_ID",
    "ghl_contact_id": "contact_002",
    "student_name": "Test Student",
    "amount": 75000,
    "description": "Custom Test Payment",
    "item_type": "other"
  }'
```

Use the returned `checkout_url`!

## Access from Phone

If on the same WiFi network:

1. Find your computer's IP:
   ```bash
   # Mac/Linux
   ifconfig | grep "inet "
   
   # Look for something like 192.168.1.XXX
   ```

2. Update frontend `.env`:
   ```
   VITE_API_URL=http://192.168.1.XXX:3000
   ```

3. Restart frontend server

4. Open on phone: `http://192.168.1.XXX:5173/checkout/demo_token_tuition`

## Differences from Production

| Feature | Demo Mode | Production |
|---------|-----------|------------|
| Stripe Integration | ❌ Simulated | ✅ Real charges |
| Card Processing | ❌ Fake | ✅ Real cards |
| ACH Processing | ❌ Fake | ✅ Real banks |
| GoHighLevel Sync | ❌ Disabled | ✅ Real sync |
| Database | ✅ Real | ✅ Real |
| UI/UX | ✅ Identical | ✅ Same |
| Payment Plans | ✅ Real | ✅ Real |
| Parent Portal | ✅ Works | ✅ Same |
| Admin Dashboard | ✅ Works | ✅ Same |

## Switching to Production

When ready for real payments:

1. **Get Stripe Keys**
   - Sign up at stripe.com
   - Get live keys from dashboard

2. **Update Backend `.env`**
   ```
   DEMO_MODE=false
   STRIPE_SECRET_KEY=sk_live_...
   STRIPE_PUBLISHABLE_KEY=pk_live_...
   STRIPE_CONNECT_CLIENT_ID=ca_...
   ```

3. **Update Frontend `.env`**
   ```
   VITE_DEMO_MODE=false
   VITE_STRIPE_PUBLISHABLE_KEY=pk_live_...
   ```

4. **Restart servers**

5. **Setup webhooks** (see DEPLOYMENT.md)

## Troubleshooting

### Database connection failed
```bash
# Check PostgreSQL is running
pg_ctl status

# Start if not running
pg_ctl start
```

### Port already in use
```bash
# Kill process on port 3000
lsof -ti:3000 | xargs kill

# Kill process on port 5173
lsof -ti:5173 | xargs kill
```

### Seed script fails
```bash
# Drop and recreate database
dropdb smart_payments
createdb smart_payments
psql smart_payments < backend/migrations/001_initial_schema.sql
node src/scripts/seed-demo.js
```

### Can't access from phone
- Make sure both devices on same WiFi
- Check firewall isn't blocking ports 3000/5173
- Use IP address, not "localhost"

## Next Steps

1. ✅ Test all checkout flows
2. ✅ View parent portal
3. ✅ Check admin dashboard
4. ✅ Review database records
5. 📖 Read DEPLOYMENT.md when ready for production
6. 🎯 Get Stripe account
7. 🚀 Deploy to Railway + Vercel

## Demo Mode Features Summary

### What Works Exactly Like Production
- ✅ All UI/UX
- ✅ Form validation
- ✅ Amount calculations
- ✅ Surcharge math
- ✅ Database storage
- ✅ Payment tracking
- ✅ Subscription management
- ✅ Parent portal
- ✅ Admin dashboard

### What's Different
- ❌ No real money charged
- ❌ No real Stripe integration
- ❌ No real GHL sync
- ✅ Instant "payment" processing
- ✅ Can use any card number

Perfect for:
- 👀 Seeing the UI
- 🧪 Testing flows
- 🎨 Showing clients
- 📱 Mobile testing
- 🏫 Training staff
- 🔍 Understanding the system

## Questions?

Demo mode lets you explore everything without any external dependencies. When you're ready for real payments, follow DEPLOYMENT.md!
