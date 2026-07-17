import { Router, Response } from 'express';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/rbac';
import { tenantScope } from '../middleware/tenantScope';
import { auditLogger, AuditRequest } from '../middleware/auditLog';
import { demoBuildings, demoPlant, demoZones, demoZoneContext, isDatabaseUnavailableError } from '../demoData';

const router = Router();

router.use(authenticate);
router.use(tenantScope);
router.use(auditLogger);

// =================================---------
// 1. PLANTS ENDPOINTS
// =================================---------

// GET /plants - ADMIN only (cross-facility/corporate safety role)
router.get('/plants', authorize(['ADMIN']), async (req: any, res: Response) => {
  try {
    const plants = await prisma.plant.findMany();
    res.json(plants);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      res.json([demoPlant]);
      return;
    }
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch plants' } });
  }
});

// POST /plants - ADMIN only
router.post('/plants', authorize(['ADMIN']), async (req: AuditRequest, res: Response) => {
  const { name, code, industryType, addressLine, city, country, timezone, latitude, longitude } = req.body;
  if (!name || !code) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'name and code are required' } });
    return;
  }

  try {
    const existing = await prisma.plant.findUnique({ where: { code } });
    if (existing) {
      res.status(409).json({ error: { code: 'CONFLICT', message: 'A plant with this code already exists' } });
      return;
    }

    const plant = await prisma.plant.create({
      data: {
        name,
        code,
        industryType: industryType || 'OTHER',
        addressLine: addressLine || null,
        city: city || null,
        country: country || 'India',
        timezone: timezone || 'Asia/Kolkata',
        latitude: latitude !== undefined ? latitude : null,
        longitude: longitude !== undefined ? longitude : null
      }
    });

    req.auditInfo = {
      action: 'PLANT_CREATED',
      entityType: 'Plant',
      entityId: plant.id,
      afterState: plant
    };

    res.json(plant);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create plant' } });
  }
});

// GET /plants/{plantId} - ADMIN, or all roles (only for their own plant)
router.get('/plants/:plantId', async (req: any, res: Response) => {
  const { plantId } = req.params;

  if (req.user!.role !== 'ADMIN' && req.user!.plantId !== plantId) {
    res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Access denied to other plants' } });
    return;
  }

  try {
    const plant = await prisma.plant.findUnique({
      where: { id: plantId }
    });

    if (!plant) {
      if (plantId === 'demo-plant') {
        res.json(demoPlant);
        return;
      }
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Plant not found' } });
      return;
    }

    res.json(plant);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      if (plantId === 'demo-plant') {
        res.json(demoPlant);
        return;
      }
    }
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch plant' } });
  }
});

// PATCH /plants/{plantId} - ADMIN only
router.patch('/plants/:plantId', authorize(['ADMIN']), async (req: AuditRequest, res: Response) => {
  const { plantId } = req.params;
  const { name, industryType, addressLine, city, country, timezone, latitude, longitude, isActive } = req.body;

  try {
    const existing = await prisma.plant.findUnique({ where: { id: plantId } });
    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Plant not found' } });
      return;
    }

    const updated = await prisma.plant.update({
      where: { id: plantId },
      data: {
        name: name !== undefined ? name : undefined,
        industryType: industryType !== undefined ? industryType : undefined,
        addressLine: addressLine !== undefined ? addressLine : undefined,
        city: city !== undefined ? city : undefined,
        country: country !== undefined ? country : undefined,
        timezone: timezone !== undefined ? timezone : undefined,
        latitude: latitude !== undefined ? latitude : undefined,
        longitude: longitude !== undefined ? longitude : undefined,
        isActive: isActive !== undefined ? isActive : undefined
      }
    });

    req.auditInfo = {
      action: 'PLANT_UPDATED',
      entityType: 'Plant',
      entityId: updated.id,
      beforeState: existing,
      afterState: updated
    };

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update plant' } });
  }
});


// =================================---------
// 2. BUILDINGS ENDPOINTS
// =================================---------

// GET /plants/{plantId}/buildings - all authenticated (scoped)
router.get('/plants/:plantId/buildings', async (req: any, res: Response) => {
  const { plantId } = req.params;

  if (req.user!.role !== 'ADMIN' && req.user!.plantId !== plantId) {
    res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Access denied' } });
    return;
  }

  try {
    const buildings = await prisma.building.findMany({
      where: { plantId, isActive: true }
    });
    res.json(buildings);
  } catch (error) {
    if (isDatabaseUnavailableError(error) && plantId === 'demo-plant') {
      res.json(demoBuildings);
      return;
    }
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch buildings' } });
  }
});

