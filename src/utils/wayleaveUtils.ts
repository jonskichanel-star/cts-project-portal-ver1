import {
  ProjectStatusChoice,
  TelecomProject,
  WayleaveAuthority,
  WayleaveStageStatus,
  WayleaveTracking
} from '../types';

export const WAYLEAVE_AUTHORITY_OPTIONS: WayleaveAuthority[] = [
  'DBKK',
  'Majlis Daerah / Perbandaran',
  'JKR Sabah',
  'Sabah Electricity (SESB)',
  'Jabatan Tanah & Ukur (JTU)',
  'Jabatan Perhutanan Sabah',
  'Estate/Plantation',
  'Private Landowner / Strata',
  'Multi-Agency / Other'
];

export const WAYLEAVE_STATUS_OPTIONS: WayleaveStageStatus[] = [
  'Wayleave Application',
  'Joint Site Visit',
  'JKR Meeting',
  'Work Permit Obtained',
  'Rejected / Resubmission Required',
  'Exempted / Not Required',
  'Site Inspection for Completed Work',
  'CPC',
  'Wayleave Closed'
];

export const WAYLEAVE_CORE_PROGRESSION_STAGES: WayleaveStageStatus[] = [
  'Wayleave Application',
  'Joint Site Visit',
  'JKR Meeting',
  'Work Permit Obtained',
  'Site Inspection for Completed Work',
  'CPC',
  'Wayleave Closed'
];

export interface WayleaveStatusMeta {
  status: WayleaveStageStatus;
  stepNumber: number;
  shortLabel: string;
  defaultPct: number;
  badgeClass: string;
  textClass: string;
  barClass: string;
  hexColor: string;
  isCleared: boolean;
  isAttention: boolean;
}

export const WAYLEAVE_STATUS_METAS: Record<WayleaveStageStatus, WayleaveStatusMeta> = {
  'Wayleave Application': {
    status: 'Wayleave Application',
    stepNumber: 1,
    shortLabel: 'Wayleave App',
    defaultPct: 25,
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-300',
    textClass: 'text-sky-700',
    barClass: 'bg-sky-500',
    hexColor: '#0284c7',
    isCleared: false,
    isAttention: false
  },
  'Joint Site Visit': {
    status: 'Joint Site Visit',
    stepNumber: 2,
    shortLabel: 'Joint Site Visit',
    defaultPct: 50,
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-300',
    textClass: 'text-blue-700',
    barClass: 'bg-blue-600',
    hexColor: '#2563eb',
    isCleared: false,
    isAttention: false
  },
  'JKR Meeting': {
    status: 'JKR Meeting',
    stepNumber: 3,
    shortLabel: 'JKR Meeting',
    defaultPct: 75,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    textClass: 'text-amber-700',
    barClass: 'bg-amber-500',
    hexColor: '#d97706',
    isCleared: false,
    isAttention: false
  },
  'Work Permit Obtained': {
    status: 'Work Permit Obtained',
    stepNumber: 4,
    shortLabel: 'Permit Obtained',
    defaultPct: 100,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    textClass: 'text-emerald-700',
    barClass: 'bg-emerald-600',
    hexColor: '#059669',
    isCleared: true,
    isAttention: false
  },
  'Rejected / Resubmission Required': {
    status: 'Rejected / Resubmission Required',
    stepNumber: 5,
    shortLabel: 'Resubmit Req.',
    defaultPct: 20,
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-300',
    textClass: 'text-rose-700',
    barClass: 'bg-rose-600',
    hexColor: '#dc2626',
    isCleared: false,
    isAttention: true
  },
  'Exempted / Not Required': {
    status: 'Exempted / Not Required',
    stepNumber: 6,
    shortLabel: 'Exempted',
    defaultPct: 100,
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-300',
    textClass: 'text-teal-700',
    barClass: 'bg-teal-600',
    hexColor: '#0d9488',
    isCleared: true,
    isAttention: false
  },
  'Site Inspection for Completed Work': {
    status: 'Site Inspection for Completed Work',
    stepNumber: 7,
    shortLabel: 'Site Inspection',
    defaultPct: 100,
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-300',
    textClass: 'text-cyan-700',
    barClass: 'bg-cyan-600',
    hexColor: '#0891b2',
    isCleared: true,
    isAttention: false
  },
  CPC: {
    status: 'CPC',
    stepNumber: 8,
    shortLabel: 'CPC',
    defaultPct: 100,
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-300',
    textClass: 'text-indigo-700',
    barClass: 'bg-indigo-600',
    hexColor: '#4f46e5',
    isCleared: true,
    isAttention: false
  },
  'Wayleave Closed': {
    status: 'Wayleave Closed',
    stepNumber: 9,
    shortLabel: 'Wayleave Closed',
    defaultPct: 100,
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-400',
    textClass: 'text-emerald-800',
    barClass: 'bg-emerald-700',
    hexColor: '#047857',
    isCleared: true,
    isAttention: false
  }
};

/**
 * Normalizes any legacy or stored wayleave status string into one of the canonical WayleaveStageStatus options.
 */
export function normalizeWayleaveStageStatus(status?: string): WayleaveStageStatus {
  if (!status) return 'Wayleave Application';
  if (status in WAYLEAVE_STATUS_METAS) {
    return status as WayleaveStageStatus;
  }
  switch (status) {
    case 'Not Started':
    case 'Submitted to Authority':
      return 'Wayleave Application';
    case 'Site Survey & Corridor Mapping':
      return 'Joint Site Visit';
    case 'Under Technical Review / Query':
    case 'Payment / Deposit Pending':
      return 'JKR Meeting';
    case 'Approved (Permit Issued)':
      return 'Work Permit Obtained';
    case '7. Site Inspection for Completed Work':
    case 'Site Inspection':
      return 'Site Inspection for Completed Work';
    case '8. CPC':
      return 'CPC';
    case '9. Wayleave Closed':
      return 'Wayleave Closed';
    default:
      return 'Wayleave Application';
  }
}

