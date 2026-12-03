import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Search,
  X,
  Download,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Receipt,
  Building2,
  MapPin,
  Tag,
  ExternalLink,
  Layers,
  Award,
  BarChart3
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LabelList,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { TelecomProject } from '../types';
import { getProjectTypeMeta } from '../data/projectTypes';
import { getContractorBadgeClass, getContractorTheme } from '../data/contractors';
import { PROJECT_STATUS_OPTIONS, PROJECT_STATUS_METAS } from '../data/projectStatus';
import { computeFleetPoIssuanceSummary, computeProjectPoSummary, formatRmCurrency } from '../utils/poUtils';
import { evaluateProjectAlerts, evaluateRfsAlertForProject, MILESTONE_STAGES } from '../utils/alertEngine';
import { getEffectiveWayleave, getWayleaveStatusMeta } from '../utils/wayleaveUtils';
import { computeProjectEotImpact } from '../utils/eotUtils';
import type { DashboardRole } from './Navbar';

interface ManagementDashboardProps {
  projects: TelecomProject[];
  projectTypes: string[];
  contractors: string[];
  onOpenDetails: (project: TelecomProject) => void;
  onChangeDashboardRole?: (role: DashboardRole) => void;
  onOpenAlerts: () => void;
  acknowledgedAlertIds?: Set<string>;
  onAcknowledgeAlerts?: (alertIds: string[]) => void;
}

const HEALTH_COLORS: Record<string, string> = {
  Completed: '#10b981',
  'On Track': '#2563eb',
  Delayed: '#f59e0b',
  'Critical Overdue': '#e11d48'
};

function formatMonthShort(monthKey: string): string {
  if (!monthKey || !monthKey.includes('-')) return monthKey;
  const [y, m] = monthKey.split('-');
  const idx = parseInt(m, 10) - 1;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return idx >= 0 && idx < 12 ? `${names[idx]} ${y}` : monthKey;
}

