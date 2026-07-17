import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authenticate';
import { prisma } from '../db/client';

export interface AuditRequest extends AuthenticatedRequest {
  auditInfo?: {
    action: string;
    entityType: string;
    entityId?: string;
    beforeState?: any;
    afterState?: any;
  };
}

export async function auditLogger(req: AuditRequest, res: Response, next: NextFunction) {
  const originalJson = res.json;

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.json = function (body: any) {
      res.json = originalJson;

      if (res.statusCode >= 200 && res.statusCode < 300) {
        interface AuditInfoStructure {
          action: string;
          entityType: string;
          entityId?: string;
          beforeState?: any;
          afterState?: any;
        }

        const info: AuditInfoStructure = req.auditInfo || {
          action: `${req.method}_${req.baseUrl || req.path}`,
          entityType: req.baseUrl?.split('/').pop() || req.path.split('/')[1] || 'UNKNOWN',
          entityId: body?.id || 'UNKNOWN',
          afterState: body
        };

        if (req.user?.plantId) {
          prisma.auditLog.create({
            data: {
              plantId: req.user.plantId,
              actorUserId: req.user.id,
              action: info.action,
              entityType: info.entityType,
              entityId: info.entityId || 'UNKNOWN',
              beforeState: info.beforeState ? JSON.parse(JSON.stringify(info.beforeState)) : undefined,
              afterState: info.afterState ? JSON.parse(JSON.stringify(info.afterState)) : undefined,
              ipAddress: req.ip || req.socket.remoteAddress || null,
            }
          }).catch(err => {
            console.error('Failed to create audit log:', err);
          });
        }
      }

      return originalJson.call(this, body);
    };
  }

  next();
}
