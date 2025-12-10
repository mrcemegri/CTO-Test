const { prisma } = require('./database');
const { logger } = require('../utils/logger');

class TokenMeteringService {
  constructor() {
    this.USAGE_MULTIPLIERS = {
      API_CALL: 1,
      MINUTE_USAGE: 10, // 10 tokens per minute
      STORAGE: 5, // 5 tokens per MB
      OTHER: 1
    };
  }

  /**
   * Record usage and deduct tokens from tenant balance
   * @param {string} tenantId - Tenant ID
   * @param {string} userId - User ID (optional)
   * @param {string} usageType - Type of usage
   * @param {number} amount - Amount of usage (e.g., minutes, API calls)
   * @param {Object} metadata - Additional context
   * @returns {Object} Usage result with remaining balance
   */
  async recordUsage(tenantId, userId, usageType, amount, metadata = {}) {
    return await prisma.$transaction(async (tx) => {
      // Get current token balance
      const tokenBalance = await tx.tokenBalance.findUnique({
        where: { tenantId }
      });

      if (!tokenBalance) {
        throw new Error('Token balance not found for tenant');
      }

      // Calculate tokens to deduct
      const tokensToDeduct = this.calculateTokenCost(usageType, amount);
      
      // Check if tenant has sufficient tokens
      if (tokenBalance.currentBalance < tokensToDeduct) {
        throw new Error(`Insufficient tokens. Required: ${tokensToDeduct}, Available: ${tokenBalance.currentBalance}`);
      }

      // Create usage record
      const usageRecord = await tx.usageRecord.create({
        data: {
          tenantId,
          userId: userId || null,
          type: usageType,
          amount: tokensToDeduct,
          metadata
        }
      });

      // Update token balance
      const updatedBalance = await tx.tokenBalance.update({
        where: { tenantId },
        data: {
          currentBalance: tokenBalance.currentBalance - tokensToDeduct
        }
      });

      // Create token transaction record
      await tx.tokenTransaction.create({
        data: {
          tenantId,
          tokenBalanceId: tokenBalance.id,
          type: 'USAGE',
          amount: -tokensToDeduct,
          description: `${usageType} usage: ${amount}`,
          referenceId: usageRecord.id
        }
      });

      logger.info(`Usage recorded for tenant ${tenantId}: ${usageType} x${amount} (${tokensToDeduct} tokens). Remaining: ${updatedBalance.currentBalance}`);

      return {
        usageRecord,
        remainingBalance: updatedBalance.currentBalance,
        tokensDeducted: tokensToDeduct,
        hasSufficientTokens: updatedBalance.currentBalance > 0
      };
    });
  }

  /**
   * Check if tenant can perform usage without deducting tokens
   * @param {string} tenantId - Tenant ID
   * @param {string} usageType - Type of usage
   * @param {number} amount - Amount of usage
   * @returns {boolean} Whether usage is allowed
   */
  async canPerformUsage(tenantId, usageType, amount) {
    const tokenBalance = await prisma.tokenBalance.findUnique({
      where: { tenantId }
    });

    if (!tokenBalance) {
      return false;
    }

    const tokensToDeduct = this.calculateTokenCost(usageType, amount);
    return tokenBalance.currentBalance >= tokensToDeduct;
  }

  /**
   * Get current token balance and usage statistics for a tenant
   * @param {string} tenantId - Tenant ID
   * @returns {Object} Token balance and usage info
   */
  async getTokenInfo(tenantId) {
    const [tokenBalance, recentUsage, currentPeriod] = await Promise.all([
      prisma.tokenBalance.findUnique({
        where: { tenantId }
      }),
      this.getRecentUsage(tenantId, 30), // Last 30 days
      this.getCurrentPeriod(tenantId)
    ]);

    return {
      currentBalance: tokenBalance?.currentBalance || 0,
      totalAllocated: tokenBalance?.totalAllocated || 0,
      lastResetAt: tokenBalance?.lastResetAt,
      recentUsage,
      currentPeriod,
      canMakeCall: tokenBalance ? tokenBalance.currentBalance >= this.USAGE_MULTIPLIERS.API_CALL : false,
      canMakeMinuteCall: tokenBalance ? tokenBalance.currentBalance >= this.USAGE_MULTIPLIERS.MINUTE_USAGE : false
    };
  }

  /**
   * Get usage history for a tenant
   * @param {string} tenantId - Tenant ID
   * @param {number} days - Number of days to look back
   * @returns {Array} Usage records
   */
  async getRecentUsage(tenantId, days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    return await prisma.usageRecord.findMany({
      where: {
        tenantId,
        createdAt: {
          gte: since
        }
      },
      orderBy: {
        createdAt: 'desc'
      },
      take: 100
    });
  }

