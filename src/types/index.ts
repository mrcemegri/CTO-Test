export enum CallDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
}

export enum CallStatus {
  INITIATED = 'initiated',
  RINGING = 'ringing',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  NO_ANSWER = 'no_answer',
  BUSY = 'busy',
  CANCELLED = 'cancelled',
}

export enum SentimentScore {
  VERY_NEGATIVE = 'very_negative',
  NEGATIVE = 'negative',
  NEUTRAL = 'neutral',
  POSITIVE = 'positive',
  VERY_POSITIVE = 'very_positive',
}

export interface CallRecord {
  id: string;
  callSid: string;
  direction: CallDirection;
  fromNumber: string;
  toNumber: string;
  startTime: Date;
  endTime?: Date;
  duration?: number;
  status: CallStatus;
  recordingUrl?: string;
  transcriptUrl?: string;
  transcript?: string;
  tokenUsage: {
    input: number;
    output: number;
    total: number;
  };
  sentiment?: SentimentScore;
  metadata?: Record<string, unknown>;
}

export interface WebSocketMessage {
  type: 'call_status' | 'transcript' | 'analytics' | 'error';
  data: unknown;
  timestamp: string;
  callId: string;
}

export interface CallAnalytics {
  callId: string;
  duration: number;
  tokenUsage: {
    input: number;
    output: number;
    total: number;
  };
  sentiment?: SentimentScore;
  turnCount: number;
  avgResponseTime: number;
}

export interface ConversationTurn {
  id: string;
  callId: string;
  speaker: 'user' | 'agent';
  text: string;
  startTime: Date;
  endTime: Date;
  tokenUsage?: {
    input: number;
    output: number;
  };
}