export const ManagementDashboard: React.FC<ManagementDashboardProps> = ({
  projects,
  projectTypes,
  contractors,
  onOpenDetails,
  onChangeDashboardRole,
  onOpenAlerts,
  acknowledgedAlertIds,
  onAcknowledgeAlerts
}) => {
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [contractorFilter, setContractorFilter] = useState<string>('ALL');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [divisionFilter, setDivisionFilter] = useState<'ALL' | 'cts-project' | 'cts-network'>('ALL');

  const regions = useMemo(() => {
    return Array.from(new Set(projects.map((p) => p.region).filter(Boolean))).sort();
  }, [projects]);

  const handleTriggerSearch = () => {
    setAppliedSearch(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
  };

  // Filtered projects for executive slice
  const scopedProjects = useMemo(() => {
    const query = (appliedSearch || searchInput).trim().toLowerCase();
    return projects.filter((p) => {
      if (divisionFilter !== 'ALL' && (p.dashboardDivision || 'cts-project') !== divisionFilter) return false;
      if (typeFilter !== 'ALL' && p.projectType !== typeFilter) return false;
      if (contractorFilter !== 'ALL' && p.contractor !== contractorFilter) return false;
      if (regionFilter !== 'ALL' && p.region !== regionFilter) return false;
      if (query) {
        const hit =
          p.code.toLowerCase().includes(query) ||
          p.name.toLowerCase().includes(query) ||
          p.contractor.toLowerCase().includes(query) ||
          p.region.toLowerCase().includes(query) ||
          (p.projectType || '').toLowerCase().includes(query) ||
          (p.poNumber || '').toLowerCase().includes(query) ||
          p.leadTechnician.toLowerCase().includes(query);
        if (!hit) return false;
      }
      return true;
    });
  }, [projects, appliedSearch, searchInput, divisionFilter, typeFilter, contractorFilter, regionFilter]);

  // Executive KPIs
  const executiveKpis = useMemo(() => {
    const total = scopedProjects.length;
    const completedCount = scopedProjects.filter((p) => p.status === 'Completed' || p.overallProgress >= 100).length;
    const onTrackCount = scopedProjects.filter((p) => p.status === 'On Track').length;
    const delayedCount = scopedProjects.filter((p) => p.status === 'Delayed').length;
    const criticalOverdueCount = scopedProjects.filter((p) => p.status === 'Critical Overdue').length;

    const avgProgress =
      total > 0
        ? Math.round(scopedProjects.reduce((sum, p) => sum + p.overallProgress, 0) / total)
        : 0;

    const onScheduleRate =
      total > 0 ? Math.round(((completedCount + onTrackCount) / total) * 100) : 0;

    let criticalRfsAlerts = 0;
    let majorRfsAlerts = 0;
    scopedProjects.forEach((p) => {
      const rfs = evaluateRfsAlertForProject(p);
      if (rfs?.label === 'CRITICAL') criticalRfsAlerts += 1;
      else if (rfs?.label === 'MAJOR') majorRfsAlerts += 1;
    });

    const rfsReadyOrClosed = scopedProjects.filter(
      (p) =>
        p.projectStatus === '6_Integrated' ||
        p.projectStatus === '7_Handover to Operation' ||
        p.projectStatus === '8_Project Closed'
    ).length;

    const poSummary = computeFleetPoIssuanceSummary(scopedProjects);

    return {
      total,
      completedCount,
      onTrackCount,
      delayedCount,
      criticalOverdueCount,
      avgProgress,
      onScheduleRate,
      criticalRfsAlerts,
      majorRfsAlerts,
      rfsReadyOrClosed,
      poSummary
    };
  }, [scopedProjects]);

  // Monthly Delivery Chart: Actual Completion vs CTS Target RFS
  const monthlyChartData = useMemo(() => {
    const monthSet = new Set<string>();
    scopedProjects.forEach((p) => {
      if (p.ctsRfsDate && p.ctsRfsDate.length >= 7) monthSet.add(p.ctsRfsDate.slice(0, 7));
      const comp = p.actualCompletionDate || p.targetEndDate;
      if (comp && comp !== '-' && /^\d{4}-\d{2}/.test(comp)) monthSet.add(comp.slice(0, 7));
    });

    const sortedMonths = Array.from(monthSet).sort();
    return sortedMonths.map((mKey) => {
      const actualCompCount = scopedProjects.filter((p) => {
        const comp = p.actualCompletionDate || p.targetEndDate || '';
        return comp !== '-' && comp.slice(0, 7) === mKey;
      }).length;
      const ctsRfsCount = scopedProjects.filter(
        (p) => (p.ctsRfsDate || '').slice(0, 7) === mKey
      ).length;
      return {
        monthKey: mKey,
        monthLabel: formatMonthShort(mKey),
        actualCompCount,
        ctsRfsCount
      };
    });
  }, [scopedProjects]);

  // Health Donut Data
  const healthDistributionData = useMemo(() => {
    const counts: Record<string, number> = {
      Completed: 0,
      'On Track': 0,
      Delayed: 0,
      'Critical Overdue': 0
    };
    scopedProjects.forEach((p) => {
      counts[p.status] = (counts[p.status] || 0) + 1;
    });
    return Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([name, value]) => ({
        name,
        value,
        color: HEALTH_COLORS[name] || '#64748b'
      }));
  }, [scopedProjects]);

  // Lifecycle Funnel Counts (1..8)
  const lifecycleDistribution = useMemo(() => {
    return PROJECT_STATUS_OPTIONS.map((status) => {
      const count = scopedProjects.filter((p) => p.projectStatus === status).length;
      const pct = scopedProjects.length > 0 ? Math.round((count / scopedProjects.length) * 100) : 0;
      return {
        status,
        count,
        pct,
        meta: PROJECT_STATUS_METAS[status]
      };
    });
  }, [scopedProjects]);

  // Contractor Performance Scorecard
  const contractorScorecard = useMemo(() => {
    const activeContractors = Array.from(
      new Set([...contractors, ...scopedProjects.map((p) => p.contractor).filter(Boolean)])
    );

    return activeContractors
      .map((name) => {
        const list = scopedProjects.filter((p) => p.contractor === name);
        if (list.length === 0) return null;
        const avgProgress = Math.round(list.reduce((s, p) => s + p.overallProgress, 0) / list.length);
        const completed = list.filter((p) => p.status === 'Completed' || p.overallProgress >= 100).length;
        const atRisk = list.filter((p) => p.status === 'Delayed' || p.status === 'Critical Overdue').length;
        const criticalRfs = list.filter((p) => evaluateRfsAlertForProject(p)?.label === 'CRITICAL').length;
        const poSummary = computeFleetPoIssuanceSummary(list);
        const eotImpacts = list.map((p) => computeProjectEotImpact(p));
        const totalEotCount = eotImpacts.reduce((s, e) => s + e.totalEotCount, 0);
        const approvedEotCount = eotImpacts.reduce((s, e) => s + e.approvedEotCount, 0);
        const approvedExtensionDays = eotImpacts.reduce((s, e) => s + e.approvedExtensionDays, 0);
        const avgEotImpact = Math.round(
          eotImpacts.reduce((s, e) => s + e.eotScoreImpact, 0) / list.length
        );
        return {
          name,
          count: list.length,
          avgProgress,
          completed,
          atRisk,
          criticalRfs,
          totalEotCount,
          approvedEotCount,
          approvedExtensionDays,
          avgEotImpact,
          totalPoIssuance: poSummary.totalIssuanceAmount
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => b.count - a.count || b.avgProgress - a.avgProgress);
  }, [contractors, scopedProjects]);

  // Project Type Portfolio Mix
  const projectTypeMix = useMemo(() => {
    const activeTypes = Array.from(
      new Set([...projectTypes, ...scopedProjects.map((p) => p.projectType || '').filter(Boolean)])
    );
    return activeTypes
      .map((tp) => {
        const list = scopedProjects.filter((p) => p.projectType === tp);
        if (list.length === 0) return null;
        const avgProgress = Math.round(list.reduce((s, p) => s + p.overallProgress, 0) / list.length);
        const poSummary = computeFleetPoIssuanceSummary(list);
        return {
          type: tp,
          count: list.length,
          avgProgress,
          totalPo: poSummary.totalIssuanceAmount,
          meta: getProjectTypeMeta(tp)
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => b.count - a.count);
  }, [projectTypes, scopedProjects]);

  // Executive Priority Watchlist (RFS Critical/Major or Critical Overdue/Delayed sorted by urgency)
  const priorityWatchlist = useMemo(() => {
    return scopedProjects
      .map((p) => {
        const rfsAlert = evaluateRfsAlertForProject(p);
        const poSummary = computeProjectPoSummary(p);
        const urgencyRank =
          rfsAlert?.label === 'CRITICAL'
            ? 0
            : p.status === 'Critical Overdue'
            ? 1
            : rfsAlert?.label === 'MAJOR'
            ? 2
            : p.status === 'Delayed'
            ? 3
            : 4;
        return { project: p, rfsAlert, poSummary, urgencyRank };
      })
      .filter((item) => item.urgencyRank < 4)
      .sort((a, b) => a.urgencyRank - b.urgencyRank || a.project.overallProgress - b.project.overallProgress);
  }, [scopedProjects]);

  // Milestone Phase Averages
  const stageReadiness = useMemo(() => {
    return MILESTONE_STAGES.map((stage) => {
      const avg =
        scopedProjects.length > 0
          ? Math.round(
              scopedProjects.reduce((sum, p) => sum + (p.milestones[stage]?.percentage || 0), 0) /
                scopedProjects.length
            )
          : 0;
      const completedSites = scopedProjects.filter((p) => (p.milestones[stage]?.percentage || 0) >= 100).length;
      return { stage, avg, completedSites };
    });
  }, [scopedProjects]);

  // Executive Summary CSV Export
  const handleExportExecutiveCsv = () => {
    const headers = [
      'Division',
      'Code',
      'Project Name',
      'Project Type',
      'District',
      'Contractor',
      'PO Number',
      'Total PO Issuance (RM)',
      'Live Progress (%)',
      'Status Health',
      'Lifecycle Stage',
      'CTS RFS Date',
      'RFS Alert Level'
    ];
    const escapeCsv = (v: string | number) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = scopedProjects.map((p) => {
      const po = computeProjectPoSummary(p);
      const rfs = evaluateRfsAlertForProject(p);
      return [
        p.dashboardDivision === 'cts-network' ? 'CTS Project (Rollout)' : 'CTS Project',
        p.code,
        p.name,
        p.projectType || '',
        p.region,
        p.contractor,
        p.poNumber || 'N/A',
        po.totalAmount,
        `${p.overallProgress}%`,
        p.status,
        p.projectStatus || '',
        p.ctsRfsDate || '-',
        rfs ? rfs.label : 'CLEAR'
      ]
        .map(escapeCsv)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `management-executive-summary-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    Boolean(appliedSearch || searchInput) ||
    divisionFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    contractorFilter !== 'ALL' ||
    regionFilter !== 'ALL';

  return (
    <div className="space-y-6">
      {/* Executive Banner */}
      <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 rounded-2xl p-5 text-white shadow-md border border-indigo-800/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white p-1.5 shadow-md border border-white/80 flex items-center justify-center shrink-0">
            <img
              src="/cts-logo.png"
              alt="CTS Company Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/25 text-indigo-200 border border-indigo-400/30">
                <Briefcase className="w-3.5 h-3.5" />
                <span>Management Live Dashboard</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Real-Time Executive Oversight</span>
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Executive Portfolio Health, RFS Delivery &amp; Financial Exposure
            </h2>
            <p className="text-xs text-slate-300">
              Live strategic view synced across CTS Project, CTS Project (Rollout), Wayleave, Finance &amp; Contractors — covering Actual Completion vs. CTS Target RFS, contractor scorecards, escalations, and PO + VO commitments.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            id="btn-management-export-csv"
            type="button"
            onClick={handleExportExecutiveCsv}
            disabled={scopedProjects.length === 0}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Executive Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-indigo-600" />
            <select
              id="mgmt-filter-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            >
              <option value="ALL">All Project Types</option>
              {projectTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            <select
              id="mgmt-filter-contractor"
              value={contractorFilter}
              onChange={(e) => setContractorFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            >
              <option value="ALL">All Contractors</option>
              {contractors.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
            <select
              id="mgmt-filter-region"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            >
              <option value="ALL">All Sabah Districts</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                handleClearSearch();
                setDivisionFilter('ALL');
                setTypeFilter('ALL');
                setContractorFilter('ALL');
                setRegionFilter('ALL');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors"
            >
              Reset
            </button>
          )}
        </div>

        {/* Search Input + Search Button */}
        <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[320px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="input-mgmt-search"
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setAppliedSearch(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleTriggerSearch();
                }
              }}
              placeholder="Search site, project code, PO, contractor..."
              className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-hidden"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            id="btn-mgmt-search"
            type="button"
            onClick={handleTriggerSearch}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors flex items-center gap-1 shadow-xs shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>
        </div>
      </div>

      {/* 5 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Portfolio Completion</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="flex items-baseline justify-between mt-1.5">
            <span className="text-2xl font-black text-slate-900">{executiveKpis.avgProgress}%</span>
            <span className="text-xs font-bold text-slate-600">{executiveKpis.total} Sites</span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${executiveKpis.avgProgress}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">On-Schedule Health</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline justify-between mt-1.5">
            <span className="text-2xl font-black text-emerald-700">{executiveKpis.onScheduleRate}%</span>
            <span className="text-[11px] font-semibold text-slate-500">
              {executiveKpis.completedCount + executiveKpis.onTrackCount}/{executiveKpis.total} Healthy
            </span>
          </div>
          <span className="text-[11px] text-slate-500 block mt-1.5">
            {executiveKpis.completedCount} Completed • {executiveKpis.onTrackCount} On Track
          </span>
        </div>

        {(() => {
          const totalEscalations = executiveKpis.criticalRfsAlerts + executiveKpis.majorRfsAlerts;
          const scopedManagementAlerts = evaluateProjectAlerts(scopedProjects);
          const hasUnacknowledged =
            totalEscalations > 0 &&
            (!acknowledgedAlertIds ||
              scopedManagementAlerts.some((a) => !acknowledgedAlertIds.has(a.id)));
          const isCritical = executiveKpis.criticalRfsAlerts > 0;
          const isMajorOnly = !isCritical && executiveKpis.majorRfsAlerts > 0;

          return (
            <div
              onClick={() => {
                if (scopedManagementAlerts.length > 0) {
                  onAcknowledgeAlerts?.(scopedManagementAlerts.map((a) => a.id));
                }
                onOpenAlerts();
              }}
              className={`relative overflow-hidden rounded-xl border p-4 shadow-xs cursor-pointer transition-all ${
                isCritical
                  ? `bg-red-50/70 border-red-500 hover:border-red-600 ${
                      hasUnacknowledged
                        ? 'attention-pulse-critical'
                        : 'attention-glow-steady-critical'
                    }`
                  : isMajorOnly
                  ? `bg-orange-50/70 border-orange-500 hover:border-orange-600 ${
                      hasUnacknowledged
                        ? 'attention-pulse-major'
                        : 'attention-glow-steady-major'
                    }`
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              {totalEscalations > 0 && (
                <span
                  className={`absolute inset-x-0 top-0 h-[3px] ${
                    isCritical ? 'bg-red-500' : 'bg-orange-500'
                  }`}
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${
                    isCritical
                      ? 'text-red-700'
                      : isMajorOnly
                      ? 'text-orange-700'
                      : 'text-slate-600'
                  }`}
                >
                  <span>RFS Target Escalations</span>
                  {totalEscalations > 0 && (
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isCritical
                          ? `bg-red-500 ${hasUnacknowledged ? 'attention-dot-blink-critical' : ''}`
                          : `bg-orange-500 ${hasUnacknowledged ? 'attention-dot-blink-major' : ''}`
                      }`}
                    />
                  )}
                </span>
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 ${
                    isCritical
                      ? 'text-red-600'
                      : isMajorOnly
                      ? 'text-orange-600'
                      : 'text-emerald-600'
                  }`}
                />
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-1.5">
                <span
                  className={`text-2xl font-black tabular-nums ${
                    isCritical
                      ? 'text-red-600'
                      : isMajorOnly
                      ? 'text-orange-600'
                      : 'text-slate-900'
                  }`}
                >
                  {totalEscalations}
                </span>
                {totalEscalations === 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>All Clear</span>
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-600">Sites Flagged</span>
                )}
              </div>
              {totalEscalations > 0 && (
                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                  <span className="px-1.5 py-0.5 rounded text-[9.5px] font-black bg-red-600 text-white">
                    {executiveKpis.criticalRfsAlerts} CRITICAL ≤14d
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9.5px] font-black bg-orange-500 text-white">
                    {executiveKpis.majorRfsAlerts} MAJOR ≤30d
                  </span>
                </div>
              )}
            </div>
          );
        })()}

        <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/30 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              Total PO Issuance (PO+VO)
            </span>
            <Receipt className="w-4 h-4 text-emerald-700" />
          </div>
          <span className="text-xl font-black text-emerald-800 block mt-1.5 truncate">
            {executiveKpis.poSummary.formattedTotalIssuance}
          </span>
          <span className="text-[11px] text-slate-600 block mt-1.5 truncate">
            Base {executiveKpis.poSummary.formattedBase} + {executiveKpis.poSummary.totalVoCount} VO ({executiveKpis.poSummary.formattedVoTotal})
          </span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Integrated / Handover</span>
            <Award className="w-4 h-4 text-teal-600" />
          </div>
          <div className="flex items-baseline justify-between mt-1.5">
            <span className="text-2xl font-black text-teal-700">{executiveKpis.rfsReadyOrClosed}</span>
            <span className="text-[11px] font-semibold text-slate-500">
              {executiveKpis.total > 0
                ? `${Math.round((executiveKpis.rfsReadyOrClosed / executiveKpis.total) * 100)}%`
                : '0%'}{' '}
              of portfolio
            </span>
          </div>
          <span className="text-[11px] text-slate-500 block mt-1.5">
            Stage 6 Integrated → 8 Closed
          </span>
        </div>
      </div>

      {/* Executive Charts Row: Monthly Trajectory & Health Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Monthly Actual Completion vs CTS Target RFS */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-600" />
                <span>Monthly Delivery Trajectory: Actual Completion vs. CTS Target RFS</span>
              </h3>
              <p className="text-xs text-slate-500">
                Executive monthly view comparing completed site deliverables against committed CTS RFS dates
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            {monthlyChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No timeline data for selected filters
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData} margin={{ top: 14, right: 16, left: -16, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#fff',
                      borderColor: '#e2e8f0',
                      borderRadius: '10px',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  {(() => {
                    const activeCTheme =
                      contractorFilter !== 'ALL' ? getContractorTheme(contractorFilter) : null;
                    return (
                      <>
                        <Bar
                          dataKey="actualCompCount"
                          name="Total Actual Completion"
                          fill={activeCTheme ? activeCTheme.hex : '#10b981'}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={36}
                        >
                          <LabelList
                            dataKey="actualCompCount"
                            position="top"
                            formatter={(v: any) => (Number(v) > 0 ? String(v) : '')}
                            style={{
                              fill: activeCTheme ? activeCTheme.hexDark : '#047857',
                              fontSize: 11,
                              fontWeight: 700
                            }}
                          />
                        </Bar>
                        <Bar
                          dataKey="ctsRfsCount"
                          name="CTS Target RFS"
                          fill={activeCTheme ? activeCTheme.hexLight : '#2563eb'}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={36}
                        >
                          <LabelList
                            dataKey="ctsRfsCount"
                            position="top"
                            formatter={(v: any) => (Number(v) > 0 ? String(v) : '')}
                            style={{
                              fill: activeCTheme ? activeCTheme.hex : '#1d4ed8',
                              fontSize: 11,
                              fontWeight: 700
                            }}
                          />
                        </Bar>
                      </>
                    );
                  })()}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Portfolio Health Donut + Milestone Readiness */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">Portfolio Health Status</h3>
            <p className="text-xs text-slate-500">Live site status &amp; physical stage progress</p>
          </div>

          <div className="h-44 w-full">
            {healthDistributionData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No projects selected
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={healthDistributionData}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={68}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {healthDistributionData.map((entry, idx) => (
                      <Cell key={`mgmt-health-${idx}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any, name: any) => [`${v} Sites`, name]} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* 5 Work Stage Averages */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            {stageReadiness.map((s) => (
              <div key={s.stage} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 truncate">{s.stage}</span>
                  <span className="font-bold text-slate-900">{s.avg}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full"
                    style={{ width: `${s.avg}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lifecycle Funnel & Contractor Scorecard Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Contractor Performance Scorecard */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                <span>Contractor Performance Scorecard</span>
              </h3>
              <p className="text-xs text-slate-500">Live progress, risk flags &amp; total PO+VO commitment by contractor</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200">
                  <th className="py-2.5 px-4">Contractor</th>
                  <th className="py-2.5 px-3 text-center">Sites</th>
                  <th className="py-2.5 px-3">Avg Progress</th>
                  <th className="py-2.5 px-3 text-center">At Risk</th>
                  <th className="py-2.5 px-3 text-center">EOT Impact</th>
                  <th className="py-2.5 px-4 text-right">PO + VO Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contractorScorecard.map((c) => {
                  const cTheme = getContractorTheme(c.name);
                  const isRowSelected = contractorFilter === c.name;
                  return (
                  <tr
                    key={c.name}
                    onClick={() => setContractorFilter(isRowSelected ? 'ALL' : c.name)}
                    style={
                      isRowSelected
                        ? {
                            backgroundColor: cTheme.hexSoft,
                            boxShadow: `inset 4px 0 0 0 ${cTheme.hex}`
                          }
                        : undefined
                    }
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold border ${getContractorBadgeClass(c.name)}`}>
                        <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${cTheme.dotClass}`} />
                        <span>{c.name}</span>
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-800">{c.count}</td>
                    <td className="py-3 px-3 min-w-[130px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${c.avgProgress}%`, backgroundColor: cTheme.hex }}
                          />
                        </div>
                        <span className="font-bold text-slate-900 w-9 text-right">{c.avgProgress}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {c.criticalRfs > 0 || c.atRisk > 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700">
                          {Math.max(c.criticalRfs, c.atRisk)} Flagged
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                          Healthy
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
                      {c.totalEotCount > 0 ? (
                        <div className="space-y-0.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                            {c.totalEotCount} EOT{c.approvedExtensionDays > 0 ? ` (+${c.approvedExtensionDays}d)` : ''}
                          </span>
                          {c.avgEotImpact < 0 && (
                            <span className="block text-[10px] font-bold text-rose-700">
                              {c.avgEotImpact} pts
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">0 EOT</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                      {formatRmCurrency(c.totalPoIssuance)}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Project Type Mix & 8-Stage Lifecycle Snapshot */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" />
              <span>Portfolio Mix by Project Type</span>
            </h3>
            <p className="text-xs text-slate-500">Site distribution, progress &amp; PO allocation</p>
          </div>

          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {projectTypeMix.map((pt) => (
              <div
                key={pt.type}
                onClick={() => setTypeFilter(typeFilter === pt.type ? 'ALL' : pt.type)}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-indigo-300 cursor-pointer transition-all bg-slate-50/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${pt.meta.badgeClass}`}>
                    {pt.type}
                  </span>
                  <span className="text-xs font-extrabold text-slate-900">
                    {pt.count} site{pt.count !== 1 ? 's' : ''} • {pt.avgProgress}% avg
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-600">
                  <span>PO + VO Commitment:</span>
                  <strong className="text-emerald-700">{formatRmCurrency(pt.totalPo)}</strong>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
              8-Stage Lifecycle Snapshot
            </span>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {lifecycleDistribution.map((lc) => (
                <div
                  key={lc.status}
                  className="flex items-center justify-between px-2 py-1 rounded bg-slate-50 border border-slate-200"
                >
                  <span className="truncate text-slate-700 font-medium">{lc.status}</span>
                  <span className="font-black text-slate-900 ml-1">{lc.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Executive Priority Escalations Watchlist */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Management Action Watchlist — RFS Risks &amp; Delayed Sites</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-100 text-rose-700">
                {priorityWatchlist.length} flagged
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              Sites within 14d (CRITICAL) / 30d (MAJOR) of CTS RFS target or behind schedule requiring management intervention
            </p>
          </div>
        </div>

        {priorityWatchlist.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            <strong className="text-slate-800 block">All monitored sites are on schedule</strong>
            No CRITICAL or MAJOR RFS escalations in the current selection.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[840px]">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3">Priority Flag</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Project Code</th>
                  <th className="py-2.5 px-3 min-w-[240px] max-w-[310px]">Project Name</th>
                  <th className="py-2.5 px-2.5">Contractor</th>
                  <th className="py-2.5 px-2.5">Live Progress</th>
                  <th className="py-2.5 px-2.5">CTS RFS Date</th>
                  <th className="py-2.5 px-2.5 text-right">PO + VO Value</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {priorityWatchlist.map(({ project: p, rfsAlert, poSummary }) => (
                  <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {rfsAlert ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black ${
                            rfsAlert.label === 'CRITICAL'
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-500 text-white'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>
                            {rfsAlert.label}{' '}
                            {rfsAlert.daysRemaining < 0
                              ? `${Math.abs(rfsAlert.daysRemaining)}d late`
                              : `${rfsAlert.daysRemaining}d left`}
                          </span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                          {p.status}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenDetails(p)}
                        className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-indigo-700 text-white font-mono text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        {p.code}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 min-w-[240px] max-w-[310px] whitespace-normal">
                      <button
                        type="button"
                        onClick={() => onOpenDetails(p)}
                        className="text-left font-bold text-[12.5px] text-slate-900 hover:text-indigo-700 leading-snug break-words transition-colors cursor-pointer"
                      >
                        {p.name}
                      </button>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {p.region} · {p.projectType}
                      </div>
                      {(() => {
                        const wl = getEffectiveWayleave(p);
                        const wlMeta = getWayleaveStatusMeta(wl.wayleaveStatus);
                        return (
                          <div className="text-[10.5px] font-semibold mt-0.5 tabular-nums">
                            <span className="text-slate-400">WL: </span>
                            <span className={wlMeta.textClass}>
                              {wl.wayleaveStatus} ({wl.progressPercentage}%)
                            </span>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <span className="font-semibold text-slate-800">{p.contractor}</span>
                    </td>
                    <td className="py-3 px-3 min-w-[140px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              p.status === 'Critical Overdue' ? 'bg-rose-500' : 'bg-blue-600'
                            }`}
                            style={{ width: `${p.overallProgress}%` }}
                          />
                        </div>
                        <span className="font-black text-slate-900">{p.overallProgress}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-blue-800 whitespace-nowrap">
                      {p.ctsRfsDate || (p.targetEndDate && p.targetEndDate !== '-' ? p.targetEndDate : '-')}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                      {poSummary.formattedTotal}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDetails(p)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
