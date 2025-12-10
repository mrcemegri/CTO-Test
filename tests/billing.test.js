const request = require('supertest');
const app = require('../src/server');
const { prisma } = require('../tests/setup');

// Mock Stripe
jest.mock('../src/services/stripe', () => ({
  initializeStripe: jest.fn(),
  getStripe: jest.fn(() => ({
    customers: {
      create: jest.fn().mockResolvedValue({ id: 'cus_test123' })
    },
    checkout: {
      sessions: {
        create: jest.fn().mockResolvedValue({
          id: 'cs_test123',
          url: 'https://checkout.stripe.com/session/cs_test123'
        })
      }
    },
    billingPortal: {
      sessions: {
        create: jest.fn().mockResolvedValue({
          url: 'https://billing.stripe.com/session/portal_test123'
        })
      }
    },
    subscriptions: {
      retrieve: jest.fn().mockResolvedValue({
        id: 'sub_test123',
        status: 'active',
        items: {
          data: [{
            price: {
              id: 'price_starter'
            }
          }]
        },
        metadata: { tenantId: 'tenant123', planTier: 'STARTER' },
        current_period_start: Math.floor(Date.now() / 1000),
        current_period_end: Math.floor(Date.now() / 1000) + 2592000,
        cancel_at_period_end: false
      })
    },
    webhooks: {
      constructEvent: jest.fn()
    }
  })),
  createCustomer: jest.fn(),
  createCheckoutSession: jest.fn(),
  createCustomerPortalSession: jest.fn(),
  handleWebhookEvent: jest.fn(),
  allocateTokensForPlan: jest.fn(),
  resetTokenBalance: jest.fn(),
  getPlans: jest.fn(() => [
    {
      tier: 'STARTER',
      name: 'Starter',
      tokenAllocation: 1000,
      features: ['1,000 tokens per month', 'Basic API access']
    },
    {
      tier: 'GROWTH',
      name: 'Growth',
      tokenAllocation: 5000,
      features: ['5,000 tokens per month', 'Advanced API access']
    },
    {
      tier: 'SCALE',
      name: 'Scale',
      tokenAllocation: 20000,
      features: ['20,000 tokens per month', 'Premium API access']
    }
  ]),
  PLAN_CONFIGS: {
    STARTER: {
      name: 'Starter',
      priceId: 'price_starter',
      tokenAllocation: 1000
    },
    GROWTH: {
      name: 'Growth',
      priceId: 'price_growth',
      tokenAllocation: 5000
    },
    SCALE: {
      name: 'Scale',
      priceId: 'price_scale',
      tokenAllocation: 20000
    }
  }
}));

// Mock token metering service
jest.mock('../src/services/tokenMetering', () => ({
  tokenMeteringService: {
    recordUsage: jest.fn(),
    canPerformUsage: jest.fn(),
    getTokenInfo: jest.fn(),
    calculateTokenCost: jest.fn(),
    getRecentUsage: jest.fn(),
    getTransactionHistory: jest.fn(),
    resetTokensForNewPeriod: jest.fn(),
    addTokens: jest.fn()
  }
}));

