// ============================================================
// SentinelAI — Seed Script
// Conforms to 02-database.md §7
// ============================================================

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding SentinelAI operational database...");

  // 1. Create top-level Plant (Tenant)
  const plant = await prisma.plant.create({
    data: {
      name: "Odisha Petrochemical Complex",
      code: "PLT-001",
      industryType: "CHEMICAL",
      city: "Paradip",
      country: "India",
      timezone: "Asia/Kolkata",
      latitude: 20.3167,
      longitude: 86.6167,
    },
  });

  // 2. Create Building (Spatial Container)
  const building = await prisma.building.create({
    data: {
      plantId: plant.id,
      name: "Process Unit 3 — Cracker",
      code: "PU3",
      buildingType: "PROCESS_UNIT",
      floorCount: 2,
    },
  });

  // 3. Create Zone (Atomic Spatial Unit)
  const zone = await prisma.zone.create({
    data: {
      buildingId: building.id,
      name: "Compressor Bay A",
      code: "Z-CBA-01",
      zoneType: "PROCESS",
      floor: 1,
      maxOccupancy: 6,
    },
  });

  // 4. Create User (Platform login role)
  const admin = await prisma.user.create({
    data: {
      plantId: plant.id,
      email: "safety.officer@sentinelai.demo",
      passwordHash: "$2b$12$demoHashPlaceholderDoNotUseInProd",
      fullName: "Ananya Rao",
      role: "EHS_MANAGER",
      phone: "+919876500011",
    },
  });

  // 5. Create Contractor (Employer entity)
  const contractor = await prisma.contractor.create({
    data: {
      plantId: plant.id,
      companyName: "Reliant Industrial Services Pvt Ltd",
      licenseNumber: "CL-OD-2025-4471",
      contactPerson: "Suresh Nair",
      contactEmail: "suresh.nair@reliantind.example",
      safetyRating: 4.10,
    },
  });

  // 6. Create Worker (Field personnel)
  const worker = await prisma.worker.create({
    data: {
      plantId: plant.id,
      contractorId: contractor.id,
      badgeNumber: "BADGE-88213",
      fullName: "Manoj Kumar Patra",
      designation: "Welder",
      certifications: [
        { name: "Hot Work Certified", issuedAt: "2025-01-10", expiresAt: "2027-01-10" }
      ],
      ppeProfile: ["helmet", "gas_mask", "fire_resistant_suit"],
    },
  });

  // 7. Designate Zone as Hazard Zone
  const hazardZone = await prisma.hazardZone.create({
    data: {
      zoneId: zone.id,
      hazardCategory: "FLAMMABLE_GAS",
      baselineSeverity: "HIGH",
      designatedByUserId: admin.id,
      isPermanent: true,
    },
  });

  // 8. Create Sensor
  const sensor = await prisma.sensor.create({
    data: {
      plantId: plant.id,
      zoneId: zone.id,
      deviceCode: "GAS-CBA-001",
      sensorType: "GAS",
      unitOfMeasure: "ppm",
      minThreshold: 0,
      maxThreshold: 25,
      criticalThreshold: 40,
      status: "ONLINE",
    },
  });

  // 9. Create Sensor Readings (high value anomalous, triggering predictive engine)
  await prisma.sensorReading.createMany({
    data: [
      { sensorId: sensor.id, value: 18.4, recordedAt: new Date(Date.now() - 600000) },
      { sensorId: sensor.id, value: 27.9, recordedAt: new Date(Date.now() - 300000), isAnomalous: true },
      { sensorId: sensor.id, value: 41.2, recordedAt: new Date(), isAnomalous: true, quality: "GOOD" },
    ],
  });

  // 10. Create Permit Type
  const permitType = await prisma.permitType.create({
    data: {
      name: "Hot Work Permit",
      code: "HWP",
      description: "Required for welding, cutting, grinding, or any spark-generating activity.",
      defaultValidityHours: 8,
      requiresApprovalRole: "SUPERVISOR",
    },
  });

  // 11. Create Regulation
  const regulation = await prisma.regulation.create({
    data: {
      regulatoryBody: "OISD",
      clauseNumber: "OISD-STD-105 §6.2",
      title: "Hot Work in Hazardous Zones",
      fullText: "Hot work shall not be permitted within a classified hazardous area unless continuous gas monitoring confirms concentration remains below 20% LEL throughout the activity.",
      category: "Hot Work",
    },
  });

  // 12. Create Permit
  const permit = await prisma.permit.create({
    data: {
      permitTypeId: permitType.id,
      zoneId: zone.id,
      issuedToWorkerId: worker.id,
      approvedByUserId: admin.id,
      permitNumber: "HWP-2026-00042",
      status: "ACTIVE",
      description: "Welding repair on compressor discharge flange.",
      validFrom: new Date(Date.now() - 3600000),
      validUntil: new Date(Date.now() + 14400000),
    },
  });

  // 13. Create Permit Condition checklist fulfillment
  await prisma.permitCondition.create({
    data: {
      permitTypeId: permitType.id,
      permitId: permit.id,
      regulationId: regulation.id,
      conditionText: "Gas test performed and logged within last 30 minutes.",
      isMandatory: true,
      isFulfilled: true,
      fulfilledAt: new Date(Date.now() - 1200000),
      fulfilledByWorkerId: worker.id,
    },
  });

  // 14. Create Worker Location check-in
  await prisma.workerLocation.create({
    data: {
      workerId: worker.id,
      zoneId: zone.id,
      locationGranularity: "ZONE_LEVEL",
      ppeComplianceStatus: "COMPLIANT",
      recordedAt: new Date(),
    },
  });

  // 15. Create AI Risk Prediction (reproduced exact compound risk correlation)
  const prediction = await prisma.riskPrediction.create({
    data: {
      zoneId: zone.id,
      hazardZoneId: hazardZone.id,
      riskScore: 87.5,
      severity: "CRITICAL",
      timeHorizonMinutes: 15,
      probability: 0.8200,
      confidence: 0.9100,
      contributingSignals: [
        { sourceTable: "SensorReadings", sourceId: sensor.id, description: "Gas concentration rising toward critical threshold (41.2 ppm)" },
        { sourceTable: "Permits", sourceId: permit.id, description: "Active Hot Work Permit in same zone" },
        { sourceTable: "WorkerLocations", sourceId: worker.id, description: "Certified worker present in zone" },
      ],
      rootCauseSummary: "Rising flammable gas concentration coincides with an active hot-work permit and worker presence in Compressor Bay A, creating an emergent ignition risk not visible to any single monitoring system.",
      recommendedAction: "EQUIPMENT_SHUTDOWN",
      generatedByAgent: "PredictionAgent",
      status: "ACTIVE",
    },
  });

  // 16. Link Prediction to Cited Regulation
  await prisma.riskPredictionRegulation.create({
    data: { riskPredictionId: prediction.id, regulationId: regulation.id },
  });

  // 17. Create Critical Alert based on the Prediction
  const alert = await prisma.alert.create({
    data: {
      zoneId: zone.id,
      hazardZoneId: hazardZone.id,
      riskPredictionId: prediction.id,
      alertType: "COMPOUND_RISK",
      severity: "CRITICAL",
      title: "Compound Ignition Risk — Compressor Bay A",
      message: "Gas concentration rising with active hot-work permit and personnel present. Immediate action recommended.",
      status: "OPEN",
    },
  });

  // 18. Dispatch SMS Notification to Safety Officer
  await prisma.notification.create({
    data: {
      userId: admin.id,
      alertId: alert.id,
      channel: "SMS",
      subject: "CRITICAL: Compound Risk — Compressor Bay A",
      body: "Immediate attention required: rising gas + active hot work + personnel present.",
      status: "SENT",
      sentAt: new Date(),
    },
  });

  // 19. Create App / Plant Settings
  await prisma.setting.create({
    data: {
      plantId: plant.id,
      key: "alert.critical.autoEscalateMinutes",
      value: 5,
      description: "Minutes before an unacknowledged CRITICAL alert auto-escalates to Emergency Response.",
      updatedByUserId: admin.id,
    },
  });

  console.log("Database seeded successfully!");
  console.log("Operative configuration:", {
    plantCode: plant.code,
    zoneCode: zone.code,
    activePredictionId: prediction.id,
    activeAlertId: alert.id,
  });
}

main()
  .catch((e) => {
    console.error("Error running database seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
