# API Reference - AI Telephony Services

## Base URL
```
http://localhost:3000
```

## Authentication
Currently, no authentication is implemented. For production, add API key/JWT authentication.

## Response Format

All responses follow a standard format:

### Success Response
```json
{
  "success": true,
  "data": { /* response data */ }
}
```

### Error Response
```json
{
  "success": false,
  "error": "Error description"
}
```

## Endpoints

### Health & Information

#### Check Service Health
```
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T12:00:00Z",
  "wsClients": 5
}
```

#### Get Service Information
```
GET /
```

**Response:**
```json
{
  "service": "AI Telephony Services",
  "version": "1.0.0",
  "endpoints": { /* full endpoint documentation */ }
}
```

---

### Call Management

#### Get Call History
```
GET /api/calls/history?direction=inbound&status=completed
```

**Query Parameters:**
- `direction` (optional): `inbound` | `outbound`
- `status` (optional): `initiated` | `ringing` | `in_progress` | `completed` | `failed` | `no_answer` | `busy` | `cancelled`

**Response:**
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
      "transcript": "Full conversation transcript",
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

---

#### Get Call Details
```
GET /api/calls/{callId}
```

**Path Parameters:**
- `callId` (required): UUID of the call

**Response:**
```json
{
  "success": true,
  "data": {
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
    "transcript": "Full conversation transcript",
    "tokenUsage": {
      "input": 150,
      "output": 250,
      "total": 400
    },
    "sentiment": "positive"
  }
}
```

**Error Response (404):**
```json
{
  "success": false,
  "error": "Call not found"
}
```

---

#### Initiate Outbound Call
```
POST /api/calls/outbound
Content-Type: application/json
```

**Request Body:**
```json
{
  "toNumber": "+14155552671",
  "campaignId": "CAMPAIGN_001"
}
```

**Parameters:**
- `toNumber` (required): Phone number in E.164 format
- `campaignId` (optional): Campaign identifier for tracking

**Response:**
```json
{
  "success": true,
  "data": {
    "callId": "uuid",
    "callSid": "CA..."
  }
}
```

**Error Response (400):**
```json
{
  "success": false,
  "error": "toNumber is required"
}
```

---

#### Get Call Analytics
```
GET /api/calls/{callId}/analytics
```

**Path Parameters:**
- `callId` (required): UUID of the call

**Response:**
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

**Sentiment Values:**
- `very_positive`: Very positive sentiment
- `positive`: Positive sentiment
- `neutral`: Neutral sentiment
- `negative`: Negative sentiment
- `very_negative`: Very negative sentiment

---

#### Get Call Transcript
```
GET /api/calls/{callId}/transcript
```

**Path Parameters:**
- `callId` (required): UUID of the call

**Response:**
```json
{
  "success": true,
  "data": {
    "callId": "uuid",
    "fullTranscript": "User: Hello, can I get help with my account? Agent: Of course! What can I help you with today?",
    "turns": [
      {
        "id": "turn-1",
        "callId": "uuid",
        "speaker": "user",
        "text": "Hello, can I get help with my account?",
        "startTime": "2024-01-01T12:00:05Z",
        "endTime": "2024-01-01T12:00:10Z",
        "tokenUsage": {
          "input": 15,
          "output": 0
        }
      },
      {
        "id": "turn-2",
        "callId": "uuid",
        "speaker": "agent",
        "text": "Of course! What can I help you with today?",
        "startTime": "2024-01-01T12:00:11Z",
        "endTime": "2024-01-01T12:00:15Z",
        "tokenUsage": {
          "input": 20,
          "output": 25
        }
      }
    ]
  }
}
```

---

### Webhooks

Twilio sends webhooks to these endpoints. You must configure these URLs in your Twilio console.

#### Inbound Call Webhook
```
POST /webhooks/inbound
Content-Type: application/x-www-form-urlencoded
```

**Request Body (from Twilio):**
```
From=+1234567890
To=+9876543210
CallSid=CA...
```

**Response:** Returns TwiML (XML) instructions for call handling:
```xml
<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="1" action="/webhooks/gather" method="POST" timeout="10" speechTimeout="auto">
    <Say>Hello! Please say something or press a digit.</Say>
  </Gather>
</Response>
```

---

#### Gather Webhook (Speech/DTMF Input)
```
POST /webhooks/gather
Content-Type: application/x-www-form-urlencoded
```

**Request Body (from Twilio):**
```
CallSid=CA...
SpeechResult=user's spoken input
Digits=1
```

**Response:** Returns updated TwiML with agent response:
```xml
<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Agent response text here</Say>
  <Gather numDigits="1" action="/webhooks/gather" method="POST" timeout="10" speechTimeout="auto">
    <Say>Please continue.</Say>
  </Gather>
</Response>
```

---

#### Call Status Callback
```
POST /webhooks/call-status
Content-Type: application/x-www-form-urlencoded
```

**Request Body (from Twilio):**
```
CallSid=CA...
CallStatus=initiated|ringing|in-progress|completed|busy|no-answer|failed
```

