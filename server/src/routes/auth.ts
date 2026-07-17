import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { prisma } from '../db/client';
import { authenticate, AuthenticatedRequest } from '../middleware/authenticate';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'demo_jwt_secret';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'demo_jwt_refresh_secret';

const DEMO_USERS = {
  'safety.officer@sentinelai.demo': {
    password: 'password123',
    fullName: 'Maya Chen',
    role: 'EHS_MANAGER',
    plantId: 'demo-plant',
    worker: { id: 'demo-worker', badgeNumber: 'SO-001' }
  },
  'admin@sentinelai.demo': {
    password: 'admin',
    fullName: 'Aarav Singh',
    role: 'ADMIN',
    plantId: 'demo-plant',
    worker: { id: 'demo-admin-worker', badgeNumber: 'ADM-001' }
  }
} as const;

function isDatabaseUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return [
    'p1001',
    "can't reach database server",
    'econnrefused',
    'connection refused',
    'connection terminated',
    'connect timeout'
  ].some((fragment) => message.includes(fragment));
}

function createAuthResponse(user: { id: string; email: string; fullName: string; role: string; plantId: string; worker: { id: string; badgeNumber: string } | null }) {
  const accessToken = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      plantId: user.plantId,
      fullName: user.fullName
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  const refreshToken = jwt.sign(
    {
      id: user.id,
      version: 0
    },
    JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      plantId: user.plantId,
      worker: user.worker
    }
  };
}

router.post('/login', async (req: Request, res: Response) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Email and password are required' } });
    return;
  }

  const normalizedEmail = email.toLowerCase().trim();
  const demoUser = DEMO_USERS[normalizedEmail as keyof typeof DEMO_USERS];

  if (demoUser && demoUser.password === password) {
    const authUser = {
      id: normalizedEmail,
      email: normalizedEmail,
      fullName: demoUser.fullName,
      role: demoUser.role,
      plantId: demoUser.plantId,
      worker: demoUser.worker
    };

    const authResponse = createAuthResponse(authUser);
    res.json(authResponse);
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { worker: true }
    });

    if (!user || !user.isActive) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid credentials or inactive user' } });
      return;
    }

    let isMatch = false;
    if (user.passwordHash === '$2b$12$demoHashPlaceholderDoNotUseInProd') {
      isMatch = password === 'password123' || password === 'admin';
    } else if (user.passwordHash.startsWith('$2b$')) {
      try {
        isMatch = bcrypt.compareSync(password, user.passwordHash);
      } catch (e) {
        isMatch = user.passwordHash === password;
      }
    } else {
      isMatch = user.passwordHash === password;
    }

    if (!isMatch) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid credentials' } });
      return;
    }

    const authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      plantId: user.plantId,
      worker: user.worker ? { id: user.worker.id, badgeNumber: user.worker.badgeNumber } : null
    };

    try {
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() }
      });
    } catch (error) {
      if (!isDatabaseUnavailableError(error)) {
        throw error;
      }
    }

    const authResponse = createAuthResponse(authUser);
    res.json(authResponse);

  } catch (error) {
    console.error('Login error:', error);

    if (isDatabaseUnavailableError(error)) {
      res.status(503).json({ error: { code: 'SERVICE_UNAVAILABLE', message: 'Database unavailable. Please try again later.' } });
      return;
    }

    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
  }
});

router.post('/refresh', async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Refresh token is required' } });
    return;
  }

  try {
    const decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as any;
    const user = await prisma.user.findUnique({
      where: { id: decoded.id }
    });

    if (!user || !user.isActive || user.refreshTokenVersion !== decoded.version) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or revoked refresh token' } });
      return;
    }

    const accessToken = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        plantId: user.plantId,
        fullName: user.fullName
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    const newRefreshToken = jwt.sign(
      {
        id: user.id,
        version: user.refreshTokenVersion
      },
      JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      accessToken,
      refreshToken: newRefreshToken
    });
  } catch (error) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid refresh token' } });
  }
});

router.post('/logout', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
    return;
  }

  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: { refreshTokenVersion: { increment: 1 } }
    });

    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to logout' } });
  }
});

router.get('/me', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { worker: true }
    });

    if (!user) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
      return;
    }

    res.json({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      plantId: user.plantId,
      worker: user.worker ? { id: user.worker.id, badgeNumber: user.worker.badgeNumber } : null
    });
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch profile' } });
  }
});

export default router;
