import { TelecomProject, MilestoneStage, StandardMilestoneStage, DailyUpdateLog } from '../types';
import { getProjectMilestoneStages } from './alertEngine';

export interface StageDayByDayEntry {
  id: string;
  date: string;
  stage: MilestoneStage;
  unit: string;
  targetQuantity: number;
  dailyAdded: number;
  dailyPercentGain: number;
  accumulativeQuantity: number;
  accumulativePercentage: number;
  remainingQuantity: number;
  technician: string;
  contractorCompany: string;
  weatherCondition: DailyUpdateLog['weatherCondition'];
  notes: string;
  isSynced: boolean;
  timestamp: string;
  projectStatus?: DailyUpdateLog['projectStatus'];
}

export interface StageDailyChartPoint {
  date: string;
  shortDate: string;
  dailyAdded: number;
  dailyPercentGain: number;
  accumulativeQuantity: number;
  accumulativePercentage: number;
}

export interface MultiStageChartPoint {
  date: string;
  shortDate: string;
  [stage: string]: string | number | null;
}

export const STAGE_SHORT_LABELS: Record<StandardMilestoneStage, string> = {
  'Digging Hole': 'Digging Hole',
  'Pole Erected': 'Pole Erected',
  'Pole Accessories Installation': 'Pole Accessories',
  'Cable Laying': 'Cable Laying',
  'Splicing & Testing Commissioning': 'Splicing & Testing'
};

export const STAGE_HEX_COLORS: Record<StandardMilestoneStage, string> = {
  'Digging Hole': '#2563eb',
  'Pole Erected': '#0d9488',
  'Pole Accessories Installation': '#0284c7',
  'Cable Laying': '#d97706',
  'Splicing & Testing Commissioning': '#7c3aed'
};

const CUSTOM_STAGE_PALETTE = [
  '#0891b2',
  '#db2777',
  '#65a30d',
  '#ea580c',
  '#4f46e5',
  '#0f766e'
];

export function getStageShortLabel(stage: string): string {
  return STAGE_SHORT_LABELS[stage as StandardMilestoneStage] || stage;
}

export function getStageHexColor(stage: string, index: number = 0): string {
  return (
    STAGE_HEX_COLORS[stage as StandardMilestoneStage] ||
    CUSTOM_STAGE_PALETTE[Math.abs(index) % CUSTOM_STAGE_PALETTE.length]
  );
}

/**
 * Builds chronologically ordered day-by-day accumulative entries for a project,
 * optionally filtered to a single MilestoneStage.
 * Safely derives missing quantity fields for legacy logs from percentage and targetQuantity.
 */
export function buildStageDayByDayHistory(
  project: TelecomProject,
  stageFilter: MilestoneStage | 'all' = 'all'
): StageDayByDayEntry[] {
  const logs = [...(project.recentUpdates || [])].sort((a, b) => {
    const dateCmp = (a.date || '').localeCompare(b.date || '');
    if (dateCmp !== 0) return dateCmp;
    return (a.timestamp || '').localeCompare(b.timestamp || '');
  });

  const runningAccumQty: Record<string, number> = {};
  const runningAccumPct: Record<string, number> = {};

  const entries: StageDayByDayEntry[] = [];

  logs.forEach((log) => {
    const stage = log.stageUpdated;
    const milestone = project.milestones[stage];
    const targetQuantity = log.targetQuantity ?? milestone?.targetQuantity ?? 100;
    const unit = log.unit ?? milestone?.unit ?? 'units';

    const prevQty = runningAccumQty[stage] || 0;
    const prevPct = runningAccumPct[stage] || 0;

    const accumPct = Math.min(100, Math.max(0, log.currentStagePercentage ?? 0));
    const derivedAccumQty =
      log.cumulativeQuantity !== undefined
        ? log.cumulativeQuantity
        : Math.round((accumPct / 100) * targetQuantity);

    const derivedDailyAdded =
      log.quantityAdded !== undefined
        ? log.quantityAdded
        : Math.max(0, derivedAccumQty - prevQty);

    const derivedDailyPct =
      log.progressIncrement !== undefined && log.progressIncrement > 0
        ? log.progressIncrement
        : Math.max(0, accumPct - prevPct);

    runningAccumQty[stage] = derivedAccumQty;
    runningAccumPct[stage] = accumPct;

    if (stageFilter === 'all' || stage === stageFilter) {
      entries.push({
        id: log.id,
        date: log.date,
        stage,
        unit,
        targetQuantity,
        dailyAdded: derivedDailyAdded,
        dailyPercentGain: derivedDailyPct,
        accumulativeQuantity: derivedAccumQty,
        accumulativePercentage: accumPct,
        remainingQuantity: Math.max(0, targetQuantity - derivedAccumQty),
        technician: log.technician,
        contractorCompany: log.contractorCompany,
        weatherCondition: log.weatherCondition,
        notes: log.notes,
        isSynced: log.isSynced,
        timestamp: log.timestamp,
        projectStatus: log.projectStatus
      });
    }
  });

  return entries;
}

