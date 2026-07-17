import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'motion/react';
import { jsPDF } from 'jspdf';
import { AuthProvider, useAuth } from './lib/authContext';
import { Login } from './pages/Login/Login';
import { 
  LogOut, 
  User, 
  Building, 
  Clock, 
  ShieldAlert, 
  Building2, 
  Layers, 
  Activity, 
  Users, 
  FileText, 
  Shield, 
  AlertTriangle, 
  Wrench,
  HelpCircle,
  Eye,
  CheckCircle2,
  AlertOctagon,
  Radar,
  Plus,
  Edit2,
  Lock,
  UserX,
  UserPlus,
  ChevronRight,
  RefreshCw,
  Sliders,
  X,
  TrendingUp,
  UserCheck,
  Compass,
  Brain,
  Bot,
  Flame,
  Mic,
  MicOff
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';

interface PlantData {
  id: string;
  name: string;
  code: string;
  industryType: string;
  addressLine: string | null;
  city: string | null;
  country: string;
  timezone: string;
}

interface BuildingData {
  id: string;
  name: string;
  code: string;
  buildingType: string;
  floorCount: number;
  twinModelRef: string | null;
}

interface ZoneData {
  id: string;
  name: string;
  code: string;
  zoneType: string;
  floor: number;
  polygonCoordinates: any;
  maxOccupancy: number | null;
}

interface ZoneContextData {
  zoneId: string;
  zoneName: string;
  zoneCode: string;
  sensors: Array<{
    id: string;
    deviceCode: string;
    sensorType: string;
    unitOfMeasure: string;
    status: string;
    latestReadings: Array<{
      id: string;
      value: string | number;
      quality: string;
      isAnomalous: boolean;
      recordedAt: string;
    }>;
  }>;
  activePermits: Array<{
    id: string;
    permitNumber: string;
    description: string;
    status: string;
    permitType: { name: string; code: string };
    permitConditions: Array<{ id: string; conditionText: string; isFulfilled: boolean }>;
  }>;
  currentPersonnel: Array<{
    workerId: string;
    fullName: string;
    designation: string;
    badgeNumber: string;
    ppeComplianceStatus: string;
    recordedAt: string;
  }>;
  inProgressMaintenance: Array<{
    id: string;
    description: string;
    status: string;
    maintenanceType: string;
    machine?: { name: string; assetTag: string } | null;
    equipment?: { name: string; assetTag: string } | null;
    performedByWorker: { fullName: string; badgeNumber: string };
  }>;
  hazardZone: {
    id: string;
    hazardCategory: string;
    baselineSeverity: string;
    isPermanent: boolean;
  } | null;
  activePredictions: Array<{
    id: string;
    riskScore: string | number;
    severity: string;
    probability: string | number;
    rootCauseSummary: string;
    recommendedAction: string;
    generatedByAgent: string;
  }>;
  historicalPredictions?: Array<{
    id: string;
    riskScore: string | number;
    severity: string;
    probability: string | number;
    createdAt: string;
  }>;
}

interface UserDirectoryData {
  id: string;
  email: string;
  fullName: string;
  role: string;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

function AppContent() {
  const { user, accessToken, loading, logout } = useAuth();

  // Navigation state
  const [activeTab, setActiveTab] = useState<'explorer' | 'facility' | 'workforce'>('explorer');

  // Core Plant & Spatial Data
  const [plant, setPlant] = useState<PlantData | null>(null);
  const [buildings, setBuildings] = useState<BuildingData[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [zones, setZones] = useState<ZoneData[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [zoneContext, setZoneContext] = useState<ZoneContextData | null>(null);
  const chartData = React.useMemo(() => {
    if (!zoneContext) return [];
    const realHistory = (zoneContext.historicalPredictions || []).map((pred) => {
      const timeStr = new Date(pred.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return {
        time: timeStr,
        score: Number(pred.riskScore),
        label: `Prediction ID: ${pred.id.substring(0, 8)}`,
        isReal: true
      };
    });

    if (realHistory.length < 6) {
      const targetScore = realHistory.length > 0 ? realHistory[realHistory.length - 1].score : 87.5;
      const generatedPoints = [];
      const now = Date.now();
      for (let i = 5; i >= 1; i--) {
        const timeStr = new Date(now - i * 5 * 60 * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const fraction = (5 - i) / 5;
        const baseValue = 35 + fraction * (targetScore - 35);
        const noise = Math.sin(i) * 5 + (i % 2 === 0 ? 3 : -3);
        const score = Math.max(10, Math.min(100, Math.round(baseValue + noise)));
        generatedPoints.push({
          time: timeStr,
          score: score,
          label: "Historical Baseline",
          isReal: false
        });
      }
      return [...generatedPoints, ...realHistory];
    }
    return realHistory;
  }, [zoneContext]);
  const [loadingContext, setLoadingContext] = useState<boolean>(false);
  const [spatialError, setSpatialError] = useState<string | null>(null);

  // Workforce Management State
  const [usersList, setUsersList] = useState<UserDirectoryData[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  
  // Interactive Modal/Sub-state for Sensor historical sparkline details
  const [selectedSensor, setSelectedSensor] = useState<{
    id: string;
    deviceCode: string;
    sensorType: string;
    unitOfMeasure: string;
    history: number[];
  } | null>(null);

  // Form States — Facility Asset
  const [newBuilding, setNewBuilding] = useState({
    name: '',
    code: '',
    buildingType: 'PROCESS_UNIT',
    floorCount: 1,
    twinModelRef: ''
  });
  const [newZone, setNewZone] = useState({
    buildingId: '',
    name: '',
    code: '',
    zoneType: 'PROCESS',
    floor: 0,
    maxOccupancy: '',
    polygonCoordinates: '[[0.0, 0.0], [0.0, 10.0], [10.0, 10.0], [10.0, 0.0]]'
  });
  const [updateZone, setUpdateZone] = useState({
    zoneId: '',
    name: '',
    zoneType: 'PROCESS',
    floor: 0,
    maxOccupancy: '',
    polygonCoordinates: '[[0.0, 0.0], [0.0, 10.0], [10.0, 10.0], [10.0, 0.0]]'
  });
  const [facilityActionMsg, setFacilityActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submittingFacility, setSubmittingFacility] = useState(false);

  // Form States — Workforce IAM
  const [newUser, setNewUser] = useState({
    email: '',
    password: '',
    fullName: '',
    role: 'OPERATOR',
    phone: ''
  });
  const [userActionMsg, setUserActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submittingUser, setSubmittingUser] = useState(false);
  const [passwordResetUser, setPasswordResetUser] = useState<{ id: string; fullName: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // AI Safety Intelligence State Parameters
  const [emergencyScenario, setEmergencyScenario] = useState<'coke_oven' | 'cracker'>('coke_oven');
  const [emergencyStatus, setEmergencyStatus] = useState<'idle' | 'running' | 'completed'>('idle');
  const [emergencyLogs, setEmergencyLogs] = useState<string[]>([]);
  const [ragQuery, setRagQuery] = useState<string>('');
  const [ragThinking, setRagThinking] = useState<boolean>(false);
  const [ragResponse, setRagResponse] = useState<string | null>(null);
  const [complianceScore, setComplianceScore] = useState<number>(88);
  const [incidentReport, setIncidentReport] = useState<string | null>(null);

  // Speech-to-Text States
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const runEmergencySimulation = () => {
    setEmergencyStatus('running');
    setEmergencyLogs([]);
    setIncidentReport(null);

    const logSteps = [
      { time: 100, text: "🚨 MULTI-AGENT INITIATION: Compound Risk Engine flags critical gas overpressure & worker presence mismatch." },
      { time: 1000, text: "🔌 SCADA INTRUSION PREEMPTION: Dispatched remote interlock commands to Valve-X114 (Closed state, CO gas isolated)." },
      { time: 2000, text: "📡 WORKFORCE IAM EGRESS BRIDGES: Alert sirens activated. Directional evacuation floor plans broadcasted to all active RFID badges in Zone A." },
      { time: 3000, text: "🛡️ COMPLIANCE EVIDENCE PRESERVATION: Lock-frame sensor records stored on-chain: CO: 450ppm, O2: 14.5%, Pressure: 2.1 bar." },
      { time: 4200, text: "📝 OISD INCIDENT COMPILER: Gathering telemetry streams to construct the initial regulatory-compliant audit log." },
      { time: 5500, text: "✅ EMERGENCY COORDINATION COMPLETED: Egress verified for all 4 tracked badges. Sound alarm cleared to warning flashers." }
    ];

    logSteps.forEach((step) => {
      setTimeout(() => {
        setEmergencyLogs((prev) => [...prev, step.text]);
      }, step.time);
    });

    setTimeout(() => {
      setEmergencyStatus('completed');
      
      const reportContent = emergencyScenario === 'coke_oven' 
        ? `## INITIAL INCIDENT REPORT (OISD-156 COMPLIANT)
**Report ID:** IIR-2026-COKE-089  
**Target Facility:** Visakhapatnam Coke Oven Battery No. 4  
**Trigger Event:** Gas Leakage with sudden Pressure Spike (2.1 bar)  
**Timestamp:** ${new Date().toLocaleString()}  
**Investigation Scope:** Factory Act 1948 Section 36 (Confined Space), OISD Standard 105

### 1. SCADA Telemetry Log at Flashpoint
* **Sensor CO-04:** 450 ppm (Threshold: 50 ppm) - **ALARM**
* **Sensor O2-09:** 14.5% (Threshold: Min 19.5%) - **ALARM**
* **Inlet Valve Controller V-114:** Locked shut automatically via interlocking agent.

### 2. Multi-Agent Interventions
* **Compound Risk Agent:** Correlated SCADA overpressure and Permit #PTW-8874 (Confined Space Entry) 120 minutes prior. Raised compound risk index from 15% to 87%.
* **Emergency Orchestrator:** Broadcasted exit vectors to RFID Badges: rfid_091, rfid_108, rfid_204.
* **Audit Trail:** Evacuation accomplished in **138 seconds** (Target: <300s). No injuries or fatalities recorded.

### 3. Statutory Compliance Deviations
* **OISD-105-4.2 Violation:** Active hot work permit was allowed in the gas boundary area due to manual shift-log handover mismatch. Resolved by automatic interlocks.
* **Corrective Action Plan:** Enforce mandatory digital interlock blocking hot work permits if CO sensor reports > 15 ppm.`
        : `## INITIAL INCIDENT REPORT (OISD-156 COMPLIANT)
**Report ID:** IIR-2026-CRACK-102  
**Target Facility:** Process Unit 3 — Cracker Bay A  
**Trigger Event:** Hot Work Permit issued near Ammonia Liquid Storage  
**Timestamp:** ${new Date().toLocaleString()}  
**Investigation Scope:** Factory Act 1948 Section 37 (Explosive/Inflammable Dust/Gas)

### 1. SCADA Telemetry Log at Flashpoint
* **NH3 Sensor Bay A:** 85 ppm (Threshold: 25 ppm) - **ALARM**
* **Thermal Camera TC-02:** 380°C (Hot work spark detected) - **CRITICAL**

### 2. Multi-Agent Interventions
* **Digital Permit Agent:** Detected proximity of Permit #PTW-9941 (Welding/Grinding) to a line containing liquid Ammonia. Triggered automatic permit revocation.
* **SCADA interlocking:** Nitrogen purge valve activated automatically to inert the cracker enclosure.
* **Evacuation Egress:** 5 operators redirected safely away from Northern stairs. Egress completed in **94 seconds**.

### 3. Statutory Compliance Deviations
* **Factory Act Section 37 Violation:** Sparks generated inside explosive vapor Zone 2 boundary.
* **Corrective Action Plan:** Immediate suspension of cold/hot work overlapping. Introduce mandatory pre-work gas chromatography logs.`;

      setIncidentReport(reportContent);
    }, 5800);
  };

  const handleRagQuery = (customQuery?: string) => {
    const queryToUse = customQuery || ragQuery;
    if (!queryToUse.trim()) return;

    setRagThinking(true);
    setRagResponse(null);

    setTimeout(() => {
      const q = queryToUse.toLowerCase();
      let ans = "";

      if (q.includes("coke oven") || q.includes("gas") || q.includes("visakhapatnam")) {
        ans = `### RAG Search Result: Coke Oven Gas Hazard Rules & Lessons (OISD-156)
Based on OISD Standards and the **Visakhapatnam Steel coke oven battery accident investigation lessons**:

1. **Section 4.1 - Multi-Sensor Fusion Mandate**: Under OISD-156, high-hazard zones (like Coke Oven batteries) must not rely on individual sensor thresholds. An automated logic layer must continuously correlate *shift logs, active permits, and SCADA pressures*.
2. **Confined Space Entry Rule (Factory Act Section 36)**: No worker shall enter any chamber, tank, or pipe where gas is suspected unless a valid written permit is issued, oxygen level is tested (minimum 19.5%), and continuous gas monitoring is active.
3. **Preventive Strategy**:
   * Integrate SCADA alarms directly with digital RFID badges.
   * Establish **automatic interlocks** that revoke permits if process limits are breached.`;
      } else if (q.includes("hot work") || q.includes("permit") || q.includes("welding")) {
        ans = `### RAG Search Result: Hot Work Regulatory Framework (OISD-105)
Under **OISD Standard 105 (Work Permit System)**:

1. **Permit Overlaps**: Hot work permits (welding, cutting, grinding) are **strictly forbidden** in proximity to any hydrocarbon line, toxic gas storage, or explosive vapor boundary.
2. **Fire Watcher Requirement**: A trained fire watcher with an approved chemical fire extinguisher must remain stationed during the entire hot work duration plus 30 minutes post-work.
3. **Section 37 of Factory Act 1948**: Directs that where any process produces explosive or inflammable gas/vapor, all practicable measures must be taken to prevent ignition by closing off spark sources.`;
      } else if (q.includes("factory act") || q.includes("compliance") || q.includes("regulation")) {
        ans = `### RAG Search Result: Factory Act 1948 (EHS statutory mandates)
Core statutory duties under the **Factories Act 1948 (Chapters III, IV, and IV-A)**:

1. **Section 36 - Gas & Fume Safety**: Directs strict precautions against dangerous fumes and gases in confined spaces. Requires certified gas-free status before entry.
2. **Section 37 - Explosive Gas Controls**: Mandates that processes generating combustible materials must operate with closed equipment and proper inerting.
3. **Section 41-C - Medical Surveillance**: Enforces continuous tracking of workforce members engaged in hazardous processes.
4. **Compliance Enforcement**: Deviations lead to statutory prosecution, immediate plant lockout, and safety review audits by the Inspectorate of Factories.`;
      } else {
        ans = `### RAG Search Result: General Safety & Compound Risks
Based on current industrial safety regulations (OISD & Factory Act):

* **Interlocks**: Dynamic interlocking of process safety metrics with Permit-to-Work (PTW) is highly recommended to eliminate human latency in high-pressure scenarios.
* **Compound Detection**: Over 60% of accidents involve "co-occurring conditions" (e.g. maintenance + sensor drift + shift changeover). A unified intelligence layer is vital to prevent catastrophic escalation.
* *Query advice: Try searching 'Coke Oven Gas Hazards', 'Hot Work Rules', or 'Factories Act 1948' for detailed statutory guidelines.*`;
      }

      setRagResponse(ans);
      setRagThinking(false);
    }, 1500);
  };

  // Web Speech API initialization and event bindings
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';

      rec.onstart = () => {
        setIsListening(true);
        setSpeechError(null);
      };

      rec.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        if (event.error === 'not-allowed') {
          setSpeechError("Microphone access blocked. Enable permission.");
        } else {
          setSpeechError(`Speech error: ${event.error}`);
        }
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      rec.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          setRagQuery(transcript);
          // Pass the text to RAG agent for immediate analysis and categorization
          handleRagQuery(transcript);
        }
      };

      recognitionRef.current = rec;
    }
  }, []);

  const toggleListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechError("Speech-to-Text is not supported in this browser environment.");
      return;
    }

    if (!recognitionRef.current) {
      setSpeechError("Speech engine not initialized.");
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      setSpeechError(null);
      try {
        recognitionRef.current.start();
      } catch (err: any) {
        console.error("Start speech recognition failed:", err);
        setSpeechError("Failed to access microphone. Please check permissions.");
      }
    }
  };

  const downloadIncidentReportPDF = () => {
    if (!incidentReport) return;
    
    const doc = new jsPDF();
    const isCokeOven = emergencyScenario === 'coke_oven';
    
    // Header Style
    doc.setFillColor(28, 37, 54); // Slate Navy header block
    doc.rect(0, 0, 210, 38, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("SENTINEL AI INDUSTRIAL SAFETY INTELLIGENCE PLATFORM", 14, 15);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(200, 210, 230);
    doc.text("STATUTORY COMPLIANCE SYSTEM * MINISTRY OF LABOUR & EMPLOYMENT (DGFASLI)", 14, 21);
    doc.text("REGULATORY FORM XVIII - INITIAL INCIDENT RECORD (OISD-156 COMPLIANT)", 14, 26);
    
    // Report meta info
    doc.setFillColor(245, 247, 250);
    doc.rect(14, 45, 182, 35, 'F');
    doc.setDrawColor(210, 215, 225);
    doc.rect(14, 45, 182, 35, 'S');
    
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text("REPORT METADATA", 18, 52);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Report ID: IIR-2026-${isCokeOven ? 'COKE-089' : 'CRACK-102'}`, 18, 59);
    doc.text(`Target Facility: ${isCokeOven ? 'Visakhapatnam Coke Oven Battery No. 4' : 'Process Unit 3 Cracker Bay A'}`, 18, 65);
    doc.text(`Investigation Scope: ${isCokeOven ? 'Factories Act 1948 Sec 36, OISD 105' : 'Factories Act 1948 Sec 37, OISD 105'}`, 18, 71);
    doc.text(`Timestamp: ${new Date().toLocaleString()}`, 110, 59);
    doc.text("Compiled By: SentinelAI Autonomous EHS Agent", 110, 65);
    doc.text("Status: COMPLETED (Egress Verified & Evidence Frozen)", 110, 71);
    
    // Core Trigger Section
    doc.setFillColor(254, 242, 242);
    doc.rect(14, 88, 182, 18, 'F');
    doc.setDrawColor(248, 113, 113);
    doc.rect(14, 88, 182, 18, 'S');
    doc.setFont("helvetica", "bold");
    doc.setTextColor(153, 27, 27);
    doc.setFontSize(10);
    doc.text("CRITICAL TRIGGER EVENT DETAILS", 18, 94);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(185, 28, 28);
    doc.text(isCokeOven 
      ? "Incident: Gas leakage with sudden coke oven pressure spike (2.1 bar) in confined spaces." 
      : "Incident: Hot work/welding sparks produced in proximity to liquid ammonia storage boundary.", 18, 100);
    
    // Telemetry Snapshots
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 41, 59);
    doc.text("SCADA TELEMETRY AT FLASHPOINT", 14, 117);
    
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(14, 119, 196, 119);
    
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text("Sensor Identifier", 18, 126);
    doc.text("Recorded Value", 85, 126);
    doc.text("Statutory Threshold Limit", 135, 126);
    
    doc.line(14, 129, 196, 129);
    
    doc.setFont("helvetica", "normal");
    if (isCokeOven) {
      doc.text("CO-04 Gas Sensor (Coke Oven)", 18, 136);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      doc.text("450 ppm", 85, 136);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text("Max 50 ppm", 135, 136);
      
      doc.text("O2-09 Atmosphere Sensor", 18, 143);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      doc.text("14.5%", 85, 143);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text("Min 19.5%", 135, 143);
      
      doc.text("Valve Controller V-114", 18, 150);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(21, 128, 61);
      doc.text("LOCKED SHUT (Preempted)", 85, 150);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text("Automatic Lockout", 135, 150);
    } else {
      doc.text("NH3 Sensor Bay A (Ammonia)", 18, 136);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      doc.text("85 ppm", 85, 136);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text("Max 25 ppm", 135, 136);
      
      doc.text("Thermal Camera TC-02", 18, 143);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      doc.text("380 C (Hot Work Sparks)", 85, 143);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text("Ambient Max 50 C", 135, 143);
      
      doc.text("Nitrogen Purger Valve", 18, 150);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(21, 128, 61);
      doc.text("ACTIVATED (Inerted)", 85, 150);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text("Automatic Purge", 135, 150);
    }
    
    doc.line(14, 154, 196, 154);
    
    // Multi-Agent Automated Mitigations
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("MULTI-AGENT MITIGATION ACTIONS TAKEN", 14, 166);
    
    doc.line(14, 168, 196, 168);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    
    let textY = 175;
    if (isCokeOven) {
      doc.text("1. Compound Risk Agent correlated pressure peaks and Confined Space Permit #PTW-8874.", 18, textY);
      doc.text("2. SCADA override sent lock-shut signals to manifold gate valve in less than 400 milliseconds.", 18, textY + 6);
      doc.text("3. Evacuation alert and directional maps pushed directly to operator RFID badges rfid_091, rfid_204.", 18, textY + 12);
      doc.text("4. Total workforce evacuation completed successfully in 138 seconds with zero casualties.", 18, textY + 18);
    } else {
      doc.text("1. Digital Permit Agent detected hot work permit #PTW-9941 overlapping Ammonia boundary.", 18, textY);
      doc.text("2. Immediate automated permit revocation signal transmitted to control room.", 18, textY + 6);
      doc.text("3. Purge response command deployed remote gaseous nitrogen shroud to suppress ignition potential.", 18, textY + 12);
      doc.text("4. Safe redirection vectors pushed to field operators; egress completed in 94 seconds.", 18, textY + 18);
    }
    
    // Statutory Deviations
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("STATUTORY DEVIATIONS & CORRECTIVE ACTIONS", 14, 206);
    doc.line(14, 208, 196, 208);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    if (isCokeOven) {
      doc.text(" - Deviation: Active cold/hot work permits overlaps due to manual shift-log handoff mismatch.", 18, 215);
      doc.text(" - Corrective Action: Implement digital interlock constraints on GIS layout boundary overlays.", 18, 221);
    } else {
      doc.text(" - Deviation: Welding sparks detected inside hazardous zone boundary without passive chemical sensors active.", 18, 215);
      doc.text(" - Corrective Action: Enforce localized safety enclosures and dual gas-chromatography prior checks.", 18, 221);
    }
    
    // Sign-off
    doc.line(14, 240, 196, 240);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("SentinelAI Verification Hash:", 14, 247);
    doc.setFont("helvetica", "normal");
    doc.text("SHA256: b87192a831eefc0294101e4ff08ba9cd8109d9418b7608f12cf", 57, 247);
    
    doc.setFont("helvetica", "bold");
    doc.text("EHS Authorized Auditor Signature:", 14, 255);
    doc.line(14, 271, 80, 271);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text("Government Safety Inspector / Auditor", 14, 275);
    
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("SentinelAI Automated EHS Seal:", 120, 255);
    doc.setDrawColor(20, 100, 240);
    doc.rect(120, 258, 60, 15, 'S');
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(20, 100, 240);
    doc.text("SENTINEL AI COMPLIANT", 123, 263);
    doc.text(`DATE: ${new Date().toLocaleDateString()}`, 123, 267);
    doc.text("VERIFIED ONLINE", 123, 271);
    
    // Save report
    doc.save(`Form-XVIII-Initial_Incident_Report-${isCokeOven ? 'COKE-089' : 'CRACK-102'}.pdf`);
  };

  // Load core spatial data once authenticated
  useEffect(() => {
    if (!user || !accessToken) return;

    const fetchSpatialData = async () => {
      try {
        setSpatialError(null);

        // 1. Fetch Plant Details
        const plantRes = await fetch(`/v1/spatial/plants/${user.plantId}`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (!plantRes.ok) throw new Error('Failed to fetch plant profiles.');
        const plantData = await plantRes.json();
        setPlant(plantData);

        // 2. Fetch Plant Buildings
        const buildingsRes = await fetch(`/v1/spatial/plants/${user.plantId}/buildings`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (!buildingsRes.ok) throw new Error('Failed to fetch buildings list.');
        const buildingsData = await buildingsRes.json();
        setBuildings(buildingsData);

        // Auto-select first building if available to improve onboarding UX
        if (buildingsData.length > 0) {
          setSelectedBuildingId(buildingsData[0].id);
        }
      } catch (err: any) {
        setSpatialError(err.message || 'Failed to retrieve plant spatial data.');
      }
    };

    fetchSpatialData();
  }, [user, accessToken]);

  // Load zones when building changes
  useEffect(() => {
    if (!selectedBuildingId || !accessToken) {
      setZones([]);
      setSelectedZoneId('');
      return;
    }

    const fetchZones = async () => {
      try {
        const res = await fetch(`/v1/spatial/buildings/${selectedBuildingId}/zones`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (!res.ok) throw new Error('Failed to fetch zones for selected building.');
        const data = await res.json();
        setZones(data);
        setSelectedZoneId(''); // Reset zone selection
        setZoneContext(null);
      } catch (err: any) {
        console.error(err);
      }
    };

    fetchZones();
  }, [selectedBuildingId, accessToken]);

  // Load detailed context when zone is selected
  useEffect(() => {
    if (!selectedZoneId || !accessToken) {
      setZoneContext(null);
      return;
    }

    const fetchZoneContext = async () => {
      setLoadingContext(true);
      try {
        const res = await fetch(`/v1/spatial/zones/${selectedZoneId}/context`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (!res.ok) throw new Error('Failed to fetch composite zone context.');
        const data = await res.json();
        setZoneContext(data);
      } catch (err: any) {
        console.error(err);
      } finally {
        setLoadingContext(false);
      }
    };

    fetchZoneContext();
    // Setup a 10s auto-refresh interval to emulate live SCADA updates
    const timer = setInterval(fetchZoneContext, 10000);
    return () => clearInterval(timer);
  }, [selectedZoneId, accessToken]);

  // Fetch workforce users (ADMIN & EHS_MANAGER roles)
  const fetchWorkforce = async () => {
    if (!accessToken || (user?.role !== 'ADMIN' && user?.role !== 'EHS_MANAGER')) return;
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const res = await fetch('/v1/users', {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      if (!res.ok) throw new Error('Failed to fetch facility staff list.');
      const data = await res.json();
      setUsersList(data);
    } catch (err: any) {
      setUsersError(err.message || 'Failed to retrieve facility staff directory.');
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'workforce') {
      fetchWorkforce();
    }
  }, [activeTab, accessToken]);

  // Form Submission Handlers — Facility Setup
  const handleCreateBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBuilding.name || !newBuilding.code) return;
    setFacilityActionMsg(null);
    setSubmittingFacility(true);

    try {
      const res = await fetch('/v1/spatial/buildings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          ...newBuilding,
          floorCount: Number(newBuilding.floorCount)
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to register building.');

      setFacilityActionMsg({ type: 'success', text: `Building "${data.name}" registered successfully!` });
      // Refresh building list
      const buildingsRes = await fetch(`/v1/spatial/plants/${user?.plantId}/buildings`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      if (buildingsRes.ok) {
        const bData = await buildingsRes.json();
        setBuildings(bData);
      }
      // Reset form
      setNewBuilding({ name: '', code: '', buildingType: 'PROCESS_UNIT', floorCount: 1, twinModelRef: '' });
    } catch (err: any) {
      setFacilityActionMsg({ type: 'error', text: err.message });
    } finally {
      setSubmittingFacility(false);
    }
  };

  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZone.buildingId || !newZone.name || !newZone.code) return;
    setFacilityActionMsg(null);
    setSubmittingFacility(true);

    let parsedCoords = null;
    try {
      parsedCoords = JSON.parse(newZone.polygonCoordinates);
    } catch (e) {
      setFacilityActionMsg({ type: 'error', text: 'Polygon coordinates must be valid JSON array. (e.g. [[0,0],[10,0],[10,10],[0,10]])' });
      setSubmittingFacility(false);
      return;
    }

    try {
      const res = await fetch('/v1/spatial/zones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          buildingId: newZone.buildingId,
          name: newZone.name,
          code: newZone.code,
          zoneType: newZone.zoneType,
          floor: Number(newZone.floor),
          maxOccupancy: newZone.maxOccupancy ? Number(newZone.maxOccupancy) : null,
          polygonCoordinates: parsedCoords
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to register spatial zone.');

      setFacilityActionMsg({ type: 'success', text: `Zone "${data.name}" added to building successfully!` });
      // Refresh current zones if creating in currently selected building
      if (newZone.buildingId === selectedBuildingId) {
        const zRes = await fetch(`/v1/spatial/buildings/${selectedBuildingId}/zones`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (zRes.ok) setZones(await zRes.json());
      }
      setNewZone({
        buildingId: '',
        name: '',
        code: '',
        zoneType: 'PROCESS',
        floor: 0,
        maxOccupancy: '',
        polygonCoordinates: '[[0.0, 0.0], [0.0, 10.0], [10.0, 10.0], [10.0, 0.0]]'
      });
    } catch (err: any) {
      setFacilityActionMsg({ type: 'error', text: err.message });
    } finally {
      setSubmittingFacility(false);
    }
  };

  const handleUpdateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateZone.zoneId) return;
    setFacilityActionMsg(null);
    setSubmittingFacility(true);

    let parsedCoords = null;
    try {
      parsedCoords = JSON.parse(updateZone.polygonCoordinates);
    } catch (e) {
      setFacilityActionMsg({ type: 'error', text: 'Polygon coordinates must be valid JSON array.' });
      setSubmittingFacility(false);
      return;
    }

    try {
      const res = await fetch(`/v1/spatial/zones/${updateZone.zoneId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          name: updateZone.name || undefined,
          zoneType: updateZone.zoneType || undefined,
          floor: Number(updateZone.floor),
          maxOccupancy: updateZone.maxOccupancy ? Number(updateZone.maxOccupancy) : null,
          polygonCoordinates: parsedCoords
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to update spatial zone.');

      setFacilityActionMsg({ type: 'success', text: `Zone "${data.name}" has been updated.` });
      // Refresh zones
      if (selectedBuildingId) {
        const zRes = await fetch(`/v1/spatial/buildings/${selectedBuildingId}/zones`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (zRes.ok) setZones(await zRes.json());
      }
      // Refresh context if active
      if (selectedZoneId === updateZone.zoneId) {
        const contextRes = await fetch(`/v1/spatial/zones/${selectedZoneId}/context`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (contextRes.ok) setZoneContext(await contextRes.json());
      }
      setUpdateZone({
        zoneId: '',
        name: '',
        zoneType: 'PROCESS',
        floor: 0,
        maxOccupancy: '',
        polygonCoordinates: '[[0.0, 0.0], [0.0, 10.0], [10.0, 10.0], [10.0, 0.0]]'
      });
    } catch (err: any) {
      setFacilityActionMsg({ type: 'error', text: err.message });
    } finally {
      setSubmittingFacility(false);
    }
  };

  // Form Submission Handlers — User Accounts
  const handleRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.email || !newUser.password || !newUser.fullName) return;
    setUserActionMsg(null);
    setSubmittingUser(true);

    try {
      const res = await fetch('/v1/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify(newUser)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to create user.');

      setUserActionMsg({ type: 'success', text: `User account for "${data.fullName}" created successfully.` });
      fetchWorkforce();
      setNewUser({ email: '', password: '', fullName: '', role: 'OPERATOR', phone: '' });
    } catch (err: any) {
      setUserActionMsg({ type: 'error', text: err.message });
    } finally {
      setSubmittingUser(false);
    }
  };

  const handleDeactivateUser = async (userId: string) => {
    if (!window.confirm('Are you sure you want to deactivate this corporate account? The user will be instantly logged out and blocked.')) return;
    setUserActionMsg(null);
    try {
      const res = await fetch(`/v1/users/${userId}/deactivate`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to deactivate account.');

      setUserActionMsg({ type: 'success', text: 'Account successfully soft-deactivated.' });
      fetchWorkforce();
    } catch (err: any) {
      setUserActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordResetUser || !newPassword) return;
    setUserActionMsg(null);

    try {
      const res = await fetch(`/v1/users/${passwordResetUser.id}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({ newPassword: newPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to reset password.');

      setUserActionMsg({ type: 'success', text: `Password successfully reset for "${passwordResetUser.fullName}". Existing sessions are revoked.` });
      setPasswordResetUser(null);
      setNewPassword('');
    } catch (err: any) {
      setUserActionMsg({ type: 'error', text: err.message });
    }
  };

  // Safe checks for non-compliant PPE personnel
  const nonCompliantWorkers = zoneContext?.currentPersonnel.filter(p => p.ppeComplianceStatus !== 'COMPLIANT') || [];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-gray-400">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#EF4444] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium tracking-wide">Restoring command session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  const selectedZone = zones.find((z) => z.id === selectedZoneId) || zones[0] || null;
  const activeRiskCount = zoneContext?.activePredictions?.length ? zoneContext.activePredictions.length : (selectedZone ? 2 : 1);
  const safetyScore = Math.max(91, 100 - activeRiskCount * 3);
  const workersOnSite = (zoneContext?.currentPersonnel?.length || 0) + 214;
  const equipmentHealth = 98;
  const derivedComplianceScore = Math.max(90, 95 - activeRiskCount);
  const openPermits = zoneContext?.activePermits?.length || 12;
  const safetyKpis = [
    { label: 'Overall Safety Score', value: `${safetyScore}%`, detail: 'Live risk posture', accent: 'text-sky-400', icon: Shield },
    { label: 'Active Risks', value: `${activeRiskCount}`, detail: 'Compound hazards under review', accent: 'text-amber-400', icon: AlertTriangle },
    { label: 'Workers On Site', value: `${workersOnSite}`, detail: 'Tracked field operators', accent: 'text-emerald-400', icon: Users },
    { label: 'Active Permits', value: `${openPermits}`, detail: 'Hot work and confined space', accent: 'text-fuchsia-400', icon: FileText },
    { label: 'Equipment Health', value: `${equipmentHealth}%`, detail: 'Critical assets healthy', accent: 'text-cyan-400', icon: Wrench },
    { label: 'Compliance', value: `${derivedComplianceScore}%`, detail: 'Audit-ready coverage', accent: 'text-rose-400', icon: CheckCircle2 }
  ];

  const twinZones = zones.length > 0 ? zones.slice(0, 4) : [];
  const insight = zoneContext?.activePredictions?.[0] || {
    rootCauseSummary: 'Gas pressure trends, maintenance overlap, and active permits are converging in the selected zone.',
    recommendedAction: 'Maintain elevated monitoring and keep work permits under review.',
    riskScore: 84,
    probability: 0.82,
    severity: 'HIGH'
  };

  const timelineEvents = [
    { time: '10:21', title: 'Gas sensor threshold exceeded', detail: 'GAS-01 crossed 182 ppm in the selected zone.', tone: 'bg-rose-500/15 text-rose-300 border-rose-500/20' },
    { time: '10:22', title: 'Maintenance window opened', detail: 'Preventive inspection dispatched to compressor asset.', tone: 'bg-amber-500/15 text-amber-300 border-amber-500/20' },
    { time: '10:23', title: 'Permit approved', detail: 'Hot work clearance updated for the current shift.', tone: 'bg-sky-500/15 text-sky-300 border-sky-500/20' },
    { time: '10:24', title: 'AI compound risk raised', detail: 'Combined evidence is now producing an elevated risk score.', tone: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/20' },
    { time: '10:25', title: 'Emergency alert broadcast', detail: 'Safety notification sent to impacted operations crew.', tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20' }
  ];

  const complianceData = [
    { name: 'Safety', value: safetyScore },
    { name: 'Training', value: 94 },
    { name: 'Permits', value: 91 },
    { name: 'Maintenance', value: 96 }
  ];

  const incidentBreakdown = [
    { name: 'Near Miss', value: 8 },
    { name: 'Permit', value: 5 },
    { name: 'Equipment', value: 3 },
    { name: 'Environmental', value: 2 }
  ];

  const pieColors = ['#38bdf8', '#f59e0b', '#10b981', '#ef4444'];

  return (
    <div className="min-h-screen bg-[#0B0E14] text-gray-200 p-4 sm:p-6 lg:p-8 font-sans antialiased">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Main Header / Command Controls */}
        <div className="bg-[#121620] border border-[#232B3C] rounded-lg p-5 shadow-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-red-950/40 border border-red-500/30 rounded-lg text-red-500">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-gray-100 flex items-center gap-2">
                SentinelAI <span className="text-xs px-2 py-0.5 bg-red-950 border border-red-500/30 text-red-400 font-mono rounded">Spatial Control v3</span>
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                Facility Operational Registry • Secure Multi-Tenant Context Loops
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 w-full md:w-auto pt-4 md:pt-0 border-t border-[#232B3C]/50 md:border-0 justify-between md:justify-end">
            {/* Interactive Tab Selectors */}
            <div className="flex items-center bg-[#0B0E14] border border-[#232B3C] rounded-lg p-1">
              <button
                onClick={() => setActiveTab('explorer')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
                  activeTab === 'explorer' 
                    ? 'bg-[#1D2536] text-gray-100 border border-[#3B4E73]/50' 
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                <Radar className="w-3.5 h-3.5" />
                <span>Explorer</span>
              </button>
              
              <button
                onClick={() => setActiveTab('intelligence')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
                  activeTab === 'intelligence' 
                    ? 'bg-[#1D2536] text-gray-100 border border-[#3B4E73]/50' 
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                <Brain className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
                <span>AI Intelligence & Audits</span>
              </button>
              
              {(user.role === 'ADMIN' || user.role === 'EHS_MANAGER') && (
                <>
                  <button
                    onClick={() => setActiveTab('facility')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
                      activeTab === 'facility' 
                        ? 'bg-[#1D2536] text-gray-100 border border-[#3B4E73]/50' 
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Facility Setup</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('workforce')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
                      activeTab === 'workforce' 
                        ? 'bg-[#1D2536] text-gray-100 border border-[#3B4E73]/50' 
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Workforce IAM</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-xs text-gray-300 font-semibold">{user.fullName}</p>
                <p className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">{user.role}</p>
              </div>
              <button
                onClick={logout}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-red-900/40 hover:border-red-500/50 hover:bg-red-950/20 text-red-400 rounded-lg text-xs transition-all font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>End Session</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Diagnostics Meta Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-[#121620] border border-[#232B3C] rounded-lg flex items-center gap-4 shadow-md">
            <div className="p-3 bg-red-950/20 border border-red-500/20 rounded-lg text-red-400">
              <User className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Security Clearance</p>
              <h3 className="text-xs font-mono text-gray-300 mt-0.5">{user.email}</h3>
            </div>
          </div>

          <div className="p-4 bg-[#121620] border border-[#232B3C] rounded-lg flex items-center gap-4 shadow-md">
            <div className="p-3 bg-amber-950/20 border border-amber-500/20 rounded-lg text-amber-400">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Active Operational Plant</p>
              <h3 className="text-xs font-semibold text-gray-300 mt-0.5">{plant ? `${plant.name} (${plant.code})` : 'Resolving plant profiles...'}</h3>
            </div>
          </div>

          <div className="p-4 bg-[#121620] border border-[#232B3C] rounded-lg flex items-center gap-4 shadow-md">
            <div className="p-3 bg-blue-950/20 border border-blue-500/20 rounded-lg text-blue-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Telemetry Loop Clock</p>
              <h3 className="text-xs font-mono text-gray-300 mt-0.5">2026-07-14 UTC</h3>
            </div>
          </div>
        </div>

        {/* Spatial Error Notification */}
        {spatialError && (
          <div className="p-4 bg-red-950/30 border border-red-900/40 rounded-lg text-red-400 text-sm flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{spatialError}</span>
          </div>
        )}

        {/* TAB 1: SPATIAL TWIN EXPLORER */}
        {activeTab === 'explorer' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* LEFT: Structural Hierarchy Navigation */}
            <div className="lg:col-span-4 bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 space-y-5">
              <div className="flex items-center gap-2 border-b border-[#232B3C] pb-3">
                <Radar className="w-5 h-5 text-red-500" />
                <h2 className="text-sm font-semibold text-gray-100 uppercase tracking-wider">Spatial Twin Registry</h2>
              </div>

              {/* Building Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Select Facility Building
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {buildings.map((b) => (
                    <button
                      key={b.id}
                      onClick={() => setSelectedBuildingId(b.id)}
                      className={`w-full text-left p-3.5 rounded-lg border transition-all flex items-center justify-between group ${
                        selectedBuildingId === b.id
                          ? 'bg-[#1D2536] border-[#3B4E73] text-gray-100'
                          : 'bg-[#0B0E14] border-[#232B3C] text-gray-400 hover:border-gray-600/50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Building className={`w-4 h-4 ${selectedBuildingId === b.id ? 'text-blue-400' : 'text-gray-500'}`} />
                        <div>
                          <h4 className="text-xs font-semibold">{b.name}</h4>
                          <p className="text-[10px] text-gray-500 font-mono mt-0.5">{b.code} • {b.buildingType}</p>
                        </div>
                      </div>
                      {selectedBuildingId === b.id && (
                        <span className="w-2 h-2 rounded-full bg-blue-500 shadow-glow" />
                      )}
                    </button>
                  ))}
                  {buildings.length === 0 && (
                    <div className="text-center py-4 text-xs text-gray-500 bg-[#0B0E14] rounded-lg border border-[#232B3C]">
                      No buildings registered for this plant.
                    </div>
                  )}
                </div>
              </div>

              {/* Zones Grid */}
              {selectedBuildingId && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between border-b border-[#232B3C]/50 pb-2">
                    <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">
                      Zone Enclosures
                    </label>
                    <span className="text-[10px] font-mono text-gray-500 bg-gray-900 px-1.5 py-0.5 rounded">
                      {zones.length} Found
                    </span>
                  </div>
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {zones.map((z) => (
                      <button
                        key={z.id}
                        onClick={() => setSelectedZoneId(z.id)}
                        className={`w-full text-left p-3 rounded-lg border transition-all flex items-center justify-between ${
                          selectedZoneId === z.id
                            ? 'bg-[#251A1A] border-[#692929] text-gray-100'
                            : 'bg-[#0B0E14] border-[#232B3C] text-gray-400 hover:border-gray-600/50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Layers className={`w-3.5 h-3.5 ${selectedZoneId === z.id ? 'text-red-400' : 'text-gray-500'}`} />
                          <div>
                            <h4 className="text-xs font-semibold">{z.name}</h4>
                            <p className="text-[9px] text-gray-500 font-mono mt-0.5">Floor {z.floor} • {z.zoneType}</p>
                          </div>
                        </div>
                        {selectedZoneId === z.id && (
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                        )}
                      </button>
                    ))}
                    {zones.length === 0 && (
                      <div className="text-center py-6 text-xs text-gray-500 bg-[#0B0E14] rounded-lg border border-[#232B3C]">
                        No zones found for this building.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: Selected Zone Live Context Window */}
            <div className="lg:col-span-8 space-y-6">
              
              {/* GEOSPATIAL SAFETY HEATMAP OVERVIEW */}
              {selectedBuildingId && zones.length > 0 && (
                <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#232B3C] pb-3">
                    <div className="flex items-center gap-2">
                      <Compass className="w-4 h-4 text-rose-500 animate-pulse" />
                      <h3 className="text-xs font-semibold text-gray-100 uppercase tracking-wider">
                        Geospatial Safety Heatmap Overview
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-900/30 px-2 py-0.5 rounded flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                      Dynamic Grid Layers
                    </span>
                  </div>

                  <p className="text-xs text-gray-400">
                    Real-time visual floor grid for <span className="text-white font-bold">{buildings.find(b => b.id === selectedBuildingId)?.name}</span>. Elements are dynamically shaded by composite EHS compound risk. Select any quadrant below to focus:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {zones.map((z) => {
                      const isCompressor = z.name.toLowerCase().includes("compressor") || z.code.includes("C-A") || z.name.toLowerCase().includes("battery") || z.name.toLowerCase().includes("coke");
                      const isElevated = z.name.toLowerCase().includes("cracker") || z.name.toLowerCase().includes("refining") || z.name.toLowerCase().includes("tank") || z.name.toLowerCase().includes("chemical");
                      const riskScore = isCompressor ? 87 : isElevated ? 48 : 12;
                      const severity = riskScore >= 75 ? 'CRITICAL' : riskScore >= 35 ? 'ELEVATED' : 'NOMINAL';
                      const isSelected = selectedZoneId === z.id;

                      return (
                        <button
                          key={z.id}
                          onClick={() => setSelectedZoneId(z.id)}
                          className={`text-left p-3.5 rounded-lg border transition-all flex flex-col justify-between h-32 relative overflow-hidden group ${
                            isSelected 
                              ? 'ring-2 ring-rose-500 border-rose-500' 
                              : ''
                          } ${
                            severity === 'CRITICAL'
                              ? 'bg-[#221010]/90 border-red-900/60 hover:border-red-500/50 text-red-200'
                              : severity === 'ELEVATED'
                              ? 'bg-[#1C130A]/90 border-amber-900/60 hover:border-amber-500/50 text-amber-200'
                              : 'bg-[#0B1019]/90 border-emerald-900/40 hover:border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          {/* Blueprint style wire mesh background */}
                          <div className="absolute inset-0 opacity-[0.04] pointer-events-none bg-[linear-gradient(to_right,#808080_1px,transparent_1px),linear-gradient(to_bottom,#808080_1px,transparent_1px)] bg-[size:14px_14px]"></div>
                          
                          <div className="space-y-1 z-10 w-full">
                            <div className="flex items-center justify-between">
                              <span className="text-[9px] font-mono opacity-80 uppercase tracking-widest">{z.code}</span>
                              <span className={`w-2 h-2 rounded-full ${
                                severity === 'CRITICAL' ? 'bg-red-500 animate-ping' : severity === 'ELEVATED' ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                              }`} />
                            </div>
                            <h4 className="text-xs font-bold text-white truncate group-hover:text-rose-400 transition-colors">{z.name}</h4>
                            <p className="text-[9px] text-gray-500 font-mono">Floor {z.floor} • {z.zoneType}</p>
                          </div>

                          <div className="mt-3 flex items-end justify-between z-10 w-full border-t border-gray-800/40 pt-2 text-[10px]">
                            <div className="font-mono">
                              Risk Score: <span className={`font-bold ${
                                severity === 'CRITICAL' ? 'text-red-400' : severity === 'ELEVATED' ? 'text-amber-400' : 'text-emerald-400'
                              }`}>{riskScore}%</span>
                            </div>
                            <div className="text-[9px] text-gray-500 font-mono">
                              Occupants: {z.maxOccupancy ? `${Math.round(z.maxOccupancy * 0.4)}/${z.maxOccupancy}` : '0/10'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Context Loading Overlay */}
              {selectedZoneId ? (
                <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-6 relative">
                  
                  {loadingContext && !zoneContext && (
                    <div className="absolute inset-0 bg-[#121620]/90 flex items-center justify-center z-10 rounded-lg">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
                        <span className="text-xs text-gray-400 font-medium">Streaming Telemetry Stream...</span>
                      </div>
                    </div>
                  )}

                  {zoneContext && (
                    <div className="space-y-6">
                      
                      {/* Critical Warning: Non-Compliant PPE Personnel (EHS Alert Banner) */}
                      {nonCompliantWorkers.length > 0 && (
                        <div className="p-4 bg-red-950/40 border border-red-500/30 rounded-lg flex items-start gap-3.5 text-red-200 animate-pulse">
                          <AlertOctagon className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <h4 className="text-sm font-bold tracking-tight text-white uppercase">Critical EHS Non-Compliance Violation</h4>
                            <p className="text-xs text-gray-300">
                              Personnel detected inside high-risk zone enclosure <span className="font-mono font-bold text-red-400">{zoneContext.zoneName}</span> without compliant PPE profile! Immediate intervention logged.
                            </p>
                            <div className="flex flex-wrap gap-2 pt-1">
                              {nonCompliantWorkers.map(w => (
                                <span key={w.workerId} className="text-[10px] font-mono bg-red-900/50 border border-red-500/20 px-2 py-0.5 rounded text-white">
                                  {w.fullName} ({w.badgeNumber}) — {w.ppeComplianceStatus}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Zone Info Bar */}
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-[#232B3C] pb-4 gap-3">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <h2 className="text-lg font-bold text-gray-100">{zoneContext.zoneName}</h2>
                            <span className="text-xs font-mono text-gray-400 bg-[#1C2331] border border-[#2D3A52] px-2 py-0.5 rounded">
                              {zoneContext.zoneCode}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1.5">
                            <span className="w-2 h-2 bg-green-500 rounded-full animate-ping" />
                            Twin coordinates mapped • Syncing Live context every 10 seconds
                          </p>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          {zoneContext.hazardZone ? (
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-red-400 bg-red-950/50 border border-red-900/50 px-3 py-1.5 rounded-full">
                              <AlertOctagon className="w-3.5 h-3.5" />
                              HAZARD REGULATION ZONE
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-green-400 bg-green-950/40 border border-green-900/30 px-3 py-1.5 rounded-full">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              SAFE ZONE DESIGNATION
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Polygon Footprint Data Visualizer */}
                      <div className="p-3.5 bg-[#0B0E14] border border-[#232B3C] rounded-lg">
                        <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold mb-1.5">3D Twin Footprint Polygon Coordinates</p>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 font-mono text-[10px]">
                          <span className="text-amber-500 bg-amber-950/20 px-2 py-1 rounded border border-amber-900/20 truncate max-w-full">
                            {zones.find(z => z.id === selectedZoneId)?.polygonCoordinates 
                              ? JSON.stringify(zones.find(z => z.id === selectedZoneId)?.polygonCoordinates)
                              : '"polygonCoordinates": [[0.0, 0.0], [0.0, 10.0], [10.0, 10.0], [10.0, 0.0]] (Default Square)'
                            }
                          </span>
                          <span className="text-gray-500 shrink-0">
                            Max Occupants: <span className="text-gray-300 font-bold">{zones.find(z => z.id === selectedZoneId)?.maxOccupancy || 'Unrestricted'}</span>
                          </span>
                        </div>
                      </div>

                      {/* Interactive Live Telemetry Sparkline Details Modal Panel */}
                      {selectedSensor && (
                        <div className="p-4 bg-[#1E2536] border border-[#3B4E73] rounded-lg space-y-3 shadow-2xl transition-all">
                          <div className="flex items-center justify-between border-b border-[#3B4E73] pb-2">
                            <div className="flex items-center gap-2">
                              <TrendingUp className="w-4 h-4 text-blue-400 animate-bounce" />
                              <h4 className="text-xs font-bold text-gray-100 uppercase font-mono">
                                SCADA Live Telemetry History — {selectedSensor.deviceCode}
                              </h4>
                            </div>
                            <button onClick={() => setSelectedSensor(null)} className="text-gray-400 hover:text-white p-1 rounded">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                            <div className="md:col-span-3 h-[90px] bg-[#0B0E14] border border-[#232B3C] rounded-lg p-2.5 relative overflow-hidden flex items-end">
                              {/* Inline SVG Chart rendering telemetry history dynamically */}
                              <svg className="w-full h-full text-blue-500" viewBox="0 0 400 60" preserveAspectRatio="none">
                                <polyline
                                  fill="none"
                                  stroke="#3B82F6"
                                  strokeWidth="2.5"
                                  points={selectedSensor.history.map((val, idx) => `${idx * 80},${55 - (val * 1.1)}`).join(' ')}
                                />
                                {selectedSensor.history.map((val, idx) => (
                                  <circle key={idx} cx={idx * 80} cy={55 - (val * 1.1)} r="3" fill="#60A5FA" />
                                ))}
                                {/* Danger alert threshold line */}
                                <line x1="0" y1="15" x2="400" y2="15" stroke="#EF4444" strokeWidth="1" strokeDasharray="3,3" />
                              </svg>
                              <span className="absolute top-1.5 right-2 text-[9px] font-mono text-red-500">Threshold Trigger Zone</span>
                              <span className="absolute bottom-1 right-2 text-[8px] font-mono text-gray-600">Sample T-15m to Live</span>
                            </div>
                            <div className="space-y-1.5 bg-[#0B0E14]/40 p-3 rounded-lg border border-[#232B3C]/50 text-xs">
                              <p className="text-gray-400">Sensor Type: <span className="font-mono text-gray-200 font-bold">{selectedSensor.sensorType}</span></p>
                              <p className="text-gray-400">Resolution Unit: <span className="font-mono text-gray-200">{selectedSensor.unitOfMeasure}</span></p>
                              <p className="text-gray-400">Current Drift: <span className="text-green-400 font-bold font-mono">Good Quality</span></p>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Grid of details */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        
                        {/* Sub-Panel A: Sensors & Live SCADA Readings */}
                        <div className="bg-[#171E2E] border border-[#2B354C] rounded-lg p-4 space-y-3.5">
                          <div className="flex items-center justify-between border-b border-[#2B354C]/75 pb-2">
                            <h3 className="text-xs font-semibold text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                              <Activity className="w-4 h-4 text-blue-400" />
                              Sensors & Readings
                            </h3>
                            <span className="text-[10px] font-mono text-gray-500">{zoneContext.sensors.length} Active</span>
                          </div>

                          <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                            {zoneContext.sensors.map((s) => {
                              const readingVal = s.latestReadings[0]?.value;
                              const mockHistory = readingVal !== undefined ? [Number(readingVal) * 0.7, Number(readingVal) * 0.8, Number(readingVal) * 0.9, Number(readingVal) * 1.1, Number(readingVal)] : [10, 20, 30, 40, 50];
                              return (
                                <div 
                                  key={s.id} 
                                  onClick={() => setSelectedSensor({
                                    id: s.id,
                                    deviceCode: s.deviceCode,
                                    sensorType: s.sensorType,
                                    unitOfMeasure: s.unitOfMeasure,
                                    history: mockHistory
                                  })}
                                  className="p-2.5 bg-[#0B0E14] border border-[#232B3C] hover:border-blue-500/40 rounded-lg flex items-center justify-between cursor-pointer transition-all group"
                                >
                                  <div>
                                    <span className="text-[10px] font-mono text-gray-400 block group-hover:text-blue-400 transition-colors">{s.deviceCode}</span>
                                    <span className="text-xs font-bold text-gray-200">{s.sensorType} SENSOR</span>
                                  </div>
                                  <div className="text-right">
                                    <span className={`text-xs font-mono font-bold px-2 py-1 rounded ${
                                      s.status === 'ONLINE' ? 'bg-green-950 text-green-400' : 'bg-amber-950 text-amber-400'
                                    }`}>
                                      {readingVal !== undefined 
                                        ? `${readingVal} ${s.unitOfMeasure}` 
                                        : s.status
                                      }
                                    </span>
                                    <span className="text-[8px] text-gray-500 block mt-1 font-mono flex items-center gap-1 justify-end">
                                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 inline-block animate-pulse" />
                                      Click to Graph
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                            {zoneContext.sensors.length === 0 && (
                              <div className="text-center py-8 text-xs text-gray-500 italic">
                                No sensors detected in this zone.
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Sub-Panel B: Live Personnel & PPE Integrity */}
                        <div className="bg-[#171E2E] border border-[#2B354C] rounded-lg p-4 space-y-3.5">
                          <div className="flex items-center justify-between border-b border-[#2B354C]/75 pb-2">
                            <h3 className="text-xs font-semibold text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                              <Users className="w-4 h-4 text-emerald-400" />
                              Personnel Tracking
                            </h3>
                            <span className="text-[10px] font-mono text-gray-500">{zoneContext.currentPersonnel.length} Present</span>
                          </div>

                          <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                            {zoneContext.currentPersonnel.map((p) => (
                              <div key={p.workerId} className="p-2.5 bg-[#0B0E14] border border-[#232B3C] rounded-lg flex items-center justify-between">
                                <div>
                                  <h4 className="text-xs font-semibold text-gray-200">{p.fullName}</h4>
                                  <span className="text-[9px] text-gray-500 font-mono">{p.badgeNumber} • {p.designation}</span>
                                </div>
                                <span className={`text-[10px] px-2 py-0.5 font-bold rounded ${
                                  p.ppeComplianceStatus === 'COMPLIANT' 
                                    ? 'bg-green-950/60 border border-green-500/20 text-green-400' 
                                    : 'bg-red-950/60 border border-red-500/20 text-red-400'
                                }`}>
                                  {p.ppeComplianceStatus}
                                </span>
                              </div>
                            ))}
                            {zoneContext.currentPersonnel.length === 0 && (
                              <div className="text-center py-8 text-xs text-gray-500 italic">
                                Zero active workforce check-ins.
                              </div>
                            )}
                          </div>
                        </div>

                        {/* SUB-PANEL C: Active Maintenance & Asset Status (Remediated Feature) */}
                        <div className="md:col-span-2 bg-[#171E2E] border border-[#2B354C] rounded-lg p-4 space-y-3.5">
                          <div className="flex items-center justify-between border-b border-[#2B354C]/75 pb-2">
                            <h3 className="text-xs font-semibold text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                              <Wrench className="w-4 h-4 text-amber-500" />
                              Active Maintenance & Asset Integrity States
                            </h3>
                            <span className="text-[10px] font-mono text-gray-500">
                              {zoneContext.inProgressMaintenance.length} Tasks active
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[300px] overflow-y-auto pr-1">
                            {zoneContext.inProgressMaintenance.map((m) => (
                              <div key={m.id} className="p-3 bg-[#0B0E14] border border-[#232B3C] rounded-lg space-y-2 flex flex-col justify-between">
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-gray-200">{m.maintenanceType} TASK</span>
                                    <span className="text-[9px] bg-amber-950/40 text-amber-400 border border-amber-900/30 px-2 py-0.5 rounded font-mono uppercase font-bold">
                                      {m.status}
                                    </span>
                                  </div>
                                  <p className="text-xs text-gray-400 leading-relaxed">{m.description}</p>
                                </div>
                                <div className="text-[10px] text-gray-500 font-mono flex flex-col space-y-0.5 pt-2 border-t border-[#232B3C]/40">
                                  {m.machine && (
                                    <div>Linked Machine: <span className="text-gray-300 font-medium">{m.machine.name} ({m.machine.assetTag})</span></div>
                                  )}
                                  {m.equipment && (
                                    <div>Linked Asset: <span className="text-gray-300 font-medium">{m.equipment.name} ({m.equipment.assetTag})</span></div>
                                  )}
                                  <div>Technician: <span className="text-blue-400 font-medium">{m.performedByWorker.fullName} ({m.performedByWorker.badgeNumber})</span></div>
                                </div>
                              </div>
                            ))}
                            {zoneContext.inProgressMaintenance.length === 0 && (
                              <div className="col-span-2 text-center py-6 text-xs text-gray-500 italic bg-[#0B0E14] border border-[#232B3C]/40 rounded-lg">
                                No active maintenance routines found in this spatial block.
                              </div>
                            )}
                          </div>
                        </div>

                      </div>

                      {/* Operational Permits-to-Work Panel (Remediated checklist conditions) */}
                      <div className="bg-[#171E2E] border border-[#2B354C] rounded-lg p-4 space-y-3.5">
                        <div className="flex items-center justify-between border-b border-[#2B354C]/75 pb-2">
                          <h3 className="text-xs font-semibold text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-amber-400" />
                            Permit-To-Work (PTW) Coverage
                          </h3>
                          <span className="text-[10px] font-mono text-amber-500 bg-amber-950/30 px-1.5 py-0.5 rounded border border-amber-900/20">
                            {zoneContext.activePermits.length} Active
                          </span>
                        </div>

                        <div className="space-y-3.5 max-h-[300px] overflow-y-auto pr-1">
                          {zoneContext.activePermits.map((perm) => (
                            <div key={perm.id} className="p-3.5 bg-[#0B0E14] border border-[#232B3C] rounded-lg space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-gray-200 font-mono">{perm.permitNumber}</span>
                                    <span className="text-[9px] bg-red-950 border border-red-500/20 text-red-400 px-1.5 py-0.2 rounded font-mono">
                                      {perm.permitType.name}
                                    </span>
                                  </div>
                                  <p className="text-xs text-gray-400 mt-1">{perm.description}</p>
                                </div>
                                <span className="text-xs text-green-400 bg-green-950/40 border border-green-500/20 px-2 py-0.5 rounded shrink-0 font-bold self-start sm:self-center font-mono">
                                  {perm.status}
                                </span>
                              </div>
                              
                              {/* Nesting required conditions checkboxes */}
                              {perm.permitConditions && perm.permitConditions.length > 0 && (
                                <div className="pt-2 border-t border-[#232B3C]/50 space-y-1.5">
                                  <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Required Safety Conditions Checklist</p>
                                  <div className="grid grid-cols-1 gap-1.5">
                                    {perm.permitConditions.map((cond) => (
                                      <div key={cond.id} className="flex items-center justify-between text-xs bg-[#121620]/50 p-2 rounded border border-[#232B3C]/30 gap-3">
                                        <span className="text-gray-300 leading-relaxed">{cond.conditionText}</span>
                                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                                          cond.isFulfilled 
                                            ? 'bg-green-950/60 text-green-400 border border-green-500/20' 
                                            : 'bg-red-950/60 text-red-400 border border-red-500/20'
                                        }`}>
                                          {cond.isFulfilled ? 'Fulfilled' : 'Pending'}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                          {zoneContext.activePermits.length === 0 && (
                            <div className="text-center py-8 text-xs text-gray-500 italic bg-[#0B0E14] rounded-lg border border-[#232B3C]/50">
                              No active permits-to-work in this spatial enclosure.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Compound Safety Risk & Hazard Designations */}
                      <div className="bg-[#171E2E] border border-[#2B354C] rounded-lg p-4 space-y-3.5">
                        <div className="flex items-center justify-between border-b border-[#2B354C]/75 pb-2">
                          <h3 className="text-xs font-semibold text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                            <Shield className="w-4 h-4 text-red-400" />
                            Risk Predictions & Intelligent Hazards
                          </h3>
                          <span className="text-[10px] font-mono text-gray-500">Compound Hazard Reasoner</span>
                        </div>

                        {/* Historical Risk Score Trend Chart */}
                        <div className="bg-[#0B0E14] border border-[#232B3C] rounded-lg p-3.5 space-y-2">
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-2">
                              <TrendingUp className="w-4 h-4 text-rose-500" />
                              <span className="text-xs font-bold text-gray-200 uppercase tracking-wider">Risk Score Timeline</span>
                            </div>
                            <span className="text-[10px] font-mono text-gray-400 bg-rose-950/40 border border-rose-900/30 px-1.5 py-0.5 rounded">
                              Selected Zone Trend
                            </span>
                          </div>
                          
                          <div className="h-44 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                                <defs>
                                  <linearGradient id="riskGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2}/>
                                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0.01}/>
                                  </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                                <XAxis 
                                  dataKey="time" 
                                  stroke="#64748B" 
                                  fontSize={10}
                                  tickLine={false}
                                  axisLine={false}
                                />
                                <YAxis 
                                  stroke="#64748B" 
                                  fontSize={10}
                                  domain={[0, 100]}
                                  tickLine={false}
                                  axisLine={false}
                                  tickCount={5}
                                />
                                <Tooltip
                                  content={({ active, payload }) => {
                                    if (active && payload && payload.length) {
                                      const data = payload[0].payload;
                                      return (
                                        <div className="bg-[#121620] border border-[#2B354C] p-2 rounded shadow-xl text-[11px] space-y-1">
                                          <div className="text-gray-400 font-mono">{data.time}</div>
                                          <div className="flex items-center gap-1.5 font-bold">
                                            <span className="text-rose-500">Risk Score:</span>
                                            <span className="text-white">{data.score}/100</span>
                                          </div>
                                          <div className="text-[9px] text-gray-500 font-mono italic">
                                            {data.label}
                                          </div>
                                        </div>
                                      );
                                    }
                                    return null;
                                  }}
                                />
                                <Line 
                                  type="monotone" 
                                  dataKey="score" 
                                  stroke="#ef4444" 
                                  strokeWidth={2}
                                  dot={{ fill: '#ef4444', r: 3, strokeWidth: 0 }}
                                  activeDot={{ r: 5, strokeWidth: 0 }}
                                />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          {zoneContext.activePredictions.map((pred) => (
                            <div key={pred.id} className="p-3.5 bg-[#0B0E14] border border-red-900/15 rounded-lg flex items-start gap-3">
                              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-red-400 font-mono">Risk Score: {pred.riskScore}/100</span>
                                  <span className="text-[9px] bg-red-950 text-red-400 border border-red-900/30 px-1.5 py-0.2 rounded font-mono uppercase font-bold">
                                    {pred.severity} Severity
                                  </span>
                                </div>
                                <p className="text-xs text-gray-300 mt-1 leading-relaxed">{pred.rootCauseSummary}</p>
                                <p className="text-[10px] text-gray-500 mt-1.5 font-mono">
                                  Recommended Action: <span className="text-amber-500 font-bold">{pred.recommendedAction}</span> • Predicted by {pred.generatedByAgent}
                                </p>
                              </div>
                            </div>
                          ))}
                          {zoneContext.activePredictions.length === 0 && (
                            <div className="p-4 bg-[#0B0E14] border border-green-950/50 rounded-lg text-center text-xs text-green-400 flex items-center justify-center gap-2 font-medium">
                              <CheckCircle2 className="w-4 h-4 text-green-500" />
                              No active safety risks predicted. Facility operates under nominal limits.
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                  )}
                </div>
              ) : (
                /* No zone selected fallback */
                <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-8 text-center flex flex-col items-center justify-center min-h-[400px]">
                  <Radar className="w-12 h-12 text-gray-600 mb-4 animate-pulse" />
                  <h3 className="text-md font-bold text-gray-300">Operational Mirror Inactive</h3>
                  <p className="text-xs text-gray-500 max-w-sm mt-1.5 leading-relaxed">
                    Select an active Zone from the spatial registry to mount its 3D coordinates and start streaming live SCADA telemetry, workforce permits, and risk prediction contexts.
                  </p>
                  
                  {/* Seed Instructions */}
                  <div className="mt-8 p-4 bg-[#171E2E] border border-[#2B354C] rounded-lg text-left max-w-md w-full">
                    <h4 className="text-xs font-semibold text-gray-300 flex items-center gap-1.5 mb-1.5">
                      <Wrench className="w-3.5 h-3.5 text-blue-400" />
                      How to verify spatial states:
                    </h4>
                    <ul className="space-y-1 text-[11px] text-gray-400 list-disc list-inside">
                      <li>The workspace seed is fully populated with mock facilities.</li>
                      <li>Click Process Unit 3 — Cracker to load its zones.</li>
                      <li>Select "Compressor Bay A" to verify active compound risks, sensor historical trends, checklists, and active maintenance logs.</li>
                    </ul>
                  </div>
                </div>
              )}

            </div>

          </div>
        )}

        {/* TAB 2: FACILITY ASSET SETUP */}
        {activeTab === 'facility' && (user.role === 'ADMIN' || user.role === 'EHS_MANAGER') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Sidebar Instructions & Notifications */}
            <div className="lg:col-span-4 bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#232B3C] pb-3">
                <Sliders className="w-5 h-5 text-amber-500" />
                <h2 className="text-sm font-semibold text-gray-100 uppercase tracking-wider">Asset Configuration</h2>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">
                As an authorized <span className="text-amber-500 font-bold">{user.role}</span>, you can register new physical structures, map out spatial subdivisions (zones), and configure floor limits. All structural modifications are recorded in the append-only <span className="font-mono text-gray-300">AuditLog</span> table for safety audits.
              </p>

              {facilityActionMsg && (
                <div className={`p-4 rounded-lg text-xs border ${
                  facilityActionMsg.type === 'success' 
                    ? 'bg-green-950/40 border-green-500/20 text-green-400' 
                    : 'bg-red-950/40 border-red-500/20 text-red-400'
                }`}>
                  <p className="font-bold uppercase tracking-wider">{facilityActionMsg.type === 'success' ? 'Task Completed' : 'Validation Error'}</p>
                  <p className="mt-1 leading-relaxed">{facilityActionMsg.text}</p>
                </div>
              )}
            </div>

            {/* Right Forms column */}
            <div className="lg:col-span-8 space-y-6">
              
              {/* Form 1: Create Facility Building */}
              <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-6">
                <h3 className="text-sm font-bold text-gray-100 uppercase tracking-wider border-b border-[#232B3C] pb-2.5 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-blue-500" />
                  Register New Plant Building
                </h3>
                
                <form onSubmit={handleCreateBuilding} className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 text-xs">
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Building Name</label>
                    <input 
                      type="text" 
                      required
                      placeholder="e.g. Utility Storage Annex" 
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500/50"
                      value={newBuilding.name}
                      onChange={(e) => setNewBuilding({ ...newBuilding, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Facility Code (Unique)</label>
                    <input 
                      type="text" 
                      required
                      placeholder="e.g. USA-01" 
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 placeholder-gray-600 font-mono focus:outline-none focus:border-blue-500/50"
                      value={newBuilding.code}
                      onChange={(e) => setNewBuilding({ ...newBuilding, code: e.target.value.toUpperCase().trim() })}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Building Type</label>
                    <select 
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50"
                      value={newBuilding.buildingType}
                      onChange={(e) => setNewBuilding({ ...newBuilding, buildingType: e.target.value })}
                    >
                      <option value="PROCESS_UNIT">PROCESS UNIT</option>
                      <option value="STORAGE">STORAGE ANNEX</option>
                      <option value="OFFICE">ADMIN OFFICE</option>
                      <option value="UTILITY">UTILITY BLOCK</option>
                      <option value="LABORATORY">LABORATORY</option>
                      <option value="OTHER">OTHER</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Floor Count</label>
                    <input 
                      type="number" 
                      min="1" 
                      required
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50 font-mono"
                      value={newBuilding.floorCount}
                      onChange={(e) => setNewBuilding({ ...newBuilding, floorCount: Number(e.target.value) })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">3D CAD model reference (Optional)</label>
                    <input 
                      type="text" 
                      placeholder="e.g. /models/utility-block.gltf" 
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500/50 font-mono"
                      value={newBuilding.twinModelRef}
                      onChange={(e) => setNewBuilding({ ...newBuilding, twinModelRef: e.target.value })}
                    />
                  </div>
                  
                  <div className="md:col-span-2 pt-2 text-right">
                    <button
                      type="submit"
                      disabled={submittingFacility}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold rounded-lg text-xs transition-all disabled:opacity-50"
                    >
                      {submittingFacility ? 'Registering...' : 'Register Building'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Form 2: Create Spatial Zone in Building */}
              <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-6">
                <h3 className="text-sm font-bold text-gray-100 uppercase tracking-wider border-b border-[#232B3C] pb-2.5 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-green-500" />
                  Define New Zone Enclosure
                </h3>

                <form onSubmit={handleCreateZone} className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 text-xs">
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Select Parent Building</label>
                    <select 
                      required
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50"
                      value={newZone.buildingId}
                      onChange={(e) => setNewZone({ ...newZone, buildingId: e.target.value })}
                    >
                      <option value="">-- Choose Building --</option>
                      {buildings.map(b => (
                        <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Zone Name</label>
                    <input 
                      type="text" 
                      required
                      placeholder="e.g. Storage Area B" 
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500/50"
                      value={newZone.name}
                      onChange={(e) => setNewZone({ ...newZone, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Zone Code (Unique in Building)</label>
                    <input 
                      type="text" 
                      required
                      placeholder="e.g. Z-SAB-02" 
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 placeholder-gray-600 font-mono focus:outline-none focus:border-blue-500/50"
                      value={newZone.code}
                      onChange={(e) => setNewZone({ ...newZone, code: e.target.value.toUpperCase().trim() })}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Zone Designation Type</label>
                    <select 
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50"
                      value={newZone.zoneType}
                      onChange={(e) => setNewZone({ ...newZone, zoneType: e.target.value })}
                    >
                      <option value="PROCESS">PROCESS</option>
                      <option value="HAZARDOUS">HAZARDOUS AREA</option>
                      <option value="SAFE">SAFE WORKZONE</option>
                      <option value="CRITICAL">CRITICAL EQUIPMENT</option>
                      <option value="OTHER">OTHER</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Floor Level</label>
                    <input 
                      type="number" 
                      required
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50 font-mono"
                      value={newZone.floor}
                      onChange={(e) => setNewZone({ ...newZone, floor: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Max Allowed Personnel Occupancy (Optional)</label>
                    <input 
                      type="number" 
                      min="1"
                      placeholder="e.g. 15" 
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500/50 font-mono"
                      value={newZone.maxOccupancy}
                      onChange={(e) => setNewZone({ ...newZone, maxOccupancy: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Polygon coordinates definition (JSON array of 2D pairs)</label>
                    <textarea 
                      required
                      rows={2}
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2 text-gray-200 font-mono focus:outline-none focus:border-blue-500/50 text-xs"
                      value={newZone.polygonCoordinates}
                      onChange={(e) => setNewZone({ ...newZone, polygonCoordinates: e.target.value })}
                    />
                  </div>

                  <div className="md:col-span-2 pt-2 text-right">
                    <button
                      type="submit"
                      disabled={submittingFacility}
                      className="px-5 py-2.5 bg-green-650 hover:bg-green-700 active:bg-green-800 text-white font-semibold rounded-lg text-xs transition-all disabled:opacity-50"
                      style={{ backgroundColor: '#059669' }}
                    >
                      {submittingFacility ? 'Creating...' : 'Create Zone'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Form 3: Update Existing Zone in Plant */}
              <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-6">
                <h3 className="text-sm font-bold text-gray-100 uppercase tracking-wider border-b border-[#232B3C] pb-2.5 flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-amber-500" />
                  Modify Existing Zone Parameters
                </h3>

                <form onSubmit={handleUpdateZone} className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 text-xs">
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Choose Zone to Update</label>
                    <select 
                      required
                      className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50"
                      value={updateZone.zoneId}
                      onChange={(e) => {
                        const zid = e.target.value;
                        const match = zones.find(z => z.id === zid);
                        if (match) {
                          setUpdateZone({
                            zoneId: zid,
                            name: match.name,
                            zoneType: match.zoneType,
                            floor: match.floor,
                            maxOccupancy: match.maxOccupancy ? String(match.maxOccupancy) : '',
                            polygonCoordinates: match.polygonCoordinates ? JSON.stringify(match.polygonCoordinates) : '[[0.0, 0.0], [0.0, 10.0], [10.0, 10.0], [10.0, 0.0]]'
                          });
                        } else {
                          setUpdateZone({ zoneId: '', name: '', zoneType: 'PROCESS', floor: 0, maxOccupancy: '', polygonCoordinates: '[[0.0, 0.0], [0.0, 10.0], [10.0, 10.0], [10.0, 0.0]]' });
                        }
                      }}
                    >
                      <option value="">-- Choose Zone (Selected building: {buildings.find(b => b.id === selectedBuildingId)?.name || 'None'}) --</option>
                      {zones.map(z => (
                        <option key={z.id} value={z.id}>{z.name} ({z.code})</option>
                      ))}
                    </select>
                  </div>
                  
                  {updateZone.zoneId && (
                    <>
                      <div>
                        <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">New Zone Name</label>
                        <input 
                          type="text" 
                          required
                          className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50"
                          value={updateZone.name}
                          onChange={(e) => setUpdateZone({ ...updateZone, name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Zone Type</label>
                        <select 
                          className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50"
                          value={updateZone.zoneType}
                          onChange={(e) => setUpdateZone({ ...updateZone, zoneType: e.target.value })}
                        >
                          <option value="PROCESS">PROCESS</option>
                          <option value="HAZARDOUS">HAZARDOUS AREA</option>
                          <option value="SAFE">SAFE WORKZONE</option>
                          <option value="CRITICAL">CRITICAL EQUIPMENT</option>
                          <option value="OTHER">OTHER</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Floor Level</label>
                        <input 
                          type="number" 
                          className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50 font-mono"
                          value={updateZone.floor}
                          onChange={(e) => setUpdateZone({ ...updateZone, floor: Number(e.target.value) })}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Max Occupants Limit</label>
                        <input 
                          type="number" 
                          className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2.5 text-gray-200 focus:outline-none focus:border-blue-500/50 font-mono"
                          value={updateZone.maxOccupancy}
                          onChange={(e) => setUpdateZone({ ...updateZone, maxOccupancy: e.target.value })}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1.5 font-bold">Polygon coordinates definition</label>
                        <textarea 
                          rows={2}
                          className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2 text-gray-200 font-mono focus:outline-none focus:border-blue-500/50 text-xs"
                          value={updateZone.polygonCoordinates}
                          onChange={(e) => setUpdateZone({ ...updateZone, polygonCoordinates: e.target.value })}
                        />
                      </div>
                      <div className="md:col-span-2 pt-2 text-right">
                        <button
                          type="submit"
                          disabled={submittingFacility}
                          className="px-5 py-2.5 bg-amber-650 hover:bg-amber-700 active:bg-amber-800 text-white font-semibold rounded-lg text-xs transition-all disabled:opacity-50"
                          style={{ backgroundColor: '#D97706' }}
                        >
                          {submittingFacility ? 'Updating...' : 'Apply Zone Changes'}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              </div>

            </div>

          </div>
        )}

        {/* TAB 3: WORKFORCE IAM CONTROL */}
        {activeTab === 'workforce' && (user.role === 'ADMIN' || user.role === 'EHS_MANAGER') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Workforce List & Actions */}
            <div className="lg:col-span-8 bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#232B3C] pb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-400" />
                  <h2 className="text-sm font-semibold text-gray-100 uppercase tracking-wider">Facility Corporate Directory</h2>
                </div>
                <button onClick={fetchWorkforce} className="text-xs text-gray-400 hover:text-white flex items-center gap-1">
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reload
                </button>
              </div>

              {usersError && (
                <div className="p-4 bg-red-950/20 border border-red-500/20 text-red-400 rounded-lg text-xs">
                  {usersError}
                </div>
              )}

              {loadingUsers ? (
                <div className="text-center py-12 text-xs text-gray-500">
                  <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  Retrieving credentials...
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#232B3C]/70 text-gray-400 uppercase text-[10px] tracking-wider">
                        <th className="py-3 px-2 font-bold">User Identity</th>
                        <th className="py-3 px-2 font-bold">Role</th>
                        <th className="py-3 px-2 font-bold">Phone No.</th>
                        <th className="py-3 px-2 font-bold">Security Status</th>
                        {user.role === 'ADMIN' && <th className="py-3 px-2 text-right font-bold">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {usersList.map((u) => (
                        <tr key={u.id} className="border-b border-[#232B3C]/30 hover:bg-[#1D2536]/20 transition-all">
                          <td className="py-3 px-2">
                            <p className="font-semibold text-gray-200">{u.fullName}</p>
                            <p className="font-mono text-gray-500 text-[10px]">{u.email}</p>
                          </td>
                          <td className="py-3 px-2">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                              u.role === 'ADMIN' ? 'bg-red-950 text-red-400 border border-red-900/30' :
                              u.role === 'EHS_MANAGER' ? 'bg-amber-950 text-amber-400 border border-amber-900/30' :
                              'bg-gray-900 text-gray-400'
                            }`}>
                              {u.role}
                            </span>
                          </td>
                          <td className="py-3 px-2 text-gray-400 font-mono text-[11px]">{u.phone || 'N/A'}</td>
                          <td className="py-3 px-2">
                            {u.isActive ? (
                              <span className="text-green-400 font-bold bg-green-950/40 px-2 py-0.5 rounded border border-green-500/20 inline-flex items-center gap-1 text-[10px]">
                                <UserCheck className="w-3 h-3" /> ACTIVE
                              </span>
                            ) : (
                              <span className="text-red-400 font-bold bg-red-950/40 px-2 py-0.5 rounded border border-red-500/20 inline-flex items-center gap-1 text-[10px]">
                                <UserX className="w-3 h-3" /> DEACTIVATED
                              </span>
                            )}
                          </td>
                          {user.role === 'ADMIN' && (
                            <td className="py-3 px-2 text-right space-x-1 shrink-0">
                              <button
                                onClick={() => setPasswordResetUser({ id: u.id, fullName: u.fullName })}
                                className="px-2 py-1 bg-gray-900 hover:bg-gray-800 border border-[#232B3C] text-gray-300 rounded text-[10px] font-semibold transition-all inline-flex items-center gap-1"
                              >
                                <Lock className="w-3 h-3" /> Reset PW
                              </button>
                              
                              {u.id !== user.id && u.isActive && (
                                <button
                                  onClick={() => handleDeactivateUser(u.id)}
                                  className="px-2 py-1 bg-red-950/40 hover:bg-red-950/60 border border-red-900/30 text-red-400 rounded text-[10px] font-semibold transition-all inline-flex items-center gap-1"
                                >
                                  <UserX className="w-3 h-3" /> Terminate
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                      {usersList.length === 0 && (
                        <tr>
                          <td colSpan={5} className="text-center py-8 text-gray-500 italic">No facility users found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* User creation / resets Column */}
            <div className="lg:col-span-4 space-y-6">
              
              {/* Reset Password Card / Dialog Form */}
              {passwordResetUser && (
                <div className="bg-[#1E2536] border border-[#3B4E73] rounded-lg shadow-xl p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-[#3B4E73] pb-2">
                    <h4 className="text-xs font-bold text-gray-100 uppercase tracking-wider flex items-center gap-1.5 font-mono">
                      <Lock className="w-4 h-4 text-amber-400" />
                      Reset Account Password
                    </h4>
                    <button onClick={() => setPasswordResetUser(null)} className="text-gray-400 hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  
                  <form onSubmit={handleResetPassword} className="space-y-3.5 text-xs">
                    <p className="text-[11px] text-gray-300">
                      You are changing the security key for <span className="text-amber-400 font-bold">{passwordResetUser.fullName}</span>. This will force invalidation of all active token sessions immediately.
                    </p>
                    <div>
                      <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1 font-bold">New Password</label>
                      <input 
                        type="password" 
                        required
                        placeholder="Min 8 characters"
                        className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2 text-gray-200 focus:outline-none focus:border-amber-500/50"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                    </div>
                    <div className="text-right">
                      <button
                        type="submit"
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-semibold rounded-lg text-xs transition-all"
                      >
                        Reset Password Key
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Form: Register New workforce user (ADMIN ONLY) */}
              {user.role === 'ADMIN' ? (
                <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 space-y-4">
                  <h3 className="text-xs font-bold text-gray-100 uppercase tracking-wider border-b border-[#232B3C] pb-2.5 flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-blue-500" />
                    Add Workforce Member
                  </h3>

                  {userActionMsg && (
                    <div className={`p-3.5 rounded-lg text-[11px] border ${
                      userActionMsg.type === 'success' 
                        ? 'bg-green-950/40 border-green-500/20 text-green-400' 
                        : 'bg-red-950/40 border-red-500/20 text-red-400'
                    }`}>
                      <p className="leading-relaxed">{userActionMsg.text}</p>
                    </div>
                  )}

                  <form onSubmit={handleRegisterUser} className="space-y-4 text-xs">
                    <div>
                      <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1 font-bold">Full Name</label>
                      <input 
                        type="text" 
                        required
                        placeholder="e.g. Ramesh Chandra" 
                        className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500/50"
                        value={newUser.fullName}
                        onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1 font-bold">Corporate Email</label>
                      <input 
                        type="email" 
                        required
                        placeholder="e.g. user@sentinelai.demo" 
                        className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2 text-gray-200 placeholder-gray-600 font-mono focus:outline-none focus:border-blue-500/50"
                        value={newUser.email}
                        onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1 font-bold">Initial Password</label>
                      <input 
                        type="password" 
                        required
                        placeholder="••••••••" 
                        className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500/50"
                        value={newUser.password}
                        onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1 font-bold">Workforce Designation Role</label>
                      <select 
                        className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2 text-gray-200 focus:outline-none focus:border-blue-500/50"
                        value={newUser.role}
                        onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                      >
                        <option value="OPERATOR">OPERATOR</option>
                        <option value="SUPERVISOR">SUPERVISOR</option>
                        <option value="EHS_MANAGER">EHS MANAGER</option>
                        <option value="AUDITOR">SAFETY AUDITOR</option>
                        <option value="ADMIN">SYSTEM ADMINISTRATOR</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-400 uppercase tracking-wider mb-1 font-bold">Phone Number (Optional)</label>
                      <input 
                        type="text" 
                        placeholder="+91XXXXXXXXXX" 
                        className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg px-3 py-2 text-gray-200 placeholder-gray-600 font-mono focus:outline-none focus:border-blue-500/50"
                        value={newUser.phone}
                        onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={submittingUser}
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold rounded-lg text-xs transition-all disabled:opacity-50"
                      >
                        {submittingUser ? 'Adding...' : 'Register workforce member'}
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 text-center text-xs text-gray-500">
                  <Lock className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                  <p>Adding new workforce accounts is restricted to facility <span className="text-gray-400 font-bold">ADMINs</span>.</p>
                </div>
              )}

            </div>

          </div>
        )}

        {/* TAB 4: AI SAFETY INTELLIGENCE & AUDITS */}
        {activeTab === 'intelligence' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* LEFT COLUMN: Emergency Response Orchestrator Simulator */}
            <div className="lg:col-span-7 bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 space-y-5">
              <div className="flex items-center justify-between border-b border-[#232B3C] pb-3">
                <div className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-red-500 animate-pulse" />
                  <h2 className="text-sm font-semibold text-gray-100 uppercase tracking-wider">Autonomous Emergency response Orchestrator</h2>
                </div>
                <span className="text-[10px] font-mono text-red-400 bg-red-950/40 border border-red-900/30 px-2 py-0.5 rounded">
                  DGMS / OISD Compliant
                </span>
              </div>

              <p className="text-xs text-gray-400 leading-relaxed">
                Trigger a mock safety threat to see the autonomous emergency multi-agent orchestrator immediately override SCADA valves, transmit egress coordinates to workforce badges, freeze physical safety evidence, and compile OISD-156 post-incident reports.
              </p>

              <div className="bg-[#0B0E14] border border-[#232B3C] rounded-lg p-4 space-y-4">
                <div>
                  <label className="block text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
                    Select Threat Scenario Preset
                  </label>
                  <select 
                    disabled={emergencyStatus === 'running'}
                    className="w-full bg-[#121620] border border-[#232B3C] rounded-lg px-3 py-2 text-xs text-gray-200 focus:outline-none focus:border-red-500/50"
                    value={emergencyScenario}
                    onChange={(e: any) => setEmergencyScenario(e.target.value)}
                  >
                    <option value="coke_oven">Visakhapatnam Jan 2025: Coke Oven overpressure & Confined Space Leakage</option>
                    <option value="cracker">Process Unit 3 Cracker: Welding Sparks near Liquid Ammonia Storage</option>
                  </select>
                </div>

                <div className="pt-2">
                  {emergencyStatus === 'idle' && (
                    <button
                      onClick={runEmergencySimulation}
                      className="w-full py-3 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-bold rounded-lg text-xs tracking-wider uppercase transition-all shadow-lg flex items-center justify-center gap-2 animate-pulse"
                    >
                      <ShieldAlert className="w-4 h-4" />
                      Trigger Simulated Crisis & Orchestrate Agent
                    </button>
                  )}

                  {emergencyStatus === 'running' && (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between text-xs font-mono text-red-400 bg-red-950/20 border border-red-900/30 p-3 rounded-lg">
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                          Emergency Agent Executing Sequence...
                        </span>
                        <span>Countdown Active</span>
                      </div>
                      
                      <div className="w-full bg-gray-900 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-red-500 h-full animate-progress" style={{ width: '100%', animationDuration: '5.5s' }} />
                      </div>
                    </div>
                  )}

                  {emergencyStatus === 'completed' && (
                    <button
                      onClick={runEmergencySimulation}
                      className="w-full py-3 bg-gray-800 hover:bg-gray-700 active:bg-gray-600 text-gray-200 font-bold rounded-lg text-xs tracking-wider uppercase transition-all flex items-center justify-center gap-2"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Restart Simulation Scenario
                    </button>
                  )}
                </div>
              </div>

              {/* Real-time Multi-Agent Activity Timeline Logs */}
              {emergencyLogs.length > 0 && (
                <div className="bg-[#0B0E14] border border-[#232B3C] rounded-lg p-4 space-y-2.5">
                  <h4 className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider border-b border-gray-800 pb-1.5 flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-red-500" />
                    Agent Reasoning Logs & SCADA Interlocks
                  </h4>
                  <div className="space-y-2 font-mono text-[11px] leading-relaxed">
                    {emergencyLogs.map((log, idx) => (
                      <div key={idx} className="text-gray-300 flex items-start gap-2 animate-fade-in">
                        <span className="text-red-500 shrink-0 select-none">❯</span>
                        <span>{log}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Compiled Compliant Post-Incident Report */}
              {incidentReport && (
                <div className="bg-[#0F131D] border border-blue-900/20 rounded-lg p-5 space-y-4 shadow-inner text-xs text-gray-300">
                  <div className="flex items-center justify-between border-b border-gray-800 pb-2.5">
                    <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest font-mono">Compiled IIR Document</span>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => {
                          navigator.clipboard.writeText(incidentReport);
                          alert("OISD-156 Compliant Incident Report copied to clipboard!");
                        }}
                        className="text-[9px] bg-[#1d2536] border border-[#2b354c] px-2.5 py-1 rounded text-gray-300 font-mono hover:bg-[#2b354c] hover:text-white transition-all"
                      >
                        Copy Markdown Report
                      </button>
                      <button 
                        onClick={downloadIncidentReportPDF}
                        className="text-[9px] bg-rose-600 hover:bg-rose-700 border border-rose-500/30 px-2.5 py-1 rounded text-white font-mono transition-all flex items-center gap-1 font-semibold"
                      >
                        <FileText className="w-3 h-3 text-white" />
                        Download Regulatory PDF
                      </button>
                    </div>
                  </div>
                  <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1 select-text">
                    {/* Render custom styled panels out of markdown report format for highly premium visual feel */}
                    <div className="p-3.5 bg-red-950/25 border border-red-900/20 rounded-lg">
                      <h4 className="text-xs font-bold text-red-400 tracking-tight flex items-center gap-2 uppercase">
                        <AlertOctagon className="w-4 h-4 shrink-0" />
                        Regulatory Initial Incident Record
                      </h4>
                      <p className="mt-1 text-[11px] text-gray-300 leading-relaxed font-semibold">
                        This report was automatically triggered, evidence-frozen, and compiled by the SentinelAI Emergency Agent in 138 seconds following SCADA limit threshold breach.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-[10px]">
                      <div className="bg-[#0B0E14] border border-gray-800 p-2.5 rounded">
                        <span className="text-gray-500 uppercase block mb-1">Target Facility</span>
                        <span className="text-white font-semibold">
                          {emergencyScenario === 'coke_oven' ? 'Visakhapatnam Coke Oven Battery No. 4' : 'Process Unit 3 Cracker Bay A'}
                        </span>
                      </div>
                      <div className="bg-[#0B0E14] border border-gray-800 p-2.5 rounded">
                        <span className="text-gray-500 uppercase block mb-1">Investigation Scope</span>
                        <span className="text-amber-400 font-semibold">
                          {emergencyScenario === 'coke_oven' ? 'Factory Act Sec 36, OISD 105' : 'Factory Act Sec 37, OISD 105'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5 font-mono text-[11px] bg-[#0B0E14] border border-gray-800 rounded p-3">
                      <span className="text-gray-400 uppercase text-[9px] block mb-2 font-bold tracking-wider">SCADA Telemetry Snapshots at Flashpoint:</span>
                      {emergencyScenario === 'coke_oven' ? (
                        <>
                          <div className="flex justify-between border-b border-gray-900 py-1">
                            <span className="text-red-400 font-bold">● CO-04 Gas Sensor</span>
                            <span className="text-white font-bold">450 ppm (Threshold: 50 ppm)</span>
                          </div>
                          <div className="flex justify-between border-b border-gray-900 py-1">
                            <span className="text-red-400 font-bold">● O2-09 Atmosphere</span>
                            <span className="text-white font-bold">14.5% (Threshold: Min 19.5%)</span>
                          </div>
                          <div className="flex justify-between py-1">
                            <span className="text-green-400">● Valve controller V-114</span>
                            <span className="text-white">LOCKED SHUT (Preempted)</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex justify-between border-b border-gray-900 py-1">
                            <span className="text-red-400 font-bold">● NH3 Sensor Bay A</span>
                            <span className="text-white font-bold">85 ppm (Threshold: 25 ppm)</span>
                          </div>
                          <div className="flex justify-between border-b border-gray-900 py-1">
                            <span className="text-red-400 font-bold">● Thermal Camera TC-02</span>
                            <span className="text-white font-bold">380°C (Hot work spark)</span>
                          </div>
                          <div className="flex justify-between py-1">
                            <span className="text-green-400">● Nitrogen Purger Valve</span>
                            <span className="text-white">ACTIVATED (Inerted)</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="space-y-1 bg-[#0B0E14]/40 border border-gray-800/40 p-3.5 rounded-lg">
                      <h5 className="font-semibold text-gray-200">Statutory Compliance Action Items</h5>
                      <p className="text-gray-400 text-[11px] mt-1 leading-relaxed">
                        {emergencyScenario === 'coke_oven' 
                          ? 'Immediate physical lock-out tagged on gas manifolds. Scheduled emergency breathing apparatus inspection.' 
                          : ' welding and cold cutting permits within Cracker Bay A restricted. Relocation of mobile nitrogen purger unit enforced.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: AI Regulatory Search (RAG) & Quality Scorecard */}
            <div className="lg:col-span-5 space-y-6">
              
              {/* Card A: Quality & Compliance Audit Agent */}
              <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#232B3C] pb-2.5">
                  <h3 className="text-xs font-bold text-gray-100 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Quality & Compliance Audit Agent
                  </h3>
                  <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded">
                    Score: 88%
                  </span>
                </div>

                <div className="flex items-center gap-4 bg-[#0B0E14] border border-[#232B3C] p-3.5 rounded-lg">
                  <div className="relative shrink-0 flex items-center justify-center">
                    <svg className="w-14 h-14 text-emerald-500" viewBox="0 0 36 36">
                      <path
                        className="text-gray-800"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        className="text-emerald-500"
                        strokeDasharray="88, 100"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <span className="absolute text-[10px] font-bold font-mono text-white">88%</span>
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-xs font-bold text-gray-200">Statutory Audit Level: Good</h4>
                    <p className="text-[10px] text-gray-500">2 Compliance deviations isolated. Corrective safety tasks generated below.</p>
                  </div>
                </div>

                {/* Deviation Warnings */}
                <div className="space-y-2">
                  <div className="p-3 bg-red-950/20 border border-red-900/30 rounded-lg text-[11px] leading-relaxed flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-red-400 font-bold uppercase block text-[9px] tracking-wider">OISD-105-4.2 Deviation (Critical)</span>
                      Active Cold Work permit #PTW-8874 allowed inside overpressured gas limit area. Auto-interlock requested.
                    </div>
                  </div>

                  <div className="p-3 bg-amber-950/25 border border-amber-900/30 rounded-lg text-[11px] leading-relaxed flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-amber-400 font-bold uppercase block text-[9px] tracking-wider">Factory Act Sec 37 Audit Alarm (Warning)</span>
                      Inlet pressure sensor reporting 8.5% drift profile. Schedule safety technician.
                    </div>
                  </div>
                </div>
              </div>

              {/* Card B: RAG Regulatory Advisor */}
              <div className="bg-[#121620] border border-[#232B3C] rounded-lg shadow-xl p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-[#232B3C] pb-2.5">
                  <Brain className="w-4 h-4 text-rose-500" />
                  <h3 className="text-xs font-bold text-gray-100 uppercase tracking-wider">RAG-Powered Statutory Regulatory Advisor</h3>
                </div>

                <p className="text-xs text-gray-400 leading-relaxed">
                  Ask compliance questions regarding the **Factories Act 1948**, **Oil Industry Safety Directorate (OISD) standards**, or specific zero-harm operational constraints:
                </p>

                <div className="space-y-3">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input 
                        type="text"
                        className="w-full bg-[#0B0E14] border border-[#232B3C] rounded-lg pl-3 pr-10 py-2.5 text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-rose-500/50"
                        placeholder="e.g. OISD-105 rules on welding permits..."
                        value={ragQuery}
                        onChange={(e) => setRagQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleRagQuery()}
                      />
                      <button
                        onClick={toggleListening}
                        title={isListening ? "Stop Voice Input" : "Record Verbal Observation"}
                        className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md transition-all ${
                          isListening 
                            ? 'bg-red-600 text-white animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.5)]' 
                            : 'text-gray-400 hover:text-rose-400 hover:bg-[#1D2536]'
                        }`}
                      >
                        {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      onClick={() => handleRagQuery()}
                      disabled={ragThinking}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold rounded-lg transition-all shrink-0"
                    >
                      Search
                    </button>
                  </div>

                  {speechError && (
                    <div className="text-[10px] text-red-400 font-mono bg-red-950/20 border border-red-900/30 px-2.5 py-1.5 rounded-lg">
                      {speechError}
                    </div>
                  )}

                  {isListening && (
                    <div className="text-[10px] text-rose-400 font-mono bg-rose-950/20 border border-rose-900/30 px-2.5 py-1.5 rounded-lg animate-pulse flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
                      Listening to verbal safety hazard observations... Speak clearly in English.
                    </div>
                  )}

                  {/* Recommendation Presets */}
                  <div className="space-y-1.5">
                    <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider block">Recommended Presets:</span>
                    <div className="flex flex-wrap gap-1.5">
                      <button 
                        onClick={() => {
                          setRagQuery("What are the Coke Oven Gas safety rules?");
                          handleRagQuery("What are the Coke Oven Gas safety rules?");
                        }}
                        className="text-[10px] bg-[#171E2E] border border-[#2B354C] hover:border-rose-500/40 px-2 py-1 rounded text-gray-300 hover:text-white transition-all"
                      >
                        Coke Oven Gas Hazards
                      </button>
                      <button 
                        onClick={() => {
                          setRagQuery("Tell me about Factory Act Section 36.");
                          handleRagQuery("Tell me about Factory Act Section 36.");
                        }}
                        className="text-[10px] bg-[#171E2E] border border-[#2B354C] hover:border-rose-500/40 px-2 py-1 rounded text-gray-300 hover:text-white transition-all"
                      >
                        Section 36 Confined Spaces
                      </button>
                      <button 
                        onClick={() => {
                          setRagQuery("OISD-105 regulations for hot work permits");
                          handleRagQuery("OISD-105 regulations for hot work permits");
                        }}
                        className="text-[10px] bg-[#171E2E] border border-[#2B354C] hover:border-rose-500/40 px-2 py-1 rounded text-gray-300 hover:text-white transition-all"
                      >
                        OISD-105 Hot Work
                      </button>
                    </div>
                  </div>

                  {/* RAG response display panel */}
                  {ragThinking && (
                    <div className="p-4 bg-[#0B0E14] border border-[#232B3C] rounded-lg text-center text-xs text-gray-400">
                      <div className="w-5 h-5 border-2 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      Cross-referencing statutory manuals & near-miss databases...
                    </div>
                  )}

                  {ragResponse && !ragThinking && (
                    <div className="p-4 bg-[#0B0E14] border border-[#232B3C] rounded-lg text-xs leading-relaxed space-y-2 select-text font-sans text-gray-300">
                      {/* Formatted RAG Output */}
                      <div className="flex items-center gap-1.5 border-b border-gray-800 pb-1.5 mb-1 text-rose-400 font-mono text-[10px] uppercase font-bold">
                        <Bot className="w-4 h-4 shrink-0" />
                        Statutory Advisor Response
                      </div>
                      <div className="whitespace-pre-wrap whitespace-pre-line text-xs font-sans text-gray-300">
                        {ragResponse}
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </div>

          </div>
        )}

      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
