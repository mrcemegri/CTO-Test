import { Router } from 'express';
import { z } from 'zod';
import authService from '../services/authService';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

const registerSchema = z.object({
  tenantName: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1).optional(),
});

router.post('/register', async (req, res, next) => {
  try {
    const payload = registerSchema.parse(req.body);
    const response = await authService.registerOwner(payload);
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
});

const loginSchema = z.object({
  tenantSlug: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
});

router.post('/login', async (req, res, next) => {
  try {
    const payload = loginSchema.parse(req.body);
    const response = await authService.login(payload);
    res.json(response);
  } catch (error) {
    next(error);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({
    message: 'Authenticated request successful',
    user: req.user,
    tenant: req.tenant,
  });
});

export default router;
