import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  Timestamp,
  FieldValue
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
  createSecondaryProvisionerAuth
} from '../firebase';
import type {
  TelecomProject,
  FinanceUploadedPo,
  SitePhoto,
  DailyUpdateLog,
  ContractorCheckInOutLog,
  HandoverDocumentItem,
  ProjectSafetyDocuments,
  SiteSafetyDocument,
  EotApplication,
  GreenbookSubmission,
  VoPoItem
} from '../types';
import type { ProjectTypeMeta } from '../data/projectTypes';

export type HistoryActionType =
  | 'PROJECT_CREATED'
  | 'PROJECT_UPDATED'
  | 'PROJECT_DELETED'
  | 'DAILY_UPDATE'
  | 'CHECK_IN_OUT_LOGGED'
  | 'STAGE_DEADLINE_UPDATED'
  | 'COMPLETION_DATE_UPDATED'
  | 'WAYLEAVE_UPDATED'
  | 'FINANCE_PO_UPLOADED'
  | 'FINANCE_PO_LINKED'
  | 'FINANCE_PO_UPDATED'
  | 'FINANCE_PO_DELETED'
  | 'EOT_SUBMITTED'
  | 'EOT_REVIEWED'
  | 'GREENBOOK_SUBMITTED'
  | 'GREENBOOK_UPDATED'
  | 'HANDOVER_UPDATED'
  | 'CATALOG_UPDATED'
  | 'ACCESS_LIST_UPDATED'
  | 'WORKSPACE_SYNCED'
  | 'WORKSPACE_RESET';

export type AccessRole = 'master_admin' | 'contractor';
export type AccessStatus = 'active' | 'disabled';

export const DEFAULT_MAX_USERS_PER_CONTRACTOR = 5;
export const UNAUTHORIZED_ACCESS_MESSAGE = 'Access not authorised. Please contact CTS admin.';

