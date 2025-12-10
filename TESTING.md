# Testing Guide - AI Telephony Services

## Running Tests

### All Tests
```bash
npm test
```

### Watch Mode (Auto-rerun on file changes)
```bash
npm run test:watch
```

### Coverage Report
```bash
npm run test:coverage
```

## Test Organization

Tests are located in `src/__tests__/` directory with the following structure:

### Unit Tests

#### `CallRecordService.test.ts`
Tests the call record management service including:
- Creating call records
- Updating call status
- Tracking token usage
- Managing conversation turns
- Setting recordings and transcripts
- Sentiment analysis storage
- Filtering and retrieving calls

#### `CallAgentService.test.ts`
Tests the AI agent conversation logic including:
- Conversation initialization
- Processing user messages
- Maintaining conversation history
- Token usage tracking
- Sentiment analysis
- Conversation cleanup

### Integration Tests

#### `integration.test.ts`
Comprehensive end-to-end tests covering:

1. **Health & Status Endpoints**
   - Health check endpoint
   - Service information endpoint

2. **Call History API**
   - Retrieving call history
   - Filtering by direction (inbound/outbound)
   - Filtering by status (initiated, completed, etc.)

3. **Call Details API**
   - Getting individual call details
   - Handling non-existent calls

4. **Call Analytics API**
   - Retrieving call metrics (duration, tokens, sentiment)
   - Calculating turn counts and response times

5. **Transcript API**
   - Getting conversation transcripts
   - Retrieving conversation turns

6. **Webhook Handling**
   - Inbound call webhook
   - Call status webhooks (ringing, in-progress, completed, etc.)
   - Recording callback webhooks

7. **Call Flow Scenarios**
   - Complete inbound call lifecycle
   - Call state transitions
   - Multi-call scenarios

## Test Mocking

The tests mock external services to avoid dependencies:
- **LLMService**: Mocked to return predictable responses
- **TwilioService**: Not directly tested but integration tests verify webhook handling
- **STTService**: Not used in tests

```typescript
// Example: Mocking LLMService
const llmService = new LLMService() as jest.Mocked<LLMService>;
llmService.generateResponse = jest.fn().mockResolvedValue({
  text: 'Expected response',
  inputTokens: 10,
  outputTokens: 20,
  totalTokens: 30,
});
```

## Test Data Management

### CallRecordService Tests
- Creates fresh service instance for each test
- No persistent storage cleanup needed (in-memory)

### Integration Tests
- Creates app for test suite (shared across tests)
- Clears call records before each test in call history tests
- No external API calls required

## Running Specific Tests

### Run single test file
```bash
npm test -- CallRecordService.test.ts
```

### Run specific test suite
```bash
npm test -- --testNamePattern="createCallRecord"
```

### Run with verbose output
```bash
npm test -- --verbose
```

## Debugging Tests

### Run with Node inspector
```bash
node --inspect-brk ./node_modules/.bin/jest --runInBand
```

### Add breakpoints
```typescript
debugger;  // In test code
// Then use Chrome DevTools or another debugger
```

### Print debug output
```typescript
console.log('Debug:', variable);  // Visible in test output
```

## Continuous Integration

For CI/CD pipelines:

```bash
# Run tests with coverage
npm run test:coverage

# Type checking
npm run type-check

# Linting
npm run lint

# Build
npm run build
```

## Test Coverage

View coverage report:
```bash
npm run test:coverage
# Report generated in coverage/ directory
# Open coverage/lcov-report/index.html in browser
```

Current coverage goals:
- Services: >80%
- Routes/Controllers: >70%
- Utilities: >60%

## Performance Considerations

- Tests run in parallel by default (configure with --maxWorkers)
- Each test is isolated with fresh service instances
- No actual Twilio, OpenAI, or AssemblyAI calls made
- Mock responses are instant

## Troubleshooting

### Tests fail with "Cannot find module"
- Rebuild TypeScript: `npm run build`
- Clear jest cache: `npm test -- --clearCache`

### Timeout errors
- Increase timeout: `jest.setTimeout(10000);`
- Check for unresolved promises in async code

### Mock not working
- Verify mock is set before test: `mockFn.mockResolvedValue(...)`
- Check spy/mock is on correct instance: `jest.mock('../path')`

### WebSocket tests
- Integration tests don't start actual WebSocket server
- WebSocketManager tested for method calls only

## Adding New Tests

Template for new test file:

```typescript
import { describe, it, expect, beforeEach } from '@jest/globals';
import { ServiceToTest } from '../services/ServiceToTest.js';

describe('ServiceToTest', () => {
  let service: ServiceToTest;

  beforeEach(() => {
    service = new ServiceToTest();
  });

  describe('methodName', () => {
    it('should do something', () => {
      const result = service.methodName();
      expect(result).toBeDefined();
    });

    it('should handle edge case', () => {
      const result = service.methodName(null);
      expect(result).toEqual(expectedValue);
    });
  });
});
```

## Future Test Expansion

Recommended areas for additional tests:
1. **LLM Service**: Integration tests with real OpenAI (separate suite)
2. **STT Service**: Mock Axios responses for various scenarios
3. **Twilio Service**: Mock Twilio SDK responses
4. **Error Handling**: Test failure scenarios and error recovery
5. **WebSocket**: Real WebSocket client tests
6. **Rate Limiting**: Test API rate limiting (if implemented)
7. **Performance**: Load testing for concurrent calls
