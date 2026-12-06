import PptxGenJS from 'pptxgenjs';
import { CTS_LOGO_3D_SRC } from '../components/CtsLogo3D';
import { ProjectStatusChoice, TelecomProject, WorkStageAlert } from '../types';
import { MILESTONE_STAGES, evaluateProjectAlerts, evaluateRfsAlertForProject } from './alertEngine';
import { computeWorkMilestoneTotals, STAGE_SHORT_LABELS, STAGE_HEX_COLORS } from './stageAccumulation';
import { getEffectiveWayleave, WAYLEAVE_STATUS_OPTIONS } from './wayleaveUtils';

export const COVER_SUMMARY_PROJECT_STATUSES: ProjectStatusChoice[] = [
  '1_Wayleave Application',
  '2_Pending Start Work',
  '3_Work In Progress',
  '4_Last Pole',
  '5_Completed Splicing',
  '6_Integrated'
];

export const COVER_SUMMARY_STATUS_SHORT_LABELS: Record<string, string> = {
  '1_Wayleave Application': '01 Wayleave',
  '2_Pending Start Work': '02 Pending Start',
  '3_Work In Progress': '03 In Progress',
  '4_Last Pole': '04 Last Pole',
  '5_Completed Splicing': '05 Splicing',
  '6_Integrated': '06 Integrated'
};

export interface CoverSummaryStageMeta {
  code: string;
  label: string;
  pptxHeader: string;
  headerBgHex: string;
  activeFillHex: string;
  activeTextHex: string;
  topAccentClass: string;
  activeCellClass: string;
}

export const COVER_SUMMARY_STAGE_META: Record<string, CoverSummaryStageMeta> = {
  '1_Wayleave Application': {
    code: '01',
    label: 'Wayleave',
    pptxHeader: '01\nWayleave',
    headerBgHex: '1E293B',
    activeFillHex: 'F1F5F9',
    activeTextHex: '334155',
    topAccentClass: 'border-t-slate-400',
    activeCellClass: 'bg-slate-100/80 text-slate-900'
  },
  '2_Pending Start Work': {
    code: '02',
    label: 'Pending Start',
    pptxHeader: '02\nPending Start',
    headerBgHex: '1E293B',
    activeFillHex: 'FFFBEB',
    activeTextHex: '92400E',
    topAccentClass: 'border-t-amber-400',
    activeCellClass: 'bg-amber-50/85 text-amber-900'
  },
  '3_Work In Progress': {
    code: '03',
    label: 'In Progress',
    pptxHeader: '03\nIn Progress',
    headerBgHex: '1E293B',
    activeFillHex: 'F0F9FF',
    activeTextHex: '075985',
    topAccentClass: 'border-t-sky-400',
    activeCellClass: 'bg-sky-50/85 text-sky-900'
  },
  '4_Last Pole': {
    code: '04',
    label: 'Last Pole',
    pptxHeader: '04\nLast Pole',
    headerBgHex: '1E293B',
    activeFillHex: 'EFF6FF',
    activeTextHex: '1E40AF',
    topAccentClass: 'border-t-blue-500',
    activeCellClass: 'bg-blue-50/85 text-blue-900'
  },
  '5_Completed Splicing': {
    code: '05',
    label: 'Splicing',
    pptxHeader: '05\nSplicing',
    headerBgHex: '1E293B',
    activeFillHex: 'EEF2FF',
    activeTextHex: '3730A3',
    topAccentClass: 'border-t-indigo-500',
    activeCellClass: 'bg-indigo-50/85 text-indigo-900'
  },
  '6_Integrated': {
    code: '06',
    label: 'Integrated',
    pptxHeader: '06\nIntegrated',
    headerBgHex: '064E3B',
    activeFillHex: 'ECFDF5',
    activeTextHex: '065F46',
    topAccentClass: 'border-t-emerald-400',
    activeCellClass: 'bg-emerald-50/90 text-emerald-800'
  }
};

export interface PresentationRfsStatusSummaryRow {
  monthKey: string;
  monthLabel: string;
  statusCounts: Record<string, number>;
  rowTotal: number;
  integratedCount: number;
  integratedPct: number;
  shareOfPipelinePct: number;
}

export interface PresentationDistrictRow {
  district: string;
  siteCount: number;
  completedCount: number;
  avgMilestonePct: number;
  sharePct: number;
}

export interface PresentationContractorRow {
  contractor: string;
  siteCount: number;
  avgMilestonePct: number;
  completedCount: number;
  delayedOrCriticalCount: number;
}

export interface PresentationMonthlyRfsRow {
  monthKey: string;
  monthLabel: string;
  actualCompletionCount: number;
  ctsTargetRfsCount: number;
}

export interface PresentationSiteRow {
  project: TelecomProject;
  code: string;
  name: string;
  projectType: string;
  district: string;
  contractor: string;
  projectStatus: string;
  wayleaveStatus: string;
  wayleavePct: number;
  poDate: string;
  sofDate: string;
  ctsRfsDate: string;
  actualCompletionDate: string;
  milestonePct: number;
  deliveryHealth: TelecomProject['status'];
  rfsAlertLabel: string;
}

export interface PresentationRfsMonthGroup {
  monthKey: string;
  monthLabel: string;
  siteCount: number;
  completedCount: number;
  avgMilestonePct: number;
  sites: PresentationSiteRow[];
}

export interface PresentationFilterOptions {
  projectType?: string;
  contractor?: string;
  district?: string;
}

export interface PresentationReportData {
  projectTypeFilter: string;
  contractorFilter: string;
  districtFilter: string;
  scopeSummaryLabel: string;
  generatedDate: string;
  totalSites: number;
  avgMilestonePct: number;
  completedSites: number;
  onTrackSites: number;
  delayedSites: number;
  criticalSites: number;
  avgWayleavePct: number;
  wayleaveApprovedCount: number;
  criticalAlertsCount: number;
  majorAlertsCount: number;
  stageAverages: Array<{
    stage: string;
    shortLabel: string;
    avgPct: number;
    completedSites: number;
    hexColor: string;
  }>;
  contractorBreakdown: PresentationContractorRow[];
  districtBreakdown: PresentationDistrictRow[];
  rfsStatusSummaryRows: PresentationRfsStatusSummaryRow[];
  rfsStatusSummaryTotals: Record<string, number>;
  rfsStatusSummaryGrandTotal: number;
  wayleaveBreakdown: Array<{
    stage: string;
    count: number;
    pct: number;
  }>;
  monthlyRfsData: PresentationMonthlyRfsRow[];
  rfsMonthSiteGroups: PresentationRfsMonthGroup[];
  urgentAlerts: WorkStageAlert[];
  siteRows: PresentationSiteRow[];
  siteChunks: PresentationSiteRow[][];
}

function formatMonthLabel(monthKey: string): string {
  if (!monthKey || !monthKey.includes('-')) return monthKey;
  const [yr, mo] = monthKey.split('-');
  const idx = parseInt(mo, 10) - 1;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (idx >= 0 && idx < 12) {
    return `${names[idx]} ${yr}`;
  }
  return monthKey;
}