export interface AccessListEntry {
  email: string;
  role: AccessRole;
  contractor: string;
  status: AccessStatus;
  addedBy: string;
  addedByEmail?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AccessSettings {
  maxUsersPerContractor: number;
  updatedBy?: string;
  updatedAtIso?: string;
}

export interface WorkspaceAccessContext {
  role: AccessRole;
  contractor?: string;
}

export interface PortalUserEntry {
  uid: string;
  username: string;
  role: AccessRole;
  contractor: string;
  portalRole: string;
  displayName: string;
  status: AccessStatus;
  grantedBy: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type AccessVerificationResult =
  | {
      authorized: true;
      entry: AccessListEntry;
      isBootstrappedAdmin: boolean;
      isPortalAccount?: boolean;
      portalUser?: PortalUserEntry;
    }
  | {
      authorized: false;
      reason: 'not_listed' | 'disabled' | 'missing_email' | 'error';
      message: string;
    };

export interface DashboardHistoryLog {
  id: string;
  ownerId: string;
  actionType: HistoryActionType;
  dashboardRole: string;
  dashboardLabel: string;
  actorName: string;
  projectId?: string;
  projectCode?: string;
  projectName?: string;
  contractor?: string;
  summary: string;
  details?: string;
  snapshot?: Record<string, string | number | boolean>;
  clientTimestamp?: string;
  createdAtIso: string;
}

export interface HistoryLogInput {
  actionType: HistoryActionType;
  dashboardRole: string;
  dashboardLabel: string;
  actorName: string;
  projectId?: string;
  projectCode?: string;
  projectName?: string;
  contractor?: string;
  summary: string;
  details?: string;
  snapshot?: Record<string, string | number | boolean>;
}

const VALID_PROJECT_STATUSES = new Set([
  'On Track',
  'Delayed',
  'Critical Overdue',
  'Completed'
]);

const MAX_INLINE_MEDIA_LEN = 60000; // Keep individual inline URLs compact so doc stays well under 1MB

export function normalizeEmailKey(email: string): string {
  return (email || '').trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const normalized = normalizeEmailKey(email);
  return (
    normalized.length >= 3 &&
    normalized.length <= 256 &&
    /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(normalized)
  );
}

export function isBootstrappedAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

/**
 * Ensures any document ID strictly matches Firestore rule isValidId(): ^[a-zA-Z0-9_-]{1,128}$
 */
export function toSafeDocId(rawId: string, fallbackPrefix = 'doc'): string {
  const cleaned = (rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 100);
  if (cleaned.length > 0) return cleaned;
  return `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.slice(0, 100);
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback.slice(0, maxLen);
  const trimmed = value.trim();
  if (!trimmed) return fallback.slice(0, maxLen);
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function clampOptionalString(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !(value instanceof Timestamp) &&
      !(value instanceof FieldValue)
  );
}

function stripUndefinedDeep<T>(input: T): T {
  if (input instanceof Timestamp || input instanceof FieldValue) {
    return input;
  }
  if (Array.isArray(input)) {
    return input
      .filter((item) => item !== undefined && item !== null)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainRecord(input)) {
    const obj: Record<string, unknown> = {};
    Object.entries(input).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        obj[k] = stripUndefinedDeep(v);
      }
    });
    return obj as T;
  }
  return input;
}

function sanitizePhotoForFirestore(photo: SitePhoto): SitePhoto {
  const safeUrl =
    typeof photo.url === 'string' && photo.url.length <= MAX_INLINE_MEDIA_LEN
      ? photo.url
      : '';
  return stripUndefinedDeep({
    id: clampString(photo.id, 80, `photo-${Date.now()}`),
    url: safeUrl,
    caption: clampString(photo.caption, 200),
    stage: clampString(photo.stage, 80, 'Digging Hole'),
    uploadedAt: clampString(photo.uploadedAt, 40, new Date().toISOString()),
    uploadedBy: clampString(photo.uploadedBy, 100, 'Field Team'),
    latitude: typeof photo.latitude === 'number' ? photo.latitude : undefined,
    longitude: typeof photo.longitude === 'number' ? photo.longitude : undefined,
    offlineQueued: typeof photo.offlineQueued === 'boolean' ? photo.offlineQueued : undefined
  });
}

function sanitizeDailyUpdateForFirestore(log: DailyUpdateLog): DailyUpdateLog {
  return stripUndefinedDeep({
    ...log,
    id: clampString(log.id, 80, `upd-${Date.now()}`),
    projectId: clampString(log.projectId, 100),
    date: clampString(log.date, 30),
    technician: clampString(log.technician, 120),
    contractorCompany: clampString(log.contractorCompany, 120),
    stageUpdated: clampString(log.stageUpdated, 80),
    notes: clampString(log.notes, 800),
    timestamp: clampString(log.timestamp, 40, new Date().toISOString()),
    photos: Array.isArray(log.photos)
      ? log.photos.slice(0, 6).map(sanitizePhotoForFirestore)
      : []
  });
}

function sanitizeCheckInOutLogForFirestore(log: ContractorCheckInOutLog): ContractorCheckInOutLog {
  const validWeather = ['Sunny', 'Rainy', 'Stormy', 'Cloudy', 'High Wind'].includes(
    log.weatherCondition
  )
    ? log.weatherCondition
    : 'Sunny';
  const sanitizedWorkers = Array.isArray(log.workersOnSite)
    ? log.workersOnSite
        .slice(0, 30)
        .map((w, idx) => ({
          id: clampString(w?.id, 60, `wrk-${idx + 1}`),
          name: clampString(w?.name, 120),
          cidb: clampString(w?.cidb, 80),
          wahSerialNumber: clampString(w?.wahSerialNumber, 80),
          sespNtsp: clampString(w?.sespNtsp, 80)
        }))
        .filter((w) => w.name || w.cidb || w.wahSerialNumber || w.sespNtsp)
    : undefined;
  return stripUndefinedDeep({
    id: clampString(log.id, 80, `cio-${Date.now()}`),
    projectId: clampString(log.projectId, 100),
    action: log.action === 'check_out' ? 'check_out' : 'check_in',
    date: clampString(log.date, 30),
    timestamp: clampString(log.timestamp, 40, new Date().toISOString()),
    contractor: clampString(log.contractor, 120),
    technician: clampString(log.technician, 120),
    weatherCondition: validWeather,
    remarks: clampString(log.remarks, 800),
    isSynced: Boolean(log.isSynced),
    ptwDocumentName: clampOptionalString(log.ptwDocumentName, 200),
    ptwDocumentSizeBytes:
      typeof log.ptwDocumentSizeBytes === 'number' && log.ptwDocumentSizeBytes >= 0
        ? log.ptwDocumentSizeBytes
        : undefined,
    ptwDocumentType: clampOptionalString(log.ptwDocumentType, 100),
    hirarcDocumentName: clampOptionalString(log.hirarcDocumentName, 200),
    workersOnSite: sanitizedWorkers && sanitizedWorkers.length > 0 ? sanitizedWorkers : undefined
  });
}

function sanitizeSafetyDocForFirestore(
  docItem?: SiteSafetyDocument,
  includeExpiry = true
): SiteSafetyDocument | undefined {
  if (!docItem || !docItem.fileName) return undefined;
  return stripUndefinedDeep({
    fileName: clampString(docItem.fileName, 200),
    fileSizeBytes:
      typeof docItem.fileSizeBytes === 'number' &&
      Number.isFinite(docItem.fileSizeBytes) &&
      docItem.fileSizeBytes >= 0
        ? docItem.fileSizeBytes
        : undefined,
    fileType: clampOptionalString(docItem.fileType, 100),
    uploadedAt: clampString(docItem.uploadedAt, 40, new Date().toISOString()),
    uploadedBy: clampString(docItem.uploadedBy, 120, 'Contractor'),
    expiryDate: includeExpiry ? clampOptionalString(docItem.expiryDate, 30) : undefined
  });
}

function sanitizeSafetyDocumentsForFirestore(
  docs?: ProjectSafetyDocuments
): ProjectSafetyDocuments | undefined {
  if (!docs || typeof docs !== 'object') return undefined;
  const ptw = sanitizeSafetyDocForFirestore(docs.ptw, true);
  const hirarc = sanitizeSafetyDocForFirestore(docs.hirarc, false);
  if (!ptw && !hirarc) return undefined;
  return stripUndefinedDeep({ ptw, hirarc });
}

function sanitizeHandoverDocForFirestore(docItem: HandoverDocumentItem): HandoverDocumentItem {
  // Exclude raw base64 PDF blobs from Firestore documents to respect the 1MB document limit
  const { fileDataUrl: _omitBlob, ...meta } = docItem;
  return stripUndefinedDeep({
    ...meta,
    id: clampString(meta.id, 80, `ho-${Date.now()}`),
    title: clampString(meta.title, 160),
    fileName: clampOptionalString(meta.fileName, 200),
    fileType: clampOptionalString(meta.fileType, 100),
    uploadedAt: clampString(meta.uploadedAt, 40, new Date().toISOString()),
    uploadedBy: clampString(meta.uploadedBy, 120, 'Contractor'),
    notes: clampOptionalString(meta.notes, 400)
  });
}

function sanitizeVoPoForFirestore(vo: VoPoItem): VoPoItem {
  return stripUndefinedDeep({
    id: clampString(vo.id, 80, `vo-${Date.now()}`),
    voPoNumber: clampString(vo.voPoNumber, 80),
    voPoValue: clampString(vo.voPoValue, 60),
    description: clampOptionalString(vo.description, 300),
    issuedDate: clampOptionalString(vo.issuedDate, 30),
    voStatus: vo.voStatus,
    voProgress: clampOptionalString(vo.voProgress, 200)
  });
}

function sanitizeEotForFirestore(eot: EotApplication): EotApplication {
  return stripUndefinedDeep({
    ...eot,
    id: clampString(eot.id, 80, `eot-${Date.now()}`),
    eotRefNo: clampString(eot.eotRefNo, 80),
    projectId: clampString(eot.projectId, 100),
    contractor: clampString(eot.contractor, 120),
    submittedBy: clampString(eot.submittedBy, 120),
    submittedAt: clampString(eot.submittedAt, 40),
    submittedDate: clampString(eot.submittedDate, 30),
    currentRfsDate: clampString(eot.currentRfsDate, 30),
    requestedNewRfsDate: clampString(eot.requestedNewRfsDate, 30),
    extensionDays: Number.isFinite(eot.extensionDays) ? eot.extensionDays : 0,
    justificationCategory: clampString(eot.justificationCategory, 120),
    detailedJustification: clampString(eot.detailedJustification, 1000),
    mitigationPlan: clampOptionalString(eot.mitigationPlan, 600),
    reviewedBy: clampOptionalString(eot.reviewedBy, 120),
    reviewedAt: clampOptionalString(eot.reviewedAt, 40),
    decisionRemarks: clampOptionalString(eot.decisionRemarks, 600),
    approvedNewRfsDate: clampOptionalString(eot.approvedNewRfsDate, 30)
  });
}

function sanitizeGreenbookForFirestore(gb: GreenbookSubmission): GreenbookSubmission {
  const { documentDataUrl: _omitBlob, ...meta } = gb;
  const validStatuses = new Set([
    'Submitted to CTS',
    'Under CTS Verification',
    'Approved & Forwarded to Finance',
    'Returned to Contractor',
    'Finance Received / Paid'
  ]);
  return stripUndefinedDeep({
    id: clampString(meta.id, 80, `gb-${Date.now()}`),
    greenbookRefNo: clampString(meta.greenbookRefNo, 80, 'GB-REF'),
    projectId: clampString(meta.projectId, 100),
    contractor: clampString(meta.contractor, 120),
    targetType: meta.targetType === 'VO_PO' ? 'VO_PO' : 'BASE_PO',
    poNumber: clampString(meta.poNumber, 80),
    voId: clampOptionalString(meta.voId, 80),
    submittedTo: clampString(meta.submittedTo, 120, 'CTS Project'),
    submittedDate: clampString(meta.submittedDate, 30),
    submittedAt: clampString(meta.submittedAt, 40, new Date().toISOString()),
    submittedBy: clampString(meta.submittedBy, 120, 'Contractor'),
    remarks: clampOptionalString(meta.remarks, 800),
    documentName: clampOptionalString(meta.documentName, 200),
    documentSizeBytes:
      typeof meta.documentSizeBytes === 'number' &&
      Number.isFinite(meta.documentSizeBytes) &&
      meta.documentSizeBytes >= 0
        ? meta.documentSizeBytes
        : undefined,
    documentType: clampOptionalString(meta.documentType, 100),
    status: validStatuses.has(meta.status) ? meta.status : 'Submitted to CTS',
    reviewedBy: clampOptionalString(meta.reviewedBy, 120),
    reviewedAt: clampOptionalString(meta.reviewedAt, 40),
    ctsRemarks: clampOptionalString(meta.ctsRemarks, 800),
    forwardedToFinanceAt: clampOptionalString(meta.forwardedToFinanceAt, 40),
    financeReceivedBy: clampOptionalString(meta.financeReceivedBy, 120),
    financeReceivedAt: clampOptionalString(meta.financeReceivedAt, 40),
    financeRemarks: clampOptionalString(meta.financeRemarks, 800)
  });
}

function buildProjectPayload(
  project: TelecomProject,
  updatedBy?: string,
  updatedByRole?: string,
  safeDocId?: string
): Record<string, unknown> {
  const milestonesEntries = Object.entries(
    isPlainRecord(project.milestones) ? project.milestones : {}
  ).slice(0, 20);
  const safeMilestones: Record<string, unknown> = {};
  milestonesEntries.forEach(([k, v]) => {
    const safeKey = clampString(k, 80);
    if (safeKey && v !== undefined && v !== null) {
      safeMilestones[safeKey] = stripUndefinedDeep(v);
    }
  });

  const safeStatus = VALID_PROJECT_STATUSES.has(project.status) ? project.status : 'On Track';
  const clampedProgress = Math.max(
    0,
    Math.min(100, Number.isFinite(project.overallProgress) ? Math.round(project.overallProgress) : 0)
  );
  const normalizedId = safeDocId ? safeDocId.slice(0, 100) : toSafeDocId(project.id, 'proj');

  const payload: Record<string, unknown> = {
    id: normalizedId,
    code: clampString(project.code, 60, 'SITE'),
    name: clampString(project.name, 200, 'Untitled Site'),
    description: clampOptionalString(project.description, 2000),
    dashboardDivision:
      project.dashboardDivision === 'cts-network' ? 'cts-network' : 'cts-project',
    projectType: clampOptionalString(project.projectType, 80),
    region: clampString(project.region, 100, 'Sabah'),
    leadTechnician: clampString(project.leadTechnician, 120, 'Unassigned'),
    contractor: clampString(project.contractor, 120, 'Unassigned'),
    clientOperator: clampString(project.clientOperator, 120, 'CTS'),
    startDate: clampString(project.startDate, 30, '-'),
    actualCompletionDate: clampOptionalString(project.actualCompletionDate, 30),
    targetEndDate: clampString(project.targetEndDate, 30, '-'),
    ctsRfsDate: clampOptionalString(project.ctsRfsDate, 30),
    originalCtsRfsDate: clampOptionalString(project.originalCtsRfsDate, 30),
    approvedEotRfsDate: clampOptionalString(project.approvedEotRfsDate, 30),
    eotApplications: Array.isArray(project.eotApplications)
      ? project.eotApplications.slice(0, 50).map(sanitizeEotForFirestore)
      : undefined,
    greenbookSubmissions: Array.isArray(project.greenbookSubmissions)
      ? project.greenbookSubmissions.slice(0, 50).map(sanitizeGreenbookForFirestore)
      : undefined,
    poNumber: clampOptionalString(project.poNumber, 80),
    poValue: clampOptionalString(project.poValue, 60),
    poDate: clampOptionalString(project.poDate, 30),
    sofDate: clampOptionalString(project.sofDate, 30),
    poStatus: clampOptionalString(project.poStatus, 40),
    poProgress: clampOptionalString(project.poProgress, 200),
    poVendor: clampOptionalString(project.poVendor, 120),
    poRemarks: clampOptionalString(project.poRemarks, 1000),
    linkedFinancePoId: clampOptionalString(project.linkedFinancePoId, 100),
    poDocumentName: clampOptionalString(project.poDocumentName, 200),
    poDocumentSizeBytes:
      typeof project.poDocumentSizeBytes === 'number' &&
      Number.isFinite(project.poDocumentSizeBytes) &&
      project.poDocumentSizeBytes >= 0
        ? project.poDocumentSizeBytes
        : undefined,
    voPos: Array.isArray(project.voPos)
      ? project.voPos.slice(0, 50).map(sanitizeVoPoForFirestore)
      : undefined,
    totalPoValue: clampOptionalString(project.totalPoValue, 60),
    budget: clampOptionalString(project.budget, 60),
    overallProgress: clampedProgress,
    status: safeStatus,
    projectStatus: clampOptionalString(project.projectStatus, 80),
    wayleave: isPlainRecord(project.wayleave)
      ? stripUndefinedDeep({
          ...project.wayleave,
          logs: Array.isArray(project.wayleave.logs)
            ? project.wayleave.logs.slice(0, 50)
            : undefined
        })
      : undefined,
    milestones: safeMilestones,
    photos: Array.isArray(project.photos)
      ? project.photos.slice(0, 50).map(sanitizePhotoForFirestore)
      : [],
    handoverDocuments: Array.isArray(project.handoverDocuments)
      ? project.handoverDocuments.slice(0, 50).map(sanitizeHandoverDocForFirestore)
      : undefined,
    safetyDocuments: sanitizeSafetyDocumentsForFirestore(project.safetyDocuments),
    recentUpdates: Array.isArray(project.recentUpdates)
      ? project.recentUpdates.slice(0, 100).map(sanitizeDailyUpdateForFirestore)
      : [],
    checkInOutLogs: Array.isArray(project.checkInOutLogs)
      ? project.checkInOutLogs.slice(0, 200).map(sanitizeCheckInOutLogForFirestore)
      : undefined,
    coordinates: isPlainRecord(project.coordinates)
      ? stripUndefinedDeep(project.coordinates)
      : undefined,
    startCoordinates: isPlainRecord(project.startCoordinates)
      ? stripUndefinedDeep(project.startCoordinates)
      : undefined,
    endCoordinates: isPlainRecord(project.endCoordinates)
      ? stripUndefinedDeep(project.endCoordinates)
      : undefined,
    kmlFileName: clampOptionalString(project.kmlFileName, 200),
    kmlUploadedAt: clampOptionalString(project.kmlUploadedAt, 40),
    kmlRoutePoints: Array.isArray(project.kmlRoutePoints)
      ? project.kmlRoutePoints
          .slice(0, 250)
          .filter((pt) => pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lng))
          .map((pt) => ({ lat: pt.lat, lng: pt.lng }))
      : undefined,
    kmlRoutes: Array.isArray(project.kmlRoutes)
      ? project.kmlRoutes.slice(0, 25).map((seg) =>
          stripUndefinedDeep({
            name: clampOptionalString(seg?.name, 100),
            points: Array.isArray(seg?.points)
              ? seg.points
                  .slice(0, 120)
                  .filter((pt) => pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lng))
                  .map((pt) => ({ lat: pt.lat, lng: pt.lng }))
              : []
          })
        )
      : undefined,
    kmlPlacemarks: Array.isArray(project.kmlPlacemarks)
      ? project.kmlPlacemarks
          .slice(0, 50)
          .filter((pm) => pm && Number.isFinite(pm.lat) && Number.isFinite(pm.lng))
          .map((pm) =>
            stripUndefinedDeep({
              name: clampOptionalString(pm.name, 100),
              lat: pm.lat,
              lng: pm.lng
            })
          )
      : undefined,
    kmlTotalDistanceKm:
      typeof project.kmlTotalDistanceKm === 'number' &&
      Number.isFinite(project.kmlTotalDistanceKm) &&
      project.kmlTotalDistanceKm >= 0
        ? project.kmlTotalDistanceKm
        : undefined,
    siteAddress: clampOptionalString(project.siteAddress, 300),
    lastSyncAt: clampString(project.lastSyncAt, 40, new Date().toISOString()),
    updatedBy: clampOptionalString(updatedBy, 120),
    updatedByRole: clampOptionalString(updatedByRole, 80)
  };

  return stripUndefinedDeep(payload);
}

function buildFinancePoPayload(po: FinanceUploadedPo, safeDocId?: string): Record<string, unknown> {
  const normalizedId = safeDocId ? safeDocId.slice(0, 100) : toSafeDocId(po.id, 'fin_po');
  const payload: Record<string, unknown> = {
    id: normalizedId,
    siteName: clampOptionalString(po.siteName, 250),
    poNumber: clampString(po.poNumber, 80, 'PO'),
    linkName: clampOptionalString(po.linkName, 250),
    poDate: clampString(po.poDate, 30, '-'),
    poTotalValue: clampString(po.poTotalValue, 60, 'RM 0'),
    rfsDate: clampString(po.rfsDate, 30, '-'),
    vendor: clampString(po.vendor, 120, 'Vendor'),
    remarks: clampOptionalString(po.remarks, 1000),
    poDocumentName: clampOptionalString(po.poDocumentName, 200),
    poDocumentSizeBytes:
      typeof po.poDocumentSizeBytes === 'number' &&
      Number.isFinite(po.poDocumentSizeBytes) &&
      po.poDocumentSizeBytes >= 0
        ? po.poDocumentSizeBytes
        : undefined,
    uploadedAt: clampString(po.uploadedAt, 40, new Date().toISOString()),
    uploadedBy: clampOptionalString(po.uploadedBy, 120),
    linkedProjectId: clampOptionalString(po.linkedProjectId, 100),
    linkedProjectCode: clampOptionalString(po.linkedProjectCode, 60),
    linkedProjectName: clampOptionalString(po.linkedProjectName, 200),
    linkedAt: clampOptionalString(po.linkedAt, 40)
  };

  return stripUndefinedDeep(payload);
}

function toIsoDate(value: unknown, fallback?: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object' && 'seconds' in (value as Record<string, unknown>)) {
    const secs = Number((value as Record<string, unknown>).seconds);
    if (Number.isFinite(secs)) {
      return new Date(secs * 1000).toISOString();
    }
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return fallback || new Date().toISOString();
}

/**
 * Ensures /users/{uid} profile exists for the signed-in Google user
 */
export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = clampString(user.displayName || user.email.split('@')[0], 120, 'User');
    const photoURL = clampOptionalString(user.photoURL, 500);

    if (!snap.exists()) {
      const role = isBootstrappedAdminUser(user) ? 'admin' : 'member';
      const newProfile: Record<string, unknown> = {
        uid: user.uid,
        email: user.email,
        displayName,
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      if (photoURL) newProfile.photoURL = photoURL;
      await setDoc(ref, newProfile);
    } else {
      const updatePayload: Record<string, unknown> = {
        email: user.email,
        displayName,
        updatedAt: serverTimestamp()
      };
      if (photoURL) updatePayload.photoURL = photoURL;
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const CONTRACTOR_UPDATABLE_PROJECT_FIELDS = [
  'overallProgress',
  'status',
  'projectStatus',
  'actualCompletionDate',
  'milestones',
  'photos',
  'handoverDocuments',
  'safetyDocuments',
  'recentUpdates',
  'checkInOutLogs',
  'eotApplications',
  'greenbookSubmissions',
  'lastSyncAt',
  'updatedBy',
  'updatedByRole'
] as const;

/**
 * Create or update a project document in Firestore
 */
export async function saveProjectToFirebase(
  user: User,
  project: TelecomProject,
  updatedBy?: string,
  updatedByRole?: string,
  contractorRestricted = false
): Promise<void> {
  const docId = toSafeDocId(project.id, 'proj');
  const path = `projects/${docId}`;
  const ref = doc(db, 'projects', docId);
  const payload = buildProjectPayload(project, updatedBy, updatedByRole, docId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else if (contractorRestricted) {
      const contractorUpdate: Record<string, unknown> = {
        updatedAt: serverTimestamp()
      };
      for (const field of CONTRACTOR_UPDATABLE_PROJECT_FIELDS) {
        if (payload[field] !== undefined) {
          contractorUpdate[field] = payload[field];
        } else if (field === 'actualCompletionDate' && snap.data()?.actualCompletionDate) {
          contractorUpdate[field] = deleteField();
        }
      }
      await updateDoc(ref, contractorUpdate);
    } else {
      const existingData = snap.data();
      const preservedId =
        typeof existingData?.id === 'string' && existingData.id.trim().length > 0
          ? existingData.id
          : docId;
      const preservedOwnerId =
        typeof existingData?.ownerId === 'string' && existingData.ownerId.trim().length > 0
          ? existingData.ownerId
          : user.uid;
      const preservedCreatedAt =
        existingData?.createdAt instanceof Timestamp ? existingData.createdAt : serverTimestamp();

      await setDoc(ref, {
        ...payload,
        id: preservedId,
        ownerId: preservedOwnerId,
        createdAt: preservedCreatedAt,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Delete a project document from Firestore
 */
export async function deleteProjectFromFirebase(projectId: string): Promise<void> {
  const docId = toSafeDocId(projectId, 'proj');
  const path = `projects/${docId}`;
  try {
    await deleteDoc(doc(db, 'projects', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Create or update a Finance PO document in Firestore
 */
export async function saveFinancePoToFirebase(user: User, po: FinanceUploadedPo): Promise<void> {
  const docId = toSafeDocId(po.id, 'fin_po');
  const path = `financePos/${docId}`;
  const ref = doc(db, 'financePos', docId);
  const payload = buildFinancePoPayload(po, docId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      const existingData = snap.data();
      const preservedId =
        typeof existingData?.id === 'string' && existingData.id.trim().length > 0
          ? existingData.id
          : docId;
      const preservedOwnerId =
        typeof existingData?.ownerId === 'string' && existingData.ownerId.trim().length > 0
          ? existingData.ownerId
          : user.uid;
      const preservedCreatedAt =
        existingData?.createdAt instanceof Timestamp ? existingData.createdAt : serverTimestamp();

      await setDoc(ref, {
        ...payload,
        id: preservedId,
        ownerId: preservedOwnerId,
        createdAt: preservedCreatedAt,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Delete a Finance PO document from Firestore
 */
export async function deleteFinancePoFromFirebase(poId: string): Promise<void> {
  const docId = toSafeDocId(poId, 'fin_po');
  const path = `financePos/${docId}`;
  try {
    await deleteDoc(doc(db, 'financePos', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Delete ALL project and Finance PO documents currently stored in Firestore
 */
export async function clearAllCloudProjectsAndPos(): Promise<{
  deletedProjects: number;
  deletedPos: number;
}> {
  let deletedProjects = 0;
  let deletedPos = 0;

  try {
    const projectSnap = await getDocs(collection(db, 'projects'));
    for (const projDoc of projectSnap.docs) {
      await deleteDoc(doc(db, 'projects', projDoc.id));
      deletedProjects += 1;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'projects');
  }

  try {
    const poSnap = await getDocs(collection(db, 'financePos'));
    for (const poDoc of poSnap.docs) {
      await deleteDoc(doc(db, 'financePos', poDoc.id));
      deletedPos += 1;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'financePos');
  }

  return { deletedProjects, deletedPos };
}

/**
 * Append an immutable dashboard history audit record into /historyLogs/{logId}
 */
export async function recordHistoryLogToFirebase(
  user: User,
  entry: HistoryLogInput
): Promise<string> {
  const logId = toSafeDocId(
    `hist_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    'hist'
  );
  const path = `historyLogs/${logId}`;
  const ref = doc(db, 'historyLogs', logId);

