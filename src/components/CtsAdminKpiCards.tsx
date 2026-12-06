import React, { useState, useMemo } from 'react';
import {
  TelecomProject,
  MilestoneStage,
  WorkStageAlert,
  FinanceUploadedPo,
  GreenbookStatus
} from '../types';
import {
  formatRmCurrency,
  parsePoAmount,
  formatPoDocSize
} from '../utils/poUtils';
import { getEotStatusBadgeClass } from '../utils/eotUtils';
import { generateEotPdf } from '../utils/eotPdfGenerator';
import {
  GREENBOOK_FLOW_STEPS,
  collectGreenbookSubmissions,
  getGreenbookFlowStepIndex,
  getGreenbookStatusBadgeClass
} from '../utils/greenbookUtils';
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronRight,
  X,
  ExternalLink,
  Filter,
  CalendarClock,
  CheckCircle2,
  XCircle,
  Download,
  ChevronDown,
  ChevronUp,
  BellRing,
  FilePlus2,
  PlusCircle,
  BookOpenCheck,
  FileText,
  Send
} from 'lucide-react';

interface CtsAdminKpiCardsProps {
  projects: TelecomProject[];
  alerts: WorkStageAlert[];
  financePos?: FinanceUploadedPo[];
  onOpenDetails: (project: TelecomProject) => void;
  onOpenDailyUpdate: (project: TelecomProject, stage?: MilestoneStage) => void;
  onOpenAlertsDrawer: () => void;
  onFilterToRfsAlerts: () => void;
  onCreateProjectFromPo?: (financePoId: string) => void;
  onReviewEot: (
    projectId: string,
    eotId: string,
    decision: 'Approved' | 'Rejected',
    approvedNewRfsDate?: string,
    decisionRemarks?: string
  ) => void;
  onReviewGreenbook?: (
    projectId: string,
    greenbookId: string,
    newStatus: GreenbookStatus,
    remarks?: string
  ) => void;
  acknowledgedAlertIds?: Set<string>;
  acknowledgedOverdueKeys?: Set<string>;
  acknowledgedFinancePoIds?: Set<string>;
  acknowledgedGreenbookIds?: Set<string>;
  onAcknowledgeAlerts?: (alertIds: string[]) => void;
  onAcknowledgeOverdue?: (keys: string[]) => void;
  onAcknowledgeFinancePos?: (poIds: string[]) => void;
  onAcknowledgeGreenbooks?: (greenbookIds: string[]) => void;
}

type CtsKpiKey =
  | 'new-po-issuance'
  | 'greenbook-claims'
  | 'rfs-alerts'
  | 'eot-submissions';

