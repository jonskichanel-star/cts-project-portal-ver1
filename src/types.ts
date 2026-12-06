export type StandardMilestoneStage =
  | 'Digging Hole' 
  | 'Pole Erected' 
  | 'Pole Accessories Installation'
  | 'Cable Laying' 
  | 'Splicing & Testing Commissioning';

export type MilestoneStage = StandardMilestoneStage | (string & {});

export interface MilestoneProgress {
  stage: MilestoneStage;
  targetQuantity: number; // e.g., 40 holes, 40 poles, 2500m cable, 12 splices
  completedQuantity: number;
  unit: string; // 'holes', 'poles', 'meters', 'points'
  percentage: number; // 0 - 100
  targetDeadline: string; // ISO date string YYYY-MM-DD
  actualCompletionDate?: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'overdue' | 'at_risk';
  notes?: string;
}

export interface SitePhoto {
  id: string;
  url: string;
  caption: string;
  stage: MilestoneStage;
  uploadedAt: string;
  uploadedBy: string;
  latitude?: number;
  longitude?: number;
  offlineQueued?: boolean;
}

export interface DailyUpdateLog {
  id: string;
  projectId: string;
  date: string; // YYYY-MM-DD
  technician: string;
  contractorCompany: string;
  stageUpdated: MilestoneStage;
  progressIncrement: number; // e.g. +15% gain
  currentStagePercentage: number; // Accumulative stage % after this update
  quantityAdded?: number; // Daily incremental quantity completed on this date
  cumulativeQuantity?: number; // Accumulative total quantity completed after this date
  targetQuantity?: number; // Target quantity for this stage
  unit?: string; // Unit of measure (holes, poles, meters, joints, etc.)
  notes: string;
  weatherCondition: 'Sunny' | 'Rainy' | 'Stormy' | 'Cloudy' | 'High Wind';
  photos: SitePhoto[];
  timestamp: string;
  isSynced: boolean;
  projectStatus?: ProjectStatusChoice; // Project status set/updated during this daily update
}

export type ProjectStatusChoice = 
  | '1_Wayleave Application'
  | '2_Pending Start Work'
  | '3_Work In Progress'
  | '4_Last Pole'
  | '5_Completed Splicing'
  | '6_Integrated'
  | '7_Handover to Operation'
  | '8_Project Closed'
  | '10_On Hold / KIV';

export type DefaultProjectType =
  | 'Jendela'
  | 'POP Island'
  | 'POP2'
  | 'KKOM Protection'
  | 'Relocation'
  | 'BAU'
  | 'FTTx'
  | 'UM5G';

export type ProjectType = DefaultProjectType | (string & {});

export type PoStatusChoice = 'Open PO' | 'PO Closed' | 'PO Cancelled';

export type PoProgressChoice =
  | '1. Work completed and pending claim/completion report'
  | '2. Work completed and pending verification of claim/completion report'
  | '3. Work completed and claim submitted to finance'
  | '4. Work completed and claim submitted to Planner for BOQ VO verification and PR Submission'
  | '5. Claim/completion report rejected and return to contractor'
  | '6. Work partially completed and pending claim/completion report'
  | '7. Work partially completed and pending verification of claim/completion report'
  | '8. Work partially completed and claim submitted to finance'
  | '9. Work partially completed and claim submitted to finance'
  | '10. Work completed, received claim, pending GRN/invoice';

export type StandardHandoverCategory =
  | 'As-Built Drawing (ABD)'
  | 'SLD'
  | 'OTDR Result'
  | 'Power Meter Result'
  | 'GIS Data';

export interface HandoverDocumentItem {
  id: string;
  category: StandardHandoverCategory | 'Other';
  customCategoryName?: string;
  title: string;
  fileName?: string;
  fileSizeBytes?: number;
  fileType?: string;
  fileDataUrl?: string;
  uploadedAt: string;
  uploadedBy: string;
  notes?: string;
  isCustom?: boolean;
}

