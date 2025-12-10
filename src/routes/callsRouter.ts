import { Router, Request, Response } from 'express';
import { CallRecordService } from '../services/CallRecordService.js';
import { TwilioService } from '../services/TwilioService.js';
import { CallDirection, CallStatus, CallAnalytics } from '../types/index.js';

export function createCallsRouter(
  callRecordService: CallRecordService,
  twilioService: TwilioService,
): Router {
  const router = Router();

  router.get('/history', (req: Request, res: Response) => {
    const direction = req.query.direction as string | undefined;
    const status = req.query.status as string | undefined;

    let records = callRecordService.getAllCallRecords();

    if (direction && Object.values(CallDirection).includes(direction as CallDirection)) {
      records = records.filter((r) => r.direction === direction);
    }

    if (status && Object.values(CallStatus).includes(status as CallStatus)) {
      records = records.filter((r) => r.status === status);
    }

    res.json({
      success: true,
      data: records,
      count: records.length,
    });
  });

  router.get('/:callId', (req: Request, res: Response) => {
    const { callId } = req.params;
    const record = callRecordService.getCallRecord(callId);

    if (!record) {
      res.status(404).json({
        success: false,
        error: 'Call not found',
      });
      return;
    }

    res.json({
      success: true,
      data: record,
    });
  });

  router.post('/outbound', async (req: Request, res: Response) => {
    try {
      const { toNumber, campaignId } = req.body;

      if (!toNumber) {
        res.status(400).json({
          success: false,
          error: 'toNumber is required',
        });
        return;
      }

      const webhookUrl = `${process.env.TWILIO_WEBHOOK_URL || 'http://localhost:3000'}/webhooks/inbound`;

      const callSid = await twilioService.initiateOutboundCall(toNumber, webhookUrl, campaignId);

      const callRecord = callRecordService.createCallRecord(
        callSid,
        CallDirection.OUTBOUND,
        twilioService.getPhoneNumber(),
        toNumber,
      );

      res.json({
        success: true,
        data: {
          callId: callRecord.id,
          callSid: callSid,
        },
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      res.status(500).json({
        success: false,
        error: errorMsg,
      });
    }
  });

  router.get('/:callId/analytics', (req: Request, res: Response) => {
    const { callId } = req.params;
    const record = callRecordService.getCallRecord(callId);

    if (!record) {
      res.status(404).json({
        success: false,
        error: 'Call not found',
      });
      return;
    }

    const turns = callRecordService.getConversationTurns(callId);
    const avgResponseTime =
      turns.length > 0
        ? turns.reduce((sum, t) => sum + (t.endTime.getTime() - t.startTime.getTime()), 0) /
          turns.length
        : 0;

    const analytics: CallAnalytics = {
      callId,
      duration: record.duration || 0,
      tokenUsage: record.tokenUsage,
      sentiment: record.sentiment,
      turnCount: turns.length,
      avgResponseTime: avgResponseTime / 1000,
    };

    res.json({
      success: true,
      data: analytics,
    });
  });

  router.get('/:callId/transcript', (req: Request, res: Response) => {
    const { callId } = req.params;
    const record = callRecordService.getCallRecord(callId);

    if (!record) {
      res.status(404).json({
        success: false,
        error: 'Call not found',
      });
      return;
    }

    const turns = callRecordService.getConversationTurns(callId);

    res.json({
      success: true,
      data: {
        callId,
        fullTranscript: record.transcript,
        turns: turns,
      },
    });
  });

  return router;
}
