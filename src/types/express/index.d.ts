import type { Tenant, UserRole } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        tenantId: string;
        email: string;
        role: UserRole;
        name?: string | null;
      };
      tenant?: Pick<Tenant, 'id' | 'name' | 'slug' | 'createdAt' | 'updatedAt'>;
    }
  }
}

export {};
