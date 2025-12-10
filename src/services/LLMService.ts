import axios from 'axios';
import { config } from '../config/index.js';

export interface LLMResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export class LLMService {
  private baseUrl = 'https://api.openai.com/v1';
  private systemPrompt =
    'You are a helpful AI assistant on a phone call. Keep responses concise and natural for voice conversation. Aim for 2-3 sentences per response.';

  async generateResponse(
    userMessage: string,
    conversationHistory: ConversationMessage[] = [],
  ): Promise<LLMResponse> {
    if (config.llm.provider !== 'openai') {
      throw new Error('Only OpenAI is currently supported');
    }

    const messages: ConversationMessage[] = [
      {
        role: 'system',
        content: this.systemPrompt,
      },
      ...conversationHistory,
      {
        role: 'user',
        content: userMessage,
      },
    ];

    const response = await axios.post(
      `${this.baseUrl}/chat/completions`,
      {
        model: config.llm.model,
        messages: messages,
        temperature: 0.7,
        max_tokens: 150,
      },
      {
        headers: {
          Authorization: `Bearer ${config.llm.openaiKey}`,
          'Content-Type': 'application/json',
        },
      },
    );

    const text = response.data.choices[0]?.message?.content || '';
    const usage = response.data.usage || {
      prompt_tokens: 0,
      completion_tokens: 0,
      total_tokens: 0,
    };

    return {
      text,
      inputTokens: usage.prompt_tokens,
      outputTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens,
    };
  }

  async generateSentimentAnalysis(text: string): Promise<string> {
    const response = await axios.post(
      `${this.baseUrl}/chat/completions`,
      {
        model: config.llm.model,
        messages: [
          {
            role: 'system',
            content:
              'You are a sentiment analysis tool. Respond with only one of: very_positive, positive, neutral, negative, very_negative',
          },
          {
            role: 'user',
            content: `Analyze the sentiment of this text: "${text}"`,
          },
        ],
        temperature: 0,
        max_tokens: 20,
      },
      {
        headers: {
          Authorization: `Bearer ${config.llm.openaiKey}`,
          'Content-Type': 'application/json',
        },
      },
    );

    return response.data.choices[0]?.message?.content || 'neutral';
  }
}