  const sanitizedFields = stripUndefinedDeep({
    id: logId,
    ownerId: user.uid,
    actionType: entry.actionType,
    dashboardRole: clampString(entry.dashboardRole, 80, 'cts-admin'),
    dashboardLabel: clampString(entry.dashboardLabel, 120, 'CTS Project Dashboard'),
    actorName: clampString(entry.actorName, 120, user.displayName || user.email || 'User'),
    projectId: clampOptionalString(entry.projectId, 100),
    projectCode: clampOptionalString(entry.projectCode, 60),
    projectName: clampOptionalString(entry.projectName, 200),
    contractor: clampOptionalString(entry.contractor, 120),
    summary: clampString(entry.summary, 500, 'Dashboard update recorded'),
    details: clampOptionalString(entry.details, 2000),
    snapshot: isPlainRecord(entry.snapshot) ? stripUndefinedDeep(entry.snapshot) : undefined,
    clientTimestamp: new Date().toISOString()
  });

  try {
    await setDoc(ref, {
      ...sanitizedFields,
      createdAt: serverTimestamp()
    });
    return logId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Save custom contractors and project types catalog to /catalogs/{uid}
 */
export async function saveCatalogToFirebase(
  user: User,
  customContractors: string[],
  customProjectTypes: ProjectTypeMeta[]
): Promise<void> {
  const catalogId = toSafeDocId(user.uid, 'cat');
  const path = `catalogs/${catalogId}`;
  const ref = doc(db, 'catalogs', catalogId);

  const safeContractors = customContractors
    .map((c) => clampString(c, 120))
    .filter(Boolean)
    .slice(0, 100);
  const safeTypes = customProjectTypes
    .slice(0, 100)
    .map((t) => stripUndefinedDeep(t));

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        customContractors: safeContractors,
        customProjectTypes: safeTypes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, {
        customContractors: safeContractors,
        customProjectTypes: safeTypes,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Merge local cached PDF/photo binary data URLs back onto Firestore metadata records so local viewing stays intact
 */
export function mergeLocalMediaIntoProjects(
  cloudProjects: TelecomProject[],
  localProjects: TelecomProject[]
): TelecomProject[] {
  const localById = new Map(localProjects.map((p) => [p.id, p]));
  return cloudProjects.map((cp) => {
    const local = localById.get(cp.id);
    if (!local) return cp;

    const mergedPhotos = (cp.photos || []).map((photo) => {
      if (photo.url) return photo;
      const localMatch = (local.photos || []).find((lp) => lp.id === photo.id);
      return localMatch?.url ? { ...photo, url: localMatch.url } : photo;
    });

    const mergedHandoverDocs = (cp.handoverDocuments || []).map((docItem) => {
      if (docItem.fileDataUrl) return docItem;
      const localMatch = (local.handoverDocuments || []).find((ld) => ld.id === docItem.id);
      return localMatch?.fileDataUrl ? { ...docItem, fileDataUrl: localMatch.fileDataUrl } : docItem;
    });

    const mergedCheckInOutLogs = (cp.checkInOutLogs || []).map((logItem) => {
      if (logItem.ptwDocumentDataUrl) return logItem;
      const localMatch = (local.checkInOutLogs || []).find((ll) => ll.id === logItem.id);
      return localMatch?.ptwDocumentDataUrl
        ? { ...logItem, ptwDocumentDataUrl: localMatch.ptwDocumentDataUrl }
        : logItem;
    });

    const mergeSafetyDoc = (
      cloudDoc?: SiteSafetyDocument,
      localDoc?: SiteSafetyDocument
    ): SiteSafetyDocument | undefined => {
      if (!cloudDoc) return localDoc;
      if (cloudDoc.fileDataUrl) return cloudDoc;
      if (
        localDoc?.fileDataUrl &&
        localDoc.fileName === cloudDoc.fileName &&
        localDoc.uploadedAt === cloudDoc.uploadedAt
      ) {
        return { ...cloudDoc, fileDataUrl: localDoc.fileDataUrl };
      }
      return cloudDoc;
    };

    const mergedSafetyDocuments: ProjectSafetyDocuments | undefined =
      cp.safetyDocuments || local.safetyDocuments
        ? {
            ptw: mergeSafetyDoc(cp.safetyDocuments?.ptw, local.safetyDocuments?.ptw),
            hirarc: mergeSafetyDoc(cp.safetyDocuments?.hirarc, local.safetyDocuments?.hirarc)
          }
        : undefined;

    const mergedGreenbooks = (cp.greenbookSubmissions || []).map((gbItem) => {
      if (gbItem.documentDataUrl) return gbItem;
      const localMatch = (local.greenbookSubmissions || []).find((lgb) => lgb.id === gbItem.id);
      return localMatch?.documentDataUrl
        ? { ...gbItem, documentDataUrl: localMatch.documentDataUrl }
        : gbItem;
    });

    return {
      ...cp,
      poDocumentDataUrl: cp.poDocumentDataUrl || local.poDocumentDataUrl,
      photos: mergedPhotos,
      handoverDocuments: mergedHandoverDocs.length > 0 ? mergedHandoverDocs : cp.handoverDocuments,
      safetyDocuments: mergedSafetyDocuments,
      checkInOutLogs: mergedCheckInOutLogs.length > 0 ? mergedCheckInOutLogs : cp.checkInOutLogs,
      greenbookSubmissions:
        mergedGreenbooks.length > 0 ? mergedGreenbooks : cp.greenbookSubmissions
    };
  });
}

export function mergeLocalMediaIntoFinancePos(
  cloudPos: FinanceUploadedPo[],
  localPos: FinanceUploadedPo[]
): FinanceUploadedPo[] {
  const localById = new Map(localPos.map((p) => [p.id, p]));
  return cloudPos.map((fp) => {
    const local = localById.get(fp.id);
    if (!local) return fp;
    return {
      ...fp,
      poDocumentDataUrl: fp.poDocumentDataUrl || local.poDocumentDataUrl
    };
  });
}

export interface WorkspaceSubscriptionCallbacks {
  onProjectsChange: (
    projects: TelecomProject[],
    fromServerCount: number,
    isFromServer?: boolean
  ) => void;
  onFinancePosChange: (pos: FinanceUploadedPo[]) => void;
  onHistoryLogsChange: (logs: DashboardHistoryLog[]) => void;
  onCatalogChange: (customContractors: string[], customProjectTypes: ProjectTypeMeta[]) => void;
}

/**
 * Subscribe to real-time Firestore collections scoped by verified access role:
 * - master_admin: full workspace access across projects, Finance POs, history logs, and catalogs
 * - contractor: strictly isolated to their assigned contractor's projects and history logs
 */
export function subscribeToFirebaseWorkspace(
  user: User,
  accessContext: WorkspaceAccessContext,
  callbacks: WorkspaceSubscriptionCallbacks
): () => void {
  const isMaster = accessContext.role === 'master_admin';
  const contractorOrg = (accessContext.contractor || '').trim();

  if (!isMaster && !contractorOrg) {
    return () => {};
  }

  const projectsQuery = isMaster
    ? query(collection(db, 'projects'))
    : query(collection(db, 'projects'), where('contractor', '==', contractorOrg));

  const historyLogsQuery = isMaster
    ? query(collection(db, 'historyLogs'))
    : query(collection(db, 'historyLogs'), where('contractor', '==', contractorOrg));

  const unsubProjects = onSnapshot(
    projectsQuery,
    (snapshot) => {
      const list: TelecomProject[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const {
          ownerId: _o,
          createdAt: _c,
          updatedAt: _u,
          updatedBy: _ub,
          updatedByRole: _ur,
          ...projectFields
        } = data;
        return {
          ...(projectFields as unknown as TelecomProject),
          id: (data.id as string) || docSnap.id
        };
      });

      list.sort((a, b) => (b.lastSyncAt || '').localeCompare(a.lastSyncAt || ''));
      callbacks.onProjectsChange(list, snapshot.size, !snapshot.metadata.fromCache);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'projects');
    }
  );

  let unsubFinancePos = () => {};
  if (isMaster) {
    const financePosQuery = query(collection(db, 'financePos'));
    unsubFinancePos = onSnapshot(
      financePosQuery,
      (snapshot) => {
        const list: FinanceUploadedPo[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const { ownerId: _o, createdAt: _c, updatedAt: _u, ...poFields } = data;
          return {
            ...(poFields as unknown as FinanceUploadedPo),
            id: (data.id as string) || docSnap.id
          };
        });
        list.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
        callbacks.onFinancePosChange(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'financePos');
      }
    );
  }

  const unsubHistory = onSnapshot(
    historyLogsQuery,
    (snapshot) => {
      const list: DashboardHistoryLog[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: (data.id as string) || docSnap.id,
          ownerId: String(data.ownerId || ''),
          actionType: (data.actionType as HistoryActionType) || 'PROJECT_UPDATED',
          dashboardRole: String(data.dashboardRole || 'cts-admin'),
          dashboardLabel: String(data.dashboardLabel || 'CTS Project Dashboard'),
          actorName: String(data.actorName || 'User'),
          projectId: typeof data.projectId === 'string' ? data.projectId : undefined,
          projectCode: typeof data.projectCode === 'string' ? data.projectCode : undefined,
          projectName: typeof data.projectName === 'string' ? data.projectName : undefined,
          contractor: typeof data.contractor === 'string' ? data.contractor : undefined,
          summary: String(data.summary || ''),
          details: typeof data.details === 'string' ? data.details : undefined,
          snapshot:
            data.snapshot && typeof data.snapshot === 'object'
              ? (data.snapshot as Record<string, string | number | boolean>)
              : undefined,
          clientTimestamp:
            typeof data.clientTimestamp === 'string' ? data.clientTimestamp : undefined,
          createdAtIso: toIsoDate(data.createdAt, data.clientTimestamp as string | undefined)
        };
      });

      list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      callbacks.onHistoryLogsChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'historyLogs');
    }
  );

  let unsubCatalog = () => {};
  if (isMaster) {
    const catalogRef = doc(db, 'catalogs', toSafeDocId(user.uid, 'cat'));
    unsubCatalog = onSnapshot(
      catalogRef,
      (docSnap) => {
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        const customContractors = Array.isArray(data.customContractors)
          ? data.customContractors.filter((x): x is string => typeof x === 'string')
          : [];
        const customProjectTypes = Array.isArray(data.customProjectTypes)
          ? (data.customProjectTypes as ProjectTypeMeta[])
          : [];
        callbacks.onCatalogChange(customContractors, customProjectTypes);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `catalogs/${toSafeDocId(user.uid, 'cat')}`);
      }
    );
  }

  return () => {
    unsubProjects();
    unsubFinancePos();
    unsubHistory();
    unsubCatalog();
  };
}

