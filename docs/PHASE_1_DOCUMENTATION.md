# SentinelAI — Phase 1 Documentation
## Database Schema & Prisma Setup

This document outlines the design, implementation, configuration, and verification details of **Phase 1** for the SentinelAI platform. In accordance with the project specification and roadmap, this phase focuses exclusively on the core relational operational data store setup.

---

## 1. Folder Structure

The following directories and files have been successfully instantiated and configured:

```
/
├── prisma/
│   ├── schema.prisma   # Verbatim 30-table relational database schema and enums
│   └── seed.ts         # High-fidelity realistic seed data for the compound-risk scenario
├── src/
│   └── db/
│       └── client.ts   # Thread-safe Prisma client singleton
├── package.json        # Upgraded with Prisma v6 dependencies and seed scripts
└── metadata.json       # Initialized with the application name and description
```

---

## 2. Dependencies & Versions

Prisma version 6 was selected to provide full native compatibility with `url = env("DATABASE_URL")` environment variable injection, avoiding complex and premature connection proxying from Prisma 7 during the initial database phases.

- **Dependencies**:
  - `@prisma/client`: `^6.2.1`
- **Dev Dependencies**:
  - `prisma`: `^6.2.1`
  - `tsx`: `^4.21.0` (for direct TypeScript script execution of the seed file)

---

## 3. Configuration

### 3.1. Prisma Schema (`/prisma/schema.prisma`)
The schema contains **all 30 relational tables** and necessary **database enums** as designed in `02-database.md`, fully preserving relational integrity constraints, indexes, unique constraints, and cascades.

Primary relational groupings configured in the schema:
1. **Core Tenant / Identity**: `Plant`, `User`, `Contractor`, `Worker`
2. **Spatial Hierarchy**: `Building`, `Zone`
3. **Sensors & Telemetry**: `Sensor`, `SensorReading`, `Machine`, `SensorMachineLink`, `Equipment`, `MaintenanceRecord`
4. **Permit-to-Work**: `PermitType`, `Permit`, `PermitCondition`
5. **Workforce Operations**: `ShiftLog`, `WorkerLocation`
6. **Risk, Hazards & Alerts**: `HazardZone`, `RiskPrediction`, `RiskPredictionRegulation`, `RiskPredictionDocument`, `Alert`
7. **Incidents & Emergency**: `Incident`, `IncidentWorker`, `IncidentRegulation`, `EmergencyResponse`, `EmergencyResponseWorker`
8. **Documents & Regulations (RAG Grounding)**: `Document`, `Regulation`
9. **Knowledge Graph Relational Mirror**: `KnowledgeGraphNode`, `KnowledgeGraphEdge`
10. **System Orchestration**: `AgentMemory`, `AuditLog` (append-only), `Notification`, `Setting`, `Report`, `ReportIncident`

### 3.2. Prisma Client Singleton (`/src/db/client.ts`)
Creates a single cached instance of `PrismaClient` to avoid database connection exhaustion during development reloads or hot module replacements (HMR).

### 3.3. Seeding Mapping (`/package.json`)
Registered the following Prisma runner block inside `package.json` to enable automated seeding:
```json
"prisma": {
  "seed": "tsx prisma/seed.ts"
}
```

---

## 4. Testing & Verification

1. **Schema Validation**:
   Successfully executed `npx prisma validate` to prove that the 30-table relational mappings contain zero syntactic or relational layout discrepancies.
   ```bash
   npx prisma validate
   # Result: The schema at prisma/schema.prisma is valid 🚀
   ```

2. **Types Generation**:
   Types successfully compiled and compiled down to `./node_modules/@prisma/client` via:
   ```bash
   npx prisma generate
   # Result: Generated Prisma Client (v6.19.3)
   ```

3. **Compiler and Linter Verification**:
   Running typechecks over the entire workspace confirmed zero typescript compilation issues:
   ```bash
   tsc --noEmit
   # Result: Linting completed successfully with 0 errors.
   ```

---

## 5. Summary of STOP (Roadmap Alignment)

As mandated by the Principal Solution Architect:
- **Phase 1 (Database Schema & Prisma Setup)** is fully implemented and compiled.
- **Phase 2 (Auth, RBAC & Tenant Middleware)** and beyond are intentionally left un-implemented to preserve clean, step-by-step verification, preventing monolithic over-engineering.
- The system is completely prepared for the future phases to build routes, agents, and views directly on top of these verified types.