  /**
   * Get current period usage statistics
   * @param {string} tenantId - Tenant ID
   * @returns {Object} Period usage info
   */
  async getCurrentPeriod(tenantId) {
    const subscription = await prisma.subscription.findUnique({
      where: { tenantId }
    });

    if (!subscription) {
      return null;
    }

    const usage = await prisma.usageRecord.aggregate({
      where: {
        tenantId,
        createdAt: {
          gte: subscription.currentPeriodStart,
          lte: subscription.currentPeriodEnd
        }
      },
      _sum: {
        amount: true
      },
      _count: {
        id: true
      }
    });

    const transactions = await prisma.tokenTransaction.aggregate({
      where: {
        tenantId,
        createdAt: {
          gte: subscription.currentPeriodStart,
          lte: subscription.currentPeriodEnd
        }
      },
      _sum: {
        amount: true
      }
    });

    return {
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      totalTokensUsed: usage._sum.amount || 0,
      totalTransactions: usage._count,
      totalAllocated: transactions._sum.amount || 0,
      planTier: subscription.planTier,
      status: subscription.status
    };
  }

  /**
   * Reset token balance for new billing period
   * @param {string} tenantId - Tenant ID
   * @returns {Object} New token balance
   */
  async resetTokensForNewPeriod(tenantId) {
    const subscription = await prisma.subscription.findUnique({
      where: { tenantId }
    });

    if (!subscription) {
      throw new Error('No subscription found for tenant');
    }

    const { PLAN_CONFIGS } = require('./stripe');
    const planConfig = PLAN_CONFIGS[subscription.planTier];
    
    if (!planConfig) {
      throw new Error(`Invalid plan tier: ${subscription.planTier}`);
    }

    return await prisma.$transaction(async (tx) => {
      const tokenBalance = await tx.tokenBalance.update({
        where: { tenantId },
        data: {
          currentBalance: planConfig.tokenAllocation,
          totalAllocated: planConfig.tokenAllocation,
          lastResetAt: new Date()
        }
      });

      // Create allocation transaction
      await tx.tokenTransaction.create({
        data: {
          tenantId,
          tokenBalanceId: tokenBalance.id,
          type: 'ALLOCATION',
          amount: planConfig.tokenAllocation,
          description: `${subscription.planTier} plan token reset`,
          referenceId: `reset_${Date.now()}`
        }
      });

      logger.info(`Token balance reset for tenant ${tenantId}: ${planConfig.tokenAllocation} tokens allocated`);
      return tokenBalance;
    });
  }

  /**
   * Add tokens to tenant balance (manual adjustment or top-up)
   * @param {string} tenantId - Tenant ID
   * @param {number} amount - Amount of tokens to add
   * @param {string} description - Reason for adjustment
   * @returns {Object} Updated token balance
   */
  async addTokens(tenantId, amount, description = 'Manual token adjustment') {
    return await prisma.$transaction(async (tx) => {
      const tokenBalance = await tx.tokenBalance.update({
        where: { tenantId },
        data: {
          currentBalance: {
            increment: amount
          },
          totalAllocated: {
            increment: amount
          }
        }
      });

      await tx.tokenTransaction.create({
        data: {
          tenantId,
          tokenBalanceId: tokenBalance.id,
          type: 'ADJUSTMENT',
          amount: amount,
          description,
          referenceId: `adjustment_${Date.now()}`
        }
      });

      logger.info(`Added ${amount} tokens to tenant ${tenantId}. New balance: ${tokenBalance.currentBalance}`);
      return tokenBalance;
    });
  }

  /**
   * Calculate token cost based on usage type and amount
   * @param {string} usageType - Type of usage
   * @param {number} amount - Amount of usage
   * @returns {number} Token cost
   */
  calculateTokenCost(usageType, amount) {
    const multiplier = this.USAGE_MULTIPLIERS[usageType] || this.USAGE_MULTIPLIERS.OTHER;
    return Math.ceil(amount * multiplier);
  }

  /**
   * Get token transaction history
   * @param {string} tenantId - Tenant ID
   * @param {number} limit - Number of transactions to fetch
   * @returns {Array} Token transactions
   */
  async getTransactionHistory(tenantId, limit = 50) {
    return await prisma.tokenTransaction.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  }
}

module.exports = {
  TokenMeteringService,
  tokenMeteringService: new TokenMeteringService()
};