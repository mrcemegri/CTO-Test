const Stripe = require('stripe');
const { prisma } = require('./database');
const { logger } = require('../utils/logger');

let stripe;

function initializeStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY environment variable is required');
  }

  stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2023-10-16',
  });

  logger.info('Stripe initialized successfully');
  return stripe;
}

function getStripe() {
  if (!stripe) {
    throw new Error('Stripe not initialized. Call initializeStripe() first.');
  }
  return stripe;
}

// Plan configurations matching Stripe price IDs
const PLAN_CONFIGS = {
  STARTER: {
    name: 'Starter',
    priceId: process.env.STRIPE_STARTER_PRICE_ID || 'price_starter',
    tokenAllocation: parseInt(process.env.TOKEN_ALLOCATION_STARTER) || 1000,
    features: [
      '1,000 tokens per month',
      'Basic API access',
      'Email support',
      'Up to 10,000 API calls'
    ]
  },
  GROWTH: {
    name: 'Growth',
    priceId: process.env.STRIPE_GROWTH_PRICE_ID || 'price_growth',
    tokenAllocation: parseInt(process.env.TOKEN_ALLOCATION_GROWTH) || 5000,
    features: [
      '5,000 tokens per month',
      'Advanced API access',
      'Priority support',
      'Up to 50,000 API calls',
      'Basic analytics'
    ]
  },
  SCALE: {
    name: 'Scale',
    priceId: process.env.STRIPE_SCALE_PRICE_ID || 'price_scale',
    tokenAllocation: parseInt(process.env.TOKEN_ALLOCATION_SCALE) || 20000,
    features: [
      '20,000 tokens per month',
      'Premium API access',
      '24/7 support',
      'Unlimited API calls',
      'Advanced analytics',
      'Custom integrations'
    ]
  }
};

async function createCustomer(tenantId, email, name) {
  const stripe = getStripe();
  
  try {
    const customer = await stripe.customers.create({
      email,
      name,
      metadata: {
        tenantId
      }
    });

    await prisma.tenant.update({
      where: { id: tenantId },
      data: { stripeCustomerId: customer.id }
    });

    logger.info(`Stripe customer created for tenant ${tenantId}: ${customer.id}`);
    return customer;
  } catch (error) {
    logger.error('Error creating Stripe customer:', error);
    throw error;
  }
}

async function createCheckoutSession(tenantId, planTier, successUrl, cancelUrl) {
  const stripe = getStripe();
  
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId }
    });

    if (!tenant) {
      throw new Error('Tenant not found');
    }

    let customerId = tenant.stripeCustomerId;
    if (!customerId) {
      const customer = await createCustomer(tenantId, tenant.email, tenant.name);
      customerId = customer.id;
    }

    const planConfig = PLAN_CONFIGS[planTier];
    if (!planConfig) {
      throw new Error(`Invalid plan tier: ${planTier}`);
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{
        price: planConfig.priceId,
        quantity: 1,
      }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        tenantId,
        planTier
      },
      subscription_data: {
        metadata: {
          tenantId,
          planTier
        }
      }
    });

    logger.info(`Checkout session created for tenant ${tenantId}, plan ${planTier}: ${session.id}`);
    return session;
  } catch (error) {
    logger.error('Error creating checkout session:', error);
    throw error;
  }
}

async function createCustomerPortalSession(customerId, returnUrl) {
  const stripe = getStripe();
  
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });

    logger.info(`Customer portal session created for customer ${customerId}: ${session.id}`);
    return session;
  } catch (error) {
    logger.error('Error creating customer portal session:', error);
    throw error;
  }
}

async function handleWebhookEvent(event) {
  const stripe = getStripe();
  
  try {
    // Store webhook event for audit trail
    await prisma.webhookEvent.create({
      data: {
        stripeEventId: event.id,
        type: event.type,
        data: event.data,
        processed: false
      }
    });

    logger.info(`Processing Stripe webhook event: ${event.type}`);

    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object);
        break;
      
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object);
        break;
      
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object);
        break;
      
      case 'invoice.payment_succeeded':
        await handleInvoicePaymentSucceeded(event.data.object);
        break;
      
      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event.data.object);
        break;
      
      default:
        logger.info(`Unhandled webhook event type: ${event.type}`);
    }

    // Mark webhook as processed
    await prisma.webhookEvent.update({
      where: { stripeEventId: event.id },
      data: { processed: true }
    });

  } catch (error) {
    logger.error('Error handling webhook event:', error);
    throw error;
  }
}

async function handleCheckoutCompleted(session) {
  const { tenantId, planTier } = session.metadata;
  const subscriptionId = session.subscription;

  logger.info(`Handling checkout completed for tenant ${tenantId}, plan ${planTier}`);

  // Retrieve subscription details from Stripe
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  
  // Update or create subscription record
  await prisma.subscription.upsert({
    where: { tenantId },
    data: {
      stripeSubscriptionId: subscription.id,
      stripePriceId: subscription.items.data[0].price.id,
      planTier: planTier,
      status: subscription.status.toUpperCase(),
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end
    }
  });

  // Allocate tokens for the plan
  await allocateTokensForPlan(tenantId, planTier);

  logger.info(`Subscription created/updated for tenant ${tenantId}`);
}