**Response:** 200 OK (body ignored)
```
OK
```

**Call Status Values:**
- `initiated`: Call has been initiated
- `ringing`: Phone is ringing
- `in-progress`: Call is active
- `completed`: Call has completed normally
- `busy`: Busy signal
- `no-answer`: No one answered
- `failed`: Call failed
- `cancelled`: Call was cancelled

---

#### Recording Callback
```
POST /webhooks/recording-callback
Content-Type: application/x-www-form-urlencoded
```

**Request Body (from Twilio):**
```
CallSid=CA...
RecordingUrl=https://api.twilio.com/recordings/RE....wav
RecordingSid=RE...
RecordingDuration=300
```

**Response:** 200 OK
```
OK
```

---

### WebSocket

Real-time updates are broadcast to all connected WebSocket clients.

#### Connection
```
ws://localhost:3001
```

#### Message Types

##### Call Status Update
```json
{
  "type": "call_status",
  "data": {
    "callId": "uuid",
    "status": "in_progress"
  },
  "timestamp": "2024-01-01T12:00:00Z",
  "callId": "uuid"
}
```

##### Transcript Update
```json
{
  "type": "transcript",
  "data": {
    "speaker": "user",
    "text": "What's my account balance?"
  },
  "timestamp": "2024-01-01T12:00:05Z",
  "callId": "uuid"
}
```

##### Analytics Update
```json
{
  "type": "analytics",
  "data": {
    "callId": "uuid",
    "recordingUrl": "https://..."
  },
  "timestamp": "2024-01-01T12:05:00Z",
  "callId": "uuid"
}
```

##### Error
```json
{
  "type": "error",
  "data": {
    "message": "Error description"
  },
  "timestamp": "2024-01-01T12:00:00Z",
  "callId": "uuid"
}
```

#### WebSocket Client Example
```javascript
const ws = new WebSocket('ws://localhost:3001');

ws.addEventListener('open', () => {
  console.log('Connected to real-time updates');
});

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  
  if (message.type === 'call_status') {
    console.log('Call status:', message.data.status);
  } else if (message.type === 'transcript') {
    console.log(`${message.data.speaker}: ${message.data.text}`);
  } else if (message.type === 'analytics') {
    console.log('Analytics:', message.data);
  }
});

ws.addEventListener('error', (error) => {
  console.error('WebSocket error:', error);
});

ws.addEventListener('close', () => {
  console.log('Disconnected from updates');
});
```

---

## Error Handling

All errors return appropriate HTTP status codes:

| Status | Meaning |
|--------|---------|
| 200 | OK |
| 400 | Bad Request (missing required fields) |
| 404 | Not Found (call doesn't exist) |
| 500 | Internal Server Error |

---

## Rate Limiting

Currently not implemented. Recommended for production:
- 100 requests per minute per IP for public endpoints
- 10 concurrent calls per account
- WebSocket connections: max 100 per server

---

## Pagination

List endpoints support pagination (future enhancement):
- `limit`: Number of results (default: 50, max: 1000)
- `offset`: Pagination offset (default: 0)

Example:
```
GET /api/calls/history?limit=25&offset=0
```

---

## Data Types

### Call Object
```typescript
{
  id: string;                    // UUID
  callSid: string;              // Twilio Call SID
  direction: 'inbound' | 'outbound';
  fromNumber: string;           // E.164 format
  toNumber: string;             // E.164 format
  startTime: ISO8601 timestamp;
  endTime?: ISO8601 timestamp;
  duration?: number;            // Seconds
  status: CallStatus;
  recordingUrl?: string;
  transcript?: string;
  tokenUsage: {
    input: number;
    output: number;
    total: number;
  };
  sentiment?: 'very_positive' | 'positive' | 'neutral' | 'negative' | 'very_negative';
}
```

### Conversation Turn Object
```typescript
{
  id: string;                   // UUID
  callId: string;              // Call UUID
  speaker: 'user' | 'agent';
  text: string;
  startTime: ISO8601 timestamp;
  endTime: ISO8601 timestamp;
  tokenUsage?: {
    input: number;
    output: number;
  };
}
```

---

## Examples

### Complete Call Flow (cURL)

1. **Initiate outbound call:**
```bash
curl -X POST http://localhost:3000/api/calls/outbound \
  -H "Content-Type: application/json" \
  -d '{"toNumber": "+14155552671"}'
```

2. **Check call history:**
```bash
curl http://localhost:3000/api/calls/history
```

3. **Get call analytics:**
```bash
curl http://localhost:3000/api/calls/{callId}/analytics
```

4. **Get transcript:**
```bash
curl http://localhost:3000/api/calls/{callId}/transcript
```

---

## Testing the API

Use the demo scripts in the `scripts/` directory:
- `demo-inbound-call.sh` - Simulates inbound call flow
- `demo-outbound-call.sh` - Initiates outbound call
- `demo-conversation.sh` - Shows multi-turn conversation