export function buildPresentationReportData(
  allProjects: TelecomProject[],
  filterOrType: string | PresentationFilterOptions = 'ALL',
  allContractors: string[] = []
): PresentationReportData {
  const normalizedFilters: Required<PresentationFilterOptions> =
    typeof filterOrType === 'string'
      ? {
          projectType: filterOrType || 'ALL',
          contractor: 'ALL',
          district: 'ALL'
        }
      : {
          projectType: filterOrType.projectType || 'ALL',
          contractor: filterOrType.contractor || 'ALL',
          district: filterOrType.district || 'ALL'
        };

  const scopedProjects = allProjects.filter((p) => {
    if (
      normalizedFilters.projectType !== 'ALL' &&
      (p.projectType || '') !== normalizedFilters.projectType
    ) {
      return false;
    }
    if (
      normalizedFilters.contractor !== 'ALL' &&
      (p.contractor || '') !== normalizedFilters.contractor
    ) {
      return false;
    }
    if (
      normalizedFilters.district !== 'ALL' &&
      (p.region || '') !== normalizedFilters.district
    ) {
      return false;
    }
    return true;
  });

  const scopeParts: string[] = [];
  if (normalizedFilters.projectType !== 'ALL') {
    scopeParts.push(`Type: ${normalizedFilters.projectType}`);
  }
  if (normalizedFilters.contractor !== 'ALL') {
    scopeParts.push(`Contractor: ${normalizedFilters.contractor}`);
  }
  if (normalizedFilters.district !== 'ALL') {
    scopeParts.push(`District: ${normalizedFilters.district}`);
  }
  const scopeSummaryLabel =
    scopeParts.length > 0 ? scopeParts.join(' • ') : 'All Types • All Contractors • All Districts';

  const totalSites = scopedProjects.length;
  const alerts = evaluateProjectAlerts(scopedProjects);
  const criticalAlertsCount = alerts.filter((a) => a.severity === 'critical').length;
  const majorAlertsCount = alerts.filter((a) => a.severity === 'warning').length;

  let milestonePctSum = 0;
  let wayleavePctSum = 0;
  let wayleaveApprovedCount = 0;
  let completedSites = 0;
  let onTrackSites = 0;
  let delayedSites = 0;
  let criticalSites = 0;

  const siteRows: PresentationSiteRow[] = scopedProjects.map((proj) => {
    const totals = computeWorkMilestoneTotals(proj);
    const wl = getEffectiveWayleave(proj);
    const rfsAlert = evaluateRfsAlertForProject(proj);

    milestonePctSum += totals.totalCompletionPercentage;
    wayleavePctSum += wl.progressPercentage;

    if (
      wl.wayleaveStatus === 'Work Permit Obtained' ||
      wl.wayleaveStatus === 'Exempted / Not Required'
    ) {
      wayleaveApprovedCount += 1;
    }

    if (proj.status === 'Completed' || totals.totalCompletionPercentage >= 100) {
      completedSites += 1;
    } else if (proj.status === 'Critical Overdue') {
      criticalSites += 1;
    } else if (proj.status === 'Delayed') {
      delayedSites += 1;
    } else {
      onTrackSites += 1;
    }

    return {
      project: proj,
      code: proj.code,
      name: proj.name,
      projectType: proj.projectType || 'General',
      district: proj.region,
      contractor: proj.contractor,
      projectStatus: proj.projectStatus || '-',
      wayleaveStatus: wl.wayleaveStatus,
      wayleavePct: wl.progressPercentage,
      poDate: proj.poDate || proj.startDate || '-',
      sofDate: proj.sofDate || '-',
      ctsRfsDate: proj.ctsRfsDate || '-',
      actualCompletionDate: proj.actualCompletionDate || '-',
      milestonePct: totals.totalCompletionPercentage,
      deliveryHealth: proj.status,
      rfsAlertLabel: rfsAlert
        ? `${rfsAlert.label} (${
            rfsAlert.daysRemaining < 0
              ? `${Math.abs(rfsAlert.daysRemaining)}d overdue`
              : `${rfsAlert.daysRemaining}d left`
          })`
        : 'Normal'
    };
  });

  const avgMilestonePct = totalSites > 0 ? Math.round(milestonePctSum / totalSites) : 0;
  const avgWayleavePct = totalSites > 0 ? Math.round(wayleavePctSum / totalSites) : 0;

  const stageAverages = MILESTONE_STAGES.map((stage) => {
    const sum = scopedProjects.reduce((acc, p) => acc + (p.milestones[stage]?.percentage ?? 0), 0);
    const done = scopedProjects.filter((p) => (p.milestones[stage]?.percentage ?? 0) >= 100).length;
    return {
      stage,
      shortLabel: STAGE_SHORT_LABELS[stage],
      avgPct: totalSites > 0 ? Math.round(sum / totalSites) : 0,
      completedSites: done,
      hexColor: STAGE_HEX_COLORS[stage]
    };
  });

  const contractorList = Array.from(
    new Set([
      ...allContractors,
      ...scopedProjects.map((p) => p.contractor).filter(Boolean)
    ])
  );

  const contractorBreakdown: PresentationContractorRow[] = contractorList
    .map((contractor) => {
      const cProjects = scopedProjects.filter((p) => p.contractor === contractor);
      if (cProjects.length === 0) return null;
      const pctSum = cProjects.reduce(
        (acc, p) => acc + computeWorkMilestoneTotals(p).totalCompletionPercentage,
        0
      );
      const completedCount = cProjects.filter(
        (p) => p.status === 'Completed' || computeWorkMilestoneTotals(p).totalCompletionPercentage >= 100
      ).length;
      const delayedOrCriticalCount = cProjects.filter(
        (p) => p.status === 'Delayed' || p.status === 'Critical Overdue'
      ).length;
      return {
        contractor,
        siteCount: cProjects.length,
        avgMilestonePct: Math.round(pctSum / cProjects.length),
        completedCount,
        delayedOrCriticalCount
      };
    })
    .filter((row): row is PresentationContractorRow => Boolean(row))
    .sort((a, b) => b.siteCount - a.siteCount || b.avgMilestonePct - a.avgMilestonePct);

  const wayleaveBreakdown = WAYLEAVE_STATUS_OPTIONS.map((stage) => {
    const count = scopedProjects.filter((p) => getEffectiveWayleave(p).wayleaveStatus === stage).length;
    return {
      stage,
      count,
      pct: totalSites > 0 ? Math.round((count / totalSites) * 100) : 0
    };
  });

  const monthSet = new Set<string>();
  scopedProjects.forEach((p) => {
    const comp = p.actualCompletionDate || p.targetEndDate || '';
    if (comp !== '-' && /^\d{4}-\d{2}/.test(comp)) monthSet.add(comp.slice(0, 7));
    if (p.ctsRfsDate && /^\d{4}-\d{2}/.test(p.ctsRfsDate)) monthSet.add(p.ctsRfsDate.slice(0, 7));
  });
  let months = Array.from(monthSet).sort();
  if (months.length === 0) {
    months = ['2026-09', '2026-10', '2026-11', '2026-12'];
  }
  const monthlyRfsData: PresentationMonthlyRfsRow[] = months.map((monthKey) => ({
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    actualCompletionCount: scopedProjects.filter((p) => {
      const comp = p.actualCompletionDate || p.targetEndDate || '';
      return comp !== '-' && comp.slice(0, 7) === monthKey;
    }).length,
    ctsTargetRfsCount: scopedProjects.filter((p) => (p.ctsRfsDate || '').slice(0, 7) === monthKey).length
  }));

  const rfsGroupMap = new Map<string, PresentationSiteRow[]>();
  siteRows.forEach((row) => {
    const key =
      row.ctsRfsDate && /^\d{4}-\d{2}/.test(row.ctsRfsDate)
        ? row.ctsRfsDate.slice(0, 7)
        : 'UNSCHEDULED';
    const existing = rfsGroupMap.get(key) || [];
    existing.push(row);
    rfsGroupMap.set(key, existing);
  });

  const sortedRfsKeys = Array.from(rfsGroupMap.keys()).sort((a, b) => {
    if (a === 'UNSCHEDULED') return 1;
    if (b === 'UNSCHEDULED') return -1;
    return a.localeCompare(b);
  });

  const rfsMonthSiteGroups: PresentationRfsMonthGroup[] = sortedRfsKeys.map((monthKey) => {
    const groupSites = (rfsGroupMap.get(monthKey) || []).slice().sort((a, b) =>
      a.ctsRfsDate.localeCompare(b.ctsRfsDate)
    );
    const completedCount = groupSites.filter(
      (s) => s.deliveryHealth === 'Completed' || s.milestonePct >= 100
    ).length;
    const avgPct =
      groupSites.length > 0
        ? Math.round(groupSites.reduce((acc, s) => acc + s.milestonePct, 0) / groupSites.length)
        : 0;
    return {
      monthKey,
      monthLabel: monthKey === 'UNSCHEDULED' ? 'Unscheduled RFS' : formatMonthLabel(monthKey),
      siteCount: groupSites.length,
      completedCount,
      avgMilestonePct: avgPct,
      sites: groupSites
    };
  });

  const districtMap = new Map<string, TelecomProject[]>();
  scopedProjects.forEach((p) => {
    const dist = (p.region || 'Unspecified District').trim() || 'Unspecified District';
    const list = districtMap.get(dist) || [];
    list.push(p);
    districtMap.set(dist, list);
  });

  const districtBreakdown: PresentationDistrictRow[] = Array.from(districtMap.entries())
    .map(([district, dProjects]) => {
      const pctSum = dProjects.reduce(
        (acc, p) => acc + computeWorkMilestoneTotals(p).totalCompletionPercentage,
        0
      );
      const completedCount = dProjects.filter(
        (p) =>
          p.status === 'Completed' ||
          computeWorkMilestoneTotals(p).totalCompletionPercentage >= 100
      ).length;
      return {
        district,
        siteCount: dProjects.length,
        completedCount,
        avgMilestonePct: dProjects.length > 0 ? Math.round(pctSum / dProjects.length) : 0,
        sharePct: totalSites > 0 ? Math.round((dProjects.length / totalSites) * 100) : 0
      };
    })
    .sort((a, b) => b.siteCount - a.siteCount || a.district.localeCompare(b.district));

  // Project Summary Table: RFS Month vs Project Status (1_Wayleave Application until 6_Integrated only)
  const allowedSummaryStatusSet = new Set<string>(COVER_SUMMARY_PROJECT_STATUSES);
  const rfsStatusMap = new Map<string, Record<string, number>>();

  scopedProjects.forEach((p) => {
    const st = p.projectStatus || '';
    if (!allowedSummaryStatusSet.has(st)) return;
    const key =
      p.ctsRfsDate && /^\d{4}-\d{2}/.test(p.ctsRfsDate)
        ? p.ctsRfsDate.slice(0, 7)
        : 'UNSCHEDULED';
    const counts =
      rfsStatusMap.get(key) ||
      COVER_SUMMARY_PROJECT_STATUSES.reduce<Record<string, number>>((acc, s) => {
        acc[s] = 0;
        return acc;
      }, {});
    counts[st] = (counts[st] || 0) + 1;
    rfsStatusMap.set(key, counts);
  });

  const sortedSummaryMonthKeys = Array.from(rfsStatusMap.keys()).sort((a, b) => {
    if (a === 'UNSCHEDULED') return 1;
    if (b === 'UNSCHEDULED') return -1;
    return a.localeCompare(b);
  });

  const rfsStatusSummaryTotals = COVER_SUMMARY_PROJECT_STATUSES.reduce<Record<string, number>>(
    (acc, s) => {
      acc[s] = 0;
      return acc;
    },
    {}
  );

  const rawSummaryRows = sortedSummaryMonthKeys.map((monthKey) => {
    const statusCounts = rfsStatusMap.get(monthKey)!;
    let rowTotal = 0;
    COVER_SUMMARY_PROJECT_STATUSES.forEach((st) => {
      const val = statusCounts[st] || 0;
      rowTotal += val;
      rfsStatusSummaryTotals[st] += val;
    });
    const integratedCount = statusCounts['6_Integrated'] || 0;
    const integratedPct = rowTotal > 0 ? Math.round((integratedCount / rowTotal) * 100) : 0;
    return {
      monthKey,
      monthLabel: monthKey === 'UNSCHEDULED' ? 'Unscheduled RFS' : formatMonthLabel(monthKey),
      statusCounts,
      rowTotal,
      integratedCount,
      integratedPct
    };
  });

  const rfsStatusSummaryGrandTotal = rawSummaryRows.reduce(
    (acc, row) => acc + row.rowTotal,
    0
  );

  const rfsStatusSummaryRows: PresentationRfsStatusSummaryRow[] = rawSummaryRows.map((row) => ({
    ...row,
    shareOfPipelinePct:
      rfsStatusSummaryGrandTotal > 0
        ? Math.round((row.rowTotal / rfsStatusSummaryGrandTotal) * 100)
        : 0
  }));

  const rowsPerSlide = 7;
  const siteChunks: PresentationSiteRow[][] = [];
  for (let i = 0; i < siteRows.length; i += rowsPerSlide) {
    siteChunks.push(siteRows.slice(i, i + rowsPerSlide));
  }
  if (siteChunks.length === 0) {
    siteChunks.push([]);
  }

  return {
    projectTypeFilter: normalizedFilters.projectType,
    contractorFilter: normalizedFilters.contractor,
    districtFilter: normalizedFilters.district,
    scopeSummaryLabel,
    generatedDate: new Date().toISOString().split('T')[0],
    totalSites,
    avgMilestonePct,
    completedSites,
    onTrackSites,
    delayedSites,
    criticalSites,
    avgWayleavePct,
    wayleaveApprovedCount,
    criticalAlertsCount,
    majorAlertsCount,
    stageAverages,
    contractorBreakdown,
    districtBreakdown,
    rfsStatusSummaryRows,
    rfsStatusSummaryTotals,
    rfsStatusSummaryGrandTotal,
    wayleaveBreakdown,
    monthlyRfsData,
    rfsMonthSiteGroups,
    urgentAlerts: alerts.slice(0, 8),
    siteRows,
    siteChunks
  };
}

