import env from '../config/env';

export interface OpenAIConfig {
  apiKey?: string;
  isConfigured: boolean;
}

export const openAIConfig: OpenAIConfig = {
  apiKey: env.OPENAI_API_KEY,
  isConfigured: Boolean(env.OPENAI_API_KEY),
};

export const requireOpenAIConfig = (): void => {
  if (!openAIConfig.isConfigured) {
    throw new Error('OpenAI API key missing. Please set OPENAI_API_KEY in your environment.');
  }
};
