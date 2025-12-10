# AI Telephony Services - Setup Guide

## Overview

This guide provides step-by-step instructions to set up and configure the AI Telephony Services system with Twilio integration.

## Prerequisites

- Node.js 18.0.0 or higher
- npm or yarn package manager
- Twilio account with API credentials
- OpenAI API key (for LLM functionality)
- AssemblyAI API key (for speech-to-text)

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd ai-telephony-services
```

2. Install dependencies:
```bash
npm install
```

3. Create environment file:
```bash
cp .env.example .env
```

4. Configure your environment variables in `.env`:

```env
# Twilio Configuration
TWILIO_ACCOUNT_SID=your_account_sid_here
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1234567890

# Twilio Webhook URL (your public domain)
TWILIO_WEBHOOK_URL=https://your-domain.com

# STT Configuration
ASSEMBLYAI_API_KEY=your_assemblyai_key_here

# LLM Configuration
OPENAI_API_KEY=your_openai_key_here
OPENAI_MODEL=gpt-3.5-turbo

# Server Configuration
PORT=3000
WS_PORT=3001
NODE_ENV=development
LOG_LEVEL=debug
```

## Twilio Webhook Configuration

### Setting Up Your Webhook URLs

1. Log in to your Twilio Console
2. Navigate to Phone Numbers > Manage Numbers > Active Numbers
3. Select your phone number
4. Under "Voice & Faxes" section, configure the following:

#### Incoming Call Webhook
- **URL**: `https://your-domain.com/webhooks/inbound`
- **Method**: POST
- **When a call comes in**: Use the URL above

#### Fallback URL (Optional)
- **URL**: `https://your-domain.com/webhooks/fallback`
- **Method**: POST

#### Status Callback URL
- **URL**: `https://your-domain.com/webhooks/call-status`
- **Method**: POST
- **Call Status Changes**: Selected

### Testing Webhooks Locally

For local development, use ngrok to expose your local server:

```bash
# Install ngrok (if not already installed)
npm install -g ngrok

# In another terminal, start ngrok
ngrok http 3000

# Copy the ngrok URL (e.g., https://abc123.ngrok.io)
# Update TWILIO_WEBHOOK_URL in .env with the ngrok URL
```

Then configure your Twilio webhooks with the ngrok URL.

## Running the Application

### Development Mode

```bash
npm run dev
```

This starts the application with hot-reload support using ts-node.

### Build Production

```bash
npm run build
npm start
```

### Run Tests

```bash
npm test                  # Run all tests once
npm run test:watch      # Run tests in watch mode
npm run test:coverage   # Generate coverage report
```

### Type Checking

```bash
npm run type-check
```

### Linting

```bash
npm run lint
```

## API Endpoints

### Health & Info
- `GET /health` - Check service health
- `GET /` - Get service info and endpoints

### Call Management
- `GET /api/calls/history` - Get call history (supports filtering by direction and status)
- `GET /api/calls/:callId` - Get specific call details
- `POST /api/calls/outbound` - Initiate outbound call
- `GET /api/calls/:callId/analytics` - Get call analytics
- `GET /api/calls/:callId/transcript` - Get call transcript

### Webhooks
- `POST /webhooks/inbound` - Handle inbound calls
- `POST /webhooks/gather` - Handle gathered speech/digits
- `POST /webhooks/call-status` - Handle call status updates
- `POST /webhooks/recording-callback` - Handle recording callbacks

## WebSocket

Connect to the WebSocket server on port 3001 (default) to receive real-time updates:

```javascript
const ws = new WebSocket('ws://localhost:3001');

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  console.log('Update:', message);
  // Handle: call_status, transcript, analytics, error
});
```

## Configuration Details

### Twilio Settings

- **Call Recording**: Enabled by default (dual-channel recording for inbound/outbound)
- **Status Callback Events**: initiated, ringing, answered, completed
- **Status Callback Method**: POST

### LLM Settings

- **Model**: GPT-3.5 Turbo (configurable)
- **Temperature**: 0.7 (for balanced responses)
- **Max Tokens**: 150 (optimized for voice)
- **System Prompt**: Optimized for natural voice conversation

### STT Settings

- **Provider**: AssemblyAI
- **Language Detection**: Enabled
- **Sentiment Analysis**: Enabled

## Troubleshooting

### Issue: Twilio Webhooks Not Being Called

**Solution**:
1. Verify webhook URLs are publicly accessible
2. Check that TWILIO_WEBHOOK_URL environment variable matches configured URL
3. Enable logging and check application logs
4. Use ngrok to tunnel and test locally

### Issue: No Response from LLM Service

**Solution**:
1. Verify OpenAI API key is correct
2. Check API quota/billing in OpenAI account
3. Ensure request is under max tokens limit
4. Check internet connectivity

### Issue: STT Not Working

**Solution**:
1. Verify AssemblyAI API key
2. Check that audio URL is accessible
3. Verify audio format is supported
4. Check AssemblyAI account quota

### Issue: WebSocket Not Connecting

**Solution**:
1. Verify WS_PORT is correct
2. Check firewall rules
3. Ensure ws:// or wss:// protocol is used correctly
4. Verify server is running on the correct port

## Monitoring

The application provides:
- Health check endpoint
- WebSocket real-time updates
- Call analytics and sentiment analysis
- Token usage tracking

## Performance Tuning

1. **Conversation Context**: The system maintains conversation history. Consider implementing context cleanup for very long calls.
2. **Token Usage**: Monitor token usage through analytics endpoints to optimize costs.
3. **Concurrent Calls**: The service uses in-memory storage. For production, implement persistent storage.

## Security Considerations

1. **API Keys**: Never commit .env file with real credentials
2. **Webhook Validation**: Implement signature verification for production
3. **HTTPS Only**: Always use HTTPS for production webhooks
4. **Rate Limiting**: Consider implementing rate limiting for API endpoints
5. **CORS**: Currently allows all origins - configure appropriately for production

## Next Steps

1. Review demo scripts in `scripts/` directory
2. Run integration tests to verify setup
3. Test with demo scripts
4. Configure persistent storage for production
5. Implement additional analytics/reporting as needed

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review application logs
3. Test individual services separately
4. Consult service documentation:
   - Twilio: https://www.twilio.com/docs
   - OpenAI: https://platform.openai.com/docs
   - AssemblyAI: https://www.assemblyai.com/docs
