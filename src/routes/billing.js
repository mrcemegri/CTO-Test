const express = require('express');
const Joi = require('joi');
const { authMiddleware, requireTenant } = require('../middleware/auth');
const { getPlans, createCheckoutSession, createCustomerPortalSession } = require('../services/stripe');
const { prisma } = require('../services/database');
const { logger } = require('../utils/logger');

const router = express.Router();

// Validation schemas
const checkoutSchema = Joi.object({
  planTier: Joi.string().valid('STARTER', 'GROWTH', 'SCALE').required(),
  successUrl: Joi.string().uri().required(),
  cancelUrl: Joi.string().uri().required()
});

const portalSchema = Joi.object({
  returnUrl: Joi.string().uri().required()
});

// Get available plans
router.get('/plans', (req, res) => {
  try {
    const plans = getPlans();
    res.json({ plans });
  } catch (error) {
    logger.error('Error fetching plans:', error);
    res.status(500).json({
      error: 'Failed to fetch plans',
      message: 'An error occurred while fetching available plans'
    });
  }
});

// Create Stripe checkout session
router.post('/checkout', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { error, value } = checkoutSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        message: error.details[0].message
      });
    }

    const { planTier, successUrl, cancelUrl } = value;
    const { tenantId } = req.user;

    // Check if tenant already has an active subscription
    const existingSubscription = await prisma.subscription.findUnique({
      where: { tenantId }
    });

    if (existingSubscription && existingSubscription.status === 'ACTIVE') {
      return res.status(400).json({
        error: 'Active subscription exists',
        message: 'You already have an active subscription. Please manage it through the customer portal.'
      });
    }

    const session = await createCheckoutSession(
      tenantId,
      planTier,
      successUrl,
      cancelUrl
    );

    res.json({
      checkoutUrl: session.url,
      sessionId: session.id
    });
  } catch (error) {
    logger.error('Error creating checkout session:', error);
    res.status(500).json({
      error: 'Checkout creation failed',
      message: 'An error occurred while creating the checkout session'
    });
  }
});

// Create customer portal session
router.post('/portal', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { error, value } = portalSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        message: error.details[0].message
      });
    }

    const { returnUrl } = value;
    const { tenantId } = req.user;

    // Find tenant with Stripe customer ID
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId }
    });

    if (!tenant || !tenant.stripeCustomerId) {
      return res.status(400).json({
        error: 'No Stripe customer',
        message: 'No Stripe customer found for this tenant'
      });
    }

    const session = await createCustomerPortalSession(
      tenant.stripeCustomerId,
      returnUrl
    );

    res.json({
      portalUrl: session.url
    });
  } catch (error) {
    logger.error('Error creating portal session:', error);
    res.status(500).json({
      error: 'Portal creation failed',
      message: 'An error occurred while creating the customer portal session'
    });
  }
});

// Get current subscription details
router.get('/subscription', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { tenantId } = req.user;

    const subscription = await prisma.subscription.findUnique({
      where: { tenantId },
      include: {
        tenant: {
          include: {
            tokenBalance: true
          }
        }
      }
    });

    if (!subscription) {
      return res.json({
        subscription: null,
        hasActivePlan: false
      });
    }

    const plans = getPlans();
    const currentPlan = plans.find(plan => plan.tier === subscription.planTier);

    res.json({
      subscription: {
        id: subscription.id,
        planTier: subscription.planTier,
        planName: currentPlan?.name,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        tokenAllocation: currentPlan?.tokenAllocation || 0,
        features: currentPlan?.features || []
      },
      hasActivePlan: subscription.status === 'ACTIVE'
    });
  } catch (error) {
    logger.error('Error fetching subscription:', error);
    res.status(500).json({
      error: 'Failed to fetch subscription',
      message: 'An error occurred while fetching subscription details'
    });
  }
});

// Get billing history
router.get('/invoices', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { tenantId } = req.user;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      }),
      prisma.invoice.count({
        where: { tenantId }
      })
    ]);

    res.json({
      invoices: invoices.map(invoice => ({
        id: invoice.id,
        amount: invoice.amount,
        currency: invoice.currency,
        status: invoice.status,
        dueDate: invoice.dueDate,
        paidAt: invoice.paidAt,
        createdAt: invoice.createdAt
      })),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error('Error fetching invoices:', error);
    res.status(500).json({
      error: 'Failed to fetch invoices',
      message: 'An error occurred while fetching billing history'
    });
  }
});

// Get billing summary
router.get('/summary', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { tenantId } = req.user;

    const [subscription, tokenBalance, recentInvoices, usageThisPeriod] = await Promise.all([
      prisma.subscription.findUnique({
        where: { tenantId }
      }),
      prisma.tokenBalance.findUnique({
        where: { tenantId }
      }),
      prisma.invoice.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 3
      }),
      getUsageThisPeriod(tenantId)
    ]);

    const plans = getPlans();
    const currentPlan = subscription ? plans.find(plan => plan.tier === subscription.planTier) : null;

    res.json({
      currentPlan: currentPlan ? {
        tier: currentPlan.tier,
        name: currentPlan.name,
        tokenAllocation: currentPlan.tokenAllocation,
        features: currentPlan.features
      } : null,
      subscription: subscription ? {
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd
      } : null,
      tokenBalance: tokenBalance ? {
        currentBalance: tokenBalance.currentBalance,
        totalAllocated: tokenBalance.totalAllocated,
        lastResetAt: tokenBalance.lastResetAt
      } : { currentBalance: 0, totalAllocated: 0 },
      recentInvoices: recentInvoices.map(invoice => ({
        id: invoice.id,
        amount: invoice.amount,
        currency: invoice.currency,
        status: invoice.status,
        createdAt: invoice.createdAt
      })),
      usageThisPeriod: usageThisPeriod
    });
  } catch (error) {
    logger.error('Error fetching billing summary:', error);
    res.status(500).json({
      error: 'Failed to fetch billing summary',
      message: 'An error occurred while fetching billing summary'
    });
  }
});

async function getUsageThisPeriod(tenantId) {
  const subscription = await prisma.subscription.findUnique({
    where: { tenantId }
  });

  if (!subscription) {
    return {
      totalTokensUsed: 0,
      totalApiCalls: 0,
      totalMinutes: 0,
      remainingTokens: 0
    };
  }

  const usage = await prisma.usageRecord.aggregate({
    where: {
      tenantId,
      createdAt: {
        gte: subscription.currentPeriodStart,
        lte: subscription.currentPeriodEnd
      }
    },
    _sum: {
      amount: true
    }
  });

  const apiCalls = await prisma.usageRecord.count({
    where: {
      tenantId,
      type: 'API_CALL',
      createdAt: {
        gte: subscription.currentPeriodStart,
        lte: subscription.currentPeriodEnd
      }
    }
  });

  const minutes = await prisma.usageRecord.aggregate({
    where: {
      tenantId,
      type: 'MINUTE_USAGE',
      createdAt: {
        gte: subscription.currentPeriodStart,
        lte: subscription.currentPeriodEnd
      }
    },
    _sum: {
      amount: true
    }
  });

  const tokenBalance = await prisma.tokenBalance.findUnique({
    where: { tenantId }
  });

  return {
    totalTokensUsed: usage._sum.amount || 0,
    totalApiCalls: apiCalls,
    totalMinutes: minutes._sum.amount || 0,
    remainingTokens: tokenBalance?.currentBalance || 0
  };
}

module.exports = router;