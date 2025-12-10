import { v4 as uuidv4 } from 'uuid';
import {
  CallRecord,
  CallDirection,
  CallStatus,
  ConversationTurn,
  SentimentScore,
} from '../types/index.js';

export class CallRecordService {
  private callRecords: Map<string, CallRecord> = new Map();
  private conversationTurns: Map<string, ConversationTurn[]> = new Map();

  createCallRecord(
    callSid: string,
    direction: CallDirection,
    fromNumber: string,
    toNumber: string,
  ): CallRecord {
    const id = uuidv4();
    const record: CallRecord = {
      id,
      callSid,
      direction,
      fromNumber,
      toNumber,
      startTime: new Date(),
      status: CallStatus.INITIATED,
      tokenUsage: {
        input: 0,
        output: 0,
        total: 0,
      },
    };
    this.callRecords.set(id, record);
    this.conversationTurns.set(id, []);
    return record;
  }

  getCallRecord(callId: string): CallRecord | undefined {
    return this.callRecords.get(callId);
  }

  getCallRecordBySid(callSid: string): CallRecord | undefined {
    return Array.from(this.callRecords.values()).find((r) => r.callSid === callSid);
  }

  updateCallStatus(callId: string, status: CallStatus): CallRecord | undefined {
    const record = this.callRecords.get(callId);
    if (!record) return undefined;

    record.status = status;
    if (status === CallStatus.COMPLETED && record.endTime === undefined) {
      record.endTime = new Date();
      record.duration = Math.round(
        (record.endTime.getTime() - record.startTime.getTime()) / 1000,
      );
    }
    return record;
  }

  updateTokenUsage(
    callId: string,
    inputTokens: number,
    outputTokens: number,
  ): CallRecord | undefined {
    const record = this.callRecords.get(callId);
    if (!record) return undefined;

    record.tokenUsage.input += inputTokens;
    record.tokenUsage.output += outputTokens;
    record.tokenUsage.total = record.tokenUsage.input + record.tokenUsage.output;
    return record;
  }

  addConversationTurn(callId: string, turn: ConversationTurn): void {
    const turns = this.conversationTurns.get(callId) || [];
    turns.push(turn);
    this.conversationTurns.set(callId, turns);
  }

  getConversationTurns(callId: string): ConversationTurn[] {
    return this.conversationTurns.get(callId) || [];
  }

  setRecordingUrl(callId: string, recordingUrl: string): CallRecord | undefined {
    const record = this.callRecords.get(callId);
    if (!record) return undefined;
    record.recordingUrl = recordingUrl;
    return record;
  }

  setTranscript(callId: string, transcript: string, transcriptUrl?: string): CallRecord | undefined {
    const record = this.callRecords.get(callId);
    if (!record) return undefined;
    record.transcript = transcript;
    if (transcriptUrl) record.transcriptUrl = transcriptUrl;
    return record;
  }

  setSentiment(callId: string, sentiment: SentimentScore): CallRecord | undefined {
    const record = this.callRecords.get(callId);
    if (!record) return undefined;
    record.sentiment = sentiment;
    return record;
  }

  getAllCallRecords(): CallRecord[] {
    return Array.from(this.callRecords.values());
  }

  getCallRecordsByDirection(direction: CallDirection): CallRecord[] {
    return Array.from(this.callRecords.values()).filter((r) => r.direction === direction);
  }

  deleteCallRecord(callId: string): boolean {
    this.conversationTurns.delete(callId);
    return this.callRecords.delete(callId);
  }
}
