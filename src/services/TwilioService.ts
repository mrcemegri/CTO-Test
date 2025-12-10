import twilio from 'twilio';
import { config } from '../config/index.js';

export class TwilioService {
  private client: twilio.Twilio;

  constructor() {
    this.client = twilio(config.twilio.accountSid, config.twilio.authToken);
  }

  async initiateOutboundCall(
    toNumber: string,
    webhookUrl: string,
    _campaignId?: string,
  ): Promise<string> {
    const call = await this.client.calls.create({
      from: config.twilio.phoneNumber,
      to: toNumber,
      url: webhookUrl,
      record: true,
      recordingChannels: 'dual',
      statusCallback: `${config.twilio.webhookUrl}/webhooks/call-status`,
      statusCallbackMethod: 'POST',
      statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
    });

    return call.sid;
  }

  async recordCall(callSid: string): Promise<void> {
    await this.client.calls(callSid).recordings.list({ limit: 1 });
  }

  async getRecordingUrl(callSid: string): Promise<string | undefined> {
    const recordings = await this.client.calls(callSid).recordings.list({ limit: 1 });

    if (recordings.length > 0) {
      const recording = recordings[0];
      return `https://api.twilio.com/2010-04-01/Accounts/${config.twilio.accountSid}/Recordings/${recording.sid}.wav`;
    }
    return undefined;
  }

  async hangupCall(callSid: string): Promise<void> {
    await this.client.calls(callSid).update({ status: 'completed' });
  }

  async sendDigits(callSid: string, _digits: string): Promise<void> {
    await this.client.calls(callSid).update({
      twiml: `<Response><Play>https://example.com/dtmf.wav</Play></Response>`,
    });
  }

  getPhoneNumber(): string {
    return config.twilio.phoneNumber;
  }
}