/**
 * Push all local projects, Finance POs, and custom catalogs to Firebase Firestore
 */
export async function syncLocalWorkspaceToFirebase(params: {
  user: User;
  projects: TelecomProject[];
  financePos: FinanceUploadedPo[];
  customContractors: string[];
  customProjectTypes: ProjectTypeMeta[];
  actorName: string;
  dashboardRole: string;
  dashboardLabel: string;
  contractor?: string;
  contractorRestricted?: boolean;
  reason?: string;
}): Promise<{ syncedProjects: number; syncedPos: number }> {
  const {
    user,
    projects,
    financePos,
    customContractors,
    customProjectTypes,
    actorName,
    dashboardRole,
    dashboardLabel,
    contractor,
    contractorRestricted = false,
    reason
  } = params;

  for (const project of projects) {
    await saveProjectToFirebase(user, project, actorName, dashboardRole, contractorRestricted);
  }

  for (const po of financePos) {
    await saveFinancePoToFirebase(user, po);
  }

  if (customContractors.length > 0 || customProjectTypes.length > 0) {
    await saveCatalogToFirebase(user, customContractors, customProjectTypes);
  }

  await recordHistoryLogToFirebase(user, {
    actionType: 'WORKSPACE_SYNCED',
    dashboardRole,
    dashboardLabel,
    actorName,
    contractor,
    summary:
      reason ||
      `Synced ${projects.length} site project(s) and ${financePos.length} Finance PO(s) to Firebase Cloud.`,
    snapshot: {
      projectsCount: projects.length,
      financePosCount: financePos.length
    }
  });

  return { syncedProjects: projects.length, syncedPos: financePos.length };
}