async function fetchCtsLogoBase64(): Promise<string | null> {
  try {
    const res = await fetch(CTS_LOGO_3D_SRC);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(typeof reader.result === 'string' ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function addSlideHeaderFooter(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  title: string,
  subtitle: string,
  slideNum: number,
  totalSlides: number,
  filterLabel: string,
  logoDataUrl: string | null
) {
  slide.background = { color: 'F8FAFC' };

  // Top Header Strip
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.92,
    fill: { color: '0F172A' }
  });

  if (logoDataUrl) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.38,
      y: 0.14,
      w: 0.64,
      h: 0.64,
      fill: { color: 'FFFFFF' },
      line: { color: 'CBD5E1', width: 0.5 },
      rectRadius: 0.08
    });
    slide.addImage({
      data: logoDataUrl,
      x: 0.43,
      y: 0.19,
      w: 0.54,
      h: 0.54
    });
  }

  const titleX = logoDataUrl ? 1.18 : 0.45;
  slide.addText(title, {
    x: titleX,
    y: 0.15,
    w: 9.2,
    h: 0.36,
    fontSize: 18,
    bold: true,
    color: 'FFFFFF',
    fontFace: 'Arial'
  });
  slide.addText(subtitle, {
    x: titleX,
    y: 0.5,
    w: 9.2,
    h: 0.28,
    fontSize: 10,
    color: '94A3B8',
    fontFace: 'Arial'
  });

  // Scope Pill top-right
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 10.55,
    y: 0.24,
    w: 2.38,
    h: 0.42,
    fill: { color: '1E3A8A' },
    line: { color: '3B82F6', width: 0.75 },
    rectRadius: 0.08
  });
  slide.addText(filterLabel, {
    x: 10.58,
    y: 0.27,
    w: 2.32,
    h: 0.36,
    fontSize: 9.5,
    bold: true,
    color: 'DBEAFE',
    align: 'center',
    valign: 'middle',
    fontFace: 'Arial'
  });

  // Footer
  slide.addShape(pptx.ShapeType.line, {
    x: 0.45,
    y: 7.05,
    w: 12.43,
    h: 0,
    line: { color: 'CBD5E1', width: 0.5 }
  });
  slide.addText(`CTS Project Dashboard • Admin Monitor Executive Presentation • ${filterLabel}`, {
    x: 0.45,
    y: 7.12,
    w: 9.5,
    h: 0.25,
    fontSize: 8.5,
    color: '64748B',
    fontFace: 'Arial'
  });
  slide.addText(`Slide ${slideNum} of ${totalSlides}`, {
    x: 10.8,
    y: 7.12,
    w: 2.08,
    h: 0.25,
    fontSize: 8.5,
    bold: true,
    color: '334155',
    align: 'right',
    fontFace: 'Arial'
  });
}

