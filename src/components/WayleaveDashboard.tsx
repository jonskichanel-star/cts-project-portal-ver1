import React, { useMemo, useState } from 'react';
import {
  FileCheck2,
  Search,
  X,
  Download,
  ExternalLink,
  Edit2,
  Save,
  ShieldCheck,
  ArrowUpDown,
  RotateCcw,
  ArrowUpRight,
  Calendar,
  TrendingUp,
  Plus,
  Trash2,
  CheckCircle2
} from 'lucide-react';
import {
  AdditionalPermitAuthority,
  ProjectStatusChoice,
  TelecomProject,
  WayleaveStageStatus,
  WayleaveTracking,
  WayleaveUpdateLog
} from '../types';
import {
  WAYLEAVE_AUTHORITY_OPTIONS,
  WAYLEAVE_STATUS_OPTIONS,
  WAYLEAVE_STATUS_METAS,
  formatWayleaveAuthorities,
  formatWayleaveAuthorityLabel,
  getEffectiveWayleave,
  getWayleaveAuthorities,
  getWayleaveStatusMeta,
  isWayleaveTargetOverdue
} from '../utils/wayleaveUtils';
import { getProjectStatusMeta } from '../data/projectStatus';
import { getProjectTypeMeta } from '../data/projectTypes';
import { getContractorBadgeClass } from '../data/contractors';
import { ALL_SABAH_DISTRICTS } from '../data/sabahDistricts';
import { evaluateRfsAlertForProject } from '../utils/alertEngine';
import type { DashboardRole } from './Navbar';

export interface WayleaveSavePayload {
  project: TelecomProject;
  updatedWayleave: WayleaveTracking;
  newLog: WayleaveUpdateLog;
  syncedProjectStatus?: ProjectStatusChoice;
  syncToProjectUpdates: boolean;
}

interface WayleaveDashboardProps {
  projects: TelecomProject[];
  projectTypes: string[];
  contractors: string[];
  isOnline: boolean;
  onOpenDetails: (project: TelecomProject) => void;
  onUpdateWayleave: (payload: WayleaveSavePayload) => void;
  onChangeDashboardRole?: (role: DashboardRole) => void;
  acknowledgedOverdueKeys?: Set<string>;
  onAcknowledgeOverdue?: (keys: string[]) => void;
}

type KpiScope = 'all' | 'approved' | 'pending' | 'attention';
type WayleaveCardDetailKey = 'all' | 'approved' | 'pending' | 'attention' | 'avg-progress';
type WayleaveSortKey = 'target-asc' | 'progress-desc' | 'updated-desc' | 'name-asc';