// POST /buildings - ADMIN, EHS_MANAGER
router.post('/buildings', authorize(['ADMIN', 'EHS_MANAGER']), async (req: AuditRequest, res: Response) => {
  const { name, code, buildingType, floorCount, twinModelRef } = req.body;
  if (!name || !code) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'name and code are required' } });
    return;
  }

  try {
    const existing = await prisma.building.findFirst({
      where: { plantId: req.user!.plantId, code }
    });

    if (existing) {
      res.status(409).json({ error: { code: 'CONFLICT', message: 'A building with this code already exists in your plant' } });
      return;
    }

    const building = await prisma.building.create({
      data: {
        plantId: req.user!.plantId,
        name,
        code,
        buildingType: buildingType || 'OTHER',
        floorCount: floorCount !== undefined ? floorCount : 1,
        twinModelRef: twinModelRef || null
      }
    });

    req.auditInfo = {
      action: 'BUILDING_CREATED',
      entityType: 'Building',
      entityId: building.id,
      afterState: building
    };

    res.json(building);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create building' } });
  }
});

// GET /buildings/{buildingId} - all authenticated (scoped)
router.get('/buildings/:buildingId', async (req: any, res: Response) => {
  const { buildingId } = req.params;

  try {
    const building = await prisma.building.findFirst({
      where: req.tenantWhere({ id: buildingId })
    });

    if (!building) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Building not found or access denied' } });
      return;
    }

    res.json(building);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch building' } });
  }
});

// PATCH /buildings/{buildingId} - ADMIN, EHS_MANAGER
router.patch('/buildings/:buildingId', authorize(['ADMIN', 'EHS_MANAGER']), async (req: AuditRequest, res: Response) => {
  const { buildingId } = req.params;
  const { name, buildingType, floorCount, twinModelRef, isActive } = req.body;

  try {
    const existing = await prisma.building.findFirst({
      where: (req as any).tenantWhere({ id: buildingId })
    });

    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Building not found or access denied' } });
      return;
    }

    const updated = await prisma.building.update({
      where: { id: buildingId },
      data: {
        name: name !== undefined ? name : undefined,
        buildingType: buildingType !== undefined ? buildingType : undefined,
        floorCount: floorCount !== undefined ? floorCount : undefined,
        twinModelRef: twinModelRef !== undefined ? twinModelRef : undefined,
        isActive: isActive !== undefined ? isActive : undefined
      }
    });

    req.auditInfo = {
      action: 'BUILDING_UPDATED',
      entityType: 'Building',
      entityId: updated.id,
      beforeState: existing,
      afterState: updated
    };

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update building' } });
  }
});


// =================================---------
// 3. ZONES ENDPOINTS
// =================================---------

// GET /buildings/{buildingId}/zones - all authenticated (scoped)
router.get('/buildings/:buildingId/zones', async (req: any, res: Response) => {
  const { buildingId } = req.params;

  try {
    // First, ensure building is in user's plant
    const building = await prisma.building.findFirst({
      where: req.tenantWhere({ id: buildingId })
    });

    if (!building) {
      if (buildingId === 'demo-building-1' || buildingId === 'demo-building-2') {
        res.json(demoZones.filter((zone) => zone.buildingId === buildingId));
        return;
      }
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Building not found or access denied' } });
      return;
    }

    const zones = await prisma.zone.findMany({
      where: { buildingId, isActive: true }
    });

    res.json(zones);
  } catch (error) {
    if (isDatabaseUnavailableError(error) && (buildingId === 'demo-building-1' || buildingId === 'demo-building-2')) {
      res.json(demoZones.filter((zone) => zone.buildingId === buildingId));
      return;
    }
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch zones' } });
  }
});

// POST /zones - ADMIN, EHS_MANAGER
router.post('/zones', authorize(['ADMIN', 'EHS_MANAGER']), async (req: AuditRequest, res: Response) => {
  const { buildingId, name, code, zoneType, floor, polygonCoordinates, maxOccupancy } = req.body;
  if (!buildingId || !name || !code) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'buildingId, name, and code are required' } });
    return;
  }

  try {
    const building = await prisma.building.findFirst({
      where: (req as any).tenantWhere({ id: buildingId })
    });

    if (!building) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Building not found or access denied' } });
      return;
    }

    const existing = await prisma.zone.findFirst({
      where: { buildingId, code }
    });

    if (existing) {
      res.status(409).json({ error: { code: 'CONFLICT', message: 'A zone with this code already exists in this building' } });
      return;
    }

    const zone = await prisma.zone.create({
      data: {
        buildingId,
        name,
        code,
        zoneType: zoneType || 'OTHER',
        floor: floor !== undefined ? floor : 0,
        polygonCoordinates: polygonCoordinates || null,
        maxOccupancy: maxOccupancy !== undefined ? maxOccupancy : null
      }
    });

    req.auditInfo = {
      action: 'ZONE_CREATED',
      entityType: 'Zone',
      entityId: zone.id,
      afterState: zone
    };

    res.json(zone);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create zone' } });
  }
});

// GET /zones/{zoneId} - all authenticated (scoped)
router.get('/zones/:zoneId', async (req: any, res: Response) => {
  const { zoneId } = req.params;

  try {
    const zone = await prisma.zone.findFirst({
      where: {
        id: zoneId,
        building: {
          plantId: req.user!.plantId
        }
      },
      include: {
        building: true
      }
    });

    if (!zone) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Zone not found or access denied' } });
      return;
    }

    res.json(zone);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch zone' } });
  }
});