/**
 * Aggregates day-by-day entries by date for a single stage chart.
 * If multiple logs happen on the same date, sums dailyAdded and keeps the latest accumulative totals.
 */
export function buildSingleStageChartSeries(
  project: TelecomProject,
  stage: MilestoneStage
): StageDailyChartPoint[] {
  const entries = buildStageDayByDayHistory(project, stage);
  const byDate = new Map<string, StageDailyChartPoint>();

  entries.forEach((entry) => {
    const existing = byDate.get(entry.date);
    const shortDate = entry.date.length >= 10 ? entry.date.slice(5) : entry.date;
    if (existing) {
      existing.dailyAdded += entry.dailyAdded;
      existing.dailyPercentGain += entry.dailyPercentGain;
      existing.accumulativeQuantity = entry.accumulativeQuantity;
      existing.accumulativePercentage = entry.accumulativePercentage;
    } else {
      byDate.set(entry.date, {
        date: entry.date,
        shortDate,
        dailyAdded: entry.dailyAdded,
        dailyPercentGain: entry.dailyPercentGain,
        accumulativeQuantity: entry.accumulativeQuantity,
        accumulativePercentage: entry.accumulativePercentage
      });
    }
  });

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Builds a multi-stage carry-forward accumulative percentage timeline across all dates logged on a project.
 */
export function buildAllStagesChartSeries(project: TelecomProject): MultiStageChartPoint[] {
  const entries = buildStageDayByDayHistory(project, 'all');
  if (entries.length === 0) return [];

  const stages = getProjectMilestoneStages(project);
  const uniqueDates = Array.from(new Set(entries.map((e) => e.date))).sort((a, b) =>
    a.localeCompare(b)
  );

  const latestKnown: Record<string, number | null> = {};
  stages.forEach((stg) => {
    latestKnown[stg] = null;
  });

  return uniqueDates.map((date) => {
    const dayEntries = entries.filter((e) => e.date === date);
    dayEntries.forEach((e) => {
      latestKnown[e.stage] = e.accumulativePercentage;
    });

    const row: MultiStageChartPoint = {
      date,
      shortDate: date.length >= 10 ? date.slice(5) : date
    };
    stages.forEach((stg) => {
      row[stg] = latestKnown[stg] ?? null;
    });

    return row;
  });
}

/**
 * Returns quick stage summary stats including count of logged days per stage.
 */
export function getStageLogCounts(project: TelecomProject): Record<string, number> {
  const counts: Record<string, number> = {};
  getProjectMilestoneStages(project).forEach((stg) => {
    counts[stg] = 0;
  });
  (project.recentUpdates || []).forEach((log) => {
    counts[log.stageUpdated] = (counts[log.stageUpdated] || 0) + 1;
  });
  return counts;
}

export interface WorkMilestoneTotalsSummary {
  stagePercentages: Record<string, number>;
  sumPercentages: number; // Sum of all stages
  maxPossibleSum: number; // totalStagesCount * 100
  totalCompletionPercentage: number; // Combined average (0 - 100) across all stages
  completedStagesCount: number;
  totalStagesCount: number;
}

/**
 * Adds all work milestone stage percentages together to compute both the combined sum
 * and total completion percentage (0-100%). Supports an optional live override for real-time modal previews.
 */
export function computeWorkMilestoneTotals(
  project: TelecomProject,
  overrideStage?: MilestoneStage,
  overridePercentage?: number
): WorkMilestoneTotalsSummary {
  const stages = getProjectMilestoneStages(project);
  const stagePercentages: Record<string, number> = {};

  let sumPercentages = 0;
  let completedStagesCount = 0;

  stages.forEach((stg) => {
    const rawPct =
      overrideStage === stg && overridePercentage !== undefined
        ? overridePercentage
        : project.milestones[stg]?.percentage ?? 0;
    const clamped = Math.min(100, Math.max(0, Math.round(rawPct)));
    stagePercentages[stg] = clamped;
    sumPercentages += clamped;
    if (clamped >= 100) {
      completedStagesCount += 1;
    }
  });

  const totalStagesCount = Math.max(1, stages.length);
  const maxPossibleSum = totalStagesCount * 100;
  const totalCompletionPercentage = Math.min(
    100,
    Math.round(sumPercentages / totalStagesCount)
  );

  return {
    stagePercentages,
    sumPercentages,
    maxPossibleSum,
    totalCompletionPercentage,
    completedStagesCount,
    totalStagesCount
  };
}
