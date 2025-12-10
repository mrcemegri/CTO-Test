const request = require('supertest');
const app = require('../src/server');
const { prisma } = require('../tests/setup');
const { tokenMeteringService } = require('../src/services/tokenMetering');

describe('Token Metering API', () => {
  let authToken;
  let tenantId;
  let userId;

  beforeEach(async () => {
    // Create test tenant and user
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Test Tenant',
        email: 'test@example.com'
      }
    });

    const user = await prisma.user.create({
      data: {
        name: 'Test User',
        email: 'test@example.com',
        password: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/lewdBPj/f8R3O/.qW', // 'password123'
        role: 'OWNER',
        tenantId: tenant.id
      }
    });

    tenantId = tenant.id;
    userId = user.id;

    // Create token balance with sufficient tokens
    await prisma.tokenBalance.create({
      data: {
        tenantId: tenant.id,
        currentBalance: 5000,
        totalAllocated: 5000
      }
    });

    // Generate auth token
    const jwt = require('jsonwebtoken');
    authToken = jwt.sign(
      { userId: user.id, tenantId: tenant.id },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '7d' }
    );
  });

  describe('POST /api/usage/record', () => {
    it('should record usage successfully', async () => {
      const usageData = {
        type: 'API_CALL',
        amount: 1,
        metadata: {
          endpoint: '/api/test',
          method: 'GET'
        }
      };

      // Mock token metering service
      tokenMeteringService.recordUsage.mockResolvedValue({
        usageRecord: { id: 'usage123' },
        tokensDeducted: 1,
        remainingBalance: 4999,
        hasSufficientTokens: true
      });

      const response = await request(app)
        .post('/api/usage/record')
        .set('Authorization', `Bearer ${authToken}`)
        .send(usageData)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Usage recorded successfully');
      expect(response.body).toHaveProperty('usage');
      expect(response.body).toHaveProperty('tokenBalance');
      expect(response.body.usage.tokensDeducted).toBe(1);
      expect(response.body.tokenBalance.remaining).toBe(4999);
    });

    it('should return error for insufficient tokens', async () => {
      tokenMeteringService.canPerformUsage.mockResolvedValue(false);

      const usageData = {
        type: 'API_CALL',
        amount: 1
      };

      const response = await request(app)
        .post('/api/usage/record')
        .set('Authorization', `Bearer ${authToken}`)
        .send(usageData)
        .expect(402);

      expect(response.body).toHaveProperty('error', 'Insufficient tokens');
      expect(response.body.message).toContain('Not enough tokens');
    });

    it('should return validation error for invalid usage type', async () => {
      const invalidUsageData = {
        type: 'INVALID_TYPE',
        amount: 1
      };

      const response = await request(app)
        .post('/api/usage/record')
        .set('Authorization', `Bearer ${authToken}`)
        .send(invalidUsageData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.message).toContain('Validation failed');
    });
  });

  describe('POST /api/usage/check', () => {
    it('should check usage allowance successfully', async () => {
      tokenMeteringService.canPerformUsage.mockResolvedValue(true);
      tokenMeteringService.getTokenInfo.mockResolvedValue({
        currentBalance: 5000
      });
      tokenMeteringService.calculateTokenCost.mockReturnValue(1);

      const checkData = {
        type: 'API_CALL',
        amount: 1
      };

      const response = await request(app)
        .post('/api/usage/check')
        .set('Authorization', `Bearer ${authToken}`)
        .send(checkData)
        .expect(200);

      expect(response.body).toHaveProperty('canPerform', true);
      expect(response.body).toHaveProperty('tokensRequired', 1);
      expect(response.body).toHaveProperty('currentBalance', 5000);
      expect(response.body).toHaveProperty('message', 'Sufficient tokens available');
    });

    it('should indicate insufficient tokens', async () => {
      tokenMeteringService.canPerformUsage.mockResolvedValue(false);
      tokenMeteringService.getTokenInfo.mockResolvedValue({
        currentBalance: 0
      });
      tokenMeteringService.calculateTokenCost.mockReturnValue(1);

      const checkData = {
        type: 'API_CALL',
        amount: 1
      };

      const response = await request(app)
        .post('/api/usage/check')
        .set('Authorization', `Bearer ${authToken}`)
        .send(checkData)
        .expect(200);

      expect(response.body).toHaveProperty('canPerform', false);
      expect(response.body).toHaveProperty('message', 'Insufficient tokens');
    });
  });

  describe('GET /api/usage/balance', () => {
    it('should return token balance and usage info', async () => {
      tokenMeteringService.getTokenInfo.mockResolvedValue({
        currentBalance: 5000,
        totalAllocated: 5000,
        lastResetAt: new Date(),
        canMakeCall: true,
        canMakeMinuteCall: true,
        recentUsage: [],
        currentPeriod: {
          totalTokensUsed: 100,
          totalApiCalls: 10
        }
      });

      const response = await request(app)
        .get('/api/usage/balance')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('tokenBalance');
      expect(response.body).toHaveProperty('usage');
      expect(response.body).toHaveProperty('currentPeriod');
      expect(response.body.tokenBalance.current).toBe(5000);
      expect(response.body.usage.canMakeApiCall).toBe(true);
    });
  });

  describe('GET /api/usage/history', () => {
    it('should return usage history with pagination', async () => {
      // Create test usage records
      await prisma.usageRecord.create({
        data: {
          tenantId,
          userId,
          type: 'API_CALL',
          amount: 1,
          metadata: { endpoint: '/api/test' }
        }
      });

      const response = await request(app)
        .get('/api/usage/history')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('usageRecords');
      expect(response.body).toHaveProperty('pagination');
      expect(response.body.usageRecords).toHaveLength(1);
      expect(response.body.usageRecords[0]).toHaveProperty('type', 'API_CALL');
      expect(response.body.usageRecords[0]).toHaveProperty('amount', 1);
    });
  });

  describe('GET /api/usage/transactions', () => {
    it('should return token transaction history', async () => {
      tokenMeteringService.getTransactionHistory.mockResolvedValue([
        {
          id: 'txn123',
          type: 'USAGE',
          amount: -1,
          description: 'API_CALL usage',
          createdAt: new Date()
        }
      ]);

      const response = await request(app)
        .get('/api/usage/transactions')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('transactions');
      expect(response.body.transactions).toHaveLength(1);
      expect(response.body.transactions[0]).toHaveProperty('type', 'USAGE');
      expect(response.body.transactions[0]).toHaveProperty('amount', -1);
    });
  });

  describe('POST /api/usage/simulate', () => {
    it('should simulate API usage successfully', async () => {
      tokenMeteringService.recordUsage
        .mockResolvedValueOnce({
          tokensDeducted: 1,
          remainingBalance: 4999
        })
        .mockResolvedValueOnce({
          tokensDeducted: 10,
          remainingBalance: 4989
        });

      tokenMeteringService.getTokenInfo.mockResolvedValue({
        recentUsage: []
      });

      const simulateData = {
        endpoint: '/api/test',
        method: 'GET',
        duration: 1
      };

      const response = await request(app)
        .post('/api/usage/simulate')
        .set('Authorization', `Bearer ${authToken}`)
        .send(simulateData)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Usage simulation completed');
      expect(response.body).toHaveProperty('usage');
      expect(response.body.usage).toHaveProperty('apiCall');
      expect(response.body.usage).toHaveProperty('minuteUsage');
      expect(response.body.usage.apiCall.tokensDeducted).toBe(1);
      expect(response.body.usage.minuteUsage.tokensDeducted).toBe(10);
    });

    it('should simulate usage without duration', async () => {
      tokenMeteringService.recordUsage.mockResolvedValue({
        tokensDeducted: 1,
        remainingBalance: 4999
      });

      tokenMeteringService.getTokenInfo.mockResolvedValue({
        recentUsage: []
      });

      const simulateData = {
        endpoint: '/api/test',
        method: 'POST'
      };

      const response = await request(app)
        .post('/api/usage/simulate')
        .set('Authorization', `Bearer ${authToken}`)
        .send(simulateData)
        .expect(200);

      expect(response.body.usage.minuteUsage).toBeNull();
    });
  });

  describe('GET /api/usage/stats', () => {
    it('should return usage statistics', async () => {
      tokenMeteringService.getTokenInfo.mockResolvedValue({
        currentBalance: 4900,
        currentPeriod: {
          totalTokensUsed: 100
        }
      });

      tokenMeteringService.getRecentUsage.mockResolvedValue([
        {
          type: 'API_CALL',
          amount: 1,
          createdAt: new Date()
        },
        {
          type: 'MINUTE_USAGE',
          amount: 10,
          createdAt: new Date()
        }
      ]);

      const response = await request(app)
        .get('/api/usage/stats')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('summary');
      expect(response.body).toHaveProperty('dailyUsage');
      expect(response.body).toHaveProperty('period');
      expect(response.body.summary).toHaveProperty('totalTokensUsed');
      expect(response.body.summary).toHaveProperty('remainingTokens');
      expect(response.body.summary).toHaveProperty('usageByType');
    });
  });

  describe('POST /api/usage/reset', () => {
    it('should reset token balance for authorized user', async () => {
      // Make user an OWNER (already set in beforeEach)
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: { role: 'OWNER' }
      });

      tokenMeteringService.resetTokensForNewPeriod.mockResolvedValue({
        currentBalance: 1000,
        totalAllocated: 1000,
        lastResetAt: new Date()
      });

      const response = await request(app)
        .post('/api/usage/reset')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Token balance reset successfully');
      expect(response.body).toHaveProperty('tokenBalance');
      expect(response.body.tokenBalance.current).toBe(1000);
    });

    it('should deny access for non-authorized user', async () => {
      // Change user role to USER
      await prisma.user.update({
        where: { id: userId },
        data: { role: 'USER' }
      });

      const response = await request(app)
        .post('/api/usage/reset')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(403);

      expect(response.body).toHaveProperty('error', 'Insufficient permissions');
      expect(response.body.message).toContain('Only administrators can reset token balances');
    });
  });
});