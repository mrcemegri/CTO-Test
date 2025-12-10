import express from 'express';
import cors from 'cors';
import { config, validateConfig } from './config/index.js';
import { CallRecordService } from './services/CallRecordService.js';
import { TwilioService } from './services/TwilioService.js';
import { LLMService } from './services/LLMService.js';
import { CallAgentService } from './services/CallAgentService.js';
import { WebSocketManager } from './websocket/WebSocketManager.js';
import { TwilioWebhooks } from './webhooks/TwilioWebhooks.js';
import { createCallsRouter } from './routes/callsRouter.js';
import { createWebhooksRouter } from './routes/webhooksRouter.js';

export function createApp(): {
  app: express.Application;
  callRecordService: CallRecordService;
  callAgentService: CallAgentService;
  wsManager: WebSocketManager;
} {
  const app = express();

  app.use(cors());
  app.use(express.urlencoded({ extended: true }));
  app.use(express.json());

  const callRecordService = new CallRecordService();
  const twilioService = new TwilioService();
  const llmService = new LLMService();
  const callAgentService = new CallAgentService(llmService, callRecordService);
  const wsManager = new WebSocketManager();
  const twilioWebhooks = new TwilioWebhooks(callRecordService, callAgentService, wsManager);

  app.use('/api/calls', createCallsRouter(callRecordService, twilioService));
  app.use('/webhooks', createWebhooksRouter(twilioWebhooks));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      wsClients: wsManager.getClientCount(),
    });
  });

  app.get('/', (_req, res) => {
    res.json({
      service: 'AI Telephony Services',
      version: '1.0.0',
      endpoints: {
        health: '/health',
        callHistory: '/api/calls/history',
        callDetails: '/api/calls/:callId',
        callAnalytics: '/api/calls/:callId/analytics',
        callTranscript: '/api/calls/:callId/transcript',
        outboundCall: 'POST /api/calls/outbound',
        webhooks: {
          inbound: 'POST /webhooks/inbound',
          gather: 'POST /webhooks/gather',
          callStatus: 'POST /webhooks/call-status',
          recordingCallback: 'POST /webhooks/recording-callback',
        },
      },
    });
  });

  return { app, callRecordService, callAgentService, wsManager };
}

if (process.env.NODE_ENV !== 'test') {
  const errors = validateConfig();
  if (errors.length > 0) {
    console.error('Configuration errors:');
    errors.forEach((err) => console.error(`  - ${err}`));
    process.exit(1);
  }

  const { app, wsManager } = createApp();

  const server = app.listen(config.server.port, () => {
    console.log(`AI Telephony Service listening on port ${config.server.port}`);
    console.log(`Environment: ${config.server.nodeEnv}`);
  });

  wsManager.initialize(config.server.wsPort);

  process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    server.close(() => {
      console.log('HTTP server closed');
      wsManager.close();
      console.log('WebSocket server closed');
      process.exit(0);
    });
  });
}
