import { TelecomProject, WorkStageAlert, MilestoneStage, StandardMilestoneStage } from '../types';

export const MILESTONE_STAGES: StandardMilestoneStage[] = [
  'Digging Hole',
  'Pole Erected',
  'Pole Accessories Installation',
  'Cable Laying',
  'Splicing & Testing Commissioning'
];

export const STAGE_WEIGHTS: Record<StandardMilestoneStage, number> = {
  'Digging Hole': 0.15,
  'Pole Erected': 0.20,
  'Pole Accessories Installation': 0.15,
  'Cable Laying': 0.30,
  'Splicing & Testing Commissioning': 0.20,
};

/**
 * Returns the ordered list of active milestone stages for a project:
 * the enabled core stages (in Stage 1-5 order) followed by any additional custom stages defined on the project.
 */
export function getProjectMilestoneStages(project?: TelecomProject | null): MilestoneStage[] {
  if (!project?.milestones) return [...MILESTONE_STAGES];
  const presentKeys = Object.keys(project.milestones);
  if (presentKeys.length === 0) return [...MILESTONE_STAGES];
  const corePresent = MILESTONE_STAGES.filter((stage) => stage in project.milestones);
  const extraStages = presentKeys.filter(
    (k) => !(MILESTONE_STAGES as string[]).includes(k)
  );
  return [...corePresent, ...extraStages];
}

export const RFS_MAJOR_THRESHOLD_DAYS = 30;
export const RFS_CRITICAL_THRESHOLD_DAYS = 14;

/**
 * Calculates calendar days between a YYYY-MM-DD target date string and baseDate.
 * Positive if targetDate is in the future, 0 if today, negative if in the past.
 */
