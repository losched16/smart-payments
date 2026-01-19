# Smart Payments API Documentation

Base URL: `https://your-api-domain.com`

All requests must include `Content-Type: application/json` header.

## Authentication

Most endpoints require authentication. Include the token in the Authorization header:

```
Authorization: Bearer YOUR_TOKEN
```

## Response Format

### Success Response
```json
{
  "success": true,
  "data": { ... }
}
```

### Error Response
```json
{
  "error": "Error message",
  "message": "Detailed explanation"
}
```

## Endpoints

### Health Check

#### GET /health
Check API health status.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-12T10:30:00.000Z",
  "service": "smart-payments-api",
  "version": "1.0.0"
}
```

---

## Schools

### Create School

#### POST /api/schools
Create a new school in the system.

**Request Body:**
```json
{
  "ghl_location_id": "location_abc123",
  "name": "Springfield Elementary",
  "email": "admin@springfield.edu"
}
```

**Response:**
```json
{
  "success": true,
  "school": {
    "id": "uuid",
    "name": "Springfield Elementary",
    "ghl_location_id": "location_abc123"
  }
}
```

### Start Connect Onboarding

#### POST /api/schools/:id/connect
Generate Stripe Connect onboarding link for a school.

**Request Body:**
```json
{
  "email": "admin@springfield.edu"
}
```

**Response:**
```json
{
  "success": true,
  "onboarding_url": "https://connect.stripe.com/setup/...",
  "stripe_account_id": "acct_xyz123"
}
```

### Get School Status

#### GET /api/schools/:id/status
Get school and Stripe Connect account status.

**Response:**
```json
{
  "success": true,
  "school": {
    "id": "uuid",
    "name": "Springfield Elementary",
    "ghl_location_id": "location_abc123",
    "stripe_account_id": "acct_xyz123",
    "stripe_account_status": "active",
    "connect_onboarding_complete": true
  },
  "connect_details": {
    "charges_enabled": true,
    "payouts_enabled": true,
    "details_submitted": true
  }
}
```

### Update School Settings

#### PATCH /api/schools/:id/settings
Update school payment settings.

**Request Body:**
```json
{
  "card_surcharge_percent": 0.029,
  "card_surcharge_fixed": 30,
  "allow_ach": true,
  "allow_card": true
}
```

### Get Payment Plans

#### GET /api/schools/:id/payment-plans
Get all payment plans for a school.

**Response:**
```json
{
  "success": true,
  "payment_plans": [
    {
      "id": "uuid",
      "plan_name": "Pay in Full",
      "plan_type": "pay_in_full",
      "number_of_payments": 1,
      "interval_days": null,
      "is_active": true,
      "display_order": 1
    }
  ]
}
```

### Create Payment Plan

#### POST /api/schools/:id/payment-plans
Create a custom payment plan.

**Request Body:**
```json
{
  "plan_name": "5-Pay Plan",
  "plan_type": "custom",
  "number_of_payments": 5,
  "interval_days": 30,
  "description": "Pay tuition in 5 monthly installments"
}
```

---

## Checkout

### Create Checkout Session

#### POST /api/checkout/create
Generate a secure checkout link.

**Request Body:**
```json
{
  "school_id": "uuid",
  "ghl_contact_id": "contact_123",
  "student_name": "John Smith",
  "amount": 50000,
  "description": "2024-25 Tuition",
  "item_type": "tuition",
  "discount_amount": 5000,
  "discount_reason": "Sibling discount"
}
```

**Response:**
```json
{
  "success": true,
  "checkout_url": "https://payments.yourschool.com/checkout/abc123token",
  "session_id": "uuid",
  "expires_at": "2024-01-13T10:00:00.000Z"
}
```

### Get Checkout Session

#### GET /api/checkout/:token
Retrieve checkout session details.

**Response:**
```json
{
  "success": true,
  "session": {
    "id": "uuid",
    "student_name": "John Smith",
    "amount": 50000,
    "discount_amount": 5000,
    "final_amount": 45000,
    "description": "2024-25 Tuition",
    "item_type": "tuition",
    "school_name": "Springfield Elementary",
    "has_active_subscription": false
  },
  "payment_options": {
    "allow_ach": true,
    "allow_card": true,
    "card_surcharge_percent": 0.029,
    "card_surcharge_fixed": 30
  },
  "payment_plans": [...],
  "agency_fee": {
    "applies": true,
    "amount": 2500
  }
}
```

### Process Payment

#### POST /api/checkout/:token/process
Process a payment or create subscription.

**Request Body:**
```json
{
  "payment_plan_id": "uuid",
  "payment_method_type": "card",
  "payment_method_id": "pm_123",
  "payment_method_last4": "4242",
  "customer_email": "parent@example.com",
  "customer_phone": "555-123-4567",
  "save_payment_method": true
}
```

**Response (One-time Payment):**
```json
{
  "success": true,
  "type": "payment",
  "payment": {
    "id": "uuid",
    "stripe_payment_intent_id": "pi_123",
    "amount": 45000,
    "surcharge_amount": 1335,
    "net_amount": 46335,
    "status": "succeeded",
    "client_secret": "pi_123_secret"
  },
  "agency_fee_charged": true
}
```

**Response (Subscription):**
```json
{
  "success": true,
  "type": "subscription",
  "subscription": {
    "id": "uuid",
    "stripe_subscription_id": "sub_123",
    "total_amount": 45000,
    "payment_amount": 4500,
    "number_of_payments": 10,
    "next_payment_date": "2024-02-12"
  },
  "agency_fee_charged": true
}
```

---

## Parent Portal

### Generate Portal Link

#### POST /api/parent/portal-link
Generate magic link for parent portal access.

**Request Body:**
```json
{
  "school_id": "uuid",
  "ghl_contact_id": "contact_123",
  "email": "parent@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "portal_url": "https://payments.yourschool.com/parent/portal/token123",
  "expires_at": "2024-01-13T10:00:00.000Z"
}
```

### Validate Portal Token

#### GET /api/parent/portal/:token
Validate portal access token.

**Response:**
```json
{
  "success": true,
  "session": {
    "school_id": "uuid",
    "school_name": "Springfield Elementary",
    "ghl_contact_id": "contact_123",
    "expires_at": "2024-01-13T10:00:00.000Z"
  }
}
```

### Get Payments

#### GET /api/parent/payments
Get all payments for a parent. Requires Authorization header.

**Response:**
```json
{
  "success": true,
  "payments": [
    {
      "id": "uuid",
      "student_name": "John Smith",
      "amount": 45000,
      "surcharge_amount": 1335,
      "net_amount": 46335,
      "payment_method_type": "card",
      "payment_method_last4": "4242",
      "status": "succeeded",
      "description": "2024-25 Tuition",
      "paid_at": "2024-01-12T10:00:00.000Z",
      "is_subscription_payment": true,
      "plan_type": "monthly",
      "payment_number": "1/10"
    }
  ]
}
```

### Get Subscriptions

#### GET /api/parent/subscriptions
Get all subscriptions for a parent. Requires Authorization header.

**Response:**
```json
{
  "success": true,
  "subscriptions": [
    {
      "id": "uuid",
      "student_name": "John Smith",
      "plan_name": "Monthly Payments (10 months)",
      "plan_type": "monthly",
      "total_amount": 45000,
      "payment_amount": 4500,
      "number_of_payments": 10,
      "payments_completed": 1,
      "next_payment_date": "2024-02-12",
      "payment_method_type": "card",
      "payment_method_last4": "4242",
      "status": "active",
      "progress_percent": 10
    }
  ]
}
```

### Cancel Subscription

#### POST /api/parent/subscription/:id/cancel
Cancel a payment plan. Requires Authorization header.

**Request Body:**
```json
{
  "reason": "Financial hardship"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Subscription cancelled successfully"
}
```

### Update Payment Method

#### POST /api/parent/payment-method/update
Update payment method for subscription. Requires Authorization header.

**Request Body:**
```json
{
  "subscription_id": "uuid",
  "payment_method_id": "pm_new123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Payment method updated successfully"
}
```

---

## Admin

All admin endpoints require admin authentication.

### Get Dashboard

#### GET /api/admin/dashboard
Get dashboard statistics.

**Response:**
```json
{
  "success": true,
  "stats": {
    "active_schools": 15,
    "total_students": 450,
    "active_subscriptions": 230,
    "total_revenue": 12500000,
    "revenue_last_30_days": 850000,
    "total_payments": 1250,
    "payments_last_7_days": 45
  },
  "recent_payments": [...],
  "school_stats": [...]
}
```

### List Schools

#### GET /api/admin/schools
Get all schools.

**Response:**
```json
{
  "success": true,
  "schools": [
    {
      "id": "uuid",
      "name": "Springfield Elementary",
      "ghl_location_id": "location_123",
      "stripe_account_status": "active",
      "student_count": 120,
      "active_subscription_count": 85
    }
  ]
}
```

### List Payments

#### GET /api/admin/payments?school_id=uuid&status=succeeded&limit=50&offset=0
Get all payments with filters.

**Query Parameters:**
- `school_id` (optional): Filter by school
- `status` (optional): Filter by status
- `item_type` (optional): Filter by type
- `date_from` (optional): Start date
- `date_to` (optional): End date
- `limit` (default: 50): Results per page
- `offset` (default: 0): Pagination offset

**Response:**
```json
{
  "success": true,
  "payments": [...],
  "total": 250,
  "limit": 50,
  "offset": 0
}
```

### List Subscriptions

#### GET /api/admin/subscriptions?school_id=uuid&status=active&limit=50&offset=0
Get all subscriptions with filters.

**Response:**
```json
{
  "success": true,
  "subscriptions": [...],
  "limit": 50,
  "offset": 0
}
```

### Generate Checkout

#### POST /api/admin/generate-checkout
Generate checkout link (same as /api/checkout/create).

### Get GHL Sync Status

#### GET /api/admin/ghl-sync-status
Get failed GHL syncs.

**Response:**
```json
{
  "success": true,
  "sync_issues": [
    {
      "id": "uuid",
      "entity_type": "payment",
      "entity_id": "uuid",
      "sync_status": "failed",
      "error_message": "Contact not found",
      "sync_attempts": 3,
      "created_at": "2024-01-12T10:00:00.000Z"
    }
  ]
}
```

### Retry GHL Sync

#### POST /api/admin/retry-ghl-sync/:entityType/:entityId
Retry failed GHL sync.

**Response:**
```json
{
  "success": true,
  "message": "Sync completed successfully"
}
```

---

## Webhooks

### Stripe Webhook

#### POST /webhooks/stripe
Receive Stripe webhook events.

**Headers:**
- `stripe-signature`: Webhook signature

Events handled:
- `payment_intent.succeeded`
- `payment_intent.payment_failed`
- `invoice.paid`
- `invoice.payment_failed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `account.updated`

