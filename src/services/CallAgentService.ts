import { v4 as uuidv4 } from 'uuid';
import { LLMService, ConversationMessage } from './LLMService.js';
import { CallRecordService } from './CallRecordService.js';
import { SentimentScore } from '../types/index.js';
import { ConversationTurn } from '../types/index.js';

export class CallAgentService {
  private llmService: LLMService;
  private callRecordService: CallRecordService;
  private conversationHistories: Map<string, ConversationMessage[]> = new Map();

  constructor(llmService: LLMService, callRecordService: CallRecordService) {
    this.llmService = llmService;
    this.callRecordService = callRecordService;
  }

  initializeConversation(callId: string): void {
    this.conversationHistories.set(callId, []);
  }

  async processUserMessage(callId: string, userMessage: string): Promise<string> {
    const history = this.conversationHistories.get(callId) || [];

    const response = await this.llmService.generateResponse(userMessage, history);

    history.push({
      role: 'user',
      content: userMessage,
    });

    history.push({
      role: 'assistant',
      content: response.text,
    });

    this.conversationHistories.set(callId, history);

    this.callRecordService.updateTokenUsage(callId, response.inputTokens, response.outputTokens);

    const turnId = uuidv4();
    const turn: ConversationTurn = {
      id: turnId,
      callId,
      speaker: 'user',
      text: userMessage,
      startTime: new Date(),
      endTime: new Date(),
      tokenUsage: {
        input: response.inputTokens,
        output: response.outputTokens,
      },
    };

    this.callRecordService.addConversationTurn(callId, turn);

    const agentTurn: ConversationTurn = {
      id: uuidv4(),
      callId,
      speaker: 'agent',
      text: response.text,
      startTime: new Date(),
      endTime: new Date(),
      tokenUsage: {
        input: 0,
        output: 0,
      },
    };

    this.callRecordService.addConversationTurn(callId, agentTurn);

    return response.text;
  }

  async analyzeSentiment(callId: string): Promise<SentimentScore> {
    const record = this.callRecordService.getCallRecord(callId);
    if (!record || !record.transcript) {
      return SentimentScore.NEUTRAL;
    }

    const sentimentText = await this.llmService.generateSentimentAnalysis(record.transcript);
    const sentiment =
      (sentimentText.toLowerCase() as SentimentScore) || SentimentScore.NEUTRAL;

    this.callRecordService.setSentiment(callId, sentiment);
    return sentiment;
  }

  getConversationHistory(callId: string): ConversationMessage[] {
    return this.conversationHistories.get(callId) || [];
  }

  clearConversation(callId: string): void {
    this.conversationHistories.delete(callId);
  }
}