// =========================================================================
// ACCESS CONTROL — Firestore Access List & Settings
// =========================================================================

function mapAccessListDoc(emailKey: string, data: Record<string, unknown>): AccessListEntry {
  return {
    email: normalizeEmailKey(typeof data.email === 'string' ? data.email : emailKey),
    role: data.role === 'master_admin' ? 'master_admin' : 'contractor',
    contractor: typeof data.contractor === 'string' ? data.contractor : '',
    status: data.status === 'disabled' ? 'disabled' : 'active',
    addedBy: typeof data.addedBy === 'string' ? data.addedBy : 'CTS Admin',
    addedByEmail: typeof data.addedByEmail === 'string' ? data.addedByEmail : undefined,
    createdAtIso: toIsoDate(data.createdAt),
    updatedAtIso: toIsoDate(data.updatedAt)
  };
}

/**
 * Verifies the signed-in Firebase user's email against Firestore /accessList/{email}.
 * - Bootstrapped Master Admin email is always authorized and auto-registered in /accessList.
 * - master_admin (active) -> full access
 * - contractor (active) -> isolated to their assigned contractor
 * - Missing or disabled -> unauthorized ("Access not authorised. Please contact CTS admin.")
 */
function mapPortalUserDoc(uid: string, data: Record<string, unknown>): PortalUserEntry {
  return {
    uid: typeof data.uid === 'string' && data.uid ? data.uid : uid,
    username: typeof data.username === 'string' ? data.username : '',
    role: data.role === 'master_admin' ? 'master_admin' : 'contractor',
    contractor: typeof data.contractor === 'string' ? data.contractor : '',
    portalRole: typeof data.portalRole === 'string' ? data.portalRole : 'cts-admin',
    displayName: typeof data.displayName === 'string' ? data.displayName : 'Portal User',
    status: data.status === 'disabled' ? 'disabled' : 'active',
    grantedBy: typeof data.grantedBy === 'string' ? data.grantedBy : '',
    createdAtIso: toIsoDate(data.createdAt),
    updatedAtIso: toIsoDate(data.updatedAt)
  };
}