export const CtsAdminKpiCards: React.FC<CtsAdminKpiCardsProps> = ({
  projects,
  alerts,
  financePos = [],
  onOpenDetails,
  onOpenAlertsDrawer,
  onFilterToRfsAlerts,
  onCreateProjectFromPo,
  onReviewEot,
  onReviewGreenbook,
  acknowledgedAlertIds,
  acknowledgedFinancePoIds,
  acknowledgedGreenbookIds,
  onAcknowledgeAlerts,
  onAcknowledgeFinancePos,
  onAcknowledgeGreenbooks
}) => {
  const [activeCard, setActiveCard] = useState<CtsKpiKey | null>(null);
  const [isEotPanelExpanded, setIsEotPanelExpanded] = useState<boolean>(false);
  const [reviewApprovedDates, setReviewApprovedDates] = useState<Record<string, string>>({});
  const [reviewRemarks, setReviewRemarks] = useState<Record<string, string>>({});
  const [greenbookRemarks, setGreenbookRemarks] = useState<Record<string, string>>({});
  const [greenbookFilter, setGreenbookFilter] = useState<string>('ALL');

  const newIssuedPos = useMemo(() => {
    return (financePos || [])
      .filter((fp) => !fp.linkedProjectId)
      .sort((a, b) =>
        (b.uploadedAt || b.poDate || '').localeCompare(a.uploadedAt || a.poDate || '')
      );
  }, [financePos]);

  const newIssuedPoTotalAmount = useMemo(
    () => newIssuedPos.reduce((acc, fp) => acc + parsePoAmount(fp.poTotalValue), 0),
    [newIssuedPos]
  );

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

  const greenbookStats = useMemo(() => {
    const items = collectGreenbookSubmissions(projects);
    const newlySubmitted = items.filter((i) => i.submission.status === 'Submitted to CTS');
    const inVerification = items.filter((i) => i.submission.status === 'Under CTS Verification');
    const forwardedToFinance = items.filter(
      (i) => i.submission.status === 'Approved & Forwarded to Finance'
    );
    const paid = items.filter((i) => i.submission.status === 'Finance Received / Paid');
    const returned = items.filter((i) => i.submission.status === 'Returned to Contractor');
    return { items, newlySubmitted, inVerification, forwardedToFinance, paid, returned };
  }, [projects]);

  const filteredGreenbooks = useMemo(() => {
    if (greenbookFilter === 'ALL') return greenbookStats.items;
    return greenbookStats.items.filter((i) => i.submission.status === greenbookFilter);
  }, [greenbookStats.items, greenbookFilter]);

  const alertsCount = alerts.length;
  const pendingEotCount = eotStats.pendingCount;
  const newPoCount = newIssuedPos.length;
  const newGreenbookCount = greenbookStats.newlySubmitted.length;
  const totalGreenbookCount = greenbookStats.items.length;

  const hasUnacknowledgedAlerts =
    alertsCount > 0 &&
    (!acknowledgedAlertIds || alerts.some((a) => !acknowledgedAlertIds.has(a.id)));

  const hasUnacknowledgedNewPos =
    newPoCount > 0 &&
    (!acknowledgedFinancePoIds || newIssuedPos.some((po) => !acknowledgedFinancePoIds.has(po.id)));

  const hasUnacknowledgedGreenbooks =
    newGreenbookCount > 0 &&
    (!acknowledgedGreenbookIds ||
      greenbookStats.newlySubmitted.some((item) => !acknowledgedGreenbookIds.has(item.submission.id)));

  const toggleCard = (key: CtsKpiKey) => {
    if (key === 'rfs-alerts' && alerts.length > 0) {
      onAcknowledgeAlerts?.(alerts.map((a) => a.id));
    }
    if (key === 'new-po-issuance' && newIssuedPos.length > 0) {
      onAcknowledgeFinancePos?.(newIssuedPos.map((po) => po.id));
    }
    if (key === 'greenbook-claims' && greenbookStats.newlySubmitted.length > 0) {
      onAcknowledgeGreenbooks?.(greenbookStats.newlySubmitted.map((item) => item.submission.id));
    }
    setActiveCard((prev) => (prev === key ? null : key));
  };

  const newPoTone = newPoCount > 0 ? 'emerald' : 'teal';
  const greenbookTone = newGreenbookCount > 0 ? 'emerald' : greenbookStats.inVerification.length > 0 ? 'amber' : 'teal';
  const alertsTone =
    criticalAlertsCount > 0 ? 'red' : alertsCount > 0 ? 'amber' : 'emerald';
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
      {/* 4 Focused Executive Glass KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Card 2: New PO Issuance (From Finance Upload) */}
        <button
          id="card-cts-kpi-new-po-issuance"
          type="button"
          onClick={() => toggleCard('new-po-issuance')}
          className={`kpi-glass-card relative overflow-hidden p-5 min-h-[176px] flex flex-col justify-between text-left cursor-pointer group ${
            newPoCount > 0
              ? `!border-emerald-400/90 !bg-emerald-500/14 hover:!border-emerald-300 ${
                  hasUnacknowledgedNewPos
                    ? 'attention-pulse-emerald'
                    : 'attention-glow-steady-emerald'
                }`
              : ''
          } ${
            activeCard === 'new-po-issuance' ? 'ring-1 ring-emerald-400/75' : ''
          }`}
        >
          <span className={`absolute inset-x-0 top-0 h-[3px] ${topLineClass[newPoTone]}`} />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconCircleClass[newPoTone]}`}>
                  {newPoCount > 0 ? <BellRing className="w-4 h-4" /> : <FilePlus2 className="w-4 h-4" />}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/80 leading-tight">
                  <span>New PO Issuance</span>
                  {newPoCount > 0 && (
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full bg-emerald-400 shrink-0 ${
                        hasUnacknowledgedNewPos ? 'attention-dot-blink' : ''
                      }`}
                    />
                  )}
                </span>
              </div>
              {newPoCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-400 text-slate-950 text-[9.5px] font-black tracking-wider uppercase shrink-0">
                  NEW
                </span>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`text-[32px] leading-none font-bold tabular-nums tracking-tight ${
                    newPoCount > 0 ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {newPoCount}
                </span>
                {newPoCount > 0 ? (
                  <span className="text-xs font-semibold text-emerald-300 truncate tabular-nums">
                    {formatRmCurrency(newIssuedPoTotalAmount)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Up to Date</span>
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-white/70 truncate">
                {newPoCount > 0
                  ? `From Finance: ${newIssuedPos[0].poNumber}${newIssuedPos[0].siteName ? ` · ${newIssuedPos[0].siteName}` : ''}`
                  : 'No new Finance PO pending'}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-medium text-emerald-300 group-hover:text-emerald-200 transition-colors duration-150">
            <span>{activeCard === 'new-po-issuance' ? 'Hide' : newPoCount > 0 ? 'Review New PO' : 'View'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </button>

        {/* Card 2: Greenbook / Final Claim Registrations (From Contractor Portals) */}
        <button
          id="card-cts-kpi-greenbook"
          type="button"
          onClick={() => toggleCard('greenbook-claims')}
          className={`kpi-glass-card relative overflow-hidden p-5 min-h-[176px] flex flex-col justify-between text-left cursor-pointer group ${
            newGreenbookCount > 0
              ? `!border-emerald-400/90 !bg-emerald-500/14 hover:!border-emerald-300 ${
                  hasUnacknowledgedGreenbooks
                    ? 'attention-pulse-emerald'
                    : 'attention-glow-steady-emerald'
                }`
              : ''
          } ${
            activeCard === 'greenbook-claims' ? 'ring-1 ring-emerald-400/75' : ''
          }`}
        >
          <span className={`absolute inset-x-0 top-0 h-[3px] ${topLineClass[greenbookTone]}`} />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconCircleClass[greenbookTone]}`}>
                  {newGreenbookCount > 0 ? <BellRing className="w-4 h-4" /> : <BookOpenCheck className="w-4 h-4" />}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/80 leading-tight">
                  <span>Greenbook / Final Claim</span>
                  {newGreenbookCount > 0 && (
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full bg-emerald-400 shrink-0 ${
                        hasUnacknowledgedGreenbooks ? 'attention-dot-blink' : ''
                      }`}
                    />
                  )}
                </span>
              </div>
              {newGreenbookCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-400 text-slate-950 text-[9.5px] font-black tracking-wider uppercase shrink-0">
                  NEW
                </span>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`text-[32px] leading-none font-bold tabular-nums tracking-tight ${
                    newGreenbookCount > 0 ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {newGreenbookCount > 0 ? newGreenbookCount : totalGreenbookCount}
                </span>
                {newGreenbookCount > 0 ? (
                  <span className="text-xs font-semibold text-emerald-300 truncate">
                    {newGreenbookCount} New · {totalGreenbookCount} Total
                  </span>
                ) : totalGreenbookCount > 0 ? (
                  <span className="text-xs font-semibold text-teal-300 truncate">
                    {greenbookStats.forwardedToFinance.length + greenbookStats.paid.length} To Finance
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>None Pending</span>
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-white/70 truncate">
                {newGreenbookCount > 0
                  ? `${greenbookStats.newlySubmitted[0].project.code} · ${greenbookStats.newlySubmitted[0].submission.poNumber}`
                  : totalGreenbookCount > 0
                  ? `${greenbookStats.inVerification.length} Verifying · ${greenbookStats.returned.length} Returned`
                  : 'Awaiting contractor Greenbook'}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-medium text-emerald-300 group-hover:text-emerald-200 transition-colors duration-150">
            <span>
              {activeCard === 'greenbook-claims'
                ? 'Hide'
                : newGreenbookCount > 0
                ? 'Review New Greenbook'
                : 'View Flow'}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </button>

        {/* Card 2: CTS RFS Alerts */}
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

        {/* Card 3: Contractor EOT Submissions (Pending Approval Only) */}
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
                {activeCard === 'new-po-issuance' && `New PO Issuance Uploaded from Finance (${newIssuedPos.length}) — ${formatRmCurrency(newIssuedPoTotalAmount)}`}
                {activeCard === 'greenbook-claims' && `Greenbook / Final Claim Registrations (${greenbookStats.items.length} Total · ${newGreenbookCount} New)`}
                {activeCard === 'rfs-alerts' && `CTS RFS Target Alerts (${alerts.length} · ${criticalAlertsCount} Critical / ${majorAlertsCount} Major)`}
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
            {/* New PO Issuance (Uploaded from Finance) Detail */}
            {activeCard === 'new-po-issuance' && (
              newIssuedPos.length === 0 ? (
                <p className="text-xs text-emerald-700 font-semibold text-center py-4">
                  No new Finance PO uploads waiting for project assignment.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1">
                  {newIssuedPos.map((po) => (
                    <div
                      key={po.id}
                      className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold font-mono text-slate-900 truncate">
                            {po.poNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white shrink-0">
                            New PO
                          </span>
                        </div>
                        {po.siteName && (
                          <p className="text-xs font-bold text-slate-900 line-clamp-1">
                            {po.siteName}
                          </p>
                        )}
                        {po.linkName && (
                          <p className="text-[11px] text-slate-600 line-clamp-1">
                            Link: {po.linkName}
                          </p>
                        )}
                        <div className="pt-1 flex items-center justify-between text-[11px]">
                          <span className="text-slate-600 truncate">{po.vendor || 'Vendor TBD'}</span>
                          <span className="font-extrabold text-emerald-700 shrink-0 tabular-nums">
                            {po.poTotalValue || 'RM 0'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                          <span>PO Date: {po.poDate || '-'}</span>
                          <span>RFS: {po.rfsDate || '-'}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Uploaded by {po.uploadedBy || 'Finance'}
                        </div>
                      </div>
                      {onCreateProjectFromPo && (
                        <button
                          type="button"
                          onClick={() => onCreateProjectFromPo(po.id)}
                          className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          <span>Create Project with this PO</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Greenbook / Final Claim Review & Approval Flow Detail */}
            {activeCard === 'greenbook-claims' && (
              <div className="space-y-3">
                {/* Filter Tabs */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { key: 'ALL', label: `All (${greenbookStats.items.length})` },
                    { key: 'Submitted to CTS', label: `New Registered (${greenbookStats.newlySubmitted.length})` },
                    { key: 'Under CTS Verification', label: `CTS Verification (${greenbookStats.inVerification.length})` },
                    { key: 'Approved & Forwarded to Finance', label: `Sent to Finance (${greenbookStats.forwardedToFinance.length})` },
                    { key: 'Finance Received / Paid', label: `Finance Received (${greenbookStats.paid.length})` },
                    { key: 'Returned to Contractor', label: `Returned (${greenbookStats.returned.length})` }
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setGreenbookFilter(tab.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        greenbookFilter === tab.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {filteredGreenbooks.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    No Greenbook / Final Claim submissions in this stage yet. Contractors can submit Greenbook / Final Claims from any Contractor Portal.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {filteredGreenbooks.map(({ project, submission }) => {
                      const activeStepIdx = getGreenbookFlowStepIndex(submission.status);
                      const isReturned = submission.status === 'Returned to Contractor';
                      const isNew = submission.status === 'Submitted to CTS';
                      const draftNote = greenbookRemarks[submission.id] ?? submission.ctsRemarks ?? '';

                      return (
                        <div
                          key={submission.id}
                          className={`p-3.5 rounded-xl border space-y-2.5 ${
                            isNew
                              ? 'bg-emerald-50/50 border-emerald-300'
                              : isReturned
                              ? 'bg-rose-50/40 border-rose-200'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between flex-wrap gap-2">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isNew && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-black uppercase">
                                    NEW
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                                  {submission.greenbookRefNo}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-bold">
                                  To: {submission.submittedTo || 'CTS Project'}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    submission.targetType === 'VO_PO'
                                      ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                      : 'bg-slate-100 text-slate-800 border-slate-200'
                                  }`}
                                >
                                  {submission.targetType === 'VO_PO' ? '+VO PO' : 'Base PO'}: {submission.poNumber}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getGreenbookStatusBadgeClass(
                                    submission.status
                                  )}`}
                                >
                                  {submission.status}
                                </span>
                              </div>

                              <div className="text-xs font-extrabold text-slate-900">
                                [{project.code}] {project.name}
                              </div>

                              <div className="text-[11px] text-slate-600 flex items-center gap-3 flex-wrap">
                                <span>
                                  Contractor: <strong className="text-slate-800">{submission.contractor}</strong>
                                </span>
                                <span>
                                  Submitted: <strong className="text-slate-800">{submission.submittedDate}</strong> by{' '}
                                  <strong className="text-slate-800">{submission.submittedBy}</strong>
                                </span>
                                {submission.documentName && (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                    <FileText className="w-3 h-3" />
                                    <span>
                                      {submission.documentName}
                                      {submission.documentSizeBytes
                                        ? ` (${formatPoDocSize(submission.documentSizeBytes)})`
                                        : ''}
                                    </span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {submission.documentDataUrl && (
                                <a
                                  href={submission.documentDataUrl}
                                  download={submission.documentName || `${submission.greenbookRefNo}.pdf`}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Doc</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenDetails(project)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Project Detail</span>
                              </button>
                            </div>
                          </div>

                          {/* 4-Step Flow Indicator */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {GREENBOOK_FLOW_STEPS.map((step, idx) => {
                              const isCompleted = !isReturned && activeStepIdx >= idx;
                              const isCurrent = !isReturned && activeStepIdx === idx;
                              return (
                                <div
                                  key={step.key}
                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 ${
                                    isReturned && idx === 0
                                      ? 'bg-rose-100 border-rose-300 text-rose-900'
                                      : isCurrent
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : isCompleted
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : 'bg-slate-50 border-slate-200 text-slate-400'
                                  }`}
                                >
                                  <span>{idx + 1}.</span>
                                  <span className="truncate">{step.label}</span>
                                </div>
                              );
                            })}
                          </div>

                          {submission.remarks && (
                            <p className="text-[11px] text-slate-600 bg-white/80 px-2.5 py-1.5 rounded-lg border border-slate-100">
                              <strong className="text-slate-800">Contractor Remarks:</strong> {submission.remarks}
                            </p>
                          )}

                          {submission.financeRemarks && (
                            <p className="text-[11px] text-teal-800 bg-teal-50/70 px-2.5 py-1.5 rounded-lg border border-teal-200">
                              <strong>Finance Note ({submission.financeReceivedBy || 'Finance'}):</strong>{' '}
                              {submission.financeRemarks}
                            </p>
                          )}

                          {/* CTS Verification / Forward to Finance Controls */}
                          {onReviewGreenbook && submission.status !== 'Finance Received / Paid' && (
                            <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                              <input
                                type="text"
                                value={draftNote}
                                onChange={(e) =>
                                  setGreenbookRemarks((prev) => ({
                                    ...prev,
                                    [submission.id]: e.target.value
                                  }))
                                }
                                placeholder="CTS verification or return remarks..."
                                className="flex-1 min-w-[200px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                              />
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {submission.status === 'Submitted to CTS' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onReviewGreenbook(
                                        project.id,
                                        submission.id,
                                        'Under CTS Verification',
                                        draftNote
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Verify (In Review)
                                  </button>
                                )}
                                {submission.status !== 'Approved & Forwarded to Finance' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onReviewGreenbook(
                                        project.id,
                                        submission.id,
                                        'Approved & Forwarded to Finance',
                                        draftNote
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>Approve &amp; Send to Finance</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onReviewGreenbook(
                                      project.id,
                                      submission.id,
                                      'Returned to Contractor',
                                      draftNote
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3 h-3" />
                                  <span>Return</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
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
