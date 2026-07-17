import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/rbac';
import { tenantScope } from '../middleware/tenantScope';
import { auditLogger, AuditRequest } from '../middleware/auditLog';
import { demoUsers, isDatabaseUnavailableError } from '../demoData';

const router = Router();

router.use(authenticate);
router.use(tenantScope);
router.use(auditLogger);

router.get('/', authorize(['ADMIN', 'EHS_MANAGER']), async (req: any, res: Response) => {
  const { role, isActive } = req.query;

  try {
    const filters: any = {};
    if (role) filters.role = role;
    if (isActive !== undefined) filters.isActive = isActive === 'true';

    const users = await prisma.user.findMany({
      where: req.tenantWhere(filters),
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        phone: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true
      }
    });

    res.json(users);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      res.json(demoUsers);
      return;
    }
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch users' } });
  }
});

router.post('/', authorize(['ADMIN']), async (req: AuditRequest, res: Response) => {
  const { email, password, fullName, role, phone } = req.body;
  if (!email || !password || !fullName) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Email, password, and fullName are required' } });
    return;
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() }
    });

    if (existing) {
      res.status(409).json({ error: { code: 'CONFLICT', message: 'User with this email already exists' } });
      return;
    }

    const passwordHash = bcrypt.hashSync(password, 12);
    const user = await prisma.user.create({
      data: {
        plantId: req.user!.plantId,
        email: email.toLowerCase().trim(),
        passwordHash,
        fullName,
        role: role || 'OPERATOR',
        phone: phone || null,
        isActive: true
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        phone: true,
        isActive: true,
        createdAt: true
      }
    });

    req.auditInfo = {
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user.id,
      afterState: user
    };

    res.json(user);
  } catch (error) {
    console.error('Failed to create user:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create user' } });
  }
});

router.get('/:userId', async (req: any, res: Response) => {
  const { userId } = req.params;

  if (req.user!.role !== 'ADMIN' && req.user!.id !== userId) {
    res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Access denied' } });
    return;
  }

  try {
    const user = await prisma.user.findFirst({
      where: req.tenantWhere({ id: userId }),
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        phone: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true
      }
    });

    if (!user) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
      return;
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch user' } });
  }
});

router.patch('/:userId', authorize(['ADMIN']), async (req: AuditRequest, res: Response) => {
  const { userId } = req.params;
  const { fullName, role, phone, isActive } = req.body;

  try {
    const existing = await prisma.user.findFirst({
      where: (req as any).tenantWhere({ id: userId })
    });

    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        fullName: fullName !== undefined ? fullName : undefined,
        role: role !== undefined ? role : undefined,
        phone: phone !== undefined ? phone : undefined,
        isActive: isActive !== undefined ? isActive : undefined
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        phone: true,
        isActive: true,
        updatedAt: true
      }
    });

    req.auditInfo = {
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: updated.id,
      beforeState: existing,
      afterState: updated
    };

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update user' } });
  }
});

router.post('/:userId/deactivate', authorize(['ADMIN']), async (req: AuditRequest, res: Response) => {
  const { userId } = req.params;

  try {
    const existing = await prisma.user.findFirst({
      where: (req as any).tenantWhere({ id: userId })
    });

    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
      return;
    }

    const deactivated = await prisma.user.update({
      where: { id: userId },
      data: { isActive: false },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        updatedAt: true
      }
    });

    req.auditInfo = {
      action: 'USER_DEACTIVATED',
      entityType: 'User',
      entityId: deactivated.id,
      beforeState: existing,
      afterState: deactivated
    };

    res.json(deactivated);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to deactivate user' } });
  }
});

router.post('/:userId/reset-password', async (req: AuditRequest, res: Response) => {
  const { userId } = req.params;
  const { newPassword } = req.body;

  if (req.user!.role !== 'ADMIN' && req.user!.id !== userId) {
    res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Access denied' } });
    return;
  }

  if (!newPassword) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'newPassword is required' } });
    return;
  }

  try {
    const existing = await prisma.user.findFirst({
      where: (req as any).tenantWhere({ id: userId })
    });

    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
      return;
    }

    const passwordHash = bcrypt.hashSync(newPassword, 12);
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        refreshTokenVersion: { increment: 1 }
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        refreshTokenVersion: true,
        updatedAt: true
      }
    });

    req.auditInfo = {
      action: 'USER_PASSWORD_RESET',
      entityType: 'User',
      entityId: updated.id,
      beforeState: { refreshTokenVersion: existing.refreshTokenVersion },
      afterState: { refreshTokenVersion: updated.refreshTokenVersion }
    };

    res.json({ success: true, message: 'Password reset successfully' });
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to reset password' } });
  }
});

export default router;