// PATCH /zones/{zoneId} - ADMIN, EHS_MANAGER
router.patch('/zones/:zoneId', authorize(['ADMIN', 'EHS_MANAGER']), async (req: AuditRequest, res: Response) => {
  const { zoneId } = req.params;
  const { name, zoneType, floor, polygonCoordinates, maxOccupancy, isActive } = req.body;

  try {
    const existing = await prisma.zone.findFirst({
      where: {
        id: zoneId,
        building: {
          plantId: req.user!.plantId
        }
      }
    });

    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Zone not found or access denied' } });
      return;
    }

    const updated = await prisma.zone.update({
      where: { id: zoneId },
      data: {
        name: name !== undefined ? name : undefined,
        zoneType: zoneType !== undefined ? zoneType : undefined,
        floor: floor !== undefined ? floor : undefined,
        polygonCoordinates: polygonCoordinates !== undefined ? polygonCoordinates : undefined,
        maxOccupancy: maxOccupancy !== undefined ? maxOccupancy : undefined,
        isActive: isActive !== undefined ? isActive : undefined
      }
    });

    req.auditInfo = {
      action: 'ZONE_UPDATED',
      entityType: 'Zone',
      entityId: updated.id,
      beforeState: existing,
      afterState: updated
    };

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update zone' } });
  }
});


// =================================---------
// 4. ZONE COMPOSITE CONTEXT ENDPOINT
// =================================---------

// GET /zones/{zoneId}/context - all authenticated (scoped)
// A composite view returning the current shared-context window for the zone
router.get('/zones/:zoneId/context', async (req: any, res: Response) => {
  const { zoneId } = req.params;

  try {
    // 1. Confirm the zone belongs to the current user's plant
    const zone = await prisma.zone.findFirst({
      where: {
        id: zoneId,
        building: {
          plantId: req.user!.plantId
        }
      }
    });

    if (!zone) {
      if (zoneId === 'demo-zone-1' || zoneId === 'demo-zone-2') {
        res.json(demoZoneContext);
        return;
      }
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Zone not found or access denied' } });
      return;
    }

    // 2. Fetch all telemetry and operational states co-located in this zone
    // Time-box checks are bounded to the last 15 minutes by default (Database §10.2)
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);

    const [
      sensors,
      activePermits,
      recentWorkerLocations,
      inProgressMaintenance,
      hazardZone,
      activePredictions,
      historicalPredictions
    ] = await Promise.all([
      // A. Sensors & their latest readings
      prisma.sensor.findMany({
        where: { zoneId, status: { in: ['ONLINE', 'MAINTENANCE'] } },
        include: {
          readings: {
            where: { recordedAt: { gte: fifteenMinutesAgo } },
            orderBy: { recordedAt: 'desc' },
            take: 5
          }
        }
      }),
      // B. Active permits
      prisma.permit.findMany({
        where: { zoneId, status: 'ACTIVE' },
        include: { permitType: true, permitConditions: true }
      }),
      // C. Worker locations currently registered in this zone
      prisma.workerLocation.findMany({
        where: { zoneId, recordedAt: { gte: fifteenMinutesAgo } },
        orderBy: { recordedAt: 'desc' },
        distinct: ['workerId'],
        include: { worker: true }
      }),
      // D. In-progress maintenance activities
      prisma.maintenanceRecord.findMany({
        where: {
          OR: [
            { machine: { zoneId }, status: 'IN_PROGRESS' },
            { equipment: { zoneId }, status: 'IN_PROGRESS' }
          ]
        },
        include: { machine: true, equipment: true, performedByWorker: true }
      }),
      // E. Hazard zone designation
      prisma.hazardZone.findFirst({
        where: { zoneId }
      }),
      // F. Active predictions
      prisma.riskPrediction.findMany({
        where: { zoneId, status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' }
      }),
      // G. Historical predictions
      prisma.riskPrediction.findMany({
        where: { zoneId },
        orderBy: { createdAt: 'asc' },
        take: 30
      })
    ]);

    res.json({
      zoneId,
      zoneName: zone.name,
      zoneCode: zone.code,
      sensors: sensors.map(s => ({
        id: s.id,
        deviceCode: s.deviceCode,
        sensorType: s.sensorType,
        unitOfMeasure: s.unitOfMeasure,
        status: s.status,
        latestReadings: s.readings
      })),
      activePermits,
      currentPersonnel: recentWorkerLocations.map(loc => ({
        workerId: loc.workerId,
        fullName: loc.worker.fullName,
        designation: loc.worker.designation,
        badgeNumber: loc.worker.badgeNumber,
        ppeComplianceStatus: loc.ppeComplianceStatus,
        recordedAt: loc.recordedAt
      })),
      inProgressMaintenance,
      hazardZone,
      activePredictions,
      historicalPredictions
    });

  } catch (error) {
    if (isDatabaseUnavailableError(error) && (zoneId === 'demo-zone-1' || zoneId === 'demo-zone-2')) {
      res.json(demoZoneContext);
      return;
    }
    console.error('Failed to fetch zone composite context:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to assemble zone context window' } });
  }
});

export default router;
