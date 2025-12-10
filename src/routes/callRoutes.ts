import { Router } from 'express';
import { z } from 'zod';
import { CallDirection, CallStatus } from '@prisma/client';
import { authenticate } from '../middleware/authMiddleware';
import prisma from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const calls = await prisma.call.findMany({
      where: { tenantId: req.user!.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    res.json({ data: calls });
  } catch (error) {
    next(error);
  }
});

const createCallSchema = z.object({
  toNumber: z.string().min(5),
  fromNumber: z.string().min(5).optional(),
  direction: z.nativeEnum(CallDirection).optional().default(CallDirection.OUTBOUND),
});

router.post('/', async (req, res, next) => {
  try {
    const payload = createCallSchema.parse(req.body);

    const call = await prisma.call.create({
      data: {
        tenantId: req.user!.tenantId,
        userId: req.user!.id,
        direction: payload.direction,
        status: CallStatus.INITIATED,
        fromNumber: payload.fromNumber ?? 'pending',
        toNumber: payload.toNumber,
        metadata: {
          note: 'Call orchestration pipeline not yet implemented. This is a placeholder record.',
        },
      },
    });

    res.status(202).json({
      message: 'Call request accepted. Execution handled by upcoming telephony workers.',
      call,
    });
  } catch (error) {
    next(error);
  }
});

const updateStatusSchema = z.object({
  status: z.nativeEnum(CallStatus),
});

router.patch('/:callId/status', async (req, res, next) => {
  try {
    const { callId } = req.params;
    const payload = updateStatusSchema.parse(req.body);

    const existing = await prisma.call.findUnique({ where: { id: callId } });
    if (!existing || existing.tenantId !== req.user!.tenantId) {
      throw new AppError('Call not found', 404);
    }

    const updated = await prisma.call.update({
      where: { id: callId },
      data: { status: payload.status },
    });

    res.json({ message: 'Call status updated (stubbed)', call: updated });
  } catch (error) {
    next(error);
  }
});

export default router;
