const express = require('express');
const Joi = require('joi');
const { authMiddleware, requireTenant } = require('../middleware/auth');
const { tokenMeteringService } = require('../services/tokenMetering');
const { prisma } = require('../services/database');
const { logger } = require('../utils/logger');

const router = express.Router();

// Validation schemas
const usageSchema = Joi.object({
  type: Joi.string().valid('API_CALL', 'MINUTE_USAGE', 'STORAGE', 'OTHER').required(),
  amount: Joi.number().positive().required(),
  metadata: Joi.object().optional()
});

const simulateUsageSchema = Joi.object({
  endpoint: Joi.string().optional(),
  method: Joi.string().optional(),
  duration: Joi.number().positive().optional()
});

// Record usage
router.post('/record', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { error, value } = usageSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        message: error.details[0].message
      });
    }

    const { type, amount, metadata } = value;
    const { tenantId, userId } = req.user;

    // Check if tenant has sufficient tokens before recording
    const canPerform = await tokenMeteringService.canPerformUsage(tenantId, type, amount);
    
    if (!canPerform) {
      return res.status(402).json({
        error: 'Insufficient tokens',
        message: 'Not enough tokens to perform this action'
      });
    }

    const result = await tokenMeteringService.recordUsage(
      tenantId,
      userId,
      type,
      amount,
      metadata
    );

    res.json({
      message: 'Usage recorded successfully',
      usage: {
        id: result.usageRecord.id,
        type,
        amount,
        tokensDeducted: result.tokensDeducted
      },
      tokenBalance: {
        remaining: result.remainingBalance,
        hasSufficientTokens: result.hasSufficientTokens
      }
    });
  } catch (error) {
    logger.error('Error recording usage:', error);
    res.status(500).json({
      error: 'Usage recording failed',
      message: 'An error occurred while recording usage'
    });
  }
});

// Check usage allowance
router.post('/check', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { error, value } = usageSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        message: error.details[0].message
      });
    }

    const { type, amount } = value;
    const { tenantId } = req.user;

    const canPerform = await tokenMeteringService.canPerformUsage(tenantId, type, amount);
    const tokenInfo = await tokenMeteringService.getTokenInfo(tenantId);
    
    const tokensRequired = tokenMeteringService.calculateTokenCost(type, amount);

    res.json({
      canPerform,
      tokensRequired,
      currentBalance: tokenInfo.currentBalance,
      message: canPerform ? 'Sufficient tokens available' : 'Insufficient tokens'
    });
  } catch (error) {
    logger.error('Error checking usage allowance:', error);
    res.status(500).json({
      error: 'Usage check failed',
      message: 'An error occurred while checking usage allowance'
    });
  }
});

// Get current token balance and usage info
router.get('/balance', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { tenantId } = req.user;
    const tokenInfo = await tokenMeteringService.getTokenInfo(tenantId);

    res.json({
      tokenBalance: {
        current: tokenInfo.currentBalance,
        totalAllocated: tokenInfo.totalAllocated,
        lastResetAt: tokenInfo.lastResetAt
      },
      usage: {
        canMakeApiCall: tokenInfo.canMakeCall,
        canMakeMinuteCall: tokenInfo.canMakeMinuteCall,
        recentUsage: tokenInfo.recentUsage
      },
      currentPeriod: tokenInfo.currentPeriod
    });
  } catch (error) {
    logger.error('Error fetching token balance:', error);
    res.status(500).json({
      error: 'Balance fetch failed',
      message: 'An error occurred while fetching token balance'
    });
  }
});

// Get usage history
router.get('/history', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { tenantId } = req.user;
    const days = parseInt(req.query.days) || 30;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    const [usageRecords, total] = await Promise.all([
      prisma.usageRecord.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      }),
      prisma.usageRecord.count({
        where: { tenantId }
      })
    ]);

    res.json({
      usageRecords: usageRecords.map(record => ({
        id: record.id,
        type: record.type,
        amount: record.amount,
        metadata: record.metadata,
        createdAt: record.createdAt
      })),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error('Error fetching usage history:', error);
    res.status(500).json({
      error: 'Usage history fetch failed',
      message: 'An error occurred while fetching usage history'
    });
  }
});

// Get token transaction history
router.get('/transactions', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { tenantId } = req.user;
    const limit = parseInt(req.query.limit) || 50;

    const transactions = await tokenMeteringService.getTransactionHistory(tenantId, limit);

    res.json({
      transactions: transactions.map(transaction => ({
        id: transaction.id,
        type: transaction.type,
        amount: transaction.amount,
        description: transaction.description,
        referenceId: transaction.referenceId,
        createdAt: transaction.createdAt
      }))
    });
  } catch (error) {
    logger.error('Error fetching transaction history:', error);
    res.status(500).json({
      error: 'Transaction history fetch failed',
      message: 'An error occurred while fetching transaction history'
    });
  }
});

