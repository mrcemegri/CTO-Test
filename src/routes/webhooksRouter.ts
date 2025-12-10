import { Router } from 'express';
import { TwilioWebhooks } from '../webhooks/TwilioWebhooks.js';

export function createWebhooksRouter(twilioWebhooks: TwilioWebhooks): Router {
  const router = Router();

  router.post('/inbound', twilioWebhooks.handleInboundCall);
  router.post('/gather', twilioWebhooks.handleGather);
  router.post('/call-status', twilioWebhooks.handleCallStatus);
  router.post('/recording-callback', twilioWebhooks.handleRecordingCallback);

  return router;
}
