import { Request, Response } from 'express';
import twilio from 'twilio';
import { CallRecordService } from '../services/CallRecordService.js';
import { CallDirection, CallStatus } from '../types/index.js';
import { CallAgentService } from '../services/CallAgentService.js';
import { WebSocketManager } from '../websocket/WebSocketManager.js';

export class TwilioWebhooks {
  private callRecordService: CallRecordService;
  private callAgentService: CallAgentService;
  private wsManager: WebSocketManager;

  constructor(
    callRecordService: CallRecordService,
    callAgentService: CallAgentService,
    wsManager: WebSocketManager,
  ) {
    this.callRecordService = callRecordService;
    this.callAgentService = callAgentService;
    this.wsManager = wsManager;
  }

  handleInboundCall = (req: Request, res: Response): void => {
    const { From, To, CallSid } = req.body;

    const callRecord = this.callRecordService.createCallRecord(
      CallSid,
      CallDirection.INBOUND,
      From,
      To,
    );

    this.callAgentService.initializeConversation(callRecord.id);

    this.wsManager.broadcast({
      type: 'call_status',
      data: {
        callId: callRecord.id,
        status: CallStatus.INITIATED,
        direction: CallDirection.INBOUND,
      },
      timestamp: new Date().toISOString(),
      callId: callRecord.id,
    });

    const twimlResponse = new twilio.twiml.VoiceResponse();
    twimlResponse.gather({
      numDigits: 1,
      action: '/webhooks/gather',
      method: 'POST',
      timeout: 10,
      speechTimeout: 'auto',
    });
    twimlResponse.say('Hello! Please say something or press a digit.');

    res.type('text/xml');
    res.send(twimlResponse.toString());
  };

  handleGather = async (req: Request, res: Response): Promise<void> => {
    const { CallSid, SpeechResult, Digits } = req.body;

    const callRecord = this.callRecordService.getCallRecordBySid(CallSid);
    if (!callRecord) {
      res.status(404).send('Call not found');
      return;
    }

    let userInput = '';
    if (SpeechResult) {
      userInput = SpeechResult;
    } else if (Digits) {
      userInput = Digits;
    }

    if (!userInput) {
      const twimlResponse = new twilio.twiml.VoiceResponse();
      twimlResponse.say('Sorry, I did not understand that. Please try again.');
      twimlResponse.redirect('/webhooks/gather');
      res.type('text/xml');
      res.send(twimlResponse.toString());
      return;
    }

    try {
      const agentResponse = await this.callAgentService.processUserMessage(
        callRecord.id,
        userInput,
      );

      this.wsManager.broadcast({
        type: 'transcript',
        data: {
          speaker: 'user',
          text: userInput,
        },
        timestamp: new Date().toISOString(),
        callId: callRecord.id,
      });

      this.wsManager.broadcast({
        type: 'transcript',
        data: {
          speaker: 'agent',
          text: agentResponse,
        },
        timestamp: new Date().toISOString(),
        callId: callRecord.id,
      });

      const twimlResponse = new twilio.twiml.VoiceResponse();
      twimlResponse.say(agentResponse);
      twimlResponse.gather({
        numDigits: 1,
        action: '/webhooks/gather',
        method: 'POST',
        timeout: 10,
        speechTimeout: 'auto',
      });
      twimlResponse.say('Please continue.');

      res.type('text/xml');
      res.send(twimlResponse.toString());
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error processing user message:', errorMsg);

      const twimlResponse = new twilio.twiml.VoiceResponse();
      twimlResponse.say('An error occurred. Please try again later.');
      twimlResponse.hangup();

      res.type('text/xml');
      res.send(twimlResponse.toString());
    }
  };

  handleCallStatus = (req: Request, res: Response): void => {
    const { CallSid, CallStatus: TwilioStatus } = req.body;

    const callRecord = this.callRecordService.getCallRecordBySid(CallSid);
    if (!callRecord) {
      res.status(404).send('Call not found');
      return;
    }

    let status: CallStatus;
    switch (TwilioStatus) {
      case 'initiated':
        status = CallStatus.INITIATED;
        break;
      case 'ringing':
        status = CallStatus.RINGING;
        break;
      case 'in-progress':
        status = CallStatus.IN_PROGRESS;
        break;
      case 'completed':
        status = CallStatus.COMPLETED;
        break;
      case 'busy':
        status = CallStatus.BUSY;
        break;
      case 'no-answer':
        status = CallStatus.NO_ANSWER;
        break;
      case 'failed':
        status = CallStatus.FAILED;
        break;
      default:
        status = CallStatus.COMPLETED;
    }

    this.callRecordService.updateCallStatus(callRecord.id, status);

    this.wsManager.broadcast({
      type: 'call_status',
      data: {
        callId: callRecord.id,
        status: status,
      },
      timestamp: new Date().toISOString(),
      callId: callRecord.id,
    });

    res.status(200).send('OK');
  };

  handleRecordingCallback = async (req: Request, res: Response): Promise<void> => {
    const { CallSid, RecordingUrl } = req.body;

    const callRecord = this.callRecordService.getCallRecordBySid(CallSid);
    if (!callRecord) {
      res.status(404).send('Call not found');
      return;
    }

    this.callRecordService.setRecordingUrl(callRecord.id, RecordingUrl);

    this.wsManager.broadcast({
      type: 'analytics',
      data: {
        callId: callRecord.id,
        recordingUrl: RecordingUrl,
      },
      timestamp: new Date().toISOString(),
      callId: callRecord.id,
    });

    res.status(200).send('OK');
  };
}