export interface VoPoItem {
  id: string;
  voPoNumber: string; // e.g. "VO-PO-2026-001"
  voPoValue: string;  // e.g. "RM 25,000"
  description?: string;
  issuedDate?: string; // VO Date (YYYY-MM-DD)
  voStatus?: PoStatusChoice; // Open PO | PO Closed | PO Cancelled
  voProgress?: PoProgressChoice | string; // Contractor PO Progress stage for VO
}

export interface FinanceUploadedPo {
  id: string;
  siteName?: string; // Site Name captured from PO document
  poNumber: string; // Purchase Order Number
  linkName?: string; // Link Name / Site Route captured from PO document
  poDate: string; // Purchase Order Date (YYYY-MM-DD)
  poTotalValue: string; // Purchase Order Total Value (e.g. "RM 250,000")
  rfsDate: string; // Delivery Date or RFS Date (YYYY-MM-DD)
  vendor: string; // Vendor / Contractor name
  remarks?: string;
  poDocumentName?: string; // Attached PO PDF filename (e.g. "PO-2026-9901.pdf")
  poDocumentSizeBytes?: number; // Attached PO PDF size in bytes
  poDocumentDataUrl?: string; // Attached PO PDF base64 Data URL
  uploadedAt: string;
  uploadedBy?: string;
  linkedProjectId?: string;
  linkedProjectCode?: string;
  linkedProjectName?: string;
  linkedAt?: string;
}

export type WayleaveAuthority =
  | 'DBKK'
  | 'Majlis Daerah / Perbandaran'
  | 'JKR Sabah'
  | 'Sabah Electricity (SESB)'
  | 'Jabatan Tanah & Ukur (JTU)'
  | 'Jabatan Perhutanan Sabah'
  | 'Estate/Plantation'
  | 'Private Landowner / Strata'
  | 'Multi-Agency / Other';

export type WayleaveStageStatus =
  | 'Wayleave Application'
  | 'Joint Site Visit'
  | 'JKR Meeting'
  | 'Work Permit Obtained'
  | 'Rejected / Resubmission Required'
  | 'Exempted / Not Required'
  | 'Site Inspection for Completed Work'
  | 'CPC'
  | 'Wayleave Closed';

export interface AdditionalPermitAuthority {
  id: string;
  authority: string;
  plantationName?: string;
  referenceNo?: string;
}

export interface WayleaveUpdateLog {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  updatedBy: string;
  wayleaveStatus: WayleaveStageStatus;
  progressPercentage: number;
  authority: string;
  additionalAuthorities?: AdditionalPermitAuthority[];
  referenceNo?: string;
  notes: string;
  syncedProjectStatus?: ProjectStatusChoice;
  isSynced: boolean;
}

export interface WayleaveTracking {
  wayleaveStatus: WayleaveStageStatus;
  progressPercentage: number; // 0 - 100
  authority: string; // Primary WayleaveAuthority or custom authority name
  plantationName?: string; // Name of plantation/estate when authority is Estate/Plantation
  additionalAuthorities?: AdditionalPermitAuthority[]; // Additional authorities when > 1 authority involved
  referenceNo?: string;
  submissionDate?: string; // YYYY-MM-DD
  targetApprovalDate?: string; // YYYY-MM-DD
  actualApprovalDate?: string; // YYYY-MM-DD
  permitFee?: string; // e.g., "RM 3,500"
  assignedOfficer?: string;
  remarks?: string;
  lastUpdatedAt?: string;
  lastUpdatedBy?: string;
  logs?: WayleaveUpdateLog[];
}

export type EotStatus = 'Pending CTS Approval' | 'Approved' | 'Rejected';

export type EotJustificationCategory =
  | 'Wayleave / Permit Delay'
  | 'Inclement Weather / Force Majeure'
  | 'Site Access / Landowner Issue'
  | 'Material / Equipment Delivery Delay'
  | 'Utility Relocation / Underground Obstruction'
  | 'Scope Change / Variation Order (VO)'
  | 'Other';