// Simulate API usage (for testing/demo purposes)
router.post('/simulate', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { error, value } = simulateUsageSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        message: error.details[0].message
      });
    }

    const { endpoint, method, duration } = value;
    const { tenantId, userId } = req.user;

    // Simulate API call usage
    const apiCallUsage = await tokenMeteringService.recordUsage(
      tenantId,
      userId,
      'API_CALL',
      1,
      {
        endpoint: endpoint || '/api/test',
        method: method || 'GET',
        simulated: true
      }
    );

    let minuteUsage = null;
    if (duration && duration > 0) {
      // Simulate minute usage
      minuteUsage = await tokenMeteringService.recordUsage(
        tenantId,
        userId,
        'MINUTE_USAGE',
        duration,
        {
          endpoint: endpoint || '/api/test',
          method: method || 'GET',
          duration,
          simulated: true
        }
      );
    }

    const tokenInfo = await tokenMeteringService.getTokenInfo(tenantId);

    res.json({
      message: 'Usage simulation completed',
      usage: {
        apiCall: {
          recorded: true,
          tokensDeducted: apiCallUsage.tokensDeducted
        },
        minuteUsage: minuteUsage ? {
          recorded: true,
          tokensDeducted: minuteUsage.tokensDeducted,
          duration
        } : null
      },
      remainingBalance: apiCallUsage.remainingBalance,
      usageBreakdown: tokenInfo.recentUsage
    });
  } catch (error) {
    logger.error('Error simulating usage:', error);
    res.status(500).json({
      error: 'Usage simulation failed',
      message: 'An error occurred while simulating usage'
    });
  }
});

// Get usage statistics
router.get('/stats', authMiddleware, requireTenant, async (req, res) => {
  try {
    const { tenantId } = req.user;
    const days = parseInt(req.query.days) || 30;
    
    const tokenInfo = await tokenMeteringService.getTokenInfo(tenantId);
    const recentUsage = await tokenMeteringService.getRecentUsage(tenantId, days);

    // Calculate usage breakdown by type
    const usageByType = recentUsage.reduce((acc, usage) => {
      acc[usage.type] = (acc[usage.type] || 0) + usage.amount;
      return acc;
    }, {});

    // Calculate daily usage for the last 7 days
    const dailyUsage = {};
    for (let i = 0; i < 7; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      dailyUsage[dateStr] = 0;
    }

    recentUsage.forEach(usage => {
      const dateStr = usage.createdAt.toISOString().split('T')[0];
      if (dailyUsage.hasOwnProperty(dateStr)) {
        dailyUsage[dateStr] += usage.amount;
      }
    });

    res.json({
      summary: {
        totalTokensUsed: tokenInfo.currentPeriod?.totalTokensUsed || 0,
        remainingTokens: tokenInfo.currentBalance,
        totalApiCalls: usageByType.API_CALL || 0,
        totalMinutes: usageByType.MINUTE_USAGE || 0,
        usageByType
      },
      dailyUsage: Object.entries(dailyUsage)
        .map(([date, tokens]) => ({ date, tokens }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      period: tokenInfo.currentPeriod
    });
  } catch (error) {
    logger.error('Error fetching usage stats:', error);
    res.status(500).json({
      error: 'Usage stats fetch failed',
      message: 'An error occurred while fetching usage statistics'
    });
  }
});

// Reset token balance (admin only, for testing)
router.post('/reset', authMiddleware, requireTenant, async (req, res) => {
  try {
    // This should be restricted to admin users only
    if (req.user.role !== 'ADMIN' && req.user.role !== 'OWNER') {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'Only administrators can reset token balances'
      });
    }

    const { tenantId } = req.user;
    
    // Reset tokens for new billing period
    const tokenBalance = await tokenMeteringService.resetTokensForNewPeriod(tenantId);

    res.json({
      message: 'Token balance reset successfully',
      tokenBalance: {
        current: tokenBalance.currentBalance,
        totalAllocated: tokenBalance.totalAllocated,
        lastResetAt: tokenBalance.lastResetAt
      }
    });
  } catch (error) {
    logger.error('Error resetting token balance:', error);
    res.status(500).json({
      error: 'Token reset failed',
      message: 'An error occurred while resetting token balance'
    });
  }
});

module.exports = router;