import React, { useState, useMemo } from 'react';
import {
  TelecomProject,
  MilestoneStage,
  StandardMilestoneStage,
  WorkStageAlert
} from '../types';
import { MILESTONE_STAGES, getProjectMilestoneStages } from '../utils/alertEngine';
import { computeWorkMilestoneTotals } from '../utils/stageAccumulation';
import {
  computeFleetPoIssuanceSummary,
  computeProjectPoSummary,
  formatRmCurrency
} from '../utils/poUtils';
import { getEotStatusBadgeClass } from '../utils/eotUtils';
import { generateEotPdf } from '../utils/eotPdfGenerator';
import {
  Receipt,
  Clock,
  AlertTriangle,
  TrendingUp,
  ArrowUpRight,
  ChevronRight,
  X,
  Calendar,
  ExternalLink,
  ClipboardCheck,
  Filter,
  CalendarClock,
  CheckCircle2,
  XCircle,
  Download,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

interface CtsAdminKpiCardsProps {
  projects: TelecomProject[];
  alerts: WorkStageAlert[];
  onOpenDetails: (project: TelecomProject) => void;
  onOpenDailyUpdate: (project: TelecomProject, stage?: MilestoneStage) => void;
  onOpenAlertsDrawer: () => void;
  onFilterToRfsAlerts: () => void;
  onReviewEot: (
    projectId: string,
    eotId: string,
    decision: 'Approved' | 'Rejected',
    approvedNewRfsDate?: string,
    decisionRemarks?: string
  ) => void;
  acknowledgedAlertIds?: Set<string>;
  acknowledgedOverdueKeys?: Set<string>;
  onAcknowledgeAlerts?: (alertIds: string[]) => void;
  onAcknowledgeOverdue?: (keys: string[]) => void;
}

type CtsKpiKey = 'open-po' | 'overdue-stages' | 'rfs-alerts' | 'avg-milestone' | 'eot-submissions';

const STAGE_SHORT_LABELS: Record<StandardMilestoneStage, string> = {
  'Digging Hole': 'Digging Hole',
  'Pole Erected': 'Pole Erected',
  'Pole Accessories Installation': 'Pole Accessories',
  'Cable Laying': 'Cable Laying',
  'Splicing & Testing Commissioning': 'Splicing & Testing'
};

const STAGE_BAR_COLORS: Record<StandardMilestoneStage, string> = {
  'Digging Hole': '#f59e0b',
  'Pole Erected': '#3b82f6',
  'Pole Accessories Installation': '#06b6d4',
  'Cable Laying': '#6366f1',
  'Splicing & Testing Commissioning': '#10b981'
};

export const CtsAdminKpiCards: React.FC<CtsAdminKpiCardsProps> = ({
  projects,
  alerts,
  onOpenDetails,
  onOpenDailyUpdate,
  onOpenAlertsDrawer,
  onFilterToRfsAlerts,
  onReviewEot,
  acknowledgedAlertIds,
  acknowledgedOverdueKeys,
  onAcknowledgeAlerts,
  onAcknowledgeOverdue
}) => {
  const [activeCard, setActiveCard] = useState<CtsKpiKey | null>(null);
  const [isEotPanelExpanded, setIsEotPanelExpanded] = useState<boolean>(false);
  const [reviewApprovedDates, setReviewApprovedDates] = useState<Record<string, string>>({});
  const [reviewRemarks, setReviewRemarks] = useState<Record<string, string>>({});

  const fleetPoSummary = useMemo(() => computeFleetPoIssuanceSummary(projects), [projects]);

  const eotStats = useMemo(() => {
    const items: Array<{
      project: TelecomProject;
      eot: NonNullable<TelecomProject['eotApplications']>[number];
    }> = [];
    projects.forEach((p) => {
      (p.eotApplications || []).forEach((eot) => {
        items.push({ project: p, eot });
      });
    });
    items.sort((a, b) =>
      (b.eot.submittedAt || b.eot.submittedDate).localeCompare(
        a.eot.submittedAt || a.eot.submittedDate
      )
    );
    const pendingItems = items.filter((i) => i.eot.status === 'Pending CTS Approval');
    const pendingCount = pendingItems.length;
    const approvedCount = items.filter((i) => i.eot.status === 'Approved').length;
    const rejectedCount = items.filter((i) => i.eot.status === 'Rejected').length;
    return { items, pendingItems, pendingCount, approvedCount, rejectedCount };
  }, [projects]);

  const kpiStats = useMemo(() => {
    const openPoProjects: Array<{
      project: TelecomProject;
      poSummary: ReturnType<typeof computeProjectPoSummary>;
    }> = [];
    let openPoTotalAmount = 0;

    const overdueStageItems: Array<{
      project: TelecomProject;
      stage: MilestoneStage;
      percentage: number;
      targetDeadline: string;
    }> = [];

    let sumMilestonePct = 0;
    const stageSums: Record<StandardMilestoneStage, number> = {
      'Digging Hole': 0,
      'Pole Erected': 0,
      'Pole Accessories Installation': 0,
      'Cable Laying': 0,
      'Splicing & Testing Commissioning': 0
    };

    projects.forEach((p) => {
      const poSummary = computeProjectPoSummary(p);
      if (poSummary.poStatus === 'Open PO') {
        openPoProjects.push({ project: p, poSummary });
        openPoTotalAmount += poSummary.totalAmount;
      }

      const totals = computeWorkMilestoneTotals(p);
      sumMilestonePct += totals.totalCompletionPercentage;

      MILESTONE_STAGES.forEach((stage) => {
        const m = p.milestones[stage];
        stageSums[stage] += m?.percentage ?? 0;
      });

      getProjectMilestoneStages(p).forEach((stage) => {
        const m = p.milestones[stage];
        if (m && m.status === 'overdue') {
          overdueStageItems.push({
            project: p,
            stage,
            percentage: m.percentage ?? 0,
            targetDeadline: m.targetDeadline
          });
        }
      });
    });

    const totalCount = projects.length;
    const avgMilestonePct = totalCount > 0 ? Math.round(sumMilestonePct / totalCount) : 0;

    const stageAverages = MILESTONE_STAGES.map((stage) => ({
      stage,
      label: STAGE_SHORT_LABELS[stage],
      avgPct: totalCount > 0 ? Math.round(stageSums[stage] / totalCount) : 0,
      color: STAGE_BAR_COLORS[stage]
    }));

    return {
      openPoProjects,
      openPoTotalAmount,
      formattedOpenPoTotal: formatRmCurrency(openPoTotalAmount),
      overdueStageItems,
      avgMilestonePct,
      stageAverages
    };
  }, [projects]);

  const criticalAlertsCount = useMemo(
    () => alerts.filter((a) => a.severity === 'critical').length,
    [alerts]
  );
  const majorAlertsCount = useMemo(
    () => alerts.filter((a) => a.severity === 'warning').length,
    [alerts]
  );

  const projectById = useMemo(() => {
    const map = new Map<string, TelecomProject>();
    projects.forEach((p) => map.set(p.id, p));
    return map;
  }, [projects]);

  const overdueKeys = useMemo(
    () => kpiStats.overdueStageItems.map((i) => `stage:${i.project.id}::${i.stage}`),
    [kpiStats.overdueStageItems]
  );

  const overdueCount = kpiStats.overdueStageItems.length;
  const alertsCount = alerts.length;
  const pendingEotCount = eotStats.pendingCount;

  const hasUnacknowledgedOverdue =
    overdueCount > 0 &&
    (!acknowledgedOverdueKeys || overdueKeys.some((k) => !acknowledgedOverdueKeys.has(k)));

  const hasUnacknowledgedAlerts =
    alertsCount > 0 &&
    (!acknowledgedAlertIds || alerts.some((a) => !acknowledgedAlertIds.has(a.id)));

  const toggleCard = (key: CtsKpiKey) => {
    if (key === 'overdue-stages' && overdueKeys.length > 0) {
      onAcknowledgeOverdue?.(overdueKeys);
    }
    if (key === 'rfs-alerts' && alerts.length > 0) {
      onAcknowledgeAlerts?.(alerts.map((a) => a.id));
    }
    setActiveCard((prev) => (prev === key ? null : key));
  };

  const overdueTone = overdueCount > 0 ? 'red' : 'emerald';
  const alertsTone =
    criticalAlertsCount > 0 ? 'red' : alertsCount > 0 ? 'amber' : 'emerald';
  const milestoneTone = kpiStats.avgMilestonePct >= 100 ? 'emerald' : 'teal';
  const eotTone = pendingEotCount > 0 ? 'amber' : 'emerald';

  const topLineClass: Record<'teal' | 'amber' | 'red' | 'emerald', string> = {
    teal: 'bg-[#14B8A6]',
    amber: 'bg-orange-500',
    red: 'bg-red-500',
    emerald: 'bg-emerald-400'
  };

  const iconCircleClass: Record<'teal' | 'amber' | 'red' | 'emerald', string> = {
    teal: 'bg-[#14B8A6]/18 text-[#2DD4BF] border border-[#14B8A6]/30',
    amber: 'bg-orange-500/20 text-orange-300 border border-orange-500/35',
    red: 'bg-red-500/20 text-red-400 border border-red-500/40',
    emerald: 'bg-emerald-400/18 text-emerald-300 border border-emerald-400/30'
  };

  return (
    <div className="space-y-4">
      {/* 5 Identical-Structure Executive Glass KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Total Open PO */}
        <button
          id="card-cts-kpi-open-po"
          type="button"
          onClick={() => toggleCard('open-po')}
          className={`kpi-glass-card relative overflow-hidden p-5 min-h-[176px] flex flex-col justify-between text-left cursor-pointer group ${
            activeCard === 'open-po' ? '!border-[#14B8A6]/75 ring-1 ring-[#14B8A6]/45' : ''
          }`}
        >
          <span className={`absolute inset-x-0 top-0 h-[3px] ${topLineClass.teal}`} />

          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconCircleClass.teal}`}>
                <Receipt className="w-4 h-4" />
              </span>
              <span className="text-[12px] font-medium text-white/70 leading-tight">
                Total Open PO
              </span>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[32px] leading-none font-bold text-white tabular-nums tracking-tight">
                  {kpiStats.openPoProjects.length}
                </span>
                <span className="text-xs font-semibold text-[#5EEAD4] truncate tabular-nums">
                  {kpiStats.formattedOpenPoTotal}
                </span>
              </div>
              <p className="mt-2 text-xs text-white/65 truncate">
                Fleet PO+VO: {fleetPoSummary.formattedTotalIssuance} ({fleetPoSummary.closedPoCount} Closed)
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-medium text-[#2DD4BF] group-hover:text-teal-200 transition-colors duration-150">
            <span>{activeCard === 'open-po' ? 'Hide' : 'View'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </button>

        {/* Card 2: Overdue Stages */}
        <button
          id="card-cts-kpi-overdue-stages"
          type="button"
          onClick={() => toggleCard('overdue-stages')}
          className={`kpi-glass-card relative overflow-hidden p-5 min-h-[176px] flex flex-col justify-between text-left cursor-pointer group ${
            overdueCount > 0
              ? `!border-red-500/80 hover:!border-red-400 ${
                  hasUnacknowledgedOverdue
                    ? 'attention-pulse-red'
                    : 'attention-glow-steady-red'
                }`
              : ''
          } ${
            activeCard === 'overdue-stages' ? 'ring-1 ring-[#14B8A6]/55' : ''
          }`}
        >
          <span className={`absolute inset-x-0 top-0 h-[3px] ${topLineClass[overdueTone]}`} />

          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconCircleClass[overdueTone]}`}>
                <Clock className="w-4 h-4" />
              </span>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/75 leading-tight">
                <span>Overdue Stages</span>
                {overdueCount > 0 && (
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full bg-red-500 shrink-0 ${
                      hasUnacknowledgedOverdue ? 'attention-dot-blink' : ''
                    }`}
                  />
                )}
              </span>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`text-[32px] leading-none font-bold tabular-nums tracking-tight ${
                    overdueCount > 0 ? 'text-red-400' : 'text-white'
                  }`}
                >
                  {overdueCount}
                </span>
                {overdueCount === 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>All Clear</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300 shrink-0">
                    <span>Past Deadline</span>
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-white/65 truncate">
                Across 5 work milestone stages
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-medium text-[#2DD4BF] group-hover:text-teal-200 transition-colors duration-150">
            <span>{activeCard === 'overdue-stages' ? 'Hide' : 'View'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </button>

        {/* Card 3: CTS RFS Alerts */}
        <button
          id="card-cts-kpi-rfs-alerts"
          type="button"
          onClick={() => toggleCard('rfs-alerts')}
          className={`kpi-glass-card relative overflow-hidden p-5 min-h-[176px] flex flex-col justify-between text-left cursor-pointer group ${
            alertsCount > 0
              ? criticalAlertsCount > 0
                ? `!border-red-500/85 hover:!border-red-400 ${
                    hasUnacknowledgedAlerts
                      ? 'attention-pulse-critical'
                      : 'attention-glow-steady-critical'
                  }`
                : `!border-orange-500/80 hover:!border-orange-400 ${
                    hasUnacknowledgedAlerts
                      ? 'attention-pulse-major'
                      : 'attention-glow-steady-major'
                  }`
              : ''
          } ${
            activeCard === 'rfs-alerts' ? 'ring-1 ring-[#14B8A6]/55' : ''
          }`}
        >
          <span className={`absolute inset-x-0 top-0 h-[3px] ${topLineClass[alertsTone]}`} />

          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconCircleClass[alertsTone]}`}>
                <AlertTriangle className="w-4 h-4" />
              </span>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/75 leading-tight">
                <span>CTS RFS Alerts</span>
                {alertsCount > 0 && (
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      criticalAlertsCount > 0
                        ? `bg-red-500 ${hasUnacknowledgedAlerts ? 'attention-dot-blink-critical' : ''}`
                        : `bg-orange-400 ${hasUnacknowledgedAlerts ? 'attention-dot-blink-major' : ''}`
                    }`}
                  />
                )}
              </span>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`text-[32px] leading-none font-bold tabular-nums tracking-tight ${
                    criticalAlertsCount > 0
                      ? 'text-red-400'
                      : alertsCount > 0
                      ? 'text-orange-300'
                      : 'text-white'
                  }`}
                >
                  {alertsCount}
                </span>
                {alertsCount === 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>All Clear</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80 truncate">
                    <span className="truncate">
                      {`${criticalAlertsCount} Crit · ${majorAlertsCount} Maj`}
                    </span>
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-white/65 truncate">
                Major ≤30d · Critical ≤14d / Past RFS
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-medium text-[#2DD4BF] group-hover:text-teal-200 transition-colors duration-150">
            <span>{activeCard === 'rfs-alerts' ? 'Hide' : 'View'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </button>

        {/* Card 4: Avg Milestone Completion */}
        <button
          id="card-cts-kpi-avg-milestone"
          type="button"
          onClick={() => toggleCard('avg-milestone')}
          className={`kpi-glass-card relative overflow-hidden p-5 min-h-[176px] flex flex-col justify-between text-left cursor-pointer group ${
            activeCard === 'avg-milestone' ? '!border-[#14B8A6]/75 ring-1 ring-[#14B8A6]/45' : ''
          }`}
        >
          <span className={`absolute inset-x-0 top-0 h-[3px] ${topLineClass[milestoneTone]}`} />

          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconCircleClass[milestoneTone]}`}>
                <TrendingUp className="w-4 h-4" />
              </span>
              <span className="text-[12px] font-medium text-white/70 leading-tight">
                Avg Milestone
              </span>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[32px] leading-none font-bold text-white tabular-nums tracking-tight">
                  {kpiStats.avgMilestonePct}%
                </span>
                <span className="text-xs font-medium text-white/65 tabular-nums">
                  {projects.length} site{projects.length !== 1 ? 's' : ''}
                </span>
              </div>
              <div className="mt-2.5 w-full h-1.5 bg-white/12 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full teal-progress-glow transition-all duration-300"
                  style={{ width: `${kpiStats.avgMilestonePct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-medium text-[#2DD4BF] group-hover:text-teal-200 transition-colors duration-150">
            <span>{activeCard === 'avg-milestone' ? 'Hide' : 'View'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </button>

        {/* Card 5: Contractor EOT Submissions (Pending Approval Only) */}
        <button
          id="card-cts-kpi-eot"
          type="button"
          onClick={() => {
            if (pendingEotCount > 0) {
              setActiveCard(null);
              setIsEotPanelExpanded((prev) => !prev);
            } else {
              toggleCard('eot-submissions');
            }
          }}
          aria-expanded={pendingEotCount > 0 ? isEotPanelExpanded : activeCard === 'eot-submissions'}
          className={`kpi-glass-card relative overflow-hidden p-5 min-h-[176px] flex flex-col justify-between text-left cursor-pointer group ${
            (pendingEotCount > 0 && isEotPanelExpanded) || activeCard === 'eot-submissions'
              ? '!border-[#14B8A6]/75 ring-1 ring-[#14B8A6]/45'
              : ''
          }`}
        >
          <span className={`absolute inset-x-0 top-0 h-[3px] ${topLineClass[eotTone]}`} />

          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconCircleClass[eotTone]}`}>
                <CalendarClock className="w-4 h-4" />
              </span>
              <span className="text-[12px] font-medium text-white/70 leading-tight">
                Pending EOT
              </span>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[32px] leading-none font-bold text-white tabular-nums tracking-tight">
                  {pendingEotCount}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/75 shrink-0">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      pendingEotCount > 0
                        ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                        : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                    }`}
                  />
                  <span>{pendingEotCount > 0 ? `${pendingEotCount} Pending` : 'All Clear'}</span>
                </span>
              </div>
              <p className="mt-2 text-xs text-white/65 truncate">
                {pendingEotCount > 0
                  ? 'Awaiting CTS approval'
                  : 'No pending EOT approvals'}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-medium text-[#2DD4BF] group-hover:text-teal-200 transition-colors duration-150">
            <span>
              {pendingEotCount > 0
                ? isEotPanelExpanded
                  ? 'Hide'
                  : 'View'
                : activeCard === 'eot-submissions'
                ? 'Hide'
                : 'View'}
            </span>
            {pendingEotCount > 0 ? (
              isEotPanelExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )
            ) : (
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            )}
          </div>
        </button>
      </div>

      {/* Expandable Detail Drawer for Selected Top Card (Solid Light Surface for Readability) */}
      {activeCard && (
        <div
          id="cts-kpi-detail-card"
          className="solid-surface text-slate-900 overflow-hidden"
        >
          <div className="px-5 py-3.5 bg-[#F7F9FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-slate-800">
                {activeCard === 'open-po' && `Open PO Projects (${kpiStats.openPoProjects.length}) — ${kpiStats.formattedOpenPoTotal}`}
                {activeCard === 'overdue-stages' && `Past-Deadline Work Milestone Stages (${kpiStats.overdueStageItems.length})`}
                {activeCard === 'rfs-alerts' && `CTS RFS Target Alerts (${alerts.length} · ${criticalAlertsCount} Critical / ${majorAlertsCount} Major)`}
                {activeCard === 'avg-milestone' && `Avg Work Milestone Completion Breakdown (${kpiStats.avgMilestonePct}%)`}
                {activeCard === 'eot-submissions' && `Pending EOT Approvals (${eotStats.pendingCount})`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {activeCard === 'rfs-alerts' && alerts.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={onFilterToRfsAlerts}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150"
                  >
                    <Filter className="w-3.5 h-3.5 text-slate-500" />
                    <span>Filter Project List</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAlertsDrawer}
                    className="px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold flex items-center gap-1 transition-colors duration-150"
                  >
                    <span>Open Alerts Drawer</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/70 transition-colors duration-150"
                title="Close detail card"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-5">
            {/* Open PO Detail Table */}
            {activeCard === 'open-po' && (
              kpiStats.openPoProjects.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">No Open PO projects found.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1">
                  {kpiStats.openPoProjects.map(({ project, poSummary }) => (
                    <div
                      key={project.id}
                      onClick={() => onOpenDetails(project)}
                      className="p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 cursor-pointer transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-extrabold text-slate-900">{project.code}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            {poSummary.poStatus}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-700 line-clamp-1">{project.name}</p>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span className="truncate">{project.contractor}</span>
                          <span className="font-bold text-emerald-700 shrink-0">{poSummary.formattedTotal}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span>PO: {project.poNumber || '-'}</span>
                          <span>RFS: {project.ctsRfsDate || '-'}</span>
                        </div>
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-blue-700">
                        <span>Open Project Detail</span>
                        <ExternalLink className="w-3 h-3" />
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Overdue Milestone Stages Detail */}
            {activeCard === 'overdue-stages' && (
              kpiStats.overdueStageItems.length === 0 ? (
                <p className="text-xs text-emerald-700 font-semibold text-center py-4">
                  All work milestone stages are within their target deadlines.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {kpiStats.overdueStageItems.map((item) => (
                    <div
                      key={`${item.project.id}-${item.stage}`}
                      className="p-3 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-slate-900">{item.project.code}</span>
                          <span className="text-xs font-semibold text-slate-700 truncate">{item.project.name}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            {item.stage} ({item.percentage}%)
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-3 flex-wrap">
                          <span className="flex items-center gap-1 text-rose-700 font-semibold">
                            <Calendar className="w-3 h-3" />
                            <span>Stage Deadline: {item.targetDeadline}</span>
                          </span>
                          <span>Contractor: {item.project.contractor}</span>
                          <span>District: {item.project.region}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenDetails(item.project)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDailyUpdate(item.project, item.stage)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <ClipboardCheck className="w-3 h-3" />
                          <span>Update</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* CTS RFS Alerts Detail */}
            {activeCard === 'rfs-alerts' && (
              alerts.length === 0 ? (
                <p className="text-xs text-emerald-700 font-semibold text-center py-4">
                  No active CTS RFS Target alerts. All sites are more than 30 days ahead of CTS RFS Date or already completed.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {alerts.map((alert) => {
                    const project = projectById.get(alert.projectId);
                    const isCritical = alert.severity === 'critical';
                    return (
                      <div
                        key={alert.id}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          isCritical ? 'border-rose-200 bg-rose-50/60' : 'border-amber-200 bg-amber-50/50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black text-white ${
                                isCritical ? 'bg-rose-600' : 'bg-amber-600'
                              }`}
                            >
                              {isCritical ? 'CRITICAL' : 'MAJOR'}
                            </span>
                            <span className="text-xs font-black text-slate-900">{alert.projectCode}</span>
                            <span className="text-xs font-semibold text-slate-700 truncate">{alert.projectName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                alert.daysLateOrRemaining < 0
                                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                  : 'bg-white text-slate-700 border border-slate-300'
                              }`}
                            >
                              {alert.daysLateOrRemaining < 0
                                ? `${Math.abs(alert.daysLateOrRemaining)}d overdue`
                                : alert.daysLateOrRemaining === 0
                                ? 'Due today'
                                : `${alert.daysLateOrRemaining}d left`}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1">{alert.message}</p>
                        </div>
                        {project && (
                          <button
                            type="button"
                            onClick={() => onOpenDetails(project)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-[11px] font-bold flex items-center gap-1 shrink-0 self-start sm:self-center"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Project Detail</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* Avg Milestone Breakdown Detail */}
            {activeCard === 'avg-milestone' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {kpiStats.stageAverages.map((item) => (
                    <div
                      key={item.stage}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[11px] font-bold text-slate-700 truncate" title={item.stage}>
                          {item.label}
                        </span>
                        <span className="text-xs font-black text-slate-900">{item.avgPct}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${item.avgPct}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State if EOT drawer clicked with 0 pending submissions */}
            {activeCard === 'eot-submissions' && eotStats.pendingCount === 0 && (
              <p className="text-xs text-slate-500 text-center py-4">
                No Extension of Time (EOT) submissions pending CTS approval.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Contractor EOT Submissions & Approval Card (Pending Approval EOTs ONLY + Collapsible/Closable) */}
      {eotStats.pendingItems.length > 0 && (
        <div
          id="cts-eot-submissions-card"
          className="solid-surface text-slate-900 overflow-hidden"
        >
          <div
            className={`px-5 py-3.5 bg-[#F7F9FC] flex flex-wrap items-center justify-between gap-3 ${
              isEotPanelExpanded ? 'border-b border-slate-200' : ''
            }`}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-9 h-9 rounded-full bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <CalendarClock className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Contractor EOT Submissions &amp; Approval
                  </h3>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    <span>{eotStats.pendingCount} Pending CTS Approval</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review, approve or reject pending contractor EOT requests, and generate official EOT PDF reports.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isEotPanelExpanded ? (
                <button
                  id="btn-cts-collapse-eot-panel"
                  type="button"
                  onClick={() => setIsEotPanelExpanded(false)}
                  className="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                  title="Collapse EOT detail"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Close</span>
                </button>
              ) : (
                <button
                  id="btn-cts-expand-eot-panel"
                  type="button"
                  onClick={() => {
                    setActiveCard(null);
                    setIsEotPanelExpanded(true);
                  }}
                  className="h-9 px-4 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors duration-150 cursor-pointer"
                >
                  <span>Show EOT Detail ({eotStats.pendingCount})</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {isEotPanelExpanded && (
            <>
              <div className="p-4 space-y-3 max-h-[420px] overflow-y-auto">
                {eotStats.pendingItems.map(({ project, eot }) => {
                  const targetApprovedDate = reviewApprovedDates[eot.id] ?? eot.requestedNewRfsDate;
                  const targetRemarks = reviewRemarks[eot.id] ?? '';

                  return (
                    <div
                      key={eot.id}
                      className="p-3.5 rounded-xl border bg-amber-50/35 border-amber-200 space-y-2.5"
                    >
                      <div className="flex items-start justify-between flex-wrap gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                              {project.code}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900">
                              {project.name}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">
                              {eot.contractor}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white text-slate-800 border border-slate-300 font-mono text-[10px] font-bold">
                              {eot.eotRefNo}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getEotStatusBadgeClass(
                                eot.status
                              )}`}
                            >
                              {eot.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 flex items-center gap-3 flex-wrap">
                            <span>
                              Category: <strong className="text-slate-800">{eot.justificationCategory}</strong>
                            </span>
                            <span>
                              Submitted: <strong className="text-slate-800">{eot.submittedDate}</strong> by{' '}
                              <strong className="text-slate-800">{eot.submittedBy}</strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            id={`btn-cts-generate-eot-pdf-${eot.id}`}
                            type="button"
                            onClick={() => generateEotPdf(project, eot)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors shadow-xs"
                            title="Generate EOT PDF"
                          >
                            <Download className="w-3 h-3" />
                            <span>Generate EOT PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDetails(project)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Detail</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white p-2.5 rounded-lg border border-slate-200 text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Current / Original RFS Date
                          </span>
                          <span className="font-mono font-bold text-slate-800">
                            {eot.currentRfsDate || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-amber-600 block">
                            Requested New RFS Date
                          </span>
                          <span className="font-mono font-bold text-amber-800">
                            {eot.requestedNewRfsDate}{' '}
                            {eot.extensionDays > 0 && (
                              <span className="text-[10px]">(+{eot.extensionDays} days)</span>
                            )}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Approval Status
                          </span>
                          <span className="font-semibold text-amber-800">
                            {eot.status}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs text-slate-700 space-y-1">
                        <p>
                          <strong className="text-slate-900">Justification:</strong> {eot.detailedJustification}
                        </p>
                        {eot.mitigationPlan && (
                          <p className="text-[11px] text-slate-600">
                            <strong>Mitigation Plan:</strong> {eot.mitigationPlan}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-amber-200 flex flex-wrap items-end justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                              New Approved RFS Date
                            </label>
                            <input
                              type="date"
                              value={targetApprovedDate}
                              onChange={(e) =>
                                setReviewApprovedDates((prev) => ({
                                  ...prev,
                                  [eot.id]: e.target.value
                                }))
                              }
                              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-slate-900"
                            />
                          </div>
                          <div className="flex-1 min-w-[180px]">
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                              CTS Review Remarks (Optional)
                            </label>
                            <input
                              type="text"
                              value={targetRemarks}
                              onChange={(e) =>
                                setReviewRemarks((prev) => ({
                                  ...prev,
                                  [eot.id]: e.target.value
                                }))
                              }
                              placeholder="Optional remarks for contractor..."
                              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            id={`btn-cts-approve-eot-${eot.id}`}
                            type="button"
                            onClick={() =>
                              onReviewEot(
                                project.id,
                                eot.id,
                                'Approved',
                                targetApprovedDate,
                                targetRemarks
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 shadow-xs transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve EOT</span>
                          </button>
                          <button
                            id={`btn-cts-reject-eot-${eot.id}`}
                            type="button"
                            onClick={() =>
                              onReviewEot(
                                project.id,
                                eot.id,
                                'Rejected',
                                undefined,
                                targetRemarks
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 shadow-xs transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject EOT</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="px-5 py-2.5 bg-amber-50/50 border-t border-amber-200 flex justify-end">
                <button
                  id="btn-cts-collapse-eot-panel-footer"
                  type="button"
                  onClick={() => setIsEotPanelExpanded(false)}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Collapse EOT Detail</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
