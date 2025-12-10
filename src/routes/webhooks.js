const express = require('express');
const { handleWebhookEvent } = require('../services/stripe');
const { logger } = require('../utils/logger');

const router = express.Router();

// Stripe webhook endpoint
router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    logger.error('STRIPE_WEBHOOK_SECRET environment variable not set');
    return res.status(500).json({
      error: 'Webhook configuration error',
      message: 'Server configuration error'
    });
  }

  let event;

  try {
    // Verify webhook signature
    const stripe = require('../services/stripe').getStripe();
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    
    logger.info(`Received Stripe webhook: ${event.type} (${event.id})`);
    
  } catch (err) {
    logger.error('Webhook signature verification failed:', err.message);
    return res.status(400).json({
      error: 'Webhook signature verification failed',
      message: err.message
    });
  }

  try {
    // Process the webhook event
    await handleWebhookEvent(event);
    
    logger.info(`Successfully processed webhook event: ${event.type} (${event.id})`);
    
    res.json({
      received: true,
      eventId: event.id,
      eventType: event.type
    });
    
  } catch (err) {
    logger.error(`Error processing webhook event ${event.id}:`, err);
    res.status(500).json({
      error: 'Webhook processing failed',
      message: 'An error occurred while processing the webhook event'
    });
  }
});

// Health check endpoint for webhooks
router.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'webhooks'
  });
});

module.exports = router;