export interface EotApplication {
  id: string;
  eotRefNo: string;
  projectId: string;
  contractor: string;
  submittedBy: string;
  submittedAt: string;
  submittedDate: string; // YYYY-MM-DD
  currentRfsDate: string; // Original / Current CTS RFS Date at time of application
  requestedNewRfsDate: string; // YYYY-MM-DD
  extensionDays: number;
  justificationCategory: EotJustificationCategory | string;
  detailedJustification: string;
  mitigationPlan?: string;
  status: EotStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  decisionRemarks?: string;
  approvedNewRfsDate?: string; // Approved New RFS Date when status === 'Approved'
}

export type DashboardDivision = 'cts-project' | 'cts-network';

export interface KmlRouteSegment {
  name?: string;
  points: Array<{ lat: number; lng: number }>;
}

export interface KmlPlacemark {
  name?: string;
  lat: number;
  lng: number;
}

export type WeatherOption = 'Sunny' | 'Rainy' | 'Stormy' | 'Cloudy' | 'High Wind';

export interface SiteWorkerEntry {
  id: string;
  name: string;
  cidb: string;
  wahSerialNumber: string;
  sespNtsp: string;
}

export interface SavedContractorWorker extends SiteWorkerEntry {
  contractor: string;
  savedAt: string; // ISO string
}

export interface SiteSafetyDocument {
  fileName: string;
  fileSizeBytes?: number;
  fileType?: string;
  fileDataUrl?: string;
  uploadedAt: string; // ISO string
  uploadedBy: string;
  expiryDate?: string; // YYYY-MM-DD
}

export interface ProjectSafetyDocuments {
  ptw?: SiteSafetyDocument;
  hirarc?: SiteSafetyDocument;
}

export interface ContractorCheckInOutLog {
  id: string;
  projectId: string;
  action: 'check_in' | 'check_out';
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO string
  contractor: string;
  technician: string;
  weatherCondition: WeatherOption;
  remarks: string;
  isSynced: boolean;
  ptwDocumentName?: string;
  ptwDocumentSizeBytes?: number;
  ptwDocumentType?: string;
  ptwDocumentDataUrl?: string;
  hirarcDocumentName?: string;
  workersOnSite?: SiteWorkerEntry[];
}

export type GreenbookTargetType = 'BASE_PO' | 'VO_PO';

export type GreenbookStatus =
  | 'Submitted to CTS'
  | 'Under CTS Verification'
  | 'Approved & Forwarded to Finance'
  | 'Returned to Contractor'
  | 'Finance Received / Paid';

export interface GreenbookSubmission {
  id: string;
  greenbookRefNo: string; // e.g., "GB-2026-001"
  projectId: string;
  contractor: string;
  targetType: GreenbookTargetType;
  poNumber: string; // Base PO number or VO PO number
  voId?: string; // If linked to a specific VO PO entry
  submittedTo: string; // CTS recipient / PIC / department name
  submittedDate: string; // YYYY-MM-DD
  submittedAt: string; // ISO string
  submittedBy: string;
  remarks?: string;
  documentName?: string;
  documentSizeBytes?: number;
  documentType?: string;
  documentDataUrl?: string; // Local/in-session preview blob (stripped before Firestore)
  status: GreenbookStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  ctsRemarks?: string;
  forwardedToFinanceAt?: string;
  financeReceivedBy?: string;
  financeReceivedAt?: string;
  financeRemarks?: string;
}

