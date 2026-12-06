import {
  GreenbookStatus,
  GreenbookSubmission,
  GreenbookTargetType,
  TelecomProject
} from '../types';
import { getEffectivePoStatus } from './poUtils';

export interface GreenbookSubmitPayload {
  targetType: GreenbookTargetType;
  poNumber: string;
  voId?: string;
  submittedTo: string;
  submittedDate: string;
  submittedBy: string;
  remarks?: string;
  documentName?: string;
  documentSizeBytes?: number;
  documentType?: string;
  documentDataUrl?: string;
}

export interface ProjectPoTargetOption {
  key: string;
  targetType: GreenbookTargetType;
  poNumber: string;
  voId?: string;
  status: string;
  description?: string;
  isOpen: boolean;
}

export const GREENBOOK_FLOW_STEPS: Array<{ key: string; label: string; shortLabel: string }> = [
  { key: 'submitted', label: 'Contractor Submitted', shortLabel: 'Submitted' },
  { key: 'cts-verify', label: 'CTS Verification', shortLabel: 'CTS Verify' },
  { key: 'finance-forward', label: 'Approved & Sent to Finance', shortLabel: 'To Finance' },
  { key: 'finance-paid', label: 'Finance Received / Paid', shortLabel: 'Received' }
];

export function getGreenbookFlowStepIndex(status: GreenbookStatus): number {
  switch (status) {
    case 'Submitted to CTS':
      return 0;
    case 'Under CTS Verification':
      return 1;
    case 'Approved & Forwarded to Finance':
      return 2;
    case 'Finance Received / Paid':
      return 3;
    case 'Returned to Contractor':
      return -1;
    default:
      return 0;
  }
}

export function getGreenbookStatusBadgeClass(status: GreenbookStatus): string {
  switch (status) {
    case 'Submitted to CTS':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300';
    case 'Under CTS Verification':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'Approved & Forwarded to Finance':
      return 'bg-blue-100 text-blue-900 border-blue-300';
    case 'Finance Received / Paid':
      return 'bg-teal-100 text-teal-900 border-teal-300';
    case 'Returned to Contractor':
      return 'bg-rose-100 text-rose-900 border-rose-300';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300';
  }
}

/**
 * Generates next sequential Greenbook reference number for a project (e.g., GB-2026-001)
 */
export function generateNextGreenbookRefNo(allProjects: TelecomProject[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  allProjects.forEach((p) => {
    (p.greenbookSubmissions || []).forEach((gb) => {
      const m = gb.greenbookRefNo?.match(/GB-\d{4}-(\d+)/i);
      if (m) {
        const num = parseInt(m[1], 10);
        if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
      }
    });
  });
  return `GB-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

function isValidConnectedPoNumber(value?: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return !['-', '--', 'n/a', 'na', 'none', 'pending', 'tbd', 'nil'].includes(lower);
}

/**
 * Lists only real Base PO & VO PO entries connected to a specific project (excludes PO values for contractor-safe rendering).
 */
export function getProjectGreenbookPoTargets(project: TelecomProject): ProjectPoTargetOption[] {
  const options: ProjectPoTargetOption[] = [];
  const seenKeys = new Set<string>();

  if (isValidConnectedPoNumber(project.poNumber)) {
    const basePoNum = project.poNumber!.trim();
    const baseStatus = getEffectivePoStatus(project);
    const key = `BASE_PO::${basePoNum.toLowerCase()}`;
    seenKeys.add(key);
    options.push({
      key,
      targetType: 'BASE_PO',
      poNumber: basePoNum,
      status: baseStatus,
      isOpen: baseStatus === 'Open PO'
    });
  }

  (project.voPos || []).forEach((vo, idx) => {
    if (!isValidConnectedPoNumber(vo.voPoNumber)) return;
    const voNum = vo.voPoNumber.trim();
    const voStatus = vo.voStatus || 'Open PO';
    const key = `VO_PO::${vo.id || voNum.toLowerCase() || idx}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    options.push({
      key,
      targetType: 'VO_PO',
      poNumber: voNum,
      voId: vo.id,
      status: voStatus,
      description: vo.description,
      isOpen: voStatus === 'Open PO'
    });
  });

  return options;
}

/**
 * Flattens all Greenbook / Final Claim submissions across projects sorted newest first.
 */
export function collectGreenbookSubmissions(
  projects: TelecomProject[]
): Array<{ project: TelecomProject; submission: GreenbookSubmission }> {
  const items: Array<{ project: TelecomProject; submission: GreenbookSubmission }> = [];
  projects.forEach((project) => {
    (project.greenbookSubmissions || []).forEach((submission) => {
      items.push({ project, submission });
    });
  });
  items.sort((a, b) =>
    (b.submission.submittedAt || b.submission.submittedDate || '').localeCompare(
      a.submission.submittedAt || a.submission.submittedDate || ''
    )
  );
  return items;
}
