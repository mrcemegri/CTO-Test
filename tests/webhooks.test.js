const request = require('supertest');
const app = require('../src/server');
const { prisma } = require('../tests/setup');

// Mock Stripe completely for webhook tests
jest.mock('../src/services/stripe', () => ({
  getStripe: jest.fn(() => ({
    webhooks: {
      constructEvent: jest.fn()
    }
  })),
  handleWebhookEvent: jest.fn()
}));

describe('Webhook API', () => {
  describe('POST /webhooks/stripe', () => {
    it('should process checkout.session.completed webhook successfully', async () => {
      const mockEvent = {
        id: 'evt_test123',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test123',
            subscription: 'sub_test123',
            customer: 'cus_test123',
            metadata: {
              tenantId: 'tenant123',
              planTier: 'STARTER'
            }
          }
        }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockReturnValue(mockEvent);

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(200);

      expect(response.body).toHaveProperty('received', true);
      expect(response.body).toHaveProperty('eventId', 'evt_test123');
      expect(response.body).toHaveProperty('eventType', 'checkout.session.completed');

      // Verify webhook was handled
      const { handleWebhookEvent } = require('../src/services/stripe');
      expect(handleWebhookEvent).toHaveBeenCalledWith(mockEvent);
    });

    it('should process customer.subscription.created webhook', async () => {
      const mockEvent = {
        id: 'evt_sub_created',
        type: 'customer.subscription.created',
        data: {
          object: {
            id: 'sub_test123',
            status: 'active',
            items: {
              data: [{
                price: {
                  id: 'price_starter'
                }
              }]
            },
            metadata: {
              tenantId: 'tenant123',
              planTier: 'STARTER'
            },
            current_period_start: Math.floor(Date.now() / 1000),
            current_period_end: Math.floor(Date.now() / 1000) + 2592000,
            cancel_at_period_end: false
          }
        }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockReturnValue(mockEvent);

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(200);

      expect(response.body.eventType).toBe('customer.subscription.created');
    });

    it('should process customer.subscription.updated webhook', async () => {
      const mockEvent = {
        id: 'evt_sub_updated',
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: 'sub_test123',
            status: 'past_due',
            items: {
              data: [{
                price: {
                  id: 'price_growth'
                }
              }]
            },
            metadata: {
              tenantId: 'tenant123',
              planTier: 'GROWTH'
            },
            current_period_start: Math.floor(Date.now() / 1000),
            current_period_end: Math.floor(Date.now() / 1000) + 2592000,
            cancel_at_period_end: true
          }
        }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockReturnValue(mockEvent);

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(200);

      expect(response.body.eventType).toBe('customer.subscription.updated');
    });

    it('should process customer.subscription.deleted webhook', async () => {
      const mockEvent = {
        id: 'evt_sub_deleted',
        type: 'customer.subscription.deleted',
        data: {
          object: {
            id: 'sub_test123',
            status: 'canceled',
            metadata: {
              tenantId: 'tenant123',
              planTier: 'STARTER'
            }
          }
        }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockReturnValue(mockEvent);

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(200);

      expect(response.body.eventType).toBe('customer.subscription.deleted');
    });

    it('should process invoice.payment_succeeded webhook', async () => {
      const mockEvent = {
        id: 'evt_invoice_paid',
        type: 'invoice.payment_succeeded',
        data: {
          object: {
            id: 'in_test123',
            customer: 'cus_test123',
            amount_paid: 2000,
            currency: 'usd',
            status: 'paid',
            due_date: null,
            paid_at: Math.floor(Date.now() / 1000)
          }
        }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockReturnValue(mockEvent);

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(200);

      expect(response.body.eventType).toBe('invoice.payment_succeeded');
    });

    it('should process invoice.payment_failed webhook', async () => {
      const mockEvent = {
        id: 'evt_invoice_failed',
        type: 'invoice.payment_failed',
        data: {
          object: {
            id: 'in_test123',
            customer: 'cus_test123',
            amount_due: 2000,
            currency: 'usd',
            status: 'open',
            due_date: Math.floor(Date.now() / 1000) + 86400, // 24 hours from now
            paid_at: null
          }
        }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockReturnValue(mockEvent);

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(200);

      expect(response.body.eventType).toBe('invoice.payment_failed');
    });

    it('should handle unhandled webhook event types gracefully', async () => {
      const mockEvent = {
        id: 'evt_unhandled',
        type: 'customer.created',
        data: {
          object: {
            id: 'cus_test123',
            email: 'test@example.com'
          }
        }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockReturnValue(mockEvent);

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(200);

      expect(response.body.eventType).toBe('customer.created');
    });

    it('should return error for invalid webhook signature', async () => {
      const mockEvent = {
        id: 'evt_test123',
        type: 'checkout.session.completed',
        data: { object: {} }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockImplementation(() => {
        throw new Error('Invalid signature');
      });

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 'invalid-signature')
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Webhook signature verification failed');
      expect(response.body).toHaveProperty('message', 'Invalid signature');
    });

    it('should return error when webhook processing fails', async () => {
      const mockEvent = {
        id: 'evt_test123',
        type: 'checkout.session.completed',
        data: { object: {} }
      };

      const stripe = require('../src/services/stripe').getStripe();
      stripe.webhooks.constructEvent.mockReturnValue(mockEvent);

      const { handleWebhookEvent } = require('../src/services/stripe');
      handleWebhookEvent.mockRejectedValue(new Error('Processing failed'));

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(mockEvent))
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(500);

      expect(response.body).toHaveProperty('error', 'Webhook processing failed');
      expect(response.body).toHaveProperty('message', 'An error occurred while processing the webhook event');
    });

    it('should return error when STRIPE_WEBHOOK_SECRET is not configured', async () => {
      // Temporarily remove webhook secret
      const originalSecret = process.env.STRIPE_WEBHOOK_SECRET;
      delete process.env.STRIPE_WEBHOOK_SECRET;

      const response = await request(app)
        .post('/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send('{}')
        .set('stripe-signature', 't=1234567890,v1=test_signature')
        .expect(500);

      expect(response.body).toHaveProperty('error', 'Webhook configuration error');

      // Restore webhook secret
      process.env.STRIPE_WEBHOOK_SECRET = originalSecret;
    });
  });

  describe('GET /webhooks/health', () => {
    it('should return health status', async () => {
      const response = await request(app)
        .get('/webhooks/health')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'healthy');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('service', 'webhooks');
    });
  });
});