export interface TelecomProject {
  id: string;
  code: string; // e.g., "JND-KK-104", "UM5G-SBH-205"
  name: string; // Project Name
  description?: string; // Project detailed scope / description
  dashboardDivision?: DashboardDivision; // 'cts-project' (default) | 'cts-network'
  projectType?: ProjectType; // Specific project classification
  region: string; // District (e.g. Sabah districts: Kota Kinabalu, Sandakan, Tawau, Penampang, etc.)
  leadTechnician: string;
  contractor: string; // "Maribumi" | "Fiberhome" | "Seri Pancar" | "Seri Yakin" | "Huawei" | "Redhoway"
  clientOperator: string; // e.g. "Apex Mobile", "TelcoFiber", "NextWave"
  startDate: string; // YYYY-MM-DD
  actualCompletionDate?: string; // Actual Completion Date (YYYY-MM-DD)
  targetEndDate: string; // YYYY-MM-DD (Completion Date fallback)
  ctsRfsDate?: string; // CTS RFS Date (YYYY-MM-DD)
  originalCtsRfsDate?: string; // Original CTS RFS Date before EOT approval
  approvedEotRfsDate?: string; // Approved New RFS Date from EOT
  eotApplications?: EotApplication[]; // EOT (Extension of Time) submissions from contractor
  greenbookSubmissions?: GreenbookSubmission[]; // Greenbook / Final Claim submissions per project / PO / VO
  poNumber?: string; // PO Number (e.g. "PO-2026-8812")
  poValue?: string; // Base PO Value (e.g. "RM 185,000")
  poDate?: string; // Date PO issued (YYYY-MM-DD)
  sofDate?: string; // SOF Date (Service Order Form date, YYYY-MM-DD)
  poStatus?: PoStatusChoice; // Open PO | PO Closed | PO Cancelled
  poProgress?: PoProgressChoice | string; // Contractor PO Progress stage for base PO
  poVendor?: string; // Vendor captured on Finance New PO Issuance
  poRemarks?: string; // Optional PO reference or issuance notes
  linkedFinancePoId?: string; // Linked FinanceUploadedPo ID
  poDocumentName?: string; // Attached PO PDF filename from Finance New PO Registration
  poDocumentSizeBytes?: number; // Attached PO PDF size in bytes
  poDocumentDataUrl?: string; // Attached PO PDF base64 Data URL
  voPos?: VoPoItem[]; // Additional Variation Order (+VO PO) entries
  totalPoValue?: string; // Total PO Issuance Value including +VO PO
  budget?: string; // Kept for backwards compatibility
  overallProgress: number; // 0 - 100
  status: 'On Track' | 'Delayed' | 'Critical Overdue' | 'Completed';
  projectStatus?: ProjectStatusChoice; // Dropdown choice: 1_Wayleave Application .. 8_Project Closed
  wayleave?: WayleaveTracking; // Wayleave progress monitoring & authority permit state
  milestones: Record<string, MilestoneProgress>;
  photos: SitePhoto[];
  handoverDocuments?: HandoverDocumentItem[];
  safetyDocuments?: ProjectSafetyDocuments;
  recentUpdates: DailyUpdateLog[];
  checkInOutLogs?: ContractorCheckInOutLog[];
  coordinates?: { lat: number; lng: number };
  startCoordinates?: { lat: number; lng: number };
  endCoordinates?: { lat: number; lng: number };
  kmlFileName?: string;
  kmlUploadedAt?: string;
  kmlRoutePoints?: Array<{ lat: number; lng: number }>;
  kmlRoutes?: KmlRouteSegment[];
  kmlPlacemarks?: KmlPlacemark[];
  kmlTotalDistanceKm?: number;
  siteAddress?: string;
  lastSyncAt: string;
}

export interface WorkStageAlert {
  id: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  region: string;
  stage: MilestoneStage | 'CTS RFS Target';
  alertType?: 'rfs_target' | 'milestone_stage';
  alertLabel?: 'CRITICAL' | 'MAJOR';
  deadline: string;
  daysLateOrRemaining: number;
  percentage: number;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  createdAt: string;
  dismissed?: boolean;
}

export interface QueuedOfflineAction {
  id: string;
  type: 'DAILY_UPDATE' | 'PHOTO_UPLOAD' | 'EDIT_STAGE_DEADLINE' | 'CREATE_PROJECT' | 'UPDATE_PROJECT';
  projectId: string;
  timestamp: string;
  payload: any;
  retryCount: number;
}

export type GroupByOption = 'none' | 'region' | 'projectType' | 'contractor' | 'technician' | 'status' | 'projectStatus';

export interface FilterState {
  search: string;
  region: string;
  technician: string;
  contractor?: string;
  projectType: string;
  date: string;
  status: string;
  projectStatus?: string;
  hasAlertsOnly: boolean;
  groupBy: GroupByOption;
}
