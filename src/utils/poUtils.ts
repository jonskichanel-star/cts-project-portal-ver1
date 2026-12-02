import { PoProgressChoice, PoStatusChoice, TelecomProject, VoPoItem } from '../types';

export const PO_STATUS_OPTIONS: PoStatusChoice[] = [
  'Open PO',
  'PO Closed',
  'PO Cancelled'
];

export const PO_PROGRESS_OPTIONS: PoProgressChoice[] = [
  '1. Work completed and pending claim/completion report',
  '2. Work completed and pending verification of claim/completion report',
  '3. Work completed and claim submitted to finance',
  '4. Work completed and claim submitted to Planner for BOQ VO verification and PR Submission',
  '5. Claim/completion report rejected and return to contractor',
  '6. Work partially completed and pending claim/completion report',
  '7. Work partially completed and pending verification of claim/completion report',
  '8. Work partially completed and claim submitted to finance',
  '9. Work partially completed and claim submitted to finance',
  '10. Work completed, received claim, pending GRN/invoice'
];

export function getPoProgressBadgeClass(progress?: string): string {
  if (!progress) return 'bg-slate-50 text-slate-600 border-slate-200';
  if (progress.startsWith('10.')) {
    return 'bg-emerald-50 text-emerald-800 border-emerald-300';
  }
  if (progress.startsWith('5.')) {
    return 'bg-rose-50 text-rose-800 border-rose-300';
  }
  if (progress.startsWith('3.') || progress.startsWith('4.') || progress.startsWith('8.') || progress.startsWith('9.')) {
    return 'bg-indigo-50 text-indigo-800 border-indigo-300';
  }
  if (progress.startsWith('2.') || progress.startsWith('7.')) {
    return 'bg-amber-50 text-amber-800 border-amber-300';
  }
  return 'bg-sky-50 text-sky-800 border-sky-300';
}

/**
 * Resolves the effective PO Status for a project.
 * Respects explicit Finance Dept setting; otherwise infers Open PO vs PO Closed from completion.
 */
export function getEffectivePoStatus(project: {
  poStatus?: PoStatusChoice;
  overallProgress?: number;
  projectStatus?: string;
}): PoStatusChoice {
  if (
    project.poStatus === 'Open PO' ||
    project.poStatus === 'PO Closed' ||
    project.poStatus === 'PO Cancelled'
  ) {
    return project.poStatus;
  }
  if ((project.overallProgress ?? 0) >= 100 || project.projectStatus === '8_Project Closed') {
    return 'PO Closed';
  }
  return 'Open PO';
}

export function getPoStatusBadgeClass(status: PoStatusChoice): string {
  if (status === 'PO Closed') {
    return 'bg-emerald-50 text-emerald-800 border-emerald-300';
  }
  if (status === 'PO Cancelled') {
    return 'bg-rose-50 text-rose-800 border-rose-300';
  }
  return 'bg-blue-50 text-blue-800 border-blue-300';
}

/**
 * Parses a currency string (e.g. "RM 195,000", "25000.50") into a finite numeric value.
 */
export function parsePoAmount(value?: string | number | null): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (!value) return 0;
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  if (!cleaned) return 0;
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Formats a numeric value as Malaysian Ringgit (e.g. "RM 195,000" or "RM 195,250.50").
 */
export function formatRmCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasCents = Math.round((safe % 1) * 100) !== 0;
  return `RM ${safe.toLocaleString('en-MY', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0
  })}`;
}

export interface ProjectPoSummary {
  poStatus: PoStatusChoice;
  isCancelled: boolean;
  baseAmount: number;
  effectiveBaseAmount: number;
  voTotalAmount: number;
  totalAmount: number;
  voCount: number;
  activeVoCount: number;
  formattedBase: string;
  formattedVoTotal: string;
  formattedTotal: string;
  voPos: VoPoItem[];
}

/**
 * Computes Base PO, +VO PO total, and Total PO Issuance (Base PO + all active +VO POs) for a project.
 * Cancelled base POs yield RM 0 effective issuance; individually cancelled VO POs are excluded from VO total.
 */