export function getDaysDifference(targetDateStr: string, baseDate: Date = new Date()): number {
  if (!targetDateStr || targetDateStr === '-') return 9999;
  const parts = targetDateStr.split('-').map(Number);
  let target: Date;
  if (parts.length === 3 && !parts.some(isNaN)) {
    target = new Date(parts[0], parts[1] - 1, parts[2]);
  } else {
    const parsed = new Date(targetDateStr);
    if (isNaN(parsed.getTime())) return 9999;
    target = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }
  const base = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const diffTime = target.getTime() - base.getTime();
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

export interface RfsAlertEvaluation {
  label: 'CRITICAL' | 'MAJOR';
  severity: 'critical' | 'warning';
  rfsDate: string;
  daysRemaining: number;
  message: string;
}

/**
 * Evaluates RFS target countdown alert for a single project:
 * - <= 14 days before CTS RFS Date (including past RFS date): CRITICAL
 * - 15 to 30 days before CTS RFS Target: MAJOR
 * Completed projects (overallProgress >= 100) do not trigger RFS alerts.
 */
export function evaluateRfsAlertForProject(
  proj: TelecomProject,
  referenceDate: Date = new Date()
): RfsAlertEvaluation | null {
  if (proj.overallProgress >= 100 || proj.status === 'Completed') return null;

  const rfsDate = proj.ctsRfsDate || (proj.targetEndDate && proj.targetEndDate !== '-' ? proj.targetEndDate : '');
  if (!rfsDate || rfsDate === '-') return null;

  const daysDiff = getDaysDifference(rfsDate, referenceDate);

  if (daysDiff <= RFS_CRITICAL_THRESHOLD_DAYS) {
    const message =
      daysDiff < 0
        ? `CRITICAL: CTS RFS Date (${rfsDate}) is ${Math.abs(daysDiff)} day${Math.abs(daysDiff) !== 1 ? 's' : ''} overdue at ${proj.overallProgress}% completion.`
        : daysDiff === 0
        ? `CRITICAL: CTS RFS Date (${rfsDate}) is TODAY! Project is at ${proj.overallProgress}% completion.`
        : `CRITICAL: Only ${daysDiff} day${daysDiff !== 1 ? 's' : ''} left before CTS RFS Date (${rfsDate}) — within 14-day critical window (${proj.overallProgress}% done).`;

    return {
      label: 'CRITICAL',
      severity: 'critical',
      rfsDate,
      daysRemaining: daysDiff,
      message
    };
  }

  if (daysDiff <= RFS_MAJOR_THRESHOLD_DAYS) {
    return {
      label: 'MAJOR',
      severity: 'warning',
      rfsDate,
      daysRemaining: daysDiff,
      message: `MAJOR: ${daysDiff} days before CTS RFS Target (${rfsDate}) — within 30-day major warning window (${proj.overallProgress}% done).`
    };
  }

  return null;
}

/**
 * Calculates automated alerts for all telecommunication projects strictly based on
 * CTS RFS Target countdown alerts (30 days before = MAJOR, 14 days before or past RFS = CRITICAL).
 */
export function evaluateProjectAlerts(projects: TelecomProject[], referenceDate: Date = new Date()): WorkStageAlert[] {
  const alerts: WorkStageAlert[] = [];

  projects.forEach((proj) => {
    // Project-level CTS RFS Target Countdown Alerts (30d MAJOR, 14d CRITICAL)
    const rfsAlert = evaluateRfsAlertForProject(proj, referenceDate);
    if (rfsAlert) {
      alerts.push({
        id: `alert-${proj.id}-rfs-${rfsAlert.label.toLowerCase()}`,
        projectId: proj.id,
        projectCode: proj.code,
        projectName: proj.name,
        region: proj.region,
        stage: 'CTS RFS Target',
        alertType: 'rfs_target',
        alertLabel: rfsAlert.label,
        deadline: rfsAlert.rfsDate,
        daysLateOrRemaining: rfsAlert.daysRemaining,
        percentage: proj.overallProgress,
        severity: rfsAlert.severity,
        message: rfsAlert.message,
        createdAt: new Date().toISOString()
      });
    }
  });

  // Sort CRITICAL first, then by closest/most overdue CTS RFS Target date
  return alerts.sort((a, b) => {
    if (a.severity === 'critical' && b.severity !== 'critical') return -1;
    if (b.severity === 'critical' && a.severity !== 'critical') return 1;
    return a.daysLateOrRemaining - b.daysLateOrRemaining;
  });
}

/**
 * Re-computes overall progress percentage and status for a project
 */
export function recalculateProjectMetrics(project: TelecomProject, referenceDate: Date = new Date()): TelecomProject {
  let weightedProgress = 0;
  let hasCriticalOverdue = false;
  let hasAtRisk = false;
  let allCompleted = true;

  const updatedMilestones = { ...project.milestones };

  if (!updatedMilestones['Pole Accessories Installation']) {
    const poleMilestone = updatedMilestones['Pole Erected'];
    const cableMilestone = updatedMilestones['Cable Laying'];
    updatedMilestones['Pole Accessories Installation'] = {
      stage: 'Pole Accessories Installation',
      targetQuantity: poleMilestone?.targetQuantity ?? 40,
      completedQuantity: 0,
      unit: 'sets',
      percentage: 0,
      targetDeadline: poleMilestone?.targetDeadline || cableMilestone?.targetDeadline || '-',
      status: 'not_started',
      notes: 'Installation of pole brackets, clamps, cross-arms, guy wires, and splice hardware.'
    };
  }

  let totalWeight = 0;

  getProjectMilestoneStages(project).forEach((stageName) => {
    const rawStage = updatedMilestones[stageName];
    if (!rawStage) return;

    const stage = { ...rawStage };
    const weight = STAGE_WEIGHTS[stageName as StandardMilestoneStage] ?? 0.15;
    totalWeight += weight;

    weightedProgress += stage.percentage * weight;

    const daysDiff = getDaysDifference(stage.targetDeadline, referenceDate);

    if (stage.percentage >= 100) {
      stage.status = 'completed';
    } else if (daysDiff < 0) {
      stage.status = 'overdue';
      allCompleted = false;
    } else if (daysDiff <= 3 && stage.percentage < 70) {
      stage.status = 'at_risk';
      allCompleted = false;
    } else if (stage.percentage > 0) {
      stage.status = 'in_progress';
      allCompleted = false;
    } else {
      stage.status = 'not_started';
      allCompleted = false;
    }

    updatedMilestones[stageName] = stage;
  });

  const roundedOverall = totalWeight > 0 ? Math.min(100, Math.round(weightedProgress / totalWeight)) : 0;

  // Evaluate RFS Target 30-day MAJOR and 14-day CRITICAL thresholds on incomplete projects
  if (!allCompleted && roundedOverall < 100) {
    const rfsDate = project.ctsRfsDate || (project.targetEndDate && project.targetEndDate !== '-' ? project.targetEndDate : '');
    if (rfsDate && rfsDate !== '-') {
      const daysToRfs = getDaysDifference(rfsDate, referenceDate);
      if (daysToRfs <= RFS_CRITICAL_THRESHOLD_DAYS) {
        hasCriticalOverdue = true;
      } else if (daysToRfs <= RFS_MAJOR_THRESHOLD_DAYS) {
        hasAtRisk = true;
      }
    }
  }

  let status: TelecomProject['status'] = 'On Track';
  if (allCompleted || roundedOverall === 100) {
    status = 'Completed';
  } else if (hasCriticalOverdue) {
    status = 'Critical Overdue';
  } else if (hasAtRisk) {
    status = 'Delayed';
  }

  return {
    ...project,
    overallProgress: roundedOverall,
    status,
    milestones: updatedMilestones
  };
}
