# Smart Payments - Production Deployment Guide

This guide walks you through deploying the Smart Payments system to production.

## Prerequisites

Before deploying, ensure you have:

1. **Stripe Account** (live mode)
   - Stripe secret key
   - Stripe publishable key
   - Stripe Connect client ID
   - Webhook signing secret (will be created)

2. **GoHighLevel Account**
   - Agency API key
   - Access to all school locations

3. **Domain Names** (recommended)
   - `api.yourpayments.com` - Backend API
   - `payments.yourpayments.com` - Frontend

4. **Accounts**
   - Railway account (for database and backend)
   - Vercel account (for frontend)

## Step 1: Database Setup

### Create PostgreSQL Database on Railway

```bash
# Install Railway CLI
npm i -g @railway/cli

# Login to Railway
railway login

# Create new project
railway init

# Add PostgreSQL
railway add postgresql

# Get database URL
railway variables
# Copy DATABASE_URL value
```

### Run Database Migrations

```bash
# Connect to database and run migration
railway run psql $DATABASE_URL < backend/migrations/001_initial_schema.sql

# Verify tables created
railway run psql $DATABASE_URL -c "\dt"
```

## Step 2: Backend Deployment (Railway)

### Deploy Backend

```bash
cd backend

# Initialize Railway for backend
railway link

# Set environment variables
railway variables set NODE_ENV=production
railway variables set PORT=3000
railway variables set FRONTEND_URL=https://payments.yourpayments.com

# Stripe variables
railway variables set STRIPE_SECRET_KEY=sk_live_your_key
railway variables set STRIPE_PUBLISHABLE_KEY=pk_live_your_key
railway variables set STRIPE_CONNECT_CLIENT_ID=ca_your_client_id
railway variables set AGENCY_STRIPE_ACCOUNT_ID=acct_your_account_id

# GoHighLevel
railway variables set GHL_API_KEY=your_ghl_key
railway variables set GHL_API_URL=https://services.leadconnectorhq.com

# Security
railway variables set JWT_SECRET=$(openssl rand -base64 32)
railway variables set CHECKOUT_LINK_SECRET=$(openssl rand -base64 32)

# Features
railway variables set ENABLE_AGENCY_FEE=true
railway variables set AGENCY_FEE_AMOUNT=2500
railway variables set ENABLE_GHL_SYNC=true

# DATABASE_URL is automatically set by Railway

# Deploy
railway up

# Get your backend URL
railway domain
# Example: smart-payments-production.up.railway.app
```

### Configure Custom Domain (Optional)

```bash
# In Railway dashboard:
# 1. Go to your service
# 2. Settings → Domains
# 3. Add custom domain: api.yourpayments.com
# 4. Update DNS with provided CNAME record
```

## Step 3: Stripe Webhooks Setup

### Create Webhook Endpoint

1. Go to Stripe Dashboard → Developers → Webhooks
2. Click "Add endpoint"
3. Endpoint URL: `https://your-backend-url.railway.app/webhooks/stripe`
4. Select events to listen for:
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `account.updated`
5. Click "Add endpoint"
6. Copy the "Signing secret"

### Update Backend with Webhook Secret

```bash
railway variables set STRIPE_WEBHOOK_SECRET=whsec_your_secret
```

## Step 4: Frontend Deployment (Vercel)

### Deploy Frontend

```bash
cd frontend

# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# When prompted:
# - Set up and deploy: Y
# - Which scope: Your account
# - Link to existing project: N
# - Project name: smart-payments-frontend
# - Directory: ./
# - Override settings: N

# Set environment variables in Vercel dashboard or CLI
vercel env add VITE_API_URL production
# Enter: https://your-backend-url.railway.app

vercel env add VITE_STRIPE_PUBLISHABLE_KEY production
# Enter: pk_live_your_key

# Deploy to production
vercel --prod
```

### Configure Custom Domain (Optional)

```bash
# In Vercel dashboard:
# 1. Go to your project
# 2. Settings → Domains
# 3. Add domain: payments.yourpayments.com
# 4. Update DNS with provided records
```

## Step 5: Final Configuration

### Update Frontend URL in Backend

```bash
# Update with your actual frontend domain
railway variables set FRONTEND_URL=https://payments.yourpayments.com

# Or if using Vercel default
railway variables set FRONTEND_URL=https://smart-payments-frontend.vercel.app
```

### Test the System

1. **Health Check**
   ```bash
   curl https://your-backend-url.railway.app/health
   ```

2. **Create Test School**
   ```bash
   curl -X POST https://your-backend-url.railway.app/api/schools \
     -H "Content-Type: application/json" \
     -d '{
       "ghl_location_id": "test_location_123",
       "name": "Test School",
       "email": "admin@testschool.com"
     }'
   ```

3. **Start School Onboarding**
   ```bash
   curl -X POST https://your-backend-url.railway.app/api/schools/SCHOOL_ID/connect \
     -H "Content-Type: application/json" \
     -d '{"email": "admin@testschool.com"}'
   ```

4. **Complete Stripe Connect onboarding** using the returned URL