export function computeProjectPoSummary(project: {
  poValue?: string;
  budget?: string;
  voPos?: VoPoItem[];
  poStatus?: PoStatusChoice;
  overallProgress?: number;
  projectStatus?: string;
}): ProjectPoSummary {
  const poStatus = getEffectivePoStatus(project);
  const isCancelled = poStatus === 'PO Cancelled';

  const baseRaw = project.poValue || project.budget || '';
  const baseAmount = parsePoAmount(baseRaw);
  const effectiveBaseAmount = isCancelled ? 0 : baseAmount;

  const voPos = Array.isArray(project.voPos)
    ? project.voPos.filter((v) => v && (v.voPoNumber?.trim() || parsePoAmount(v.voPoValue) > 0))
    : [];

  const activeVos = isCancelled
    ? []
    : voPos.filter((item) => item.voStatus !== 'PO Cancelled');

  const voTotalAmount = activeVos.reduce((sum, item) => sum + parsePoAmount(item.voPoValue), 0);
  const totalAmount = effectiveBaseAmount + voTotalAmount;

  return {
    poStatus,
    isCancelled,
    baseAmount,
    effectiveBaseAmount,
    voTotalAmount,
    totalAmount,
    voCount: voPos.length,
    activeVoCount: activeVos.length,
    formattedBase: baseAmount > 0 ? formatRmCurrency(baseAmount) : baseRaw || 'RM 0',
    formattedVoTotal: formatRmCurrency(voTotalAmount),
    formattedTotal: isCancelled
      ? 'RM 0 (Cancelled)'
      : totalAmount > 0
      ? formatRmCurrency(totalAmount)
      : baseRaw || 'RM 0',
    voPos
  };
}

export interface FleetPoIssuanceSummary {
  totalBaseAmount: number;
  totalVoAmount: number;
  totalIssuanceAmount: number;
  totalVoCount: number;
  projectsWithVoCount: number;
  openPoCount: number;
  closedPoCount: number;
  cancelledPoCount: number;
  formattedBase: string;
  formattedVoTotal: string;
  formattedTotalIssuance: string;
}

/**
 * Aggregates Total Value for PO Issuance (including +VO POs, excluding cancelled POs/VOs) across projects.
 */
export function computeFleetPoIssuanceSummary(projects: TelecomProject[]): FleetPoIssuanceSummary {
  let totalBaseAmount = 0;
  let totalVoAmount = 0;
  let totalVoCount = 0;
  let projectsWithVoCount = 0;
  let openPoCount = 0;
  let closedPoCount = 0;
  let cancelledPoCount = 0;

  projects.forEach((p) => {
    const summary = computeProjectPoSummary(p);
    if (summary.poStatus === 'Open PO') openPoCount += 1;
    else if (summary.poStatus === 'PO Closed') closedPoCount += 1;
    else if (summary.poStatus === 'PO Cancelled') cancelledPoCount += 1;

    totalBaseAmount += summary.effectiveBaseAmount;
    totalVoAmount += summary.voTotalAmount;
    if (summary.activeVoCount > 0) {
      totalVoCount += summary.activeVoCount;
      projectsWithVoCount += 1;
    }
  });

  const totalIssuanceAmount = totalBaseAmount + totalVoAmount;

  return {
    totalBaseAmount,
    totalVoAmount,
    totalIssuanceAmount,
    totalVoCount,
    projectsWithVoCount,
    openPoCount,
    closedPoCount,
    cancelledPoCount,
    formattedBase: formatRmCurrency(totalBaseAmount),
    formattedVoTotal: formatRmCurrency(totalVoAmount),
    formattedTotalIssuance: formatRmCurrency(totalIssuanceAmount)
  };
}

export const MAX_PO_PDF_BYTES = 4 * 1024 * 1024; // 4 MB limit for browser storage safety

export function formatPoDocSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isPdfFile(file: File): boolean {
  const nameLower = file.name.toLowerCase();
  return file.type === 'application/pdf' || nameLower.endsWith('.pdf');
}

export function readPdfFileAsDataUrl(
  file: File
): Promise<{ poDocumentName: string; poDocumentSizeBytes: number; poDocumentDataUrl: string }> {
  return new Promise((resolve, reject) => {
    if (!isPdfFile(file)) {
      reject(new Error('Only PDF documents (.pdf) are allowed for PO registration.'));
      return;
    }
    if (file.size > MAX_PO_PDF_BYTES) {
      reject(new Error('PDF file exceeds the 4 MB limit. Please upload a smaller or compressed PDF.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Failed to read the selected PDF file.'));
        return;
      }
      resolve({
        poDocumentName: file.name,
        poDocumentSizeBytes: file.size,
        poDocumentDataUrl: result
      });
    };
    reader.onerror = () => reject(new Error('Unable to read the selected PDF document.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Converts a PDF base64 Data URL into a Blob Object URL for reliable in-app iframe preview.
 */
export function createPdfBlobUrl(dataUrl: string): string | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const base64 = parts[1];
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'application/pdf' });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