async function handleSubscriptionUpdated(subscription) {
  const tenantId = subscription.metadata?.tenantId;
  
  if (!tenantId) {
    logger.error('No tenantId found in subscription metadata');
    return;
  }

  logger.info(`Handling subscription updated for tenant ${tenantId}`);

  await prisma.subscription.upsert({
    where: { tenantId },
    data: {
      stripeSubscriptionId: subscription.id,
      stripePriceId: subscription.items.data[0].price.id,
      planTier: subscription.metadata?.planTier || 'STARTER',
      status: subscription.status.toUpperCase(),
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end
    }
  });

  logger.info(`Subscription updated for tenant ${tenantId}`);
}

async function handleSubscriptionDeleted(subscription) {
  const tenantId = subscription.metadata?.tenantId;
  
  if (!tenantId) {
    logger.error('No tenantId found in subscription metadata');
    return;
  }

  logger.info(`Handling subscription deleted for tenant ${tenantId}`);

  await prisma.subscription.update({
    where: { tenantId },
    data: {
      status: 'CANCELED'
    }
  });

  // Reset token allocation to 0 for canceled subscriptions
  await resetTokenBalance(tenantId);

  logger.info(`Subscription canceled for tenant ${tenantId}`);
}

async function handleInvoicePaymentSucceeded(invoice) {
  const customerId = invoice.customer;
  
  // Find tenant by Stripe customer ID
  const tenant = await prisma.tenant.findFirst({
    where: { stripeCustomerId: customerId }
  });

  if (!tenant) {
    logger.error(`No tenant found for customer ${customerId}`);
    return;
  }

  logger.info(`Handling invoice payment succeeded for tenant ${tenant.id}`);

  // Create or update invoice record
  await prisma.invoice.upsert({
    where: { stripeInvoiceId: invoice.id },
    data: {
      tenantId: tenant.id,
      status: 'PAID',
      amount: invoice.amount_paid,
      currency: invoice.currency,
      paidAt: new Date()
    }
  });

  logger.info(`Invoice recorded for tenant ${tenant.id}`);
}

async function handleInvoicePaymentFailed(invoice) {
  const customerId = invoice.customer;
  
  // Find tenant by Stripe customer ID
  const tenant = await prisma.tenant.findFirst({
    where: { stripeCustomerId: customerId }
  });

  if (!tenant) {
    logger.error(`No tenant found for customer ${customerId}`);
    return;
  }

  logger.info(`Handling invoice payment failed for tenant ${tenant.id}`);

  // Create or update invoice record
  await prisma.invoice.upsert({
    where: { stripeInvoiceId: invoice.id },
    data: {
      tenantId: tenant.id,
      status: 'UNCOLLECTIBLE',
      amount: invoice.amount_due,
      currency: invoice.currency,
      dueDate: new Date(invoice.due_date * 1000)
    }
  });

  logger.info(`Failed invoice recorded for tenant ${tenant.id}`);
}

async function allocateTokensForPlan(tenantId, planTier) {
  const planConfig = PLAN_CONFIGS[planTier];
  if (!planConfig) {
    throw new Error(`Invalid plan tier: ${planTier}`);
  }

  const tokenAllocation = planConfig.tokenAllocation;

  // Get or create token balance
  let tokenBalance = await prisma.tokenBalance.findUnique({
    where: { tenantId }
  });

  if (!tokenBalance) {
    tokenBalance = await prisma.tokenBalance.create({
      data: {
        tenantId,
        currentBalance: tokenAllocation,
        totalAllocated: tokenAllocation
      }
    });
  } else {
    // Update existing balance
    tokenBalance = await prisma.tokenBalance.update({
      where: { tenantId },
      data: {
        currentBalance: tokenAllocation,
        totalAllocated: tokenAllocation,
        lastResetAt: new Date()
      }
    });
  }

  // Create allocation transaction
  await prisma.tokenTransaction.create({
    data: {
      tenantId,
      tokenBalanceId: tokenBalance.id,
      type: 'ALLOCATION',
      amount: tokenAllocation,
      description: `${planTier} plan monthly token allocation`,
      referenceId: `plan_${planTier}_${Date.now()}`
    }
  });

  logger.info(`Allocated ${tokenAllocation} tokens to tenant ${tenantId} for ${planTier} plan`);
}

async function resetTokenBalance(tenantId) {
  const tokenBalance = await prisma.tokenBalance.update({
    where: { tenantId },
    data: {
      currentBalance: 0,
      lastResetAt: new Date()
    }
  });

  await prisma.tokenTransaction.create({
    data: {
      tenantId,
      tokenBalanceId: tokenBalance.id,
      type: 'ADJUSTMENT',
      amount: 0,
      description: 'Token balance reset due to subscription cancellation'
    }
  });

  logger.info(`Token balance reset for tenant ${tenantId}`);
}

function getPlans() {
  return Object.entries(PLAN_CONFIGS).map(([tier, config]) => ({
    tier,
    name: config.name,
    tokenAllocation: config.tokenAllocation,
    features: config.features,
    priceId: config.priceId
  }));
}

module.exports = {
  initializeStripe,
  getStripe,
  createCustomer,
  createCheckoutSession,
  createCustomerPortalSession,
  handleWebhookEvent,
  allocateTokensForPlan,
  resetTokenBalance,
  getPlans,
  PLAN_CONFIGS
};