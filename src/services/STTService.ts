import axios from 'axios';
import { config } from '../config/index.js';

export interface TranscriptionResult {
  text: string;
  confidence: number;
  duration: number;
}

export class STTService {
  private baseUrl = 'https://api.assemblyai.com/v2';

  async transcribeAudio(audioUrl: string): Promise<TranscriptionResult> {
    if (config.stt.provider !== 'assemblyai') {
      throw new Error('Only AssemblyAI is currently supported');
    }

    const submitResponse = await axios.post(
      `${this.baseUrl}/transcript`,
      {
        audio_url: audioUrl,
        language_detection: true,
        sentiment_analysis: true,
      },
      {
        headers: {
          Authorization: config.stt.assemblyAiKey,
        },
      },
    );

    const transcriptId = submitResponse.data.id;

    let result = await axios.get(`${this.baseUrl}/transcript/${transcriptId}`, {
      headers: {
        Authorization: config.stt.assemblyAiKey,
      },
    });

    while (result.data.status !== 'completed' && result.data.status !== 'error') {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      result = await axios.get(`${this.baseUrl}/transcript/${transcriptId}`, {
        headers: {
          Authorization: config.stt.assemblyAiKey,
        },
      });
    }

    if (result.data.status === 'error') {
      throw new Error(`Transcription error: ${result.data.error}`);
    }

    return {
      text: result.data.text || '',
      confidence: result.data.confidence || 0,
      duration: result.data.audio_duration || 0,
    };
  }

  async transcribeStream(_stream: NodeJS.ReadableStream): Promise<TranscriptionResult> {
    // This would require streaming to AssemblyAI's streaming endpoint
    // For now, we'll implement a placeholder
    throw new Error('Streaming transcription not yet implemented');
  }
}
