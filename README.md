# Multi-Tier Billing System with Stripe Integration

A comprehensive multi-tenant billing system with Stripe subscription management and token-based usage metering.

## Features

### 🏢 Multi-Tenant SaaS Architecture
- Isolated tenant data and billing
- Role-based access control (USER, ADMIN, OWNER)
- JWT authentication

### 💳 Stripe Integration
- **Subscription Plans**:
  - **Starter**: 1,000 tokens/month ($9.99)
  - **Growth**: 5,000 tokens/month ($49.99) 
  - **Scale**: 20,000 tokens/month ($199.99)
- Checkout sessions for new subscriptions
- Customer portal for subscription management
- Webhook handling for subscription lifecycle events
- Invoice and payment tracking

### 🎯 Token-Based Usage Metering
- **Usage Types**:
  - API Call: 1 token
  - Minute Usage: 10 tokens  
  - Storage: 5 tokens per MB
  - Other: 1 token
- Real-time usage tracking and deduction
- Pre-usage allowance checking
- Transaction history and analytics
- Automatic token reset on billing cycles

### 📊 Dashboard & Analytics
- Current token balance and allocation
- Usage history and statistics
- Billing history and invoices
- Real-time usage monitoring

## Quick Start

### Prerequisites
- Node.js 16+
- PostgreSQL 12+
- Stripe account (test mode)

### Installation

1. **Clone and install dependencies**:
```bash
npm install
```

2. **Setup environment variables**:
```bash
cp .env.example .env
# Edit .env with your actual values
```

3. **Setup database**:
```bash
npx prisma migrate dev
npm run db:seed  # Optional: Seed with test data
```

4. **Start the server**:
```bash
npm run dev
```

The server will start on `http://localhost:3001`

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new tenant
- `POST /api/auth/login` - User login
- `GET /api/auth/profile` - Get current user profile
- `POST /api/auth/refresh` - Refresh JWT token

### Billing & Subscriptions
- `GET /api/billing/plans` - Get available plans
- `POST /api/billing/checkout` - Create Stripe checkout session
- `POST /api/billing/portal` - Create customer portal session
- `GET /api/billing/subscription` - Get current subscription
- `GET /api/billing/invoices` - Get billing history
- `GET /api/billing/summary` - Get billing summary

### Usage Tracking
- `POST /api/usage/record` - Record usage and deduct tokens
- `POST /api/usage/check` - Check if usage is allowed
- `GET /api/usage/balance` - Get current token balance
- `GET /api/usage/history` - Get usage history
- `GET /api/usage/transactions` - Get token transactions
- `POST /api/usage/simulate` - Simulate usage (demo)
- `GET /api/usage/stats` - Get usage statistics

### Webhooks
- `POST /webhooks/stripe` - Stripe webhook endpoint
- `GET /webhooks/health` - Webhook health check

## Testing

Run the test suite:
```bash
npm test
```

Run tests in watch mode:
```bash
npm run test:watch
```

## Example Usage

### Record API Usage
```javascript
// Check if usage is allowed
const allowance = await fetch('/api/usage/check', {
  method: 'POST',
  headers: { 'Authorization': 'Bearer token', 'Content-Type': 'application/json' },
  body: JSON.stringify({ type: 'API_CALL', amount: 1 })
});

// Record usage
const usage = await fetch('/api/usage/record', {
  method: 'POST',
  headers: { 'Authorization': 'Bearer token', 'Content-Type': 'application/json' },
  body: JSON.stringify({ 
    type: 'API_CALL', 
    amount: 1,
    metadata: { endpoint: '/api/test', method: 'GET' }
  })
});
```

### Create Subscription
```javascript
const checkout = await fetch('/api/billing/checkout', {
  method: 'POST',
  headers: { 'Authorization': 'Bearer token', 'Content-Type': 'application/json' },
  body: JSON.stringify({
    planTier: 'GROWTH',
    successUrl: 'https://yourapp.com/billing/success',
    cancelUrl: 'https://yourapp.com/billing/cancel'
  })
});

// Redirect to checkoutUrl
const { checkoutUrl } = await checkout.json();
window.location.href = checkoutUrl;
```

## Database Schema

The system uses the following main entities:

- **Tenant**: Company/organization using the service
- **User**: Individual users within tenants  
- **Subscription**: Stripe subscription and plan details
- **TokenBalance**: Current token allocation and usage
- **TokenTransaction**: History of token allocations/usage
- **UsageRecord**: Individual usage events
- **Invoice**: Billing history and payment tracking
- **WebhookEvent**: Audit trail of Stripe webhook events

## Webhook Events Handled

- `checkout.session.completed` - New subscription created
- `customer.subscription.created` - Subscription started
- `customer.subscription.updated` - Subscription modified  
- `customer.subscription.deleted` - Subscription canceled
- `invoice.payment_succeeded` - Payment successful
- `invoice.payment_failed` - Payment failed

## Configuration

### Environment Variables

```bash
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/billing_system"

# Stripe
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# JWT
JWT_SECRET="your-secret-key"

# Token Allocation
TOKEN_ALLOCATION_STARTER=1000
TOKEN_ALLOCATION_GROWTH=5000  
TOKEN_ALLOCATION_SCALE=20000
```

## Production Considerations

1. **Database**: Use connection pooling and read replicas
2. **Caching**: Add Redis for token balance caching
3. **Rate Limiting**: Implement API rate limiting
4. **Monitoring**: Add application monitoring and alerting
5. **Security**: Enable HTTPS, CSRF protection, input sanitization
6. **Logging**: Centralized logging with ELK stack
7. **Backup**: Automated database backups
8. **Scaling**: Horizontal scaling with load balancer

## License

MIT License - see LICENSE file for details.