import { Router } from 'express';
import { CallStatus } from '@prisma/client';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.use(authenticate);

router.get('/summary', async (req, res, next) => {
  try {
    const tenantId = req.user!.tenantId;

    const [totalCalls, completedCalls, tokenDelta, activeSubscription] = await Promise.all([
      prisma.call.count({ where: { tenantId } }),
      prisma.call.count({ where: { tenantId, status: CallStatus.COMPLETED } }),
      prisma.tokenLedger.aggregate({
        where: { tenantId },
        _sum: { delta: true },
      }),
      prisma.subscription.findFirst({ where: { tenantId }, orderBy: { createdAt: 'desc' } }),
    ]);

    res.json({
      totalCalls,
      completedCalls,
      consumedTokens: Math.abs(tokenDelta._sum.delta ?? 0),
      activeSubscription,
      message: 'Analytics pipeline stubbed. Replace with data warehouse queries later.',
    });
  } catch (error) {
    next(error);
  }
});

export default router;
