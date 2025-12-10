import env from '../config/env';

export interface TwilioConfig {
  accountSid?: string;
  authToken?: string;
  phoneNumber?: string;
  isConfigured: boolean;
}

export const twilioConfig: TwilioConfig = {
  accountSid: env.TWILIO_ACCOUNT_SID,
  authToken: env.TWILIO_AUTH_TOKEN,
  phoneNumber: env.TWILIO_PHONE_NUMBER,
  isConfigured: Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_PHONE_NUMBER),
};

export const requireTwilioConfig = (): void => {
  if (!twilioConfig.isConfigured) {
    throw new Error('Twilio credentials are not fully configured yet.');
  }
};
