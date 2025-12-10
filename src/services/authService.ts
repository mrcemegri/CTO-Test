import { SubscriptionStatus, UserRole } from '@prisma/client';
import prisma from '../lib/prisma';
import { signToken } from '../lib/jwt';
import { AppError } from '../middleware/errorHandler';
import { hashPassword, verifyPassword } from '../utils/password';
import slugify from '../utils/slugify';

interface RegisterInput {
  tenantName: string;
  email: string;
  password: string;
  name?: string;
}

interface LoginInput {
  tenantSlug: string;
  email: string;
  password: string;
}

const sanitizeUser = (user: { id: string; tenantId: string; email: string; role: UserRole; name: string | null }) => ({
  id: user.id,
  tenantId: user.tenantId,
  email: user.email,
  role: user.role,
  name: user.name,
});

const createTenantSlug = async (tenantName: string): Promise<string> => {
  const baseSlug = slugify(tenantName) || `tenant-${Date.now()}`;
  let slug = baseSlug;
  let counter = 1;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await prisma.tenant.findUnique({ where: { slug } });
    if (!existing) {
      return slug;
    }
    slug = `${baseSlug}-${counter}`;
    counter += 1;
  }
};

class AuthService {
  async registerOwner(input: RegisterInput) {
    const { tenantName, email, password, name } = input;

    const tenantSlug = await createTenantSlug(tenantName);

    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: tenantName,
          slug: tenantSlug,
        },
      });

      const passwordHash = await hashPassword(password);

      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email: email.toLowerCase(),
          passwordHash,
          role: UserRole.OWNER,
          name,
        },
      });

      await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          plan: 'trial',
          status: SubscriptionStatus.TRIALING,
        },
      });

      await tx.tokenLedger.create({
        data: {
          tenantId: tenant.id,
          delta: 0,
          reason: 'Tenant created',
        },
      });

      return { tenant, user };
    });

    const token = signToken({ userId: result.user.id, tenantId: result.tenant.id, role: result.user.role });

    return {
      token,
      tenant: {
        id: result.tenant.id,
        name: result.tenant.name,
        slug: result.tenant.slug,
      },
      user: sanitizeUser(result.user),
    };
  }

  async login(input: LoginInput) {
    const { tenantSlug, email, password } = input;

    const tenant = await prisma.tenant.findUnique({ where: { slug: tenantSlug } });
    if (!tenant) {
      throw new AppError('Invalid credentials', 401);
    }

    const user = await prisma.user.findUnique({
      where: {
        tenantId_email: {
          tenantId: tenant.id,
          email: email.toLowerCase(),
        },
      },
    });

    if (!user) {
      throw new AppError('Invalid credentials', 401);
    }

    const passwordMatch = await verifyPassword(password, user.passwordHash);
    if (!passwordMatch) {
      throw new AppError('Invalid credentials', 401);
    }

    const token = signToken({ userId: user.id, tenantId: tenant.id, role: user.role });

    return {
      token,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
      },
      user: sanitizeUser(user),
    };
  }
}

const authService = new AuthService();

export default authService;
