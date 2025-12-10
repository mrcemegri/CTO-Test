import { CallAgentService } from '../services/CallAgentService.js';
import { CallRecordService } from '../services/CallRecordService.js';
import { LLMService } from '../services/LLMService.js';
import { CallDirection, SentimentScore } from '../types/index.js';

jest.mock('../services/LLMService.js');

describe('CallAgentService', () => {
  let service: CallAgentService;
  let callRecordService: CallRecordService;
  let llmService: jest.Mocked<LLMService>;

  beforeEach(() => {
    callRecordService = new CallRecordService();
    llmService = new LLMService() as jest.Mocked<LLMService>;

    llmService.generateResponse = jest.fn().mockResolvedValue({
      text: 'How can I help you today?',
      inputTokens: 10,
      outputTokens: 20,
      totalTokens: 30,
    });

    llmService.generateSentimentAnalysis = jest.fn().mockResolvedValue('positive');

    service = new CallAgentService(llmService, callRecordService);
  });

  describe('initializeConversation', () => {
    it('should initialize empty conversation history', () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      service.initializeConversation(callRecord.id);
      const history = service.getConversationHistory(callRecord.id);

      expect(history).toBeDefined();
      expect(history.length).toBe(0);
    });
  });

  describe('processUserMessage', () => {
    it('should process user message and update conversation history', async () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      service.initializeConversation(callRecord.id);

      const response = await service.processUserMessage(callRecord.id, 'Hello');

      expect(response).toBe('How can I help you today?');

      const history = service.getConversationHistory(callRecord.id);
      expect(history.length).toBe(2);
      expect(history[0].role).toBe('user');
      expect(history[0].content).toBe('Hello');
      expect(history[1].role).toBe('assistant');
      expect(history[1].content).toBe('How can I help you today?');
    });

    it('should update token usage in call record', async () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      service.initializeConversation(callRecord.id);
      await service.processUserMessage(callRecord.id, 'Hello');

      const updated = callRecordService.getCallRecord(callRecord.id);
      expect(updated?.tokenUsage.input).toBeGreaterThan(0);
      expect(updated?.tokenUsage.output).toBeGreaterThan(0);
    });

    it('should create conversation turns', async () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      service.initializeConversation(callRecord.id);
      await service.processUserMessage(callRecord.id, 'Hello');

      const turns = callRecordService.getConversationTurns(callRecord.id);
      expect(turns.length).toBeGreaterThan(0);
      expect(turns[0].speaker).toBe('user');
      expect(turns[0].text).toBe('Hello');
    });

    it('should maintain conversation context across multiple messages', async () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      service.initializeConversation(callRecord.id);

      await service.processUserMessage(callRecord.id, 'Hello');
      await service.processUserMessage(callRecord.id, 'My name is John');

      const history = service.getConversationHistory(callRecord.id);
      expect(history.length).toBe(4);
    });
  });

  describe('analyzeSentiment', () => {
    it('should analyze sentiment of call transcript', async () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      callRecordService.setTranscript(callRecord.id, 'This is great!');

      const sentiment = await service.analyzeSentiment(callRecord.id);

      expect(sentiment).toBeDefined();
      expect(llmService.generateSentimentAnalysis).toHaveBeenCalled();
    });

    it('should return neutral if no transcript', async () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      const sentiment = await service.analyzeSentiment(callRecord.id);

      expect(sentiment).toBe(SentimentScore.NEUTRAL);
    });
  });

  describe('getConversationHistory', () => {
    it('should return empty history for new conversation', () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      service.initializeConversation(callRecord.id);
      const history = service.getConversationHistory(callRecord.id);

      expect(history).toEqual([]);
    });
  });

  describe('clearConversation', () => {
    it('should clear conversation history', async () => {
      const callRecord = callRecordService.createCallRecord(
        'CA1234567890',
        CallDirection.INBOUND,
        '+1111111111',
        '+2222222222',
      );

      service.initializeConversation(callRecord.id);
      await service.processUserMessage(callRecord.id, 'Hello');

      service.clearConversation(callRecord.id);
      const history = service.getConversationHistory(callRecord.id);

      expect(history.length).toBe(0);
    });
  });
});
