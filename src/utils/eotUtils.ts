import { EotApplication, EotJustificationCategory, EotStatus, TelecomProject } from '../types';

export const EOT_JUSTIFICATION_CATEGORIES: EotJustificationCategory[] = [
  'Wayleave / Permit Delay',
  'Inclement Weather / Force Majeure',
  'Site Access / Landowner Issue',
  'Material / Equipment Delivery Delay',
  'Utility Relocation / Underground Obstruction',
  'Scope Change / Variation Order (VO)',
  'Other'
];

export function computeEotExtensionDays(currentRfsDate: string, requestedNewRfsDate: string): number {
  if (!currentRfsDate || currentRfsDate === '-' || !requestedNewRfsDate || requestedNewRfsDate === '-') {
    return 0;
  }
  const start = new Date(`${currentRfsDate}T00:00:00`);
  const end = new Date(`${requestedNewRfsDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export function getEotStatusBadgeClass(status: EotStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'Rejected':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    case 'Pending CTS Approval':
    default:
      return 'bg-amber-100 text-amber-900 border-amber-300';
  }
}

export function getProjectEotApplications(project: TelecomProject): EotApplication[] {
  if (!Array.isArray(project.eotApplications)) return [];
  return [...project.eotApplications].sort((a, b) =>
    (b.submittedAt || b.submittedDate).localeCompare(a.submittedAt || a.submittedDate)
  );
}

export function getLatestEotApplication(project: TelecomProject): EotApplication | null {
  const list = getProjectEotApplications(project);
  return list.length > 0 ? list[0] : null;
}

export function getLatestApprovedEot(project: TelecomProject): EotApplication | null {
  const list = getProjectEotApplications(project);
  return list.find((e) => e.status === 'Approved') || null;
}

export function getPendingEotCount(project: TelecomProject): number {
  return getProjectEotApplications(project).filter((e) => e.status === 'Pending CTS Approval').length;
}

export function generateNextEotRefNo(project: TelecomProject): string {
  const count = (project.eotApplications?.length || 0) + 1;
  const cleanCode = (project.code || 'PROJ').replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
  return `EOT-${cleanCode}-${String(count).padStart(2, '0')}`;
}

export interface ProjectEotImpact {
  totalEotCount: number;
  approvedEotCount: number;
  pendingEotCount: number;
  rejectedEotCount: number;
  approvedExtensionDays: number;
  eotScoreImpact: number; // 0 or negative deduction (capped at -20 pts)
  effectiveRfsDate: string;
}

/**
 * Computes the impact of contractor EOT applications on delivery performance scoring:
 * - Approved EOT: -4 pts per approved EOT + -1 pt per 15 approved extension days (schedule slippage vs baseline)
 * - Rejected EOT: -6 pts per rejected EOT (unexcused delay claim)
 * - Pending CTS Approval EOT: -2 pts per pending EOT (active schedule extension risk)
 * Total deduction is capped at -20 pts so scoring stays balanced on the 0–100 scale.
 */
export function computeProjectEotImpact(project: TelecomProject): ProjectEotImpact {
  const list = getProjectEotApplications(project);
  let approvedEotCount = 0;
  let pendingEotCount = 0;
  let rejectedEotCount = 0;
  let approvedExtensionDays = 0;

  list.forEach((eot) => {
    if (eot.status === 'Approved') {
      approvedEotCount += 1;
      const targetNew = eot.approvedNewRfsDate || eot.requestedNewRfsDate;
      const computedDays = computeEotExtensionDays(eot.currentRfsDate, targetNew);
      const days = computedDays > 0 ? computedDays : Math.max(0, eot.extensionDays || 0);
      approvedExtensionDays += days;
    } else if (eot.status === 'Rejected') {
      rejectedEotCount += 1;
    } else {
      pendingEotCount += 1;
    }
  });

  const rawDeduction =
    approvedEotCount * 4 +
    Math.floor(approvedExtensionDays / 15) +
    rejectedEotCount * 6 +
    pendingEotCount * 2;

  const eotScoreImpact = rawDeduction > 0 ? -Math.min(20, rawDeduction) : 0;
  const latestApproved = getLatestApprovedEot(project);
  const effectiveRfsDate =
    project.approvedEotRfsDate ||
    latestApproved?.approvedNewRfsDate ||
    project.ctsRfsDate ||
    '';

  return {
    totalEotCount: list.length,
    approvedEotCount,
    pendingEotCount,
    rejectedEotCount,
    approvedExtensionDays,
    eotScoreImpact,
    effectiveRfsDate
  };
}