export async function checkUserAccessInFirestore(user: User): Promise<AccessVerificationResult> {
  // Password-based Portal Account (UID-bound /portalUsers/{uid} — strictly provisioned by Verified Master Admin)
  if (!user.emailVerified) {
    try {
      const portalRef = doc(db, 'portalUsers', user.uid);
      const portalSnap = await getDoc(portalRef);
      if (!portalSnap.exists()) {
        return {
          authorized: false,
          reason: 'not_listed',
          message:
            'This portal username is not yet activated in Firebase Cloud. Ask Master Admin to click "Activate Portal Accounts in Firebase".'
        };
      }
      const portalUser = mapPortalUserDoc(user.uid, portalSnap.data());
      if (portalUser.status !== 'active') {
        return {
          authorized: false,
          reason: 'disabled',
          message: UNAUTHORIZED_ACCESS_MESSAGE
        };
      }
      if (portalUser.role === 'contractor' && !portalUser.contractor.trim()) {
        return {
          authorized: false,
          reason: 'not_listed',
          message: UNAUTHORIZED_ACCESS_MESSAGE
        };
      }
      const entry: AccessListEntry = {
        email: normalizeEmailKey(user.email || `${portalUser.username}@cts-portal.app`),
        role: portalUser.role,
        contractor: portalUser.contractor,
        status: 'active',
        addedBy: 'Master Admin Portal Provision',
        createdAtIso: portalUser.createdAtIso,
        updatedAtIso: portalUser.updatedAtIso
      };
      return {
        authorized: true,
        entry,
        isBootstrappedAdmin: false,
        isPortalAccount: true,
        portalUser
      };
    } catch (error) {
      console.error('Portal UID access verification failed:', error);
      return {
        authorized: false,
        reason: 'error',
        message: UNAUTHORIZED_ACCESS_MESSAGE
      };
    }
  }

  const emailKey = normalizeEmailKey(user.email || '');
  if (!emailKey) {
    return {
      authorized: false,
      reason: 'missing_email',
      message: UNAUTHORIZED_ACCESS_MESSAGE
    };
  }

  const isBootstrapped = isBootstrappedAdminUser(user);
  const accessRef = doc(db, 'accessList', emailKey);

  if (isBootstrapped) {
    const nowIso = new Date().toISOString();
    const fallbackAdminEntry: AccessListEntry = {
      email: emailKey,
      role: 'master_admin',
      contractor: '',
      status: 'active',
      addedBy: 'System Bootstrap',
      addedByEmail: emailKey,
      createdAtIso: nowIso,
      updatedAtIso: nowIso
    };

    try {
      const snap = await getDoc(accessRef);
      if (snap.exists()) {
        const mapped = mapAccessListDoc(emailKey, snap.data());
        return {
          authorized: true,
          entry: { ...mapped, role: 'master_admin', status: 'active' },
          isBootstrappedAdmin: true,
          isPortalAccount: false
        };
      }
      // Best-effort auto-seed bootstrapped admin in /accessList so they appear in Access List UI
      await setDoc(accessRef, {
        email: emailKey,
        role: 'master_admin',
        contractor: '',
        status: 'active',
        addedBy: clampString(user.displayName || 'CTS Master Admin', 120, 'CTS Master Admin'),
        addedByEmail: emailKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.warn('Bootstrapped admin access doc check/seed warning:', err);
    }

    return {
      authorized: true,
      entry: fallbackAdminEntry,
      isBootstrappedAdmin: true,
      isPortalAccount: false
    };
  }

  try {
    const snap = await getDoc(accessRef);
    if (!snap.exists()) {
      return {
        authorized: false,
        reason: 'not_listed',
        message: UNAUTHORIZED_ACCESS_MESSAGE
      };
    }

    const entry = mapAccessListDoc(emailKey, snap.data());
    if (entry.status !== 'active') {
      return {
        authorized: false,
        reason: 'disabled',
        message: UNAUTHORIZED_ACCESS_MESSAGE
      };
    }

    if (entry.role === 'contractor' && !entry.contractor.trim()) {
      return {
        authorized: false,
        reason: 'not_listed',
        message: UNAUTHORIZED_ACCESS_MESSAGE
      };
    }

    return {
      authorized: true,
      entry,
      isBootstrappedAdmin: false,
      isPortalAccount: false
    };
  } catch (error) {
    console.error('Access verification check failed:', error);
    return {
      authorized: false,
      reason: 'error',
      message: UNAUTHORIZED_ACCESS_MESSAGE
    };
  }
}

/**
 * Master Admin: Subscribe to all entries in /accessList
 */
export function subscribeToAccessList(
  onChange: (entries: AccessListEntry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const accessQuery = query(collection(db, 'accessList'));
  return onSnapshot(
    accessQuery,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        mapAccessListDoc(docSnap.id, docSnap.data())
      );
      list.sort((a, b) => {
        if (a.role !== b.role) return a.role === 'master_admin' ? -1 : 1;
        if (a.contractor !== b.contractor) return a.contractor.localeCompare(b.contractor);
        return a.email.localeCompare(b.email);
      });
      onChange(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, 'accessList');
      }
    }
  );
}