describe('Billing System API', () => {
  let authToken;
  let tenantId;
  let userId;

  beforeEach(async () => {
    // Create test tenant and user
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Test Tenant',
        email: 'test@example.com'
      }
    });

    const user = await prisma.user.create({
      data: {
        name: 'Test User',
        email: 'test@example.com',
        password: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/lewdBPj/f8R3O/.qW', // 'password123'
        role: 'OWNER',
        tenantId: tenant.id
      }
    });

    tenantId = tenant.id;
    userId = user.id;

    // Create token balance
    await prisma.tokenBalance.create({
      data: {
        tenantId: tenant.id,
        currentBalance: 5000,
        totalAllocated: 5000
      }
    });

    // Generate auth token (simplified)
    const jwt = require('jsonwebtoken');
    authToken = jwt.sign(
      { userId: user.id, tenantId: tenant.id },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '7d' }
    );
  });

  describe('GET /api/billing/plans', () => {
    it('should return available plans', async () => {
      const response = await request(app)
        .get('/api/billing/plans')
        .expect(200);

      expect(response.body.plans).toHaveLength(3);
      expect(response.body.plans[0]).toHaveProperty('tier', 'STARTER');
      expect(response.body.plans[0]).toHaveProperty('name', 'Starter');
      expect(response.body.plans[0]).toHaveProperty('tokenAllocation', 1000);
    });
  });

  describe('POST /api/billing/checkout', () => {
    it('should create checkout session successfully', async () => {
      const checkoutData = {
        planTier: 'STARTER',
        successUrl: 'https://example.com/success',
        cancelUrl: 'https://example.com/cancel'
      };

      const response = await request(app)
        .post('/api/billing/checkout')
        .set('Authorization', `Bearer ${authToken}`)
        .send(checkoutData)
        .expect(200);

      expect(response.body).toHaveProperty('checkoutUrl');
      expect(response.body).toHaveProperty('sessionId');
      expect(response.body.checkoutUrl).toContain('https://checkout.stripe.com/session/');
    });

    it('should return validation error for invalid plan tier', async () => {
      const invalidCheckoutData = {
        planTier: 'INVALID_PLAN',
        successUrl: 'https://example.com/success',
        cancelUrl: 'https://example.com/cancel'
      };

      const response = await request(app)
        .post('/api/billing/checkout')
        .set('Authorization', `Bearer ${authToken}`)
        .send(invalidCheckoutData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.message).toContain('Validation failed');
    });
  });

  describe('POST /api/billing/portal', () => {
    it('should create customer portal session', async () => {
      // First update tenant with Stripe customer ID
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { stripeCustomerId: 'cus_test123' }
      });

      const portalData = {
        returnUrl: 'https://example.com/return'
      };

      const response = await request(app)
        .post('/api/billing/portal')
        .set('Authorization', `Bearer ${authToken}`)
        .send(portalData)
        .expect(200);

      expect(response.body).toHaveProperty('portalUrl');
      expect(response.body.portalUrl).toContain('https://billing.stripe.com/session/');
    });

    it('should return error when no Stripe customer exists', async () => {
      const portalData = {
        returnUrl: 'https://example.com/return'
      };

      const response = await request(app)
        .post('/api/billing/portal')
        .set('Authorization', `Bearer ${authToken}`)
        .send(portalData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.message).toContain('No Stripe customer found');
    });
  });

  describe('GET /api/billing/subscription', () => {
    it('should return current subscription details', async () => {
      // Create a test subscription
      await prisma.subscription.create({
        data: {
          tenantId,
          stripeSubscriptionId: 'sub_test123',
          stripePriceId: 'price_starter',
          planTier: 'STARTER',
          status: 'ACTIVE',
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        }
      });

      const response = await request(app)
        .get('/api/billing/subscription')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.subscription).toHaveProperty('planTier', 'STARTER');
      expect(response.body.subscription).toHaveProperty('status', 'ACTIVE');
      expect(response.body).toHaveProperty('hasActivePlan', true);
    });

    it('should return null when no subscription exists', async () => {
      const response = await request(app)
        .get('/api/billing/subscription')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.subscription).toBeNull();
      expect(response.body).toHaveProperty('hasActivePlan', false);
    });
  });

  describe('GET /api/billing/invoices', () => {
    it('should return billing history', async () => {
      // Create test invoices
      await prisma.invoice.create({
        data: {
          tenantId,
          stripeInvoiceId: 'inv_test123',
          status: 'PAID',
          amount: 2000,
          currency: 'usd',
          paidAt: new Date()
        }
      });

      const response = await request(app)
        .get('/api/billing/invoices')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.invoices).toHaveLength(1);
      expect(response.body.invoices[0]).toHaveProperty('amount', 2000);
      expect(response.body.pagination).toHaveProperty('total', 1);
    });
  });

  describe('GET /api/billing/summary', () => {
    it('should return billing summary', async () => {
      // Create test subscription
      await prisma.subscription.create({
        data: {
          tenantId,
          stripeSubscriptionId: 'sub_test123',
          stripePriceId: 'price_starter',
          planTier: 'STARTER',
          status: 'ACTIVE',
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        }
      });

      // Create test invoice
      await prisma.invoice.create({
        data: {
          tenantId,
          stripeInvoiceId: 'inv_test123',
          status: 'PAID',
          amount: 2000,
          currency: 'usd',
          paidAt: new Date()
        }
      });

      const response = await request(app)
        .get('/api/billing/summary')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('currentPlan');
      expect(response.body).toHaveProperty('subscription');
      expect(response.body).toHaveProperty('tokenBalance');
      expect(response.body).toHaveProperty('recentInvoices');
      expect(response.body).toHaveProperty('usageThisPeriod');
    });
  });
});