# AI Telephony Services

An intelligent voice calling system powered by Twilio, OpenAI GPT, and AssemblyAI speech recognition. This system enables:

- **Inbound & Outbound Calls**: Full two-way voice communication via Twilio
- **Conversational AI**: Real-time LLM-powered agent responses
- **Speech Recognition**: Automatic speech-to-text transcription
- **Call Recording**: Dual-channel call recordings for compliance
- **Analytics**: Detailed call metrics including duration, sentiment, and token usage
- **Real-time Updates**: WebSocket support for live call status and transcript streaming

## Features

### Core Capabilities

1. **Twilio Voice Integration**
   - Inbound call handling with IVR
   - Outbound campaign dialing
   - Call recording and status tracking
   - DTMF/speech input handling

2. **AI Agent Logic**
   - Multi-turn conversation support
   - Context-aware responses using GPT-3.5 Turbo
   - Sentiment analysis of calls
   - Token usage tracking per call

3. **Speech Processing**
   - Real-time speech-to-text with AssemblyAI
   - Automatic language detection
   - Sentiment scoring from transcripts

4. **Analytics & Storage**
   - Per-minute token usage tracking
   - Call duration and status monitoring
   - Conversation turn tracking
   - Full transcript storage

5. **Real-time Updates**
   - WebSocket connection for live updates
   - Call status changes
   - Transcript streaming
   - Analytics broadcasting

## Quick Start

### Installation

```bash
npm install
cp .env.example .env
# Edit .env with your credentials
```

### Configuration

See [SETUP.md](SETUP.md) for detailed configuration guide including:
- Twilio API setup
- OpenAI integration
- AssemblyAI configuration
- Webhook URL setup

### Running

```bash
# Development
npm run dev

# Production
npm run build
npm start

# Tests
npm test
npm run test:coverage
```

## API Documentation

### REST Endpoints

#### Call Management

**Get Call History**
```bash
GET /api/calls/history?direction=inbound&status=completed
```

Response:
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "callSid": "CA...",
      "direction": "inbound",
      "fromNumber": "+1234567890",
      "toNumber": "+9876543210",
      "startTime": "2024-01-01T12:00:00Z",
      "endTime": "2024-01-01T12:05:00Z",
      "duration": 300,
      "status": "completed",
      "recordingUrl": "https://...",
      "transcript": "Full transcript text...",
      "tokenUsage": {
        "input": 150,
        "output": 250,
        "total": 400
      },
      "sentiment": "positive"
    }
  ],
  "count": 1
}
```

**Get Call Details**
```bash
GET /api/calls/{callId}
```

**Initiate Outbound Call**
```bash
POST /api/calls/outbound
Content-Type: application/json

{
  "toNumber": "+1234567890",
  "campaignId": "CAMPAIGN_001"
}
```

**Get Call Analytics**
```bash
GET /api/calls/{callId}/analytics
```

Response:
```json
{
  "success": true,
  "data": {
    "callId": "uuid",
    "duration": 300,
    "tokenUsage": {
      "input": 150,
      "output": 250,
      "total": 400
    },
    "sentiment": "positive",
    "turnCount": 5,
    "avgResponseTime": 2.5
  }
}
```

**Get Call Transcript**
```bash
GET /api/calls/{callId}/transcript
```

### Webhook Endpoints

#### Inbound Call
```
POST /webhooks/inbound
Body: From, To, CallSid
```

Receives Twilio inbound call notifications and returns TwiML response for voice handling.

#### Call Status
```
POST /webhooks/call-status
Body: CallSid, CallStatus (initiated|ringing|in-progress|completed|busy|no-answer|failed)
```

Receives call state change notifications.

#### Recording Callback
```
POST /webhooks/recording-callback
Body: CallSid, RecordingUrl
```

Receives notification when call recording becomes available.

### WebSocket

Connect to real-time updates:

```javascript
const ws = new WebSocket('ws://localhost:3001');

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  
  // Message types:
  // - call_status: Call state changed
  // - transcript: New transcript text
  // - analytics: Analytics updated
  // - error: Error occurred
  
  console.log(message.type, message.data);
});
```

## Demo Scripts

Three demo scripts are provided to test the system:

### 1. Inbound Call Demo
```bash
chmod +x scripts/demo-inbound-call.sh
./scripts/demo-inbound-call.sh
```

Simulates a complete inbound call flow with status tracking and analytics.

### 2. Outbound Call Demo
```bash
chmod +x scripts/demo-outbound-call.sh
./scripts/demo-outbound-call.sh
```

Demonstrates initiating an outbound campaign call with state transitions.

### 3. Conversation Demo
```bash
chmod +x scripts/demo-conversation.sh
./scripts/demo-conversation.sh
```

Shows multi-turn conversation with transcript and token tracking.

## Architecture

```
┌─────────────────┐
│   Twilio        │
│   (Voice I/O)   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐     ┌─────────────────┐
│  API Server     │────→│ Call Record     │
│  (Express)      │     │ Service         │
└────────┬────────┘     └─────────────────┘
         │
         ├──→ ┌─────────────────┐
         │    │ LLM Service     │
         │    │ (OpenAI GPT)    │
         │    └─────────────────┘
         │
         ├──→ ┌─────────────────┐
         │    │ STT Service     │
         │    │ (AssemblyAI)    │
         │    └─────────────────┘
         │
         └──→ ┌─────────────────┐
              │ WebSocket       │
              │ Manager         │
              └─────────────────┘