export const WayleaveDashboard: React.FC<WayleaveDashboardProps> = ({
  projects,
  projectTypes,
  contractors,
  isOnline,
  onOpenDetails,
  onUpdateWayleave,
  onChangeDashboardRole,
  acknowledgedOverdueKeys,
  onAcknowledgeOverdue
}) => {
  const todayStr = new Date().toISOString().split('T')[0];

  // Filters & Search
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [kpiScope, setKpiScope] = useState<KpiScope>('all');
  const [activeKpiDetail, setActiveKpiDetail] = useState<WayleaveCardDetailKey | null>(null);
  const [breakdownDetailSource, setBreakdownDetailSource] = useState<'stage' | 'authority' | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [authorityFilter, setAuthorityFilter] = useState<string>('ALL');
  const [districtFilter, setDistrictFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [contractorFilter, setContractorFilter] = useState<string>('ALL');
  const [divisionFilter, setDivisionFilter] = useState<'ALL' | 'cts-project' | 'cts-network'>('ALL');
  const [sortBy, setSortBy] = useState<WayleaveSortKey>('target-asc');

  // Inline Wayleave Editor State
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<WayleaveStageStatus>('Wayleave Application');
  const [draftPct, setDraftPct] = useState<number>(25);
  const [draftAuthority, setDraftAuthority] = useState<string>('DBKK');
  const [draftCustomAuthority, setDraftCustomAuthority] = useState<string>('');
  const [draftPlantationName, setDraftPlantationName] = useState<string>('');
  const [draftRefNo, setDraftRefNo] = useState<string>('');
  const [draftExtraAuthorities, setDraftExtraAuthorities] = useState<
    Array<{ id: string; authority: string; customAuthority: string; plantationName: string; referenceNo: string }>
  >([]);
  const [draftSubmissionDate, setDraftSubmissionDate] = useState<string>('');
  const [draftTargetDate, setDraftTargetDate] = useState<string>('');
  const [draftActualDate, setDraftActualDate] = useState<string>('');
  const [draftFee, setDraftFee] = useState<string>('');
  const [draftOfficer, setDraftOfficer] = useState<string>('');
  const [draftRemarks, setDraftRemarks] = useState<string>('');

  const divisionCounts = useMemo(() => {
    const projectCount = projects.filter((p) => (p.dashboardDivision || 'cts-project') === 'cts-project').length;
    const networkCount = projects.filter((p) => p.dashboardDivision === 'cts-network').length;
    return { projectCount, networkCount };
  }, [projects]);

  const enrichedRows = useMemo(() => {
    const divisionScoped =
      divisionFilter === 'ALL'
        ? projects
        : projects.filter((p) => (p.dashboardDivision || 'cts-project') === divisionFilter);
    return divisionScoped.map((project) => {
      const wayleave = getEffectiveWayleave(project);
      const wlMeta = getWayleaveStatusMeta(wayleave.wayleaveStatus);
      const overdueCheck = isWayleaveTargetOverdue(wayleave);
      const rfsAlert = evaluateRfsAlertForProject(project);
      return {
        project,
        wayleave,
        wlMeta,
        overdueCheck,
        rfsAlert
      };
    });
  }, [projects, divisionFilter]);

  // KPI Metrics
  const kpiStats = useMemo(() => {
    const total = enrichedRows.length;
    const approvedRows = enrichedRows.filter((r) => r.wlMeta.isCleared);
    const attentionRows = enrichedRows.filter(
      (r) => r.wlMeta.isAttention || r.overdueCheck.isOverdue
    );
    const pendingRows = enrichedRows.filter(
      (r) => !r.wlMeta.isCleared && !r.wlMeta.isAttention
    );
    const applicationRows = enrichedRows.filter(
      (r) => r.wayleave.wayleaveStatus === 'Wayleave Application'
    );
    const avgPct =
      total > 0
        ? Math.round(
            enrichedRows.reduce((sum, r) => sum + r.wayleave.progressPercentage, 0) / total
          )
        : 0;

    return {
      total,
      approvedCount: approvedRows.length,
      pendingCount: pendingRows.length,
      applicationCount: applicationRows.length,
      attentionCount: attentionRows.length,
      avgPct,
      approvedRows,
      pendingRows,
      attentionRows
    };
  }, [enrichedRows]);

  const activeKpiDetailRows = useMemo(() => {
    if (!activeKpiDetail) return [];
    if (activeKpiDetail === 'approved') return kpiStats.approvedRows;
    if (activeKpiDetail === 'pending') return kpiStats.pendingRows;
    if (activeKpiDetail === 'attention') return kpiStats.attentionRows;
    if (activeKpiDetail === 'avg-progress') {
      return [...enrichedRows].sort(
        (a, b) => b.wayleave.progressPercentage - a.wayleave.progressPercentage
      );
    }
    return enrichedRows;
  }, [activeKpiDetail, enrichedRows, kpiStats]);

  const breakdownDetailRows = useMemo(() => {
    if (breakdownDetailSource === 'stage' && statusFilter !== 'ALL') {
      return enrichedRows.filter((r) => r.wayleave.wayleaveStatus === statusFilter);
    }
    if (breakdownDetailSource === 'authority' && authorityFilter !== 'ALL') {
      return enrichedRows.filter((r) =>
        getWayleaveAuthorities(r.wayleave).includes(authorityFilter)
      );
    }
    return [];
  }, [breakdownDetailSource, statusFilter, authorityFilter, enrichedRows]);

  const attentionKeys = useMemo(
    () => kpiStats.attentionRows.map((r) => `wayleave:${r.project.id}`),
    [kpiStats.attentionRows]
  );

  const hasUnacknowledgedAttention =
    kpiStats.attentionCount > 0 &&
    (!acknowledgedOverdueKeys || attentionKeys.some((k) => !acknowledgedOverdueKeys.has(k)));

  const handleToggleKpiCard = (card: WayleaveCardDetailKey) => {
    if (card === 'attention' && attentionKeys.length > 0) {
      onAcknowledgeOverdue?.(attentionKeys);
    }
    setActiveKpiDetail((prev) => {
      const next = prev === card ? null : card;
      if (card === 'approved' || card === 'pending' || card === 'attention' || card === 'all') {
        setKpiScope(next === null ? 'all' : card);
      }
      return next;
    });
  };

  // Stage Pipeline Breakdown
  const stageBreakdown = useMemo(() => {
    return WAYLEAVE_STATUS_OPTIONS.map((stage) => {
      const count = enrichedRows.filter((r) => r.wayleave.wayleaveStatus === stage).length;
      const meta = WAYLEAVE_STATUS_METAS[stage];
      const pctOfFleet =
        enrichedRows.length > 0 ? Math.round((count / enrichedRows.length) * 100) : 0;
      return {
        stage,
        count,
        pctOfFleet,
        meta
      };
    });
  }, [enrichedRows]);

  // Authority Breakdown (includes primary + any additional authorities)
  const authorityBreakdown = useMemo(() => {
    const map = new Map<string, { authority: string; total: number; cleared: number; pending: number }>();
    enrichedRows.forEach((r) => {
      const auths = getWayleaveAuthorities(r.wayleave);
      const list = auths.length > 0 ? auths : ['Unassigned'];
      list.forEach((auth) => {
        const current = map.get(auth) || { authority: auth, total: 0, cleared: 0, pending: 0 };
        current.total += 1;
        if (r.wlMeta.isCleared) current.cleared += 1;
        else current.pending += 1;
        map.set(auth, current);
      });
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [enrichedRows]);

  // District options
  const districtOptions = useMemo(() => {
    return Array.from(
      new Set([...ALL_SABAH_DISTRICTS, ...projects.map((p) => p.region).filter(Boolean)])
    ).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const authorityOptions = useMemo(() => {
    const dynamic = enrichedRows.flatMap((r) => getWayleaveAuthorities(r.wayleave));
    return Array.from(new Set([...WAYLEAVE_AUTHORITY_OPTIONS, ...dynamic]));
  }, [enrichedRows]);

  // Filtered & Sorted Rows
  const visibleRows = useMemo(() => {
    const filtered = enrichedRows.filter((row) => {
      const { project: p, wayleave: wl, wlMeta, overdueCheck } = row;
      const allAuthorities = getWayleaveAuthorities(wl);

      if (kpiScope === 'approved' && !wlMeta.isCleared) return false;
      if (kpiScope === 'pending' && (wlMeta.isCleared || wlMeta.isAttention)) {
        return false;
      }
      if (kpiScope === 'attention' && !wlMeta.isAttention && !overdueCheck.isOverdue) {
        return false;
      }

      if (statusFilter !== 'ALL' && wl.wayleaveStatus !== statusFilter) return false;
      if (authorityFilter !== 'ALL' && !allAuthorities.includes(authorityFilter)) return false;
      if (districtFilter !== 'ALL' && p.region !== districtFilter) return false;
      if (typeFilter !== 'ALL' && (p.projectType || '') !== typeFilter) return false;
      if (contractorFilter !== 'ALL' && p.contractor !== contractorFilter) return false;

      if (appliedSearch.trim()) {
        const q = appliedSearch.trim().toLowerCase();
        const extraAuthMatch = (wl.additionalAuthorities || []).some(
          (a) =>
            a.authority.toLowerCase().includes(q) ||
            (a.plantationName && a.plantationName.toLowerCase().includes(q)) ||
            (a.referenceNo && a.referenceNo.toLowerCase().includes(q))
        );
        const matches =
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q) ||
          p.contractor.toLowerCase().includes(q) ||
          (wl.referenceNo && wl.referenceNo.toLowerCase().includes(q)) ||
          (wl.authority && wl.authority.toLowerCase().includes(q)) ||
          (wl.plantationName && wl.plantationName.toLowerCase().includes(q)) ||
          extraAuthMatch ||
          (wl.assignedOfficer && wl.assignedOfficer.toLowerCase().includes(q)) ||
          (wl.remarks && wl.remarks.toLowerCase().includes(q));
        if (!matches) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'progress-desc') {
        return b.wayleave.progressPercentage - a.wayleave.progressPercentage;
      }
      if (sortBy === 'updated-desc') {
        const ta = a.wayleave.lastUpdatedAt || a.project.lastSyncAt || '';
        const tb = b.wayleave.lastUpdatedAt || b.project.lastSyncAt || '';
        return tb.localeCompare(ta);
      }
      if (sortBy === 'name-asc') {
        return a.project.name.localeCompare(b.project.name);
      }
      // target-asc: overdue / earliest target approval date first
      const da = a.wayleave.targetApprovalDate || '9999-12-31';
      const db = b.wayleave.targetApprovalDate || '9999-12-31';
      return da.localeCompare(db);
    });
  }, [
    enrichedRows,
    kpiScope,
    statusFilter,
    authorityFilter,
    districtFilter,
    typeFilter,
    contractorFilter,
    appliedSearch,
    sortBy
  ]);

  // Recent Wayleave Audit Trail across all projects
  const recentWayleaveLogs = useMemo(() => {
    const items: Array<{ project: TelecomProject; log: WayleaveUpdateLog }> = [];
    projects.forEach((p) => {
      (p.wayleave?.logs || []).forEach((log) => {
        items.push({ project: p, log });
      });
    });
    return items
      .sort((a, b) => b.log.timestamp.localeCompare(a.log.timestamp))
      .slice(0, 10);
  }, [projects]);

  const handleOpenEditor = (project: TelecomProject) => {
    const wl = getEffectiveWayleave(project);
    const isStandardAuth = WAYLEAVE_AUTHORITY_OPTIONS.includes(wl.authority as any);

    setEditingProjectId(project.id);
    setDraftStatus(wl.wayleaveStatus);
    setDraftPct(wl.progressPercentage);
    setDraftAuthority(isStandardAuth ? wl.authority : 'Multi-Agency / Other');
    setDraftCustomAuthority(isStandardAuth ? '' : wl.authority);
    setDraftPlantationName(wl.plantationName || '');
    setDraftRefNo(wl.referenceNo || '');
    setDraftExtraAuthorities(
      (wl.additionalAuthorities || []).map((item) => {
        const isStd = WAYLEAVE_AUTHORITY_OPTIONS.includes(item.authority as any);
        return {
          id: item.id,
          authority: isStd ? item.authority : 'Multi-Agency / Other',
          customAuthority: isStd ? '' : item.authority,
          plantationName: item.plantationName || '',
          referenceNo: item.referenceNo || ''
        };
      })
    );
    setDraftSubmissionDate(wl.submissionDate || project.startDate || todayStr);
    setDraftTargetDate(wl.targetApprovalDate || '');
    setDraftActualDate(wl.actualApprovalDate || '');
    setDraftFee(wl.permitFee || '');
    setDraftOfficer(wl.assignedOfficer || project.leadTechnician || '');
    setDraftRemarks(wl.remarks || '');
  };

  const handleCloseEditor = () => {
    setEditingProjectId(null);
  };

  const handleAddExtraAuthority = () => {
    const used = new Set([
      draftAuthority,
      ...draftExtraAuthorities.map((item) => item.authority)
    ]);
    const nextSuggested =
      WAYLEAVE_AUTHORITY_OPTIONS.find((opt) => !used.has(opt)) || 'JKR Sabah';

    setDraftExtraAuthorities((prev) => [
      ...prev,
      {
        id: `wl-auth-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authority: nextSuggested,
        customAuthority: '',
        plantationName: '',
        referenceNo: ''
      }
    ]);
  };

  const handleUpdateExtraAuthority = (
    id: string,
    patch: Partial<{ authority: string; customAuthority: string; plantationName: string; referenceNo: string }>
  ) => {
    setDraftExtraAuthorities((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveExtraAuthority = (id: string) => {
    setDraftExtraAuthorities((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDraftStatusChange = (
    nextStatus: WayleaveStageStatus,
    _currentProjectStatus?: ProjectStatusChoice
  ) => {
    setDraftStatus(nextStatus);
    const meta = getWayleaveStatusMeta(nextStatus);
    setDraftPct(meta.defaultPct);
    if (meta.isCleared && !draftActualDate) {
      setDraftActualDate(todayStr);
    }
  };

  const handleSaveEditor = (project: TelecomProject) => {
    const resolvedAuthority =
      draftAuthority === 'Multi-Agency / Other' && draftCustomAuthority.trim()
        ? draftCustomAuthority.trim()
        : draftAuthority;
    const resolvedPlantationName =
      resolvedAuthority === 'Estate/Plantation' && draftPlantationName.trim()
        ? draftPlantationName.trim()
        : undefined;

    const resolvedExtras: AdditionalPermitAuthority[] = draftExtraAuthorities
      .map((item) => {
        const authName =
          item.authority === 'Multi-Agency / Other' && item.customAuthority.trim()
            ? item.customAuthority.trim()
            : item.authority;
        const extraPlantation =
          authName === 'Estate/Plantation' && item.plantationName.trim()
            ? item.plantationName.trim()
            : undefined;
        return {
          id: item.id,
          authority: authName,
          plantationName: extraPlantation,
          referenceNo: item.referenceNo.trim() || undefined
        };
      })
      .filter((item) => item.authority.trim().length > 0);

    const combinedAuthorityLabel = formatWayleaveAuthorities({
      authority: resolvedAuthority,
      plantationName: resolvedPlantationName,
      additionalAuthorities: resolvedExtras
    });

    const cleanPct = Math.min(100, Math.max(0, Math.round(Number(draftPct) || 0)));
    const existingLogs = project.wayleave?.logs || [];
    const officerName = draftOfficer.trim() || 'Wayleave Officer';
    const noteText =
      draftRemarks.trim() ||
      `${draftStatus} (${cleanPct}%) under ${combinedAuthorityLabel}${draftRefNo.trim() ? ` · Ref ${draftRefNo.trim()}` : ''}`;

    const newLog: WayleaveUpdateLog = {
      id: `wl-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: todayStr,
      timestamp: new Date().toISOString(),
      updatedBy: officerName,
      wayleaveStatus: draftStatus,
      progressPercentage: cleanPct,
      authority: combinedAuthorityLabel,
      additionalAuthorities: resolvedExtras.length > 0 ? resolvedExtras : undefined,
      referenceNo: draftRefNo.trim() || undefined,
      notes: noteText,
      isSynced: isOnline
    };

    const updatedWayleave: WayleaveTracking = {
      wayleaveStatus: draftStatus,
      progressPercentage: cleanPct,
      authority: resolvedAuthority,
      plantationName: resolvedPlantationName,
      additionalAuthorities: resolvedExtras,
      referenceNo: draftRefNo.trim() || undefined,
      submissionDate: draftSubmissionDate || undefined,
      targetApprovalDate: draftTargetDate || undefined,
      actualApprovalDate: draftActualDate || undefined,
      permitFee: draftFee.trim() || undefined,
      assignedOfficer: officerName,
      remarks: draftRemarks.trim() || undefined,
      lastUpdatedAt: new Date().toISOString(),
      lastUpdatedBy: officerName,
      logs: [newLog, ...existingLogs]
    };

    onUpdateWayleave({
      project,
      updatedWayleave,
      newLog,
      syncedProjectStatus: undefined,
      syncToProjectUpdates: false
    });
    handleCloseEditor();
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setKpiScope('all');
    setActiveKpiDetail(null);
    setBreakdownDetailSource(null);
    setStatusFilter('ALL');
    setAuthorityFilter('ALL');
    setDistrictFilter('ALL');
    setTypeFilter('ALL');
    setContractorFilter('ALL');
    setDivisionFilter('ALL');
  };

  const handleExportCsv = () => {
    const headers = [
      'Division',
      'Project Code',
      'Project Name',
      'Project Type',
      'District',
      'Contractor',
      'Authority',
      'Wayleave Ref No',
      'Wayleave Status',
      'Wayleave Progress (%)',
      'Submission Date',
      'Target Approval Date',
      'Actual Approval Date',
      'Permit Fee',
      'PIC / Officer',
      'Synced Project Status',
      'Remarks'
    ];
    const escapeCsv = (val: string | number | undefined) => {
      const s = String(val ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const rows = visibleRows.map(({ project: p, wayleave: wl }) =>
      [
        p.dashboardDivision === 'cts-network' ? 'CTS Project (Rollout)' : 'CTS Project',
        p.code,
        p.name,
        p.projectType || '',
        p.region,
        p.contractor,
        formatWayleaveAuthorities(wl),
        [
          wl.referenceNo,
          ...(wl.additionalAuthorities || []).map((a) =>
            a.referenceNo ? `${a.authority}: ${a.referenceNo}` : ''
          )
        ]
          .filter(Boolean)
          .join(' | '),
        wl.wayleaveStatus,
        wl.progressPercentage,
        wl.submissionDate || '',
        wl.targetApprovalDate || '',
        wl.actualApprovalDate || '',
        wl.permitFee || '',
        wl.assignedOfficer || '',
        p.projectStatus || '',
        wl.remarks || ''
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cts-wayleave-progress-${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    Boolean(appliedSearch || searchInput) ||
    kpiScope !== 'all' ||
    statusFilter !== 'ALL' ||
    authorityFilter !== 'ALL' ||
    districtFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    contractorFilter !== 'ALL' ||
    divisionFilter !== 'ALL';

  return (
    <div className="space-y-6">
      {/* 1. Hero Banner */}
      <div className="bg-gradient-to-r from-teal-950 via-cyan-950 to-slate-900 rounded-2xl p-4 sm:p-5 text-white shadow-md border border-teal-800/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white p-1.5 shadow-md border border-white/80 flex items-center justify-center shrink-0">
            <img
              src="/cts-logo.png"
              alt="CTS Company Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] font-semibold text-teal-200 flex items-center gap-2 flex-wrap">
              <span>Wayleave Progress Monitoring</span>
              <span aria-hidden="true">·</span>
              <span>Authority Permit &amp; Corridor Clearance</span>
              <span aria-hidden="true">·</span>
              <span>Live Cross-Dashboard Sync</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              CTS Wayleave &amp; Permit Progress Dashboard
            </h2>
            <p className="text-xs text-teal-100/85 max-w-2xl">
              Track statutory submissions (DBKK, JKR Sabah, Majlis Daerah, SESB, JTU, Jabatan Perhutanan Sabah, Estate/Plantation), approval timelines, and permit clearance. Synced live across CTS Project Admin, CTS Project Dashboard (Rollout), Finance, Management &amp; Contractor Portals.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            id="btn-wayleave-export-csv"
            type="button"
            onClick={handleExportCsv}
            disabled={visibleRows.length === 0}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Top KPI Summary Cards (All 5 Clickable to Show Detail) */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            id="kpi-wayleave-all"
            type="button"
            onClick={() => handleToggleKpiCard('all')}
            className={`text-left bg-white rounded-xl border p-4 transition-all hover:shadow-md hover:border-teal-400 cursor-pointer ${
              activeKpiDetail === 'all'
                ? 'border-teal-600 ring-2 ring-teal-500/20'
                : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-slate-500">
                Monitored Sites
              </span>
              <span className="text-[10px] font-bold text-teal-700 inline-flex items-center gap-0.5 shrink-0">
                <span>{activeKpiDetail === 'all' ? 'Hide Detail' : 'View Detail'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {kpiStats.total}
              </span>
              <span className="text-xs font-semibold text-teal-700 tabular-nums">
                {kpiStats.avgPct}% avg
              </span>
            </div>
            <span className="text-[11px] text-slate-500 block mt-1.5">
              {kpiStats.applicationCount} in application
            </span>
          </button>

          <button
            id="kpi-wayleave-approved"
            type="button"
            onClick={() => handleToggleKpiCard('approved')}
            className={`text-left bg-white rounded-xl border p-4 transition-all hover:shadow-md hover:border-emerald-400 cursor-pointer ${
              activeKpiDetail === 'approved' || kpiScope === 'approved'
                ? 'border-emerald-600 ring-2 ring-emerald-500/20'
                : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-emerald-700">
                Approved / Cleared
              </span>
              <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-0.5 shrink-0">
                <span>{activeKpiDetail === 'approved' ? 'Hide Detail' : 'View Detail'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-black text-emerald-700 tabular-nums">
                {kpiStats.approvedCount}
              </span>
              <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                {kpiStats.total > 0 ? Math.round((kpiStats.approvedCount / kpiStats.total) * 100) : 0}%
              </span>
            </div>
            <span className="text-[11px] text-slate-500 block mt-1.5">
              Permit obtained or exempted
            </span>
          </button>

          <button
            id="kpi-wayleave-pending"
            type="button"
            onClick={() => handleToggleKpiCard('pending')}
            className={`text-left bg-white rounded-xl border p-4 transition-all hover:shadow-md hover:border-blue-400 cursor-pointer ${
              activeKpiDetail === 'pending' || kpiScope === 'pending'
                ? 'border-blue-600 ring-2 ring-blue-500/20'
                : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-blue-700">
                In Application / Review
              </span>
              <span className="text-[10px] font-bold text-blue-700 inline-flex items-center gap-0.5 shrink-0">
                <span>{activeKpiDetail === 'pending' ? 'Hide Detail' : 'View Detail'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-black text-blue-800 tabular-nums">
                {kpiStats.pendingCount}
              </span>
              <span className="text-xs font-semibold text-blue-700">Active</span>
            </div>
            <span className="text-[11px] text-slate-500 block mt-1.5">
              Application, site visit &amp; JKR meeting
            </span>
          </button>

          <button
            id="kpi-wayleave-attention"
            type="button"
            onClick={() => handleToggleKpiCard('attention')}
            className={`relative overflow-hidden text-left bg-white rounded-xl border p-4 transition-all hover:shadow-md cursor-pointer ${
              kpiStats.attentionCount > 0
                ? `border-red-500 hover:border-red-600 ${
                    hasUnacknowledgedAttention
                      ? 'attention-pulse-red'
                      : 'attention-glow-steady-red'
                  }`
                : 'border-slate-200 hover:border-slate-300'
            } ${
              activeKpiDetail === 'attention' || kpiScope === 'attention'
                ? 'ring-2 ring-red-500/20'
                : ''
            }`}
          >
            {kpiStats.attentionCount > 0 && (
              <span className="absolute inset-x-0 top-0 h-[3px] bg-red-500" />
            )}
            <div className="flex items-center justify-between gap-1">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                  kpiStats.attentionCount > 0 ? 'text-red-700' : 'text-slate-600'
                }`}
              >
                <span>Overdue / Resubmission</span>
                {kpiStats.attentionCount > 0 && (
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full bg-red-500 shrink-0 ${
                      hasUnacknowledgedAttention ? 'attention-dot-blink' : ''
                    }`}
                  />
                )}
              </span>
              <span
                className={`text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0 ${
                  kpiStats.attentionCount > 0 ? 'text-red-700' : 'text-slate-600'
                }`}
              >
                <span>{activeKpiDetail === 'attention' ? 'Hide Detail' : 'View Detail'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span
                className={`text-2xl font-black tabular-nums ${
                  kpiStats.attentionCount > 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {kpiStats.attentionCount}
              </span>
              {kpiStats.attentionCount === 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>All Clear</span>
                </span>
              ) : (
                <span className="text-xs font-semibold text-red-600">Action</span>
              )}
            </div>
            <span className="text-[11px] text-slate-500 block mt-1.5">
              Past target date or rejected
            </span>
          </button>

          <button
            id="kpi-wayleave-avg-progress"
            type="button"
            onClick={() => handleToggleKpiCard('avg-progress')}
            className={`text-left bg-white rounded-xl border p-4 transition-all hover:shadow-md hover:border-teal-400 cursor-pointer ${
              activeKpiDetail === 'avg-progress'
                ? 'border-teal-600 ring-2 ring-teal-500/20'
                : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-teal-800 flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-teal-600 shrink-0" />
                <span>Avg Wayleave Progress</span>
              </span>
              <span className="text-[10px] font-bold text-teal-700 inline-flex items-center gap-0.5 shrink-0">
                <span>{activeKpiDetail === 'avg-progress' ? 'Hide Detail' : 'Breakdown'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-black text-teal-800 tabular-nums">
                {kpiStats.avgPct}%
              </span>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {kpiStats.approvedCount}/{kpiStats.total} cleared
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-300"
                style={{ width: `${kpiStats.avgPct}%` }}
              />
            </div>
          </button>
        </div>

        {/* Expandable Detail Drawer for Any Pushed KPI Card */}
        {activeKpiDetail && (
          <div
            id="wayleave-kpi-detail-card"
            className="bg-white rounded-2xl border border-teal-200 shadow-sm overflow-hidden"
          >
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <FileCheck2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  {activeKpiDetail === 'all' && `All Monitored Wayleave Sites (${activeKpiDetailRows.length})`}
                  {activeKpiDetail === 'approved' && `Approved / Cleared Wayleave Sites (${activeKpiDetailRows.length})`}
                  {activeKpiDetail === 'pending' && `In Application / Review Wayleave Sites (${activeKpiDetailRows.length})`}
                  {activeKpiDetail === 'attention' && `Overdue / Resubmission Required Sites (${activeKpiDetailRows.length})`}
                  {activeKpiDetail === 'avg-progress' && `Wayleave Progress Breakdown Across All Sites (${kpiStats.avgPct}% Average)`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveKpiDetail(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60"
                title="Close detail view"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {activeKpiDetail === 'avg-progress' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {stageBreakdown.map(({ stage, count, pctOfFleet, meta }) => (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => {
                        setStatusFilter(stage);
                        setBreakdownDetailSource('stage');
                      }}
                      className="text-left p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-teal-400 hover:bg-teal-50/40 transition-colors"
                    >
                      <div className="text-[10px] font-bold text-slate-500">
                        Stage #{meta.stepNumber}
                      </div>
                      <div className="text-xs font-bold text-slate-900 truncate mt-0.5" title={stage}>
                        {stage}
                      </div>
                      <div className="flex items-baseline justify-between mt-1.5 text-[11px] tabular-nums">
                        <span className="font-black text-slate-900">
                          {count} site{count !== 1 ? 's' : ''}
                        </span>
                        <span className="font-semibold text-teal-700">{pctOfFleet}%</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {activeKpiDetailRows.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  No matching projects found in this category.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1">
                  {activeKpiDetailRows.map(({ project: p, wayleave: wl, wlMeta, overdueCheck }) => (
                    <div
                      key={p.id}
                      onClick={() => onOpenDetails(p)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between gap-2 ${
                        overdueCheck.isOverdue || wlMeta.isAttention
                          ? 'border-rose-200 bg-rose-50/30 hover:border-rose-400'
                          : 'border-slate-200 bg-white hover:border-teal-400 hover:bg-teal-50/20'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-xs font-black font-mono text-slate-900 block">
                              {p.code}
                            </span>
                            <p className="text-xs font-bold text-slate-800 line-clamp-1">
                              {p.name}
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${wlMeta.badgeClass}`}>
                            {wlMeta.stepNumber}. {wlMeta.shortLabel}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-600 gap-2">
                          <span className="truncate">
                            {p.region} · {formatWayleaveAuthorities(wl)}
                          </span>
                          <span className="font-black text-slate-900 tabular-nums shrink-0">
                            {wl.progressPercentage}%
                          </span>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${wl.progressPercentage}%`,
                              backgroundColor: wlMeta.hexColor
                            }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[10.5px] text-slate-500 tabular-nums gap-2">
                          <span className="font-mono truncate">
                            Ref: {wl.referenceNo || 'Pending'}
                          </span>
                          <span className={overdueCheck.isOverdue ? 'text-rose-700 font-bold' : ''}>
                            {wl.targetApprovalDate
                              ? `Target: ${wl.targetApprovalDate}${
                                  overdueCheck.isOverdue ? ` (${Math.abs(overdueCheck.daysDiff)}d late)` : ''
                                }`
                              : wl.actualApprovalDate
                              ? `Approved: ${wl.actualApprovalDate}`
                              : 'No target date'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-teal-700 inline-flex items-center gap-1">
                          <span>Open Project Detail</span>
                          <ExternalLink className="w-3 h-3" />
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEditor(p);
                            setTimeout(() => {
                              document.getElementById('wayleave-register-table')?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start'
                              });
                            }, 50);
                          }}
                          className="px-2 py-1 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <Edit2 className="w-2.5 h-2.5" />
                          <span>Update</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. Pipeline Stage Distribution & Authority Breakdown */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Wayleave Stage Pipeline Breakdown
                </h3>
                <p className="text-xs text-slate-500">
                  Click any stage card to view matching site details and filter the table
                </p>
              </div>
              {statusFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    if (breakdownDetailSource === 'stage') setBreakdownDetailSource(null);
                  }}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-900 underline whitespace-nowrap"
                >
                  Show All Stages
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {stageBreakdown.map(({ stage, count, pctOfFleet, meta }) => {
                const isSelected = statusFilter === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => {
                      const next = isSelected ? 'ALL' : stage;
                      setStatusFilter(next);
                      setBreakdownDetailSource(next === 'ALL' ? null : 'stage');
                    }}
                    className={`w-full text-left p-2 rounded-lg transition-colors border cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50/70 border-teal-400'
                        : 'border-transparent hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1 gap-2">
                      <span className="font-semibold text-slate-800 truncate">
                        {meta.stepNumber}. {stage}
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums shrink-0 inline-flex items-center gap-1.5">
                        <span>{count} site{count !== 1 ? 's' : ''} · {pctOfFleet}%</span>
                        <ArrowUpRight className="w-3 h-3 text-teal-600" />
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pctOfFleet}%`,
                          backgroundColor: meta.hexColor
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Permit Authority Breakdown
                </h3>
                <p className="text-xs text-slate-500">
                  Click any authority card to view site details &amp; filter below
                </p>
              </div>
              {authorityFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthorityFilter('ALL');
                    if (breakdownDetailSource === 'authority') setBreakdownDetailSource(null);
                  }}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-900 underline whitespace-nowrap"
                >
                  All Authorities
                </button>
              )}
            </div>

            {authorityBreakdown.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No projects registered yet. Add a project to track permit authorities.
              </div>
            ) : (
              <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                {authorityBreakdown.map((auth) => {
                  const isSelected = authorityFilter === auth.authority;
                  const clearRate = auth.total > 0 ? Math.round((auth.cleared / auth.total) * 100) : 0;
                  return (
                    <button
                      key={auth.authority}
                      type="button"
                      onClick={() => {
                        const next = isSelected ? 'ALL' : auth.authority;
                        setAuthorityFilter(next);
                        setBreakdownDetailSource(next === 'ALL' ? null : 'authority');
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50 border-teal-400'
                          : 'bg-slate-50/70 border-slate-200 hover:border-teal-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900 truncate">
                          {auth.authority}
                        </span>
                        <span className="font-bold text-teal-800 tabular-nums shrink-0 inline-flex items-center gap-1">
                          <span>{auth.cleared}/{auth.total} cleared ({clearRate}%)</span>
                          <ArrowUpRight className="w-3 h-3 text-teal-600" />
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1.5">
                        <div
                          className="h-full rounded-full bg-teal-600 transition-all duration-300"
                          style={{ width: `${clearRate}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Expandable Detail Drawer for Selected Stage or Authority Card */}
        {breakdownDetailSource && (
          <div
            id="wayleave-breakdown-detail-card"
            className="bg-white rounded-2xl border border-teal-200 shadow-sm overflow-hidden"
          >
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Calendar className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  {breakdownDetailSource === 'stage'
                    ? `Wayleave Stage: ${statusFilter} (${breakdownDetailRows.length} site${breakdownDetailRows.length !== 1 ? 's' : ''})`
                    : `Permit Authority: ${authorityFilter} (${breakdownDetailRows.length} site${breakdownDetailRows.length !== 1 ? 's' : ''})`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBreakdownDetailSource(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60"
                title="Close stage/authority detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4">
              {breakdownDetailRows.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  No sites currently in this {breakdownDetailSource === 'stage' ? 'wayleave stage' : 'permit authority'}.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
                  {breakdownDetailRows.map(({ project: p, wayleave: wl, wlMeta, overdueCheck }) => (
                    <div
                      key={p.id}
                      onClick={() => onOpenDetails(p)}
                      className="p-3 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/20 cursor-pointer transition-all flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black font-mono text-slate-900">
                            {p.code}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${wlMeta.badgeClass}`}>
                            {wlMeta.stepNumber}. {wlMeta.shortLabel} ({wl.progressPercentage}%)
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800 line-clamp-1">
                          {p.name}
                        </p>
                        <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                          <span className="truncate">
                            {p.region} · {formatWayleaveAuthorities(wl)}
                          </span>
                          <span className={overdueCheck.isOverdue ? 'text-rose-700 font-bold shrink-0' : 'shrink-0'}>
                            {wl.targetApprovalDate || '-'}
                          </span>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-teal-700 inline-flex items-center gap-1">
                          <span>Open Project Detail</span>
                          <ExternalLink className="w-3 h-3" />
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEditor(p);
                            setTimeout(() => {
                              document.getElementById('wayleave-register-table')?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start'
                              });
                            }, 50);
                          }}
                          className="px-2 py-1 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <Edit2 className="w-2.5 h-2.5" />
                          <span>Update</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. Search Engine & Filters Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="input-wayleave-search"
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setAppliedSearch(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setAppliedSearch(searchInput.trim());
                }
              }}
              placeholder="Search by Project Code, Name, Wayleave Ref No., Authority, District, or PIC..."
              className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                }}
                aria-label="Clear wayleave search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
              <select
                id="select-wayleave-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as WayleaveSortKey)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
              >
                <option value="target-asc">Sort: Target Approval Date</option>
                <option value="progress-desc">Sort: Progress % (High → Low)</option>
                <option value="updated-desc">Sort: Recently Updated</option>
                <option value="name-asc">Sort: Project Name (A–Z)</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                id="btn-wayleave-reset-filters"
                type="button"
                onClick={handleResetFilters}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Wayleave Stages
            </label>
            <select
              id="filter-wayleave-stage"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Wayleave Stages</option>
              {WAYLEAVE_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {WAYLEAVE_STATUS_METAS[st].stepNumber}. {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Permit Authority
            </label>
            <select
              id="filter-wayleave-authority"
              value={authorityFilter}
              onChange={(e) => setAuthorityFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Authorities</option>
              {authorityOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Sabah District
            </label>
            <select
              id="filter-wayleave-district"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Districts</option>
              {districtOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Project Type
            </label>
            <select
              id="filter-wayleave-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Project Types</option>
              {projectTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Contractor
            </label>
            <select
              id="filter-wayleave-contractor"
              value={contractorFilter}
              onChange={(e) => setContractorFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Contractors</option>
              {contractors.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 5. Wayleave Monitoring Table + Inline Sync Editor */}
      <div id="wayleave-register-table" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-teal-700" />
              <span>Wayleave Progress &amp; Permit Register</span>
            </h3>
            <p className="text-xs text-slate-500">
              Showing {visibleRows.length} of {projects.length} projects · Click &quot;Update Wayleave&quot; on any row to publish live across all dashboards
            </p>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <FileCheck2 className="w-9 h-9 text-slate-300 mx-auto" />
            <h4 className="text-sm font-bold text-slate-800">No projects registered yet</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Switch to CTS Project Dashboard to register your first project, and its wayleave tracking record will appear here automatically.
            </p>
            {onChangeDashboardRole && (
              <button
                type="button"
                onClick={() => onChangeDashboardRole('cts-admin')}
                className="mt-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Go to CTS Project Dashboard</span>
              </button>
            )}
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Search className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">No matching wayleave records</p>
            <p className="text-xs text-slate-500">Adjust or reset your search filters to view sites.</p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[920px]">
              <thead>
                <tr className="bg-slate-900 text-white text-[10.5px] font-bold">
                  <th className="py-2.5 px-3 whitespace-nowrap">Project Code</th>
                  <th className="py-2.5 px-3 min-w-[240px] max-w-[310px]">Project Name</th>
                  <th className="py-2.5 px-2.5">Authority &amp; Ref No.</th>
                  <th className="py-2.5 px-2.5">Wayleave Stage &amp; Progress</th>
                  <th className="py-2.5 px-2.5">Submission / Target / Approval</th>
                  <th className="py-2.5 px-2.5">Synced Project Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(({ project: p, wayleave: wl, wlMeta, overdueCheck }) => {
                  const isEditing = editingProjectId === p.id;
                  const projStatusMeta = getProjectStatusMeta(p.projectStatus);

                  return (
                    <React.Fragment key={p.id}>
                      <tr
                        className={`transition-colors ${
                          isEditing
                            ? 'bg-teal-50/60'
                            : overdueCheck.isOverdue || wlMeta.isAttention
                            ? 'bg-rose-50/30 hover:bg-rose-50/50'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        {/* Project Code */}
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(p)}
                            className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-teal-700 text-white font-mono text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            {p.code}
                          </button>
                        </td>

                        {/* Project Name */}
                        <td className="py-2.5 px-3 align-top min-w-[240px] max-w-[310px] whitespace-normal">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(p)}
                            className="text-left group cursor-pointer w-full"
                          >
                            <div className="text-[12.5px] font-bold text-slate-900 group-hover:text-teal-700 leading-snug break-words transition-colors">
                              {p.name}
                            </div>
                          </button>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1 flex-wrap">
                            <span>{p.region}</span>
                            <span aria-hidden="true">·</span>
                            <span>{p.projectType || 'Standard'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{p.contractor}</span>
                          </div>
                        </td>

                        {/* Authority & Ref No */}
                        <td className="py-3 px-3 align-top">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span>{formatWayleaveAuthorityLabel(wl.authority, wl.plantationName)}</span>
                            {(wl.additionalAuthorities || []).length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold">
                                +{(wl.additionalAuthorities || []).length}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5 tabular-nums">
                            {wl.referenceNo ? `Ref: ${wl.referenceNo}` : 'Ref: Pending'}
                          </div>
                          {(wl.additionalAuthorities || []).length > 0 && (
                            <div className="mt-1 space-y-0.5">
                              {(wl.additionalAuthorities || []).map((extra, idx) => (
                                <div key={extra.id || idx} className="text-[10.5px] text-slate-600">
                                  <span className="font-semibold text-teal-800">
                                    + {formatWayleaveAuthorityLabel(extra.authority, extra.plantationName)}
                                  </span>
                                  {extra.referenceNo && (
                                    <span className="font-mono text-slate-400 ml-1">
                                      ({extra.referenceNo})
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          {(wl.assignedOfficer || wl.permitFee) && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {wl.assignedOfficer && <span>PIC: {wl.assignedOfficer}</span>}
                              {wl.assignedOfficer && wl.permitFee && <span aria-hidden="true"> · </span>}
                              {wl.permitFee && <span className="font-semibold text-slate-700">{wl.permitFee}</span>}
                            </div>
                          )}
                        </td>

                        {/* Wayleave Stage & Progress */}
                        <td className="py-3 px-3 align-top min-w-[210px]">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className={`font-bold ${wlMeta.textClass}`}>
                              {wl.wayleaveStatus}
                            </span>
                            <span className="font-black text-slate-900 tabular-nums">
                              {wl.progressPercentage}%
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${wl.progressPercentage}%`,
                                backgroundColor: wlMeta.hexColor
                              }}
                            />
                          </div>
                          {wl.remarks && (
                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-1" title={wl.remarks}>
                              {wl.remarks}
                            </p>
                          )}
                        </td>

                        {/* Dates */}
                        <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums">
                          <div className="text-[11px] text-slate-600">
                            Sub: <span className="font-semibold text-slate-800">{wl.submissionDate || '-'}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            Target:{' '}
                            <span
                              className={`font-semibold ${
                                overdueCheck.isOverdue ? 'text-rose-700 font-bold' : 'text-slate-800'
                              }`}
                            >
                              {wl.targetApprovalDate || '-'}
                            </span>
                            {overdueCheck.isOverdue && (
                              <span className="ml-1 text-rose-700 font-bold">
                                ({Math.abs(overdueCheck.daysDiff)}d late)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            Approved:{' '}
                            <span className="font-semibold text-emerald-700">
                              {wl.actualApprovalDate || '-'}
                            </span>
                          </div>
                        </td>

                        {/* Synced Project Lifecycle Status */}
                        <td className="py-3 px-3 align-top whitespace-nowrap">
                          <div className={`font-semibold ${projStatusMeta.badgeClass.split(' ').find((c) => c.startsWith('text-')) || 'text-slate-800'}`}>
                            {p.projectStatus || 'Not Specified'}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Site Progress: {p.overallProgress}%
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                            RFS: {p.ctsRfsDate || '-'}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              id={`btn-edit-wayleave-${p.id}`}
                              type="button"
                              onClick={() =>
                                isEditing ? handleCloseEditor() : handleOpenEditor(p)
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                                isEditing
                                  ? 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                                  : 'bg-teal-600 text-white hover:bg-teal-700'
                              }`}
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>{isEditing ? 'Close' : 'Update Wayleave'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenDetails(p)}
                              title="Open full project details"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Details</span>
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Inline Wayleave Editor Row */}
                      {isEditing && (
                        <tr className="bg-teal-50/40 border-b border-teal-200">
                          <td colSpan={7} className="p-4 sm:p-5">
                            <div className="bg-white rounded-xl border border-teal-200 p-4 sm:p-5 space-y-4">
                              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                                <div>
                                  <h4 className="text-sm font-bold text-slate-900">
                                    Update Wayleave Progress — {p.code} · {p.name}
                                  </h4>
                                  <p className="text-xs text-slate-500">
                                    Wayleave Admin edits apply strictly to the wayleave portion and display across all dashboards.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={handleCloseEditor}
                                  className="text-slate-400 hover:text-slate-700 p-1 rounded"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Wayleave Stages *
                                  </label>
                                  <select
                                    id="edit-wayleave-status"
                                    value={draftStatus}
                                    onChange={(e) =>
                                      handleDraftStatusChange(
                                        e.target.value as WayleaveStageStatus,
                                        p.projectStatus
                                      )
                                    }
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                                  >
                                    {WAYLEAVE_STATUS_OPTIONS.map((st) => (
                                      <option key={st} value={st}>
                                        {WAYLEAVE_STATUS_METAS[st].stepNumber}. {st}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Wayleave Progress (%) *
                                  </label>
                                  <div className="flex items-center gap-2">
                                    <input
                                      id="edit-wayleave-pct-range"
                                      type="range"
                                      min={0}
                                      max={100}
                                      step={5}
                                      value={draftPct}
                                      onChange={(e) => setDraftPct(Number(e.target.value))}
                                      className="flex-1 accent-teal-600"
                                    />
                                    <input
                                      id="edit-wayleave-pct"
                                      type="number"
                                      min={0}
                                      max={100}
                                      value={draftPct}
                                      onChange={(e) =>
                                        setDraftPct(
                                          Math.min(100, Math.max(0, Number(e.target.value) || 0))
                                        )
                                      }
                                      className="w-16 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-900 tabular-nums text-right"
                                    />
                                  </div>
                                </div>

                                <div>
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <label className="block text-[11px] font-semibold text-slate-700">
                                      Permit Authority *
                                    </label>
                                    <button
                                      id="btn-add-permit-authority"
                                      type="button"
                                      onClick={handleAddExtraAuthority}
                                      className="text-[10.5px] font-bold text-teal-700 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-2 py-0.5 rounded inline-flex items-center gap-1 transition-colors"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>Add Permit Authority</span>
                                    </button>
                                  </div>
                                  <select
                                    id="edit-wayleave-authority"
                                    value={draftAuthority}
                                    onChange={(e) => setDraftAuthority(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-900"
                                  >
                                    {WAYLEAVE_AUTHORITY_OPTIONS.map((auth) => (
                                      <option key={auth} value={auth}>
                                        {auth}
                                      </option>
                                    ))}
                                  </select>
                                  {draftAuthority === 'Estate/Plantation' && (
                                    <input
                                      id="edit-wayleave-plantation-name"
                                      type="text"
                                      value={draftPlantationName}
                                      onChange={(e) => setDraftPlantationName(e.target.value)}
                                      placeholder="Write name of plantation / estate..."
                                      className="mt-1.5 w-full bg-white border border-teal-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                                    />
                                  )}
                                  {draftAuthority === 'Multi-Agency / Other' && (
                                    <input
                                      type="text"
                                      value={draftCustomAuthority}
                                      onChange={(e) => setDraftCustomAuthority(e.target.value)}
                                      placeholder="Specify authority name..."
                                      className="mt-1.5 w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                                    />
                                  )}
                                </div>

                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Application Ref No.
                                  </label>
                                  <input
                                    id="edit-wayleave-ref"
                                    type="text"
                                    value={draftRefNo}
                                    onChange={(e) => setDraftRefNo(e.target.value)}
                                    placeholder="e.g. WL-JKR-2026-014"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Submission Date
                                  </label>
                                  <input
                                    id="edit-wayleave-submission-date"
                                    type="date"
                                    value={draftSubmissionDate}
                                    onChange={(e) => setDraftSubmissionDate(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Target Approval Date
                                  </label>
                                  <input
                                    id="edit-wayleave-target-date"
                                    type="date"
                                    value={draftTargetDate}
                                    onChange={(e) => setDraftTargetDate(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                                  />
                                </div>

                                <div>
                                  <div className="flex items-center justify-between mb-1">
                                    <label className="text-[11px] font-semibold text-slate-700">
                                      Actual Approval Date
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => setDraftActualDate(todayStr)}
                                      className="text-[11px] font-semibold text-teal-700 hover:underline"
                                    >
                                      Set Today
                                    </button>
                                  </div>
                                  <input
                                    id="edit-wayleave-actual-date"
                                    type="date"
                                    value={draftActualDate}
                                    onChange={(e) => setDraftActualDate(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Wayleave Officer / PIC
                                  </label>
                                  <input
                                    id="edit-wayleave-officer"
                                    type="text"
                                    value={draftOfficer}
                                    onChange={(e) => setDraftOfficer(e.target.value)}
                                    placeholder="Officer name"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                                  />
                                </div>
                              </div>

                              {/* Additional Permit Authorities (if > 1 authority involved) */}
                              {draftExtraAuthorities.length > 0 && (
                                <div className="p-3.5 rounded-xl bg-teal-50/50 border border-teal-200 space-y-2.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-teal-950 uppercase tracking-wider">
                                      Additional Permit Authorities ({draftExtraAuthorities.length})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={handleAddExtraAuthority}
                                      className="text-[11px] font-bold text-teal-700 hover:text-teal-900 bg-white border border-teal-300 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition-colors"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>Add Another Authority</span>
                                    </button>
                                  </div>

                                  <div className="space-y-2">
                                    {draftExtraAuthorities.map((item, idx) => (
                                      <div
                                        key={item.id}
                                        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start bg-white p-2.5 rounded-lg border border-teal-100"
                                      >
                                        <div className="sm:col-span-5">
                                          <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                                            Authority #{idx + 2}
                                          </label>
                                          <select
                                            id={`edit-extra-authority-${idx}`}
                                            value={item.authority}
                                            onChange={(e) =>
                                              handleUpdateExtraAuthority(item.id, {
                                                authority: e.target.value
                                              })
                                            }
                                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                                          >
                                            {WAYLEAVE_AUTHORITY_OPTIONS.map((auth) => (
                                              <option key={auth} value={auth}>
                                                {auth}
                                              </option>
                                            ))}
                                          </select>
                                          {item.authority === 'Estate/Plantation' && (
                                            <input
                                              id={`edit-extra-authority-plantation-${idx}`}
                                              type="text"
                                              value={item.plantationName}
                                              onChange={(e) =>
                                                handleUpdateExtraAuthority(item.id, {
                                                  plantationName: e.target.value
                                                })
                                              }
                                              placeholder="Write name of plantation / estate..."
                                              className="mt-1.5 w-full bg-white border border-teal-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                                            />
                                          )}
                                          {item.authority === 'Multi-Agency / Other' && (
                                            <input
                                              type="text"
                                              value={item.customAuthority}
                                              onChange={(e) =>
                                                handleUpdateExtraAuthority(item.id, {
                                                  customAuthority: e.target.value
                                                })
                                              }
                                              placeholder="Specify authority name..."
                                              className="mt-1.5 w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                                            />
                                          )}
                                        </div>

                                        <div className="sm:col-span-5">
                                          <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                                            Application Ref No. (Optional)
                                          </label>
                                          <input
                                            id={`edit-extra-authority-ref-${idx}`}
                                            type="text"
                                            value={item.referenceNo}
                                            onChange={(e) =>
                                              handleUpdateExtraAuthority(item.id, {
                                                referenceNo: e.target.value
                                              })
                                            }
                                            placeholder="e.g. WL-DBKK-2026-088"
                                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900"
                                          />
                                        </div>

                                        <div className="sm:col-span-2 flex sm:justify-end sm:pt-5">
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveExtraAuthority(item.id)}
                                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                                            title="Remove authority"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                            <span>Remove</span>
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Permit / Deposit Fee (Optional)
                                  </label>
                                  <input
                                    id="edit-wayleave-fee"
                                    type="text"
                                    value={draftFee}
                                    onChange={(e) => setDraftFee(e.target.value)}
                                    placeholder="e.g. RM 3,500"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Remarks / Authority Notes
                                  </label>
                                  <input
                                    id="edit-wayleave-remarks"
                                    type="text"
                                    value={draftRemarks}
                                    onChange={(e) => setDraftRemarks(e.target.value)}
                                    placeholder="e.g. Drawing endorsed by JKR district engineer"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                                  />
                                </div>
                              </div>

                              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                                <span className="text-[11px] text-slate-500">
                                  Project Lifecycle Status (Read-Only):{' '}
                                  <strong className="text-slate-700">{p.projectStatus || 'Not Specified'}</strong>
                                </span>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={handleCloseEditor}
                                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    id="btn-save-wayleave-update"
                                    type="button"
                                    onClick={() => handleSaveEditor(p)}
                                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    <span>Save Wayleave Update</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 6. Recent Wayleave Updates Audit Trail */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Recent Wayleave Updates (Synced Audit Trail)
            </h3>
            <p className="text-xs text-slate-500">
              Chronological record of permit submissions, authority reviews, and approvals synced to all dashboards
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {recentWayleaveLogs.length} recent log{recentWayleaveLogs.length !== 1 ? 's' : ''}
          </span>
        </div>

        {recentWayleaveLogs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            No wayleave updates recorded yet. Click &quot;Update Wayleave&quot; on any project row above to log your first update.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentWayleaveLogs.map(({ project: p, log }) => {
              const meta = getWayleaveStatusMeta(log.wayleaveStatus);
              return (
                <div
                  key={log.id}
                  onClick={() => onOpenDetails(p)}
                  className="py-2.5 px-2 -mx-2 rounded-lg hover:bg-slate-50 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 hover:text-teal-700 font-mono">
                        {p.code}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className={`font-bold ${meta.textClass}`}>
                        {meta.stepNumber}. {log.wayleaveStatus}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        {log.progressPercentage}%
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600">{log.authority}</span>
                      {log.referenceNo && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-slate-600">{log.referenceNo}</span>
                        </>
                      )}
                    </div>
                    <p className="text-slate-600 mt-0.5 truncate">{log.notes}</p>
                  </div>

                  <div className="text-[11px] text-slate-500 shrink-0 tabular-nums sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-1">
                    <div>{log.date} · {log.updatedBy}</div>
                    {log.syncedProjectStatus && (
                      <div className="text-teal-700 font-semibold">
                        Synced status: {log.syncedProjectStatus}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
