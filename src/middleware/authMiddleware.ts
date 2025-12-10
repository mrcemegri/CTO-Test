import type { NextFunction, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { verifyToken } from '../lib/jwt';
import { AppError } from './errorHandler';

const buildUnauthorizedError = () => new AppError('Unauthorized', 401);

export const authenticate = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(buildUnauthorizedError());
    return;
  }

  const token = header.replace('Bearer ', '');

  try {
    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { tenant: true },
    });

    if (!user || user.tenantId !== payload.tenantId) {
      next(buildUnauthorizedError());
      return;
    }

    req.user = {
      id: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
      name: user.name,
    };

    req.tenant = {
      id: user.tenant.id,
      name: user.tenant.name,
      slug: user.tenant.slug,
      createdAt: user.tenant.createdAt,
      updatedAt: user.tenant.updatedAt,
    };

    next();
  } catch {
    next(buildUnauthorizedError());
  }
};