---

## Error Codes

| Code | Description |
|------|-------------|
| 400 | Bad Request - Invalid input |
| 401 | Unauthorized - Missing or invalid auth |
| 403 | Forbidden - Access denied |
| 404 | Not Found - Resource doesn't exist |
| 409 | Conflict - Resource already exists |
| 410 | Gone - Resource expired |
| 500 | Internal Server Error |
| 503 | Service Unavailable |

---

## Rate Limiting

- Default: 100 requests per 15 minutes
- Webhook endpoints: No limit
- Applies per IP address

**Rate Limit Headers:**
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1705063200
```

---

## Testing

### Test Mode

Use Stripe test mode keys for development:
- `sk_test_...`
- `pk_test_...`

### Test Cards

| Card Number | Description |
|-------------|-------------|
| 4242 4242 4242 4242 | Success |
| 4000 0000 0000 0002 | Decline |
| 4000 0025 0000 3155 | Requires 3DS |

### Test ACH

- Routing: `110000000`
- Account: `000123456789`

---

## Best Practices

1. **Always validate tokens** before processing
2. **Use idempotency keys** for payment operations
3. **Store webhook events** for debugging
4. **Retry failed GHL syncs** automatically
5. **Monitor rate limits** and implement backoff
6. **Log all errors** with context
7. **Validate amounts** are positive integers
8. **Check school status** before creating checkouts
9. **Verify subscriptions** before creating duplicates
10. **Handle webhook failures** gracefully

---

## Support

For API support, contact: support@yourpayments.com
