import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';
import env from '../config/env';

export interface AuthTokenPayload extends JwtPayload {
  userId: string;
  tenantId: string;
  role: UserRole;
}

export const signToken = (
  payload: AuthTokenPayload,
  expiresIn: SignOptions['expiresIn'] = '24h',
): string => {
  const options: SignOptions = { expiresIn };
  return jwt.sign(payload, env.JWT_SECRET, options);
};

export const verifyToken = (token: string): AuthTokenPayload => {
  return jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
};
