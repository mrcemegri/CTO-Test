import { signToken, verifyToken } from '../lib/jwt';
import type { UserRole } from '@prisma/client';

describe('JWT helper', () => {
  it('signs and verifies a token payload', () => {
    const payload = { userId: 'user-123', tenantId: 'tenant-abc', role: 'ADMIN' as UserRole };
    const token = signToken(payload, '1h');
    const decoded = verifyToken(token);

    expect(decoded.userId).toBe(payload.userId);
    expect(decoded.tenantId).toBe(payload.tenantId);
    expect(decoded.role).toBe(payload.role);
  });
});