export function getWayleaveStatusMeta(status?: WayleaveStageStatus | string): WayleaveStatusMeta {
  const normalized = normalizeWayleaveStageStatus(status);
  return WAYLEAVE_STATUS_METAS[normalized];
}

export function getDefaultAuthorityForRegion(region?: string): WayleaveAuthority {
  if (!region) return 'JKR Sabah';
  const r = region.toLowerCase();
  if (r.includes('kota kinabalu')) return 'DBKK';
  return 'Majlis Daerah / Perbandaran';
}

export function formatWayleaveAuthorityLabel(authority?: string, plantationName?: string): string {
  const base = (authority || '').trim();
  const estate = (plantationName || '').trim();
  if (!base) return '';
  if (base === 'Estate/Plantation' && estate) {
    return `Estate/Plantation (${estate})`;
  }
  return base;
}

export function getWayleaveAuthorities(wayleave: Pick<WayleaveTracking, 'authority' | 'additionalAuthorities'>): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  if (wayleave.authority && wayleave.authority.trim()) {
    const primary = wayleave.authority.trim();
    seen.add(primary);
    list.push(primary);
  }
  (wayleave.additionalAuthorities || []).forEach((item) => {
    const name = item.authority?.trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      list.push(name);
    }
  });
  return list;
}

export function formatWayleaveAuthorities(
  wayleave: Pick<WayleaveTracking, 'authority' | 'plantationName' | 'additionalAuthorities'>
): string {
  const seen = new Set<string>();
  const list: string[] = [];
  const primary = formatWayleaveAuthorityLabel(wayleave.authority, wayleave.plantationName);
  if (primary) {
    seen.add(primary);
    list.push(primary);
  }
  (wayleave.additionalAuthorities || []).forEach((item) => {
    const label = formatWayleaveAuthorityLabel(item.authority, item.plantationName);
    if (label && !seen.has(label)) {
      seen.add(label);
      list.push(label);
    }
  });
  return list.join(', ');
}

/**
 * Resolves the effective WayleaveTracking object for any project.
 * If explicit wayleave data exists, normalizes its stage; otherwise derives clean defaults
 * from the project's lifecycle status and district.
 */
export function getEffectiveWayleave(project: TelecomProject): WayleaveTracking {
  if (project.wayleave) {
    const normalizedStatus = normalizeWayleaveStageStatus(project.wayleave.wayleaveStatus);
    const meta = getWayleaveStatusMeta(normalizedStatus);
    return {
      ...project.wayleave,
      wayleaveStatus: normalizedStatus,
      progressPercentage:
        typeof project.wayleave.progressPercentage === 'number'
          ? Math.min(100, Math.max(0, Math.round(project.wayleave.progressPercentage)))
          : meta.defaultPct,
      authority: project.wayleave.authority || getDefaultAuthorityForRegion(project.region),
      additionalAuthorities: project.wayleave.additionalAuthorities || [],
      logs: (project.wayleave.logs || []).map((log) => ({
        ...log,
        wayleaveStatus: normalizeWayleaveStageStatus(log.wayleaveStatus)
      }))
    };
  }

  const isPostWayleaveStage =
    project.projectStatus === '2_Pending Start Work' ||
    project.projectStatus === '3_Work In Progress' ||
    project.projectStatus === '4_Last Pole' ||
    project.projectStatus === '5_Completed Splicing' ||
    project.projectStatus === '6_Integrated' ||
    project.projectStatus === '7_Handover to Operation' ||
    project.projectStatus === '8_Project Closed' ||
    project.overallProgress > 0;

  const derivedStatus: WayleaveStageStatus = isPostWayleaveStage
    ? 'Work Permit Obtained'
    : 'Wayleave Application';

  const meta = getWayleaveStatusMeta(derivedStatus);

  return {
    wayleaveStatus: derivedStatus,
    progressPercentage: meta.defaultPct,
    authority: getDefaultAuthorityForRegion(project.region),
    additionalAuthorities: [],
    referenceNo: '',
    submissionDate: project.startDate || '',
    targetApprovalDate: '',
    actualApprovalDate: isPostWayleaveStage ? project.startDate || '' : '',
    assignedOfficer: project.leadTechnician || '',
    remarks: '',
    logs: []
  };
}

export function isWayleaveTargetOverdue(wayleave: WayleaveTracking): {
  isOverdue: boolean;
  daysDiff: number;
} {
  const meta = getWayleaveStatusMeta(wayleave.wayleaveStatus);
  if (meta.isCleared || !wayleave.targetApprovalDate) {
    return { isOverdue: false, daysDiff: 0 };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${wayleave.targetApprovalDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return { isOverdue: false, daysDiff: 0 };
  }
  const diffMs = target.getTime() - today.getTime();
  const daysDiff = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return {
    isOverdue: daysDiff < 0,
    daysDiff
  };
}

export function getSuggestedProjectStatusForWayleave(
  nextWayleaveStatus: WayleaveStageStatus,
  currentProjectStatus?: ProjectStatusChoice
): ProjectStatusChoice | undefined {
  const meta = getWayleaveStatusMeta(nextWayleaveStatus);
  if (meta.isCleared) {
    if (!currentProjectStatus || currentProjectStatus === '1_Wayleave Application') {
      return '2_Pending Start Work';
    }
    return currentProjectStatus;
  }
  if (!currentProjectStatus) {
    return '1_Wayleave Application';
  }
  return currentProjectStatus;
}
