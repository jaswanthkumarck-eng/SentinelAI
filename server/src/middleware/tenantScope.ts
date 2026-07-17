import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authenticate';

export function tenantScope(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (req.user) {
    (req as any).tenantWhere = (whereClause: any = {}) => {
      return {
        ...whereClause,
        plantId: req.user?.plantId
      };
    };
  }
  next();
}