```

## Data Model

### Call Record
- `id`: Unique identifier (UUID)
- `callSid`: Twilio call SID
- `direction`: inbound | outbound
- `fromNumber`: Caller number
- `toNumber`: Called number
- `startTime`: Call start timestamp
- `endTime`: Call end timestamp (if completed)
- `duration`: Call duration in seconds
- `status`: Call status (initiated|ringing|in_progress|completed|failed|etc)
- `recordingUrl`: URL to call recording
- `transcript`: Full conversation transcript
- `tokenUsage`: LLM token usage metrics
- `sentiment`: Detected sentiment (very_positive|positive|neutral|negative|very_negative)

### Conversation Turn
- `id`: Turn identifier
- `callId`: Associated call
- `speaker`: user | agent
- `text`: Spoken/generated text
- `startTime`: Turn start time
- `endTime`: Turn end time
- `tokenUsage`: Input/output token count for this turn

## Development

### Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage
```

Tests cover:
- Call record management
- Agent conversation logic
- API endpoints
- Webhook handling
- End-to-end call flows

### Type Safety

```bash
npm run type-check
```

Ensures TypeScript types are correct.

### Code Quality

```bash
npm run lint
npm run format
```

## Configuration

See [.env.example](.env.example) for all configurable parameters:

- **Twilio**: Account SID, auth token, phone number, webhook URL
- **OpenAI**: API key, model selection, temperature, max tokens
- **AssemblyAI**: API key for STT
- **Server**: Port, WebSocket port, environment, log level

## Security

- **API Keys**: Use environment variables, never commit to version control
- **HTTPS**: Always use HTTPS for production webhooks
- **Validation**: Implement webhook signature validation in production
- **Rate Limiting**: Add rate limits to API endpoints
- **CORS**: Configure CORS appropriately for your domain

## Monitoring & Analytics

The system provides:

1. **Health Checks**: `/health` endpoint with service status
2. **Call Metrics**: Duration, status, token usage
3. **Sentiment Analysis**: Automatic sentiment detection
4. **Real-time Tracking**: WebSocket updates for live monitoring
5. **Conversation History**: Full transcript and turn-by-turn breakdown

## Production Considerations

1. **Persistent Storage**: Implement database (MongoDB, PostgreSQL, etc.)
2. **Scaling**: Use load balancer for multiple instances
3. **Logging**: Integrate centralized logging (CloudWatch, ELK, etc.)
4. **Error Handling**: Enhanced error recovery and retry logic
5. **Rate Limiting**: Protect endpoints from abuse
6. **Authentication**: Add API authentication for endpoints

## Troubleshooting

See [SETUP.md](SETUP.md#troubleshooting) for common issues and solutions.

## License

MIT

## Support

For issues, questions, or feature requests, please refer to:
- Twilio Documentation: https://www.twilio.com/docs
- OpenAI API: https://platform.openai.com/docs
- AssemblyAI API: https://www.assemblyai.com/docs
