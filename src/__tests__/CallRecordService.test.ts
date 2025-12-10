import { CallRecordService } from '../services/CallRecordService.js';
import { CallDirection, CallStatus, SentimentScore } from '../types/index.js';

describe('CallRecordService', () => {
  let service: CallRecordService;

  beforeEach(() => {
    service = new CallRecordService();
  });

  describe('createCallRecord', () => {
    it('should create a new call record', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      expect(record).toBeDefined();
      expect(record.callSid).toBe('CA1234567890');
      expect(record.direction).toBe(CallDirection.INBOUND);
      expect(record.fromNumber).toBe('+1111111111');
      expect(record.toNumber).toBe('+2222222222');
      expect(record.status).toBe(CallStatus.INITIATED);
      expect(record.tokenUsage.total).toBe(0);
    });
  });

  describe('getCallRecord', () => {
    it('should retrieve an existing call record', () => {
      const created = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const retrieved = service.getCallRecord(created.id);
      expect(retrieved).toEqual(created);
    });

    it('should return undefined for non-existent call', () => {
      const retrieved = service.getCallRecord('non-existent-id');
      expect(retrieved).toBeUndefined();
    });
  });

  describe('updateCallStatus', () => {
    it('should update call status', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const updated = service.updateCallStatus(record.id, CallStatus.IN_PROGRESS);
      expect(updated?.status).toBe(CallStatus.IN_PROGRESS);
    });

    it('should set duration when call is completed', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const updated = service.updateCallStatus(record.id, CallStatus.COMPLETED);
      expect(updated?.endTime).toBeDefined();
      expect(updated?.duration).toBeDefined();
      expect(updated?.duration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('updateTokenUsage', () => {
    it('should accumulate token usage', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      service.updateTokenUsage(record.id, 10, 20);
      let updated = service.getCallRecord(record.id);
      expect(updated?.tokenUsage.input).toBe(10);
      expect(updated?.tokenUsage.output).toBe(20);
      expect(updated?.tokenUsage.total).toBe(30);

      service.updateTokenUsage(record.id, 5, 15);
      updated = service.getCallRecord(record.id);
      expect(updated?.tokenUsage.input).toBe(15);
      expect(updated?.tokenUsage.output).toBe(35);
      expect(updated?.tokenUsage.total).toBe(50);
    });
  });

  describe('setRecordingUrl', () => {
    it('should set recording URL', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const url = 'https://api.twilio.com/recordings/RE1234567890.wav';
      const updated = service.setRecordingUrl(record.id, url);
      expect(updated?.recordingUrl).toBe(url);
    });
  });

  describe('setTranscript', () => {
    it('should set transcript text', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const transcript = 'Hello, how can I help you today?';
      const updated = service.setTranscript(record.id, transcript);
      expect(updated?.transcript).toBe(transcript);
    });

    it('should set transcript with URL', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const transcript = 'Hello, how can I help you today?';
      const url = 'https://storage.example.com/transcripts/123.txt';
      const updated = service.setTranscript(record.id, transcript, url);
      expect(updated?.transcript).toBe(transcript);
      expect(updated?.transcriptUrl).toBe(url);
    });
  });

  describe('setSentiment', () => {
    it('should set sentiment score', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const updated = service.setSentiment(record.id, SentimentScore.POSITIVE);
      expect(updated?.sentiment).toBe(SentimentScore.POSITIVE);
    });
  });

  describe('getConversationTurns', () => {
    it('should retrieve conversation turns for a call', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const turn1 = {
        id: '1',
        callId: record.id,
        speaker: 'user' as const,
        text: 'Hello',
        startTime: new Date(),
        endTime: new Date(),
      };

      service.addConversationTurn(record.id, turn1);
      const turns = service.getConversationTurns(record.id);
      expect(turns.length).toBe(1);
      expect(turns[0].text).toBe('Hello');
    });
  });

  describe('getAllCallRecords', () => {
    it('should return all call records', () => {
      service.createCallRecord('CA1', CallDirection.INBOUND, '+1111111111', '+2222222222');
      service.createCallRecord('CA2', CallDirection.OUTBOUND, '+1111111111', '+3333333333');

      const all = service.getAllCallRecords();
      expect(all.length).toBe(2);
    });
  });

  describe('getCallRecordsByDirection', () => {
    it('should filter call records by direction', () => {
      service.createCallRecord('CA1', CallDirection.INBOUND, '+1111111111', '+2222222222');
      service.createCallRecord('CA2', CallDirection.OUTBOUND, '+1111111111', '+3333333333');
      service.createCallRecord('CA3', CallDirection.INBOUND, '+1111111111', '+4444444444');

      const inbound = service.getCallRecordsByDirection(CallDirection.INBOUND);
      expect(inbound.length).toBe(2);
      expect(inbound.every((r) => r.direction === CallDirection.INBOUND)).toBe(true);
    });
  });

  describe('deleteCallRecord', () => {
    it('should delete a call record', () => {
      const record = service.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const deleted = service.deleteCallRecord(record.id);
      expect(deleted).toBe(true);

      const retrieved = service.getCallRecord(record.id);
      expect(retrieved).toBeUndefined();
    });
  });
});
