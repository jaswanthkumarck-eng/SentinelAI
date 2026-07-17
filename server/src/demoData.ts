export function isDatabaseUnavailableError(error: unknown): boolean {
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
    'connect timeout',
    'unable to connect'
  ].some((fragment) => message.includes(fragment));
}

const demoTimestamp = '2026-07-01T00:00:00.000Z';

export const demoPlant = {
  id: 'demo-plant',
  name: 'North Star Manufacturing Complex',
  code: 'NSMC',
  industryType: 'MANUFACTURING',
  addressLine: '42 Industrial Avenue',
  city: 'Jamshedpur',
  country: 'India',
  timezone: 'Asia/Kolkata',
  latitude: 22.8046,
  longitude: 86.2029,
  isActive: true,
  createdAt: demoTimestamp,
  updatedAt: demoTimestamp,
};

export const demoBuildings = [
  {
    id: 'demo-building-1',
    plantId: 'demo-plant',
    name: 'Process Unit A',
    code: 'PUA',
    buildingType: 'PROCESS_UNIT',
    floorCount: 3,
    twinModelRef: 'TWIN-001',
    isActive: true,
    createdAt: demoTimestamp,
    updatedAt: demoTimestamp,
  },
  {
    id: 'demo-building-2',
    plantId: 'demo-plant',
    name: 'Warehouse & Logistics',
    code: 'WHL',
    buildingType: 'WAREHOUSE',
    floorCount: 1,
    twinModelRef: null,
    isActive: true,
    createdAt: demoTimestamp,
    updatedAt: demoTimestamp,
  },
];

export const demoZones = [
  {
    id: 'demo-zone-1',
    buildingId: 'demo-building-1',
    name: 'Gas Compression Bay',
    code: 'GCB-01',
    zoneType: 'PROCESS',
    floor: 1,
    polygonCoordinates: [[0, 0], [12, 0], [12, 8], [0, 8]],
    maxOccupancy: 8,
    isActive: true,
    createdAt: demoTimestamp,
    updatedAt: demoTimestamp,
  },
  {
    id: 'demo-zone-2',
    buildingId: 'demo-building-1',
    name: 'Maintenance Dock',
    code: 'MDK-02',
    zoneType: 'ELEVATED',
    floor: 2,
    polygonCoordinates: [[0, 0], [10, 0], [10, 7], [0, 7]],
    maxOccupancy: 4,
    isActive: true,
    createdAt: demoTimestamp,
    updatedAt: demoTimestamp,
  },
];

export const demoZoneContext = {
  zoneId: 'demo-zone-1',
  zoneName: 'Gas Compression Bay',
  zoneCode: 'GCB-01',
  sensors: [
    {
      id: 'sensor-1',
      deviceCode: 'GAS-01',
      sensorType: 'GAS',
      unitOfMeasure: 'ppm',
      status: 'ONLINE',
      latestReadings: [{ id: 'reading-1', value: 182, quality: 'GOOD', isAnomalous: false, recordedAt: demoTimestamp }],
    },
    {
      id: 'sensor-2',
      deviceCode: 'TEMP-02',
      sensorType: 'TEMPERATURE',
      unitOfMeasure: '°C',
      status: 'ONLINE',
      latestReadings: [{ id: 'reading-2', value: 61, quality: 'GOOD', isAnomalous: false, recordedAt: demoTimestamp }],
    },
  ],
  activePermits: [
    {
      id: 'permit-1',
      permitNumber: 'PT-2045',
      description: 'Hot work authorization for valve calibration',
      status: 'ACTIVE',
      permitType: { name: 'Hot Work', code: 'HOT_WORK' },
      permitConditions: [{ id: 'cond-1', conditionText: 'Gas monitor active', isFulfilled: true }],
    },
  ],
  currentPersonnel: [
    {
      workerId: 'worker-1',
      fullName: 'Maya Chen',
      designation: 'EHS Manager',
      badgeNumber: 'SO-001',
      ppeComplianceStatus: 'COMPLIANT',
      recordedAt: demoTimestamp,
    },
    {
      workerId: 'worker-2',
      fullName: 'Arjun Rao',
      designation: 'Operator',
      badgeNumber: 'OP-102',
      ppeComplianceStatus: 'NON_COMPLIANT',
      recordedAt: demoTimestamp,
    },
  ],
  inProgressMaintenance: [
    {
      id: 'maint-1',
      description: 'Pressure relief valve inspection',
      status: 'IN_PROGRESS',
      maintenanceType: 'PREVENTIVE',
      machine: { name: 'Compressor-3', assetTag: 'C-003' },
      performedByWorker: { fullName: 'Arjun Rao', badgeNumber: 'OP-102' },
    },
  ],
  hazardZone: {
    id: 'hazard-1',
    hazardCategory: 'FLAMMABLE_GAS',
    baselineSeverity: 'HIGH',
    isPermanent: true,
  },
  activePredictions: [
    {
      id: 'pred-1',
      riskScore: 84,
      severity: 'HIGH',
      probability: 0.81,
      rootCauseSummary: 'Compressed gas monitoring drift detected near the bay entry.',
      recommendedAction: 'Escalate environmental monitoring and isolate the source.',
      generatedByAgent: 'Sentinel AI',
    },
  ],
  historicalPredictions: [
    { id: 'hist-1', riskScore: 72, severity: 'MEDIUM', probability: 0.6, createdAt: demoTimestamp },
    { id: 'hist-2', riskScore: 79, severity: 'HIGH', probability: 0.72, createdAt: demoTimestamp },
  ],
};

export const demoUsers = [
  {
    id: 'demo-user-1',
    email: 'safety.officer@sentinelai.demo',
    fullName: 'Maya Chen',
    role: 'EHS_MANAGER',
    phone: '+91-9876543210',
    isActive: true,
    lastLoginAt: demoTimestamp,
    createdAt: demoTimestamp,
    updatedAt: demoTimestamp,
  },
  {
    id: 'demo-user-2',
    email: 'admin@sentinelai.demo',
    fullName: 'Aarav Singh',
    role: 'ADMIN',
    phone: '+91-9123456780',
    isActive: true,
    lastLoginAt: demoTimestamp,
    createdAt: demoTimestamp,
    updatedAt: demoTimestamp,
  },
];
