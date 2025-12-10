import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authMiddleware';
import slugify from '../utils/slugify';
import { AppError } from '../middleware/errorHandler';
import { twilioConfig } from '../integrations/twilio';
import { openAIConfig } from '../integrations/openai';

const router = Router();

router.use(authenticate);

router.get('/', async (req, res) => {
  res.json({
    tenant: req.tenant,
    integrations: {
      twilio: { configured: twilioConfig.isConfigured },
      openAI: { configured: openAIConfig.isConfigured },
    },
  });
});

const updateSchema = z.object({
  name: z.string().min(3).optional(),
  slug: z.string().min(3).regex(/^[a-z0-9-]+$/).optional(),
});

router.put('/', async (req, res, next) => {
  try {
    const payload = updateSchema.parse(req.body);

    const nextSlug = payload.slug ? slugify(payload.slug) : undefined;

    if (!payload.name && !nextSlug) {
      throw new AppError('Provide at least one setting to update', 400);
    }

    const tenant = await prisma.tenant.update({
      where: { id: req.user!.tenantId },
      data: {
        ...(payload.name ? { name: payload.name } : {}),
        ...(nextSlug ? { slug: nextSlug } : {}),
      },
    });

    res.json({ tenant });
  } catch (error) {
    next(error);
  }
});

export default router;