export async function exportCtsPresentationPptx(
  data: PresentationReportData,
  options?: { presentationTitle?: string }
): Promise<string> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'CTS Admin Monitor';
  pptx.company = 'CTS';
  pptx.title = options?.presentationTitle?.trim() || 'CTS Project Progress Presentation';
  pptx.subject = `Presentation Scope: ${data.scopeSummaryLabel}`;

  const logoDataUrl = await fetchCtsLogoBase64();
  const filterLabel = data.scopeSummaryLabel;
  const presentationTitle =
    options?.presentationTitle?.trim() || 'CTS Project Progress Presentation';

  // Prepare RFS month flat rows for Slide 4 + optional continuation slide if > 9 rows
  const flatRfsSiteRows: Array<{ monthLabel: string; row: PresentationSiteRow }> = [];
  data.rfsMonthSiteGroups.forEach((grp) => {
    grp.sites.forEach((row) => {
      flatRfsSiteRows.push({ monthLabel: grp.monthLabel, row });
    });
  });

  const primaryRfsRows = flatRfsSiteRows.slice(0, 9);
  const overflowRfsRows = flatRfsSiteRows.slice(9);
  const extraRfsChunks: Array<Array<{ monthLabel: string; row: PresentationSiteRow }>> = [];
  for (let i = 0; i < overflowRfsRows.length; i += 10) {
    extraRfsChunks.push(overflowRfsRows.slice(i, i + 10));
  }

  const totalSlides = 4 + extraRfsChunks.length + data.siteChunks.length;

  // SLIDE 1: Executive Cover & Project Summary (RFS Month vs Project Status 1_Wayleave Application .. 6_Integrated)
  const s1 = pptx.addSlide();
  s1.background = { color: '0F172A' };

  s1.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.14,
    fill: { color: '2563EB' }
  });

  if (logoDataUrl) {
    s1.addShape(pptx.ShapeType.roundRect, {
      x: 0.55,
      y: 0.36,
      w: 0.88,
      h: 0.88,
      fill: { color: 'FFFFFF' },
      rectRadius: 0.1
    });
    s1.addImage({
      data: logoDataUrl,
      x: 0.62,
      y: 0.43,
      w: 0.74,
      h: 0.74
    });
  }

  s1.addText('CTS PROJECT DASHBOARD • EXECUTIVE COVER & PROJECT SUMMARY', {
    x: logoDataUrl ? 1.62 : 0.55,
    y: 0.38,
    w: 9.2,
    h: 0.24,
    fontSize: 9.5,
    bold: true,
    color: '60A5FA',
    fontFace: 'Arial'
  });

  s1.addText(presentationTitle, {
    x: logoDataUrl ? 1.62 : 0.55,
    y: 0.62,
    w: 10.6,
    h: 0.44,
    fontSize: 22,
    bold: true,
    color: 'FFFFFF',
    fontFace: 'Arial'
  });

  s1.addText(
    `Scope: ${filterLabel}   •   Report Date: ${data.generatedDate}   •   Total Scoped Sites: ${data.totalSites}`,
    {
      x: logoDataUrl ? 1.62 : 0.55,
      y: 1.07,
      w: 11.0,
      h: 0.24,
      fontSize: 10,
      color: 'CBD5E1',
      fontFace: 'Arial'
    }
  );

  // Compact 4 Executive KPI Strip
  const kpiCards = [
    {
      label: 'TOTAL SCOPED SITES',
      value: `${data.totalSites}`,
      sub: `${data.completedSites} Done • ${data.onTrackSites} On Track`,
      accent: '3B82F6'
    },
    {
      label: 'AVG MILESTONE',
      value: `${data.avgMilestonePct}%`,
      sub: `${data.completedSites}/${data.totalSites} Completed (100%)`,
      accent: '10B981'
    },
    {
      label: 'WAYLEAVE CLEARANCE',
      value: `${data.avgWayleavePct}%`,
      sub: `${data.wayleaveApprovedCount}/${data.totalSites} Permit Cleared`,
      accent: '0D9488'
    },
    {
      label: 'CTS RFS & ALERTS',
      value: `${data.criticalAlertsCount + data.majorAlertsCount}`,
      sub: `${data.criticalAlertsCount} Crit • ${data.majorAlertsCount} Major`,
      accent: 'F43F5E'
    }
  ];

  kpiCards.forEach((card, idx) => {
    const x = 0.55 + idx * 3.1;
    const y = 1.46;
    s1.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: 2.92,
      h: 0.92,
      fill: { color: '1E293B' },
      line: { color: '334155', width: 0.8 },
      rectRadius: 0.08
    });
    s1.addShape(pptx.ShapeType.rect, {
      x,
      y,
      w: 2.92,
      h: 0.07,
      fill: { color: card.accent }
    });
    s1.addText(card.label, {
      x: x + 0.14,
      y: y + 0.13,
      w: 2.64,
      h: 0.2,
      fontSize: 8,
      bold: true,
      color: '94A3B8',
      fontFace: 'Arial'
    });
    s1.addText(card.value, {
      x: x + 0.14,
      y: y + 0.34,
      w: 1.0,
      h: 0.38,
      fontSize: 18,
      bold: true,
      color: 'FFFFFF',
      fontFace: 'Arial'
    });
    s1.addText(card.sub, {
      x: x + 1.15,
      y: y + 0.4,
      w: 1.65,
      h: 0.34,
      fontSize: 8,
      color: 'CBD5E1',
      align: 'right',
      valign: 'middle',
      fontFace: 'Arial'
    });
  });

  // Project Summary Table Panel: RFS Month vs Project Status (1_Wayleave Application .. 6_Integrated)
  const summaryIntegratedTotal = data.rfsStatusSummaryTotals['6_Integrated'] || 0;
  const summaryIntegratedPct =
    data.rfsStatusSummaryGrandTotal > 0
      ? Math.round((summaryIntegratedTotal / data.rfsStatusSummaryGrandTotal) * 100)
      : 0;
  const peakScheduledRow = data.rfsStatusSummaryRows
    .filter((r) => r.monthKey !== 'UNSCHEDULED')
    .reduce<PresentationRfsStatusSummaryRow | null>(
      (best, row) => (!best || row.rowTotal > best.rowTotal ? row : best),
      null
    );

  s1.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 2.54,
    w: 12.23,
    h: 4.38,
    fill: { color: 'FFFFFF' },
    line: { color: 'CBD5E1', width: 0.75 },
    rectRadius: 0.08
  });

  // Subtle top accent line inside panel header
  s1.addText('Project Summary — RFS Month vs. Project Status', {
    x: 0.72,
    y: 2.63,
    w: 5.8,
    h: 0.24,
    fontSize: 11.5,
    bold: true,
    color: '0F172A',
    fontFace: 'Arial'
  });
  s1.addText('Stages 01–06 Active Rollout Pipeline (Wayleave Application through Integrated)', {
    x: 0.72,
    y: 2.86,
    w: 6.2,
    h: 0.18,
    fontSize: 7.8,
    color: '64748B',
    fontFace: 'Arial'
  });

  const insightParts = [
    `Pipeline: ${data.rfsStatusSummaryGrandTotal} Site${data.rfsStatusSummaryGrandTotal !== 1 ? 's' : ''}`,
    `Integrated: ${summaryIntegratedTotal} (${summaryIntegratedPct}%)`
  ];
  if (peakScheduledRow) {
    insightParts.push(`Peak: ${peakScheduledRow.monthLabel} (${peakScheduledRow.rowTotal})`);
  }

  s1.addText(insightParts.join('  ·  '), {
    x: 6.8,
    y: 2.68,
    w: 5.8,
    h: 0.28,
    fontSize: 8.6,
    bold: true,
    color: '1E3A8A',
    align: 'right',
    valign: 'middle',
    fontFace: 'Arial'
  });

  const displaySummaryRows = data.rfsStatusSummaryRows.slice(0, 8);
  const summaryHeaderRow: PptxGenJS.TableRow = [
    {
      text: 'RFS Month',
      options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' }, align: 'left' }
    },
    ...COVER_SUMMARY_PROJECT_STATUSES.map((st) => {
      const meta = COVER_SUMMARY_STAGE_META[st];
      return {
        text: meta ? meta.pptxHeader : COVER_SUMMARY_STATUS_SHORT_LABELS[st] || st,
        options: {
          bold: true,
          color: 'FFFFFF',
          fill: { color: meta?.headerBgHex || '1E293B' },
          align: 'center' as const
        }
      };
    }),
    {
      text: 'Total',
      options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' }, align: 'center' }
    }
  ];

  const summaryBodyRows: PptxGenJS.TableRow[] =
    displaySummaryRows.length > 0
      ? [
          ...displaySummaryRows.map((row, idx) => {
            const baseRowBg = idx % 2 === 0 ? 'FFFFFF' : 'F8FAFC';
            return [
              {
                text: row.monthLabel,
                options: {
                  bold: true,
                  color: row.monthKey === 'UNSCHEDULED' ? '64748B' : '0F172A',
                  fill: { color: baseRowBg }
                }
              },
              ...COVER_SUMMARY_PROJECT_STATUSES.map((st) => {
                const count = row.statusCounts[st] || 0;
                const meta = COVER_SUMMARY_STAGE_META[st];
                return {
                  text: count > 0 ? String(count) : '—',
                  options: {
                    align: 'center' as const,
                    bold: count > 0,
                    color: count > 0 ? meta?.activeTextHex || '1E3A8A' : 'CBD5E1',
                    fill: { color: count > 0 ? meta?.activeFillHex || baseRowBg : baseRowBg }
                  }
                };
              }),
              {
                text: String(row.rowTotal),
                options: {
                  align: 'center' as const,
                  bold: true,
                  color: '0F172A',
                  fill: { color: 'F1F5F9' }
                }
              }
            ];
          }),
          [
            {
              text: 'Grand Total',
              options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' } }
            },
            ...COVER_SUMMARY_PROJECT_STATUSES.map((st) => {
              const colTotal = data.rfsStatusSummaryTotals[st] || 0;
              return {
                text: String(colTotal),
                options: {
                  align: 'center' as const,
                  bold: true,
                  color: st === '6_Integrated' ? '6EE7B7' : 'FFFFFF',
                  fill: { color: st === '6_Integrated' ? '064E3B' : '1E293B' }
                }
              };
            }),
            {
              text: String(data.rfsStatusSummaryGrandTotal),
              options: {
                align: 'center' as const,
                bold: true,
                color: 'FFFFFF',
                fill: { color: '0F172A' }
              }
            }
          ],
          [
            {
              text: 'Stage Share',
              options: { bold: true, color: 'CBD5E1', fill: { color: '1E293B' } }
            },
            ...COVER_SUMMARY_PROJECT_STATUSES.map((st) => {
              const colTotal = data.rfsStatusSummaryTotals[st] || 0;
              const pct =
                data.rfsStatusSummaryGrandTotal > 0
                  ? Math.round((colTotal / data.rfsStatusSummaryGrandTotal) * 100)
                  : 0;
              return {
                text: `${pct}%`,
                options: {
                  align: 'center' as const,
                  bold: false,
                  color: st === '6_Integrated' ? 'A7F3D0' : 'CBD5E1',
                  fill: { color: '1E293B' }
                }
              };
            }),
            {
              text: '100%',
              options: {
                align: 'center' as const,
                bold: true,
                color: 'E2E8F0',
                fill: { color: '1E293B' }
              }
            }
          ]
        ]
      : [
          [
            {
              text: 'No active projects currently in Stages 01–06 (Wayleave Application through Integrated) for the selected filter.',
              options: { colspan: 8, align: 'center' as const, color: '64748B' }
            }
          ]
        ];

  const totalSummaryTableRows = 1 + summaryBodyRows.length;
  const computedRowH = Math.min(0.4, Math.max(0.25, 3.68 / totalSummaryTableRows));

  s1.addTable([summaryHeaderRow, ...summaryBodyRows], {
    x: 0.72,
    y: 3.1,
    w: 11.89,
    fontSize: 8.5,
    fontFace: 'Arial',
    border: { pt: 0.45, color: 'E2E8F0' },
    valign: 'middle',
    colW: [1.55, 1.52, 1.52, 1.52, 1.52, 1.52, 1.52, 1.22],
    rowH: computedRowH
  });

  s1.addText(
    'Prepared from Live CTS Project Dashboard Telemetry • Executive Cover & Project Summary, Health & Wayleave, Milestones/Contractors/Districts, Monthly RFS & Site Schedule',
    {
      x: 0.55,
      y: 7.02,
      w: 12.23,
      h: 0.28,
      fontSize: 9,
      color: '94A3B8',
      fontFace: 'Arial'
    }
  );

  // SLIDE 2: Portfolio Delivery Health & Wayleave Summary (No Project Status Lifecycle)
  const s2 = pptx.addSlide();
  addSlideHeaderFooter(
    s2,
    pptx,
    'Portfolio Delivery Health & Wayleave Status',
    `Site distribution across delivery health and authority permit clearance (${filterLabel})`,
    2,
    totalSlides,
    filterLabel,
    logoDataUrl
  );

  // Left Panel: Delivery Health Breakdown
  s2.addShape(pptx.ShapeType.roundRect, {
    x: 0.45,
    y: 1.15,
    w: 5.75,
    h: 5.65,
    fill: { color: 'FFFFFF' },
    line: { color: 'E2E8F0', width: 1 },
    rectRadius: 0.08
  });
  s2.addText('Delivery Health Breakdown', {
    x: 0.65,
    y: 1.32,
    w: 5.3,
    h: 0.34,
    fontSize: 14,
    bold: true,
    color: '0F172A',
    fontFace: 'Arial'
  });

  const healthRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Delivery Health', options: { bold: true, color: 'FFFFFF', fill: { color: '1E293B' } } },
      { text: 'Sites', options: { bold: true, color: 'FFFFFF', fill: { color: '1E293B' }, align: 'center' } },
      { text: 'Share %', options: { bold: true, color: 'FFFFFF', fill: { color: '1E293B' }, align: 'center' } }
    ],
    ...[
      { label: 'Completed', count: data.completedSites, color: '047857' },
      { label: 'On Track', count: data.onTrackSites, color: '1D4ED8' },
      { label: 'Delayed / At Risk', count: data.delayedSites, color: 'B45309' },
      { label: 'Critical Overdue', count: data.criticalSites, color: 'BE123C' }
    ].map((item) => {
      const pct = data.totalSites > 0 ? Math.round((item.count / data.totalSites) * 100) : 0;
      return [
        { text: item.label, options: { bold: true, color: item.color } },
        { text: String(item.count), options: { align: 'center' as const, bold: true } },
        { text: `${pct}%`, options: { align: 'center' as const } }
      ];
    })
  ];

  s2.addTable(healthRows, {
    x: 0.65,
    y: 1.82,
    w: 5.35,
    fontSize: 11,
    fontFace: 'Arial',
    border: { pt: 0.5, color: 'E2E8F0' },
    colW: [2.95, 1.2, 1.2],
    rowH: 0.54
  });

  // Right Panel: Wayleave Clearance Pipeline
  s2.addShape(pptx.ShapeType.roundRect, {
    x: 6.45,
    y: 1.15,
    w: 6.43,
    h: 5.65,
    fill: { color: 'FFFFFF' },
    line: { color: 'E2E8F0', width: 1 },
    rectRadius: 0.08
  });
  s2.addText(`Wayleave Clearance Pipeline (Avg: ${data.avgWayleavePct}% • ${data.wayleaveApprovedCount} Cleared)`, {
    x: 6.65,
    y: 1.32,
    w: 6.0,
    h: 0.34,
    fontSize: 14,
    bold: true,
    color: '0F172A',
    fontFace: 'Arial'
  });

  const wlRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Wayleave Stage', options: { bold: true, color: 'FFFFFF', fill: { color: '0F766E' } } },
      { text: 'Sites', options: { bold: true, color: 'FFFFFF', fill: { color: '0F766E' }, align: 'center' } },
      { text: 'Share %', options: { bold: true, color: 'FFFFFF', fill: { color: '0F766E' }, align: 'center' } }
    ],
    ...data.wayleaveBreakdown.map((w) => [
      { text: w.stage, options: { bold: w.count > 0 } },
      { text: String(w.count), options: { align: 'center' as const, bold: true } },
      { text: `${w.pct}%`, options: { align: 'center' as const } }
    ])
  ];

  s2.addTable(wlRows, {
    x: 6.65,
    y: 1.82,
    w: 6.03,
    fontSize: 10.5,
    fontFace: 'Arial',
    border: { pt: 0.5, color: 'E2E8F0' },
    colW: [3.83, 1.1, 1.1],
    rowH: 0.58
  });

  // SLIDE 3: Milestone Stage Progress, Contractor Scorecard & Total Sites per District
  const s3 = pptx.addSlide();
  addSlideHeaderFooter(
    s3,
    pptx,
    'Milestone Completion, Contractor Scorecard & Sites per District',
    `Core civil/fiber milestones, contractor delivery scorecard, and total sites per district (${filterLabel})`,
    3,
    totalSlides,
    filterLabel,
    logoDataUrl
  );

  // Left: 5 Core Milestones
  s3.addShape(pptx.ShapeType.roundRect, {
    x: 0.45,
    y: 1.15,
    w: 3.85,
    h: 5.65,
    fill: { color: 'FFFFFF' },
    line: { color: 'E2E8F0', width: 1 },
    rectRadius: 0.08
  });
  s3.addText('Core Work Milestone Averages', {
    x: 0.62,
    y: 1.3,
    w: 3.5,
    h: 0.3,
    fontSize: 11.5,
    bold: true,
    color: '0F172A',
    fontFace: 'Arial'
  });

  data.stageAverages.forEach((stg, idx) => {
    const yBase = 1.78 + idx * 0.94;
    s3.addText(stg.shortLabel, {
      x: 0.62,
      y: yBase,
      w: 2.25,
      h: 0.26,
      fontSize: 9.5,
      bold: true,
      color: '1E293B',
      fontFace: 'Arial'
    });
    s3.addText(`${stg.avgPct}% (${stg.completedSites}/${data.totalSites})`, {
      x: 2.75,
      y: yBase,
      w: 1.38,
      h: 0.26,
      fontSize: 9,
      bold: true,
      color: '334155',
      align: 'right',
      fontFace: 'Arial'
    });
    s3.addShape(pptx.ShapeType.roundRect, {
      x: 0.62,
      y: yBase + 0.32,
      w: 3.5,
      h: 0.22,
      fill: { color: 'E2E8F0' },
      rectRadius: 0.08
    });
    if (stg.avgPct > 0) {
      s3.addShape(pptx.ShapeType.roundRect, {
        x: 0.62,
        y: yBase + 0.32,
        w: Math.max(0.16, (3.5 * Math.min(100, stg.avgPct)) / 100),
        h: 0.22,
        fill: { color: stg.hexColor.replace('#', '') },
        rectRadius: 0.08
      });
    }
  });

  // Middle: Contractor Scorecard Table
  s3.addShape(pptx.ShapeType.roundRect, {
    x: 4.46,
    y: 1.15,
    w: 4.92,
    h: 5.65,
    fill: { color: 'FFFFFF' },
    line: { color: 'E2E8F0', width: 1 },
    rectRadius: 0.08
  });
  s3.addText('Contractor Organization Scorecard', {
    x: 4.62,
    y: 1.3,
    w: 4.6,
    h: 0.3,
    fontSize: 11.5,
    bold: true,
    color: '0F172A',
    fontFace: 'Arial'
  });

  const contractorRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Contractor', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } },
      { text: 'Sites', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' }, align: 'center' } },
      { text: 'Avg %', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' }, align: 'center' } },
      { text: 'Done', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' }, align: 'center' } },
      { text: 'Risk', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' }, align: 'center' } }
    ],
    ...(data.contractorBreakdown.length > 0
      ? data.contractorBreakdown.map((c) => [
          { text: c.contractor, options: { bold: true } },
          { text: String(c.siteCount), options: { align: 'center' as const } },
          { text: `${c.avgMilestonePct}%`, options: { align: 'center' as const, bold: true, color: '1D4ED8' } },
          { text: String(c.completedCount), options: { align: 'center' as const, color: '047857', bold: true } },
          {
            text: String(c.delayedOrCriticalCount),
            options: {
              align: 'center' as const,
              bold: c.delayedOrCriticalCount > 0,
              color: c.delayedOrCriticalCount > 0 ? 'BE123C' : '64748B'
            }
          }
        ])
      : [
          [
            { text: 'No contractor sites for selected filter', options: { colspan: 5, align: 'center' as const, color: '64748B' } }
          ]
        ])
  ];

  s3.addTable(contractorRows, {
    x: 4.62,
    y: 1.72,
    w: 4.6,
    fontSize: 9.2,
    fontFace: 'Arial',
    border: { pt: 0.5, color: 'E2E8F0' },
    colW: [1.85, 0.65, 0.78, 0.66, 0.66],
    rowH: 0.42
  });

  // Right: Total Sites per District
  s3.addShape(pptx.ShapeType.roundRect, {
    x: 9.54,
    y: 1.15,
    w: 3.34,
    h: 5.65,
    fill: { color: 'FFFFFF' },
    line: { color: 'E2E8F0', width: 1 },
    rectRadius: 0.08
  });
  s3.addText(`Total Sites per District (${data.districtBreakdown.length})`, {
    x: 9.7,
    y: 1.3,
    w: 3.04,
    h: 0.3,
    fontSize: 11.5,
    bold: true,
    color: '0F172A',
    fontFace: 'Arial'
  });

  const maxDistrictsInSlide = 9;
  const visibleDistricts = data.districtBreakdown.slice(0, maxDistrictsInSlide);
  const remainingDistricts = data.districtBreakdown.slice(maxDistrictsInSlide);
  const otherDistrictSiteCount = remainingDistricts.reduce((acc, d) => acc + d.siteCount, 0);
  const otherDistrictSharePct =
    data.totalSites > 0 ? Math.round((otherDistrictSiteCount / data.totalSites) * 100) : 0;

  const districtTableRows: PptxGenJS.TableRow[] = [
    [
      { text: 'District', options: { bold: true, color: 'FFFFFF', fill: { color: '0F766E' } } },
      { text: 'Sites', options: { bold: true, color: 'FFFFFF', fill: { color: '0F766E' }, align: 'center' } },
      { text: 'Share', options: { bold: true, color: 'FFFFFF', fill: { color: '0F766E' }, align: 'center' } }
    ],
    ...(visibleDistricts.length > 0
      ? [
          ...visibleDistricts.map((d) => [
            { text: d.district, options: { bold: true, color: '0F172A' } },
            { text: String(d.siteCount), options: { align: 'center' as const, bold: true, color: '0F766E' } },
            { text: `${d.sharePct}%`, options: { align: 'center' as const, color: '475569' } }
          ]),
          ...(remainingDistricts.length > 0
            ? [
                [
                  { text: `Other (${remainingDistricts.length})`, options: { italic: true, color: '475569' } },
                  { text: String(otherDistrictSiteCount), options: { align: 'center' as const, bold: true, color: '0F766E' } },
                  { text: `${otherDistrictSharePct}%`, options: { align: 'center' as const, color: '475569' } }
                ]
              ]
            : []),
          [
            { text: 'Total Sites', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } },
            { text: String(data.totalSites), options: { align: 'center' as const, bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } },
            { text: '100%', options: { align: 'center' as const, bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } }
          ]
        ]
      : [
          [
            { text: 'No district data', options: { colspan: 3, align: 'center' as const, color: '64748B' } }
          ]
        ])
  ];

  const distRowH = Math.min(0.4, Math.max(0.28, 4.75 / districtTableRows.length));
  s3.addTable(districtTableRows, {
    x: 9.7,
    y: 1.72,
    w: 3.02,
    fontSize: 9,
    fontFace: 'Arial',
    border: { pt: 0.5, color: 'E2E8F0' },
    valign: 'middle',
    colW: [1.62, 0.7, 0.7],
    rowH: distRowH
  });

  // SLIDE 4: Monthly Completion vs CTS Target RFS + Site Details per RFS Month + Priority Alerts
  const s4 = pptx.addSlide();
  addSlideHeaderFooter(
    s4,
    pptx,
    'Monthly Completion vs. CTS Target RFS & Site Details per RFS Month',
    `Monthly RFS forecast, urgent alerts (${data.criticalAlertsCount} Crit / ${data.majorAlertsCount} Maj), and site details per RFS month (${filterLabel})`,
    4,
    totalSlides,
    filterLabel,
    logoDataUrl
  );

  // Left Top: Bar Chart
  s4.addShape(pptx.ShapeType.roundRect, {
    x: 0.45,
    y: 1.15,
    w: 5.45,
    h: 3.35,
    fill: { color: 'FFFFFF' },
    line: { color: 'E2E8F0', width: 1 },
    rectRadius: 0.08
  });
  s4.addText('Monthly Actual Completion vs. CTS Target RFS', {
    x: 0.62,
    y: 1.25,
    w: 5.1,
    h: 0.28,
    fontSize: 11.5,
    bold: true,
    color: '0F172A',
    fontFace: 'Arial'
  });

  s4.addChart(
    pptx.ChartType.bar,
    [
      {
        name: 'Actual Completion',
        labels: data.monthlyRfsData.map((m) => m.monthLabel),
        values: data.monthlyRfsData.map((m) => m.actualCompletionCount)
      },
      {
        name: 'CTS Target RFS',
        labels: data.monthlyRfsData.map((m) => m.monthLabel),
        values: data.monthlyRfsData.map((m) => m.ctsTargetRfsCount)
      }
    ],
    {
      x: 0.55,
      y: 1.56,
      w: 5.25,
      h: 2.84,
      barDir: 'col',
      barGrouping: 'clustered',
      chartColors: ['059669', '2563EB'],
      showLegend: true,
      legendPos: 'b',
      showValue: true,
      valAxisMinVal: 0
    }
  );

  // Left Bottom: Priority Alerts Watchlist
  s4.addShape(pptx.ShapeType.roundRect, {
    x: 0.45,
    y: 4.62,
    w: 5.45,
    h: 2.2,
    fill: { color: 'FFFFFF' },
    line: { color: 'E2E8F0', width: 1 },
    rectRadius: 0.08
  });
  s4.addText(`Priority RFS & Stage Alerts (${data.criticalAlertsCount} Crit, ${data.majorAlertsCount} Maj)`, {
    x: 0.62,
    y: 4.72,
    w: 5.1,
    h: 0.26,
    fontSize: 10.5,
    bold: true,
    color: '9F1239',
    fontFace: 'Arial'
  });

  const compactAlerts = data.urgentAlerts.slice(0, 3);
  const alertRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Level', options: { bold: true, color: 'FFFFFF', fill: { color: '9F1239' } } },
      { text: 'Project', options: { bold: true, color: 'FFFFFF', fill: { color: '9F1239' } } },
      { text: 'Stage / Target', options: { bold: true, color: 'FFFFFF', fill: { color: '9F1239' } } },
      { text: 'Due', options: { bold: true, color: 'FFFFFF', fill: { color: '9F1239' }, align: 'center' } }
    ],
    ...(compactAlerts.length > 0
      ? compactAlerts.map((a) => [
          {
            text: a.alertLabel || (a.severity === 'critical' ? 'CRITICAL' : 'MAJOR'),
            options: {
              bold: true,
              color: a.severity === 'critical' ? 'BE123C' : 'B45309'
            }
          },
          { text: `${a.projectCode}`, options: { bold: true } },
          { text: `${a.stage} (${a.region})` },
          {
            text:
              a.daysLateOrRemaining < 0
                ? `${Math.abs(a.daysLateOrRemaining)}d late`
                : `${a.daysLateOrRemaining}d left`,
            options: { align: 'center' as const, bold: true }
          }
        ])
      : [
          [
            {
              text: 'All scoped sites on track — no active alerts.',
              options: { colspan: 4, align: 'center' as const, color: '047857', bold: true }
            }
          ]
        ])
  ];

  s4.addTable(alertRows, {
    x: 0.62,
    y: 5.04,
    w: 5.11,
    fontSize: 8.2,
    fontFace: 'Arial',
    border: { pt: 0.5, color: 'E2E8F0' },
    colW: [0.85, 1.2, 2.21, 0.85],
    rowH: 0.36
  });

  // Right Panel: Site Details per RFS Month
  s4.addShape(pptx.ShapeType.roundRect, {
    x: 6.08,
    y: 1.15,
    w: 6.8,
    h: 5.67,
    fill: { color: 'FFFFFF' },
    line: { color: 'E2E8F0', width: 1 },
    rectRadius: 0.08
  });
  s4.addText(`Site Details per CTS RFS Month (${flatRfsSiteRows.length} Sites)`, {
    x: 6.26,
    y: 1.25,
    w: 6.4,
    h: 0.28,
    fontSize: 12,
    bold: true,
    color: '0F172A',
    fontFace: 'Arial'
  });

  const rfsDetailTableRows: PptxGenJS.TableRow[] = [
    [
      { text: 'RFS Month', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
      { text: 'Code & Site Name', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
      { text: 'Contractor / District', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
      { text: 'RFS Date', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' }, align: 'center' } },
      { text: 'Progress', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' }, align: 'center' } }
    ],
    ...(primaryRfsRows.length > 0
      ? primaryRfsRows.map(({ monthLabel, row }) => [
          { text: monthLabel, options: { bold: true, color: '1D4ED8' } },
          { text: `${row.code} — ${row.name}`, options: { bold: true } },
          { text: `${row.contractor}\n${row.district}` },
          { text: row.ctsRfsDate, options: { align: 'center' as const } },
          {
            text: `${row.milestonePct}%`,
            options: {
              align: 'center' as const,
              bold: true,
              color:
                row.milestonePct >= 100
                  ? '047857'
                  : row.deliveryHealth === 'Critical Overdue'
                  ? 'BE123C'
                  : '1D4ED8'
            }
          }
        ])
      : [
          [
            {
              text: 'No sites available for selected filters.',
              options: { colspan: 5, align: 'center' as const, color: '64748B' }
            }
          ]
        ])
  ];

  s4.addTable(rfsDetailTableRows, {
    x: 6.26,
    y: 1.6,
    w: 6.44,
    fontSize: 8.3,
    fontFace: 'Arial',
    border: { pt: 0.5, color: 'CBD5E1' },
    valign: 'middle',
    colW: [1.0, 2.24, 1.4, 1.0, 0.8],
    rowH: 0.49
  });

  // Extra RFS Month Detail Continuation Slides if > 9 sites
  extraRfsChunks.forEach((chunk, idx) => {
    const slideNum = 5 + idx;
    const sExtra = pptx.addSlide();
    addSlideHeaderFooter(
      sExtra,
      pptx,
      `Site Details per CTS RFS Month (Cont. ${idx + 1}/${extraRfsChunks.length})`,
      `Full breakdown of site RFS schedule by month (${filterLabel})`,
      slideNum,
      totalSlides,
      filterLabel,
      logoDataUrl
    );

    const extraTable: PptxGenJS.TableRow[] = [
      [
        { text: 'RFS Month', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
        { text: 'Code & Site Name', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
        { text: 'Contractor & District', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
        { text: 'CTS RFS Date', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' }, align: 'center' } },
        { text: 'Actual Date', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' }, align: 'center' } },
        { text: 'Progress', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' }, align: 'center' } }
      ],
      ...chunk.map(({ monthLabel, row }) => [
        { text: monthLabel, options: { bold: true, color: '1D4ED8' } },
        { text: `${row.code} — ${row.name}`, options: { bold: true } },
        { text: `${row.contractor} (${row.district})` },
        { text: row.ctsRfsDate, options: { align: 'center' as const } },
        { text: row.actualCompletionDate, options: { align: 'center' as const } },
        {
          text: `${row.milestonePct}% (${row.deliveryHealth})`,
          options: {
            align: 'center' as const,
            bold: true,
            color:
              row.milestonePct >= 100
                ? '047857'
                : row.deliveryHealth === 'Critical Overdue'
                ? 'BE123C'
                : '1D4ED8'
          }
        }
      ])
    ];

    sExtra.addTable(extraTable, {
      x: 0.45,
      y: 1.15,
      w: 12.43,
      fontSize: 9,
      fontFace: 'Arial',
      border: { pt: 0.5, color: 'CBD5E1' },
      valign: 'middle',
      colW: [1.5, 4.13, 2.5, 1.4, 1.4, 1.5],
      rowH: 0.49
    });
  });

  // SLIDE 5..N: Site-by-Site Project Progress Detail Slides (No PO Value)
  data.siteChunks.forEach((chunk, chunkIdx) => {
    const slideNum = 5 + extraRfsChunks.length + chunkIdx;
    const s = pptx.addSlide();
    addSlideHeaderFooter(
      s,
      pptx,
      `Site-by-Site Project Progress Schedule${data.siteChunks.length > 1 ? ` (Part ${chunkIdx + 1}/${data.siteChunks.length})` : ''}`,
      `Detailed site breakdown including Contractor, Status, Wayleave, PO/SOF Dates, CTS RFS Date & Milestone % (${filterLabel})`,
      slideNum,
      totalSlides,
      filterLabel,
      logoDataUrl
    );

    const tableRows: PptxGenJS.TableRow[] = [
      [
        { text: 'Code & Site Name', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } },
        { text: 'Type & District', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } },
        { text: 'Contractor', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } },
        { text: 'Status & Wayleave', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } },
        { text: 'PO & SOF Dates', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' } } },
        { text: 'CTS RFS', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' }, align: 'center' } },
        { text: 'Progress', options: { bold: true, color: 'FFFFFF', fill: { color: '0F172A' }, align: 'center' } }
      ],
      ...(chunk.length > 0
        ? chunk.map((row) => [
            { text: `${row.code}\n${row.name}`, options: { bold: true } },
            { text: `${row.projectType}\n${row.district}` },
            { text: row.contractor, options: { bold: true } },
            { text: `${row.projectStatus}\nWL: ${row.wayleavePct}%` },
            {
              text: `PO: ${row.poDate}\nSOF: ${row.sofDate}`
            },
            { text: `${row.ctsRfsDate}\n${row.rfsAlertLabel}`, options: { align: 'center' as const } },
            {
              text: `${row.milestonePct}%\n(${row.deliveryHealth})`,
              options: {
                align: 'center' as const,
                bold: true,
                color:
                  row.milestonePct >= 100
                    ? '047857'
                    : row.deliveryHealth === 'Critical Overdue'
                    ? 'BE123C'
                    : '1D4ED8'
              }
            }
          ])
        : [
            [
              {
                text: `No sites found for active scope: ${filterLabel}`,
                options: { colspan: 7, align: 'center' as const, color: '64748B' }
              }
            ]
          ])
    ];

    s.addTable(tableRows, {
      x: 0.45,
      y: 1.15,
      w: 12.43,
      fontSize: 8.8,
      fontFace: 'Arial',
      border: { pt: 0.5, color: 'CBD5E1' },
      valign: 'middle',
      colW: [2.9, 1.75, 1.3, 2.23, 1.8, 1.33, 1.12],
      rowH: 0.68
    });
  });

  const slugParts = [
    data.projectTypeFilter !== 'ALL' ? data.projectTypeFilter : null,
    data.contractorFilter !== 'ALL' ? data.contractorFilter : null,
    data.districtFilter !== 'ALL' ? data.districtFilter : null
  ].filter(Boolean) as string[];
  const slug =
    slugParts.length === 0
      ? 'All-Sites'
      : slugParts.map((part) => part.replace(/[^a-zA-Z0-9]+/g, '-')).join('_');
  const fileName = `CTS-Project-Presentation-${slug}-${data.generatedDate}.pptx`;
  await pptx.writeFile({ fileName });
  return fileName;
}
