import request from 'supertest';
import { createApp } from '../index.js';
import { CallDirection, CallStatus } from '../types/index.js';

describe('Integration Tests - AI Telephony Services', () => {
  const { app, callRecordService } = createApp();
  describe('Health and Status Endpoints', () => {
    it('should return health status', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ok');
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.wsClients).toBeDefined();
    });

    it('should return service information', async () => {
      const response = await request(app).get('/');

      expect(response.status).toBe(200);
      expect(response.body.service).toBe('AI Telephony Services');
      expect(response.body.endpoints).toBeDefined();
      expect(response.body.endpoints.health).toBeDefined();
      expect(response.body.endpoints.webhooks).toBeDefined();
    });
  });

  describe('Call History API', () => {
    beforeEach(() => {
      callRecordService.getAllCallRecords().forEach((r) => {
        callRecordService.deleteCallRecord(r.id);
      });
    });

    it('should return empty call history initially', async () => {
      const response = await request(app).get('/api/calls/history');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual([]);
      expect(response.body.count).toBe(0);
    });

    it('should filter calls by direction', async () => {
      callRecordService.createCallRecord('CA1', CallDirection.INBOUND, '+1111111111', '+2222222222');
      callRecordService.createCallRecord('CA2', CallDirection.OUTBOUND, '+1111111111', '+3333333333');

      const response = await request(app).get('/api/calls/history?direction=inbound');

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].direction).toBe(CallDirection.INBOUND);
    });

    it('should filter calls by status', async () => {
      const record1 = callRecordService.createCallRecord(
        'CA1',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );
      callRecordService.updateCallStatus(record1.id, CallStatus.IN_PROGRESS);

      const record2 = callRecordService.createCallRecord(
        'CA2',
        CallDirection.INBOUND,
        '+1111111111',
        '+3333333333',
      );
      callRecordService.updateCallStatus(record2.id, CallStatus.COMPLETED);

      const response = await request(app).get('/api/calls/history?status=completed');

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].status).toBe(CallStatus.COMPLETED);
    });
  });

  describe('Call Details API', () => {
    it('should return call details', async () => {
      const record = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const response = await request(app).get(`/api/calls/${record.id}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(record.id);
      expect(response.body.data.callSid).toBe('CA1234567890');
    });

    it('should return 404 for non-existent call', async () => {
      const response = await request(app).get('/api/calls/non-existent-id');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Call not found');
    });
  });

  describe('Call Analytics API', () => {
    it('should return call analytics', async () => {
      const record = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      callRecordService.updateTokenUsage(record.id, 50, 100);
      callRecordService.updateCallStatus(record.id, CallStatus.COMPLETED);

      const response = await request(app).get(`/api/calls/${record.id}/analytics`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.callId).toBe(record.id);
      expect(response.body.data.tokenUsage.input).toBe(50);
      expect(response.body.data.tokenUsage.output).toBe(100);
      expect(response.body.data.duration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Transcript API', () => {
    it('should return conversation transcript', async () => {
      const record = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const turn = {
        id: '1',
        callId: record.id,
        speaker: 'user' as const,
        text: 'Hello, can you help me?',
        startTime: new Date(),
        endTime: new Date(),
      };

      callRecordService.addConversationTurn(record.id, turn);
      callRecordService.setTranscript(record.id, 'Hello, can you help me? Sure, what do you need?');

      const response = await request(app).get(`/api/calls/${record.id}/transcript`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.turns.length).toBeGreaterThan(0);
      expect(response.body.data.fullTranscript).toBeDefined();
    });
  });

  describe('Inbound Call Webhook', () => {
    it('should handle inbound call webhook', async () => {
      const response = await request(app).post('/webhooks/inbound').send({
        From: '+1234567890',
        To: '+9876543210',
        CallSid: 'CA1234567890',
      });

      expect(response.status).toBe(200);
      expect(response.type).toMatch(/xml/);
      expect(response.text).toContain('VoiceResponse');
    });
  });

  describe('Call Status Webhook', () => {
    it('should handle call status callback', async () => {
      const record = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const response = await request(app).post('/webhooks/call-status').send({
        CallSid: 'CA1234567890',
        CallStatus: 'completed',
      });

      expect(response.status).toBe(200);

      const updated = callRecordService.getCallRecord(record.id);
      expect(updated?.status).toBe(CallStatus.COMPLETED);
    });

    it('should handle various call statuses', async () => {
      const record = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.OUTBOUND,
        '+1111111111',
        '+2222222222',
      );

      const statuses = ['ringing', 'in-progress', 'completed'];

      for (const status of statuses) {
        await request(app).post('/webhooks/call-status').send({
          CallSid: 'CA1234567890',
          CallStatus: status,
        });
      }

      const updated = callRecordService.getCallRecord(record.id);
      expect(updated?.status).toBe(CallStatus.COMPLETED);
    });
  });

  describe('Recording Callback Webhook', () => {
    it('should handle recording callback', async () => {
      const record = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const recordingUrl = 'https://api.twilio.com/recordings/RE1234567890.wav';

      const response = await request(app).post('/webhooks/recording-callback').send({
        CallSid: 'CA1234567890',
        RecordingUrl: recordingUrl,
      });

      expect(response.status).toBe(200);

      const updated = callRecordService.getCallRecord(record.id);
      expect(updated?.recordingUrl).toBe(recordingUrl);
    });
  });

  describe('Outbound Call Endpoint', () => {
    it('should reject request without toNumber', async () => {
      const response = await request(app).post('/api/calls/outbound').send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('toNumber');
    });
  });

  describe('End-to-End Call Flow', () => {
    it('should handle complete inbound call flow', async () => {
      // Step 1: Inbound call
      const inboundResponse = await request(app).post('/webhooks/inbound').send({
        From: '+1234567890',
        To: '+9876543210',
        CallSid: 'CA1234567890',
      });

      expect(inboundResponse.status).toBe(200);

      // Step 2: Get call history
      const historyResponse = await request(app).get('/api/calls/history');

      expect(historyResponse.status).toBe(200);
      expect(historyResponse.body.data.length).toBeGreaterThan(0);

      const callId = historyResponse.body.data[0].id;

      // Step 3: Update call status
      const statusResponse = await request(app).post('/webhooks/call-status').send({
        CallSid: 'CA1234567890',
        CallStatus: 'in-progress',
      });

      expect(statusResponse.status).toBe(200);

      // Step 4: Get call details
      const detailsResponse = await request(app).get(`/api/calls/${callId}`);

      expect(detailsResponse.status).toBe(200);
      expect(detailsResponse.body.data.status).toBe(CallStatus.IN_PROGRESS);

      // Step 5: Complete call
      const completeResponse = await request(app).post('/webhooks/call-status').send({
        CallSid: 'CA1234567890',
        CallStatus: 'completed',
      });

      expect(completeResponse.status).toBe(200);

      // Step 6: Get analytics
      const analyticsResponse = await request(app).get(`/api/calls/${callId}/analytics`);

      expect(analyticsResponse.status).toBe(200);
      expect(analyticsResponse.body.data.duration).toBeGreaterThanOrEqual(0);
    });
  });
});