5. **Generate Test Checkout Link**
   ```bash
   curl -X POST https://your-backend-url.railway.app/api/checkout/create \
     -H "Content-Type: application/json" \
     -d '{
       "school_id": "SCHOOL_UUID",
       "ghl_contact_id": "contact_123",
       "student_name": "Test Student",
       "amount": 50000,
       "description": "2024-25 Tuition",
       "item_type": "tuition"
     }'
   ```

6. **Test Checkout Flow**
   - Open the checkout URL in browser
   - Select payment method
   - Use Stripe test cards:
     - Success: `4242 4242 4242 4242`
     - Decline: `4000 0000 0000 0002`
   - Complete payment
   - Verify success page
   - Check database for payment record
   - Verify GHL sync

## Step 6: Monitoring and Maintenance

### Setup Monitoring

#### Railway Logs
```bash
# View live logs
railway logs

# View errors only
railway logs --error
```

#### Stripe Monitoring
- Monitor webhooks: Stripe Dashboard → Developers → Webhooks
- View failed webhooks and retry
- Check Connect accounts: Dashboard → Connect → Accounts

#### Database Backups
```bash
# Railway automatically backs up PostgreSQL
# Configure retention in Railway dashboard → Database → Backups
```

### Regular Maintenance Tasks

1. **Weekly**
   - Review failed payments
   - Check GHL sync status
   - Monitor webhook delivery

2. **Monthly**
   - Review active subscriptions
   - Check for stuck/failed subscriptions
   - Verify agency fee collection

3. **Quarterly**
   - Database performance review
   - Security audit
   - Update dependencies

## Security Checklist

- [ ] All environment variables use production values
- [ ] Webhook signatures are verified
- [ ] HTTPS is enforced
- [ ] Rate limiting is enabled
- [ ] Database backups are configured
- [ ] Secrets are not in code/version control
- [ ] CORS is properly configured
- [ ] Error messages don't leak sensitive info
- [ ] Stripe is in live mode
- [ ] GoHighLevel API key has proper permissions

## Troubleshooting

### Backend Won't Start
```bash
# Check logs
railway logs

# Common issues:
# - Missing environment variable
# - Database connection failed
# - Port already in use
```

### Webhooks Not Receiving
1. Check webhook URL is correct
2. Verify signing secret matches
3. Check Railway logs for errors
4. Test with Stripe CLI:
   ```bash
   stripe trigger payment_intent.succeeded
   ```

### Payments Failing
1. Check Stripe Dashboard for error details
2. Verify Connect account is active
3. Check payment method is valid
4. Review backend logs

### GHL Sync Not Working
1. Verify API key is correct
2. Check contact exists in GHL
3. Review custom fields exist
4. Check rate limits

## Scaling Considerations

### When to Scale

Monitor these metrics:
- Database CPU > 80%
- API response time > 500ms
- Concurrent users > 100
- Daily payments > 1000

### How to Scale

#### Database
```bash
# Upgrade PostgreSQL plan in Railway dashboard
# Consider read replicas for high read load
```

#### Backend
```bash
# Railway auto-scales to handle load
# Monitor in Railway dashboard → Metrics
```

#### Frontend
```bash
# Vercel auto-scales
# No action needed
```

## Production Checklist

Before going live, verify:

- [ ] All services deployed successfully
- [ ] Custom domains configured (if applicable)
- [ ] Stripe webhooks receiving events
- [ ] Test payment completes end-to-end
- [ ] Email notifications work
- [ ] GHL sync is working
- [ ] Parent portal accessible
- [ ] Admin dashboard shows correct data
- [ ] All schools can connect accounts
- [ ] Mobile responsive
- [ ] Error handling works
- [ ] Success pages display correctly

## Support and Maintenance

### Backup Strategy
- Database: Railway automatic backups (daily)
- Code: Git repository
- Stripe: Stripe retains all data
- GHL: GHL retains all data

### Disaster Recovery
1. Database restore from Railway backup
2. Redeploy backend from Git
3. Redeploy frontend from Git
4. Verify webhooks reconnect
5. Test critical flows

### Getting Help
- Stripe: support@stripe.com
- Railway: help.railway.app
- Vercel: vercel.com/support
- GoHighLevel: help.gohighlevel.com

## Post-Deployment

### Onboard Schools
1. Create school in database
2. Send Connect onboarding link
3. Wait for completion
4. Verify account active
5. Create default payment plans
6. Train school admin
7. Generate first checkout links

### Monitor First Week
- Check all payments process correctly
- Verify webhooks deliver reliably
- Monitor GHL sync success rate
- Review error logs daily
- Be available for support

## Cost Estimates

**Monthly Costs (estimated):**
- Railway (Starter): $5 + usage (~$10-20 total)
- Vercel (Hobby): Free
- Stripe: 2.9% + $0.30 per transaction
- Total: ~$15-25 + transaction fees

**Note:** Costs scale with usage. Monitor Railway and adjust plan as needed.

## Success Metrics

Track these KPIs:
- Total payments processed
- Average checkout completion rate
- Failed payment rate
- GHL sync success rate
- Average response time
- Parent portal usage
- School satisfaction

## Conclusion

Your Smart Payments system is now live! Monitor closely for the first week and address any issues promptly. The system is designed to be reliable and self-healing, but proactive monitoring ensures the best experience for schools and parents.

For ongoing development, create a staging environment to test changes before deploying to production.