/**
 * Master Admin: Subscribe to /accessSettings/global (maxUsersPerContractor)
 */
export function subscribeToAccessSettings(
  onChange: (settings: AccessSettings) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = doc(db, 'accessSettings', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange({ maxUsersPerContractor: DEFAULT_MAX_USERS_PER_CONTRACTOR });
        return;
      }
      const data = snap.data();
      const rawMax = Number(data.maxUsersPerContractor);
      const maxUsersPerContractor =
        Number.isInteger(rawMax) && rawMax >= 1 && rawMax <= 100
          ? rawMax
          : DEFAULT_MAX_USERS_PER_CONTRACTOR;
      onChange({
        maxUsersPerContractor,
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
        updatedAtIso: toIsoDate(data.updatedAt)
      });
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, 'accessSettings/global');
      }
    }
  );
}

/**
 * Master Admin: Add or update an email in /accessList/{email}
 */
export async function upsertAccessListEntry(
  adminUser: User,
  input: {
    email: string;
    role: AccessRole;
    contractor: string;
    status?: AccessStatus;
  }
): Promise<void> {
  const emailKey = normalizeEmailKey(input.email);
  if (!isValidEmailAddress(emailKey)) {
    throw new Error('Please enter a valid email address.');
  }

  const contractorName = input.role === 'contractor' ? clampString(input.contractor.trim(), 120) : '';
  if (input.role === 'contractor' && !contractorName) {
    throw new Error('Please select a contractor for contractor users.');
  }

  const status: AccessStatus = input.status === 'disabled' ? 'disabled' : 'active';
  const addedBy = clampString(adminUser.displayName || adminUser.email || 'Master Admin', 120, 'Master Admin');
  const addedByEmail = normalizeEmailKey(adminUser.email || '');
  const path = `accessList/${emailKey}`;
  const ref = doc(db, 'accessList', emailKey);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        email: emailKey,
        role: input.role,
        contractor: contractorName,
        status,
        addedBy,
        addedByEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, {
        role: input.role,
        contractor: contractorName,
        status,
        addedBy,
        addedByEmail,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Master Admin: Enable or disable an existing access list entry
 */
export async function updateAccessListEntryStatus(
  adminUser: User,
  email: string,
  status: AccessStatus
): Promise<void> {
  const emailKey = normalizeEmailKey(email);
  const path = `accessList/${emailKey}`;
  const ref = doc(db, 'accessList', emailKey);
  const addedBy = clampString(adminUser.displayName || adminUser.email || 'Master Admin', 120, 'Master Admin');
  const addedByEmail = normalizeEmailKey(adminUser.email || '');

  try {
    await updateDoc(ref, {
      status,
      addedBy,
      addedByEmail,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Master Admin: Permanently remove an email from /accessList/{email}
 */
export async function deleteAccessListEntry(email: string): Promise<void> {
  const emailKey = normalizeEmailKey(email);
  if (emailKey === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Primary bootstrapped Master Admin cannot be removed.');
  }
  const path = `accessList/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'accessList', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Master Admin: Save editable maxUsersPerContractor limit in /accessSettings/global
 */
export async function saveAccessSettings(
  adminUser: User,
  maxUsersPerContractor: number
): Promise<void> {
  const clamped = Math.max(1, Math.min(100, Math.round(maxUsersPerContractor)));
  const path = 'accessSettings/global';
  const ref = doc(db, 'accessSettings', 'global');
  const updatedBy = clampString(adminUser.displayName || adminUser.email || 'Master Admin', 120, 'Master Admin');

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        maxUsersPerContractor: clamped,
        updatedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, {
        maxUsersPerContractor: clamped,
        updatedBy,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Verified Master Admin: Subscribe to all activated username/password portal accounts in /portalUsers
 */
export function subscribeToPortalUsers(
  onChange: (entries: PortalUserEntry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const portalQuery = query(collection(db, 'portalUsers'));
  return onSnapshot(
    portalQuery,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        mapPortalUserDoc(docSnap.id, docSnap.data())
      );
      list.sort((a, b) => a.username.localeCompare(b.username));
      onChange(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        console.warn('Portal users subscription warning:', error);
      }
    }
  );
}

interface ProvisionAccountPayload {
  accountId: string;
  username: string;
  displayName: string;
  portalRole: string;
  accessRole: AccessRole;
  contractor: string;
  firebaseEmail: string;
  firebasePassword: string;
}

/**
 * Verified Master Admin (Google): One-click activation of all username & password portal accounts
 * in Firebase Auth (Email/Password) and Firestore /portalUsers/{uid} so external & team users
 * can sign in using ONLY their given username & password with automatic live Firebase sync.
 */
export async function activateAllPortalAccountsInFirebase(
  masterAdminUser: User,
  onProgress?: (done: number, total: number, username: string) => void
): Promise<{ activated: number; total: number }> {
  const idToken = await masterAdminUser.getIdToken();
  const res = await fetch('/api/auth/portal-provision', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest'
    }
  });

  const data = (await res.json().catch(() => ({}))) as {
    accounts?: ProvisionAccountPayload[];
    error?: string;
  };

  if (!res.ok || !Array.isArray(data.accounts)) {
    throw new Error(
      data.error || 'Could not load portal accounts from server for Firebase activation.'
    );
  }

  const accounts = data.accounts;
  const provisioner = createSecondaryProvisionerAuth();
  let activated = 0;

  try {
    for (let i = 0; i < accounts.length; i++) {
      const acc = accounts[i];
      onProgress?.(i, accounts.length, acc.username);

      const portalUid = await provisioner.ensurePortalAuthUid(
        acc.firebaseEmail,
        acc.firebasePassword
      );

      const portalRef = doc(db, 'portalUsers', portalUid);
      const existingSnap = await getDoc(portalRef);

      if (!existingSnap.exists()) {
        await setDoc(portalRef, {
          uid: portalUid,
          username: clampString(acc.username, 80, 'portal'),
          role: acc.accessRole === 'contractor' ? 'contractor' : 'master_admin',
          contractor:
            acc.accessRole === 'contractor' ? clampString(acc.contractor, 120, 'Contractor') : '',
          portalRole: clampString(acc.portalRole, 80, 'cts-admin'),
          displayName: clampString(acc.displayName, 120, acc.username),
          status: 'active',
          grantedBy: masterAdminUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else {
        await updateDoc(portalRef, {
          username: clampString(acc.username, 80, 'portal'),
          role: acc.accessRole === 'contractor' ? 'contractor' : 'master_admin',
          contractor:
            acc.accessRole === 'contractor' ? clampString(acc.contractor, 120, 'Contractor') : '',
          portalRole: clampString(acc.portalRole, 80, 'cts-admin'),
          displayName: clampString(acc.displayName, 120, acc.username),
          status: 'active',
          updatedAt: serverTimestamp()
        });
      }

      activated += 1;
      onProgress?.(activated, accounts.length, acc.username);
    }
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email/Password Sign-in is not enabled in Firebase Console yet. Open Firebase Console → Authentication → Sign-in method → Add new provider → Email/Password → Enable → Save, then click Activate again.'
      );
    }
    throw err;
  } finally {
    await provisioner.cleanup();
  }

  return { activated, total: accounts.length };
}
