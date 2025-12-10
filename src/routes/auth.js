const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const { prisma } = require('../services/database');
const { authMiddleware, requireTenant } = require('../middleware/auth');
const { logger } = require('../utils/logger');

const router = express.Router();

// Validation schemas
const registerSchema = Joi.object({
  name: Joi.string().required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required()
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

// Register new tenant and user
router.post('/register', async (req, res) => {
  try {
    const { error, value } = registerSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        message: error.details[0].message
      });
    }

    const { name, email, password } = value;

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return res.status(409).json({
        error: 'User already exists',
        message: 'A user with this email already exists'
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create tenant and user in transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create tenant
      const tenant = await tx.tenant.create({
        data: {
          name,
          email
        }
      });

      // Create user
      const user = await tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          role: 'OWNER',
          tenantId: tenant.id
        }
      });

      // Create initial token balance
      const tokenBalance = await tx.tokenBalance.create({
        data: {
          tenantId: tenant.id,
          currentBalance: 0, // Will be allocated when subscription is created
          totalAllocated: 0
        }
      });

      return { tenant, user, tokenBalance };
    });

    // Generate JWT token
    const token = jwt.sign(
      { userId: result.user.id, tenantId: result.tenant.id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    logger.info(`New tenant registered: ${result.tenant.id}`);

    res.status(201).json({
      message: 'Registration successful',
      token,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        role: result.user.role
      },
      tenant: {
        id: result.tenant.id,
        name: result.tenant.name,
        email: result.tenant.email
      }
    });
  } catch (error) {
    logger.error('Registration error:', error);
    res.status(500).json({
      error: 'Registration failed',
      message: 'An error occurred during registration'
    });
  }
});

// Login user
router.post('/login', async (req, res) => {
  try {
    const { error, value } = loginSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        message: error.details[0].message
      });
    }

    const { email, password } = value;

    // Find user with tenant info
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        tenant: {
          include: {
            subscription: true,
            tokenBalance: true
          }
        }
      }
    });

    if (!user) {
      return res.status(401).json({
        error: 'Invalid credentials',
        message: 'Email or password is incorrect'
      });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({
        error: 'Invalid credentials',
        message: 'Email or password is incorrect'
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, tenantId: user.tenantId },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    logger.info(`User logged in: ${user.id}`);

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        email: user.tenant.email,
        subscription: user.tenant.subscription ? {
          planTier: user.tenant.subscription.planTier,
          status: user.tenant.subscription.status,
          currentPeriodEnd: user.tenant.subscription.currentPeriodEnd
        } : null,
        tokenBalance: user.tenant.tokenBalance ? {
          currentBalance: user.tenant.tokenBalance.currentBalance,
          totalAllocated: user.tenant.tokenBalance.totalAllocated
        } : { currentBalance: 0, totalAllocated: 0 }
      }
    });
  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({
      error: 'Login failed',
      message: 'An error occurred during login'
    });
  }
});

// Get current user profile
router.get('/profile', authMiddleware, requireTenant, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        tenant: {
          include: {
            subscription: true,
            tokenBalance: true,
            invoices: {
              orderBy: { createdAt: 'desc' },
              take: 5
            }
          }
        }
      }
    });

    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'User profile could not be found'
      });
    }

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt
      },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        email: user.tenant.email,
        domain: user.tenant.domain,
        subscription: user.tenant.subscription ? {
          id: user.tenant.subscription.id,
          planTier: user.tenant.subscription.planTier,
          status: user.tenant.subscription.status,
          currentPeriodStart: user.tenant.subscription.currentPeriodStart,
          currentPeriodEnd: user.tenant.subscription.currentPeriodEnd,
          cancelAtPeriodEnd: user.tenant.subscription.cancelAtPeriodEnd
        } : null,
        tokenBalance: user.tenant.tokenBalance ? {
          currentBalance: user.tenant.tokenBalance.currentBalance,
          totalAllocated: user.tenant.tokenBalance.totalAllocated,
          lastResetAt: user.tenant.tokenBalance.lastResetAt
        } : null,
        recentInvoices: user.tenant.invoices.map(invoice => ({
          id: invoice.id,
          amount: invoice.amount,
          currency: invoice.currency,
          status: invoice.status,
          paidAt: invoice.paidAt,
          createdAt: invoice.createdAt
        }))
      }
    });
  } catch (error) {
    logger.error('Profile fetch error:', error);
    res.status(500).json({
      error: 'Profile fetch failed',
      message: 'An error occurred while fetching profile'
    });
  }
});

// Refresh token
router.post('/refresh', authMiddleware, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id }
    });

    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'User could not be found'
      });
    }

    // Generate new token
    const token = jwt.sign(
      { userId: user.id, tenantId: user.tenantId },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Token refreshed',
      token
    });
  } catch (error) {
    logger.error('Token refresh error:', error);
    res.status(500).json({
      error: 'Token refresh failed',
      message: 'An error occurred while refreshing token'
    });
  }
});

module.exports = router;