import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  TelecomProject,
  MilestoneStage,
  StandardMilestoneStage,
  QueuedOfflineAction,
  WeatherOption,
  SiteWorkerEntry
} from '../types';
import { MILESTONE_STAGES, getProjectMilestoneStages, evaluateRfsAlertForProject, evaluateProjectAlerts } from '../utils/alertEngine';
import { CONTRACTOR_CHOICES, getContractorBadgeClass, getContractorTheme, addCustomContractor, isSameContractor } from '../data/contractors';
import { getProjectTypeMeta, getAllProjectTypes } from '../data/projectTypes';
import { ALL_SABAH_DISTRICTS } from '../data/sabahDistricts';
import { PROJECT_STATUS_METAS, CONTRACTOR_PROJECT_STATUS_OPTIONS } from '../data/projectStatus';
import { computeWorkMilestoneTotals, STAGE_SHORT_LABELS, STAGE_HEX_COLORS, getStageShortLabel } from '../utils/stageAccumulation';
import { getEffectiveWayleave, getWayleaveStatusMeta } from '../utils/wayleaveUtils';
import { getLatestEotApplication, getLatestApprovedEot } from '../utils/eotUtils';
import { createPdfBlobUrl, formatPoDocSize } from '../utils/poUtils';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LabelList,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  HardHat,
  Search,
  Building2,
  PlusCircle,
  Eye,
  BarChart3,
  MapPin,
  WifiOff,
  ChevronDown,
  ChevronUp,
  Layers,
  X,
  Plus,
  Check,
  CheckCircle2,
  Tag,
  RotateCcw,
  ArrowUpRight,
  AlertTriangle,
  ShieldAlert,
  Lock,
  LogIn,
  LogOut,
  Sun,
  Cloud,
  CloudRain,
  CloudLightning,
  Wind,
  Clock,
  Upload,
  ShieldCheck,
  Users,
  Trash2,
  Download
} from 'lucide-react';

interface ContractorUpdateDashboardProps {
  projects: TelecomProject[];
  projectTypes?: string[];
  contractors?: string[];
  onAddContractor?: (name: string) => { contractorName: string };
  selectedContractor: string;
  onChangeContractor: (contractor: string) => void;
  lockedContractor?: string;
  offlineQueue: QueuedOfflineAction[];
  isOnline: boolean;
  onOpenDailyUpdate: (project: TelecomProject, stage?: MilestoneStage) => void;
  onOpenDetails: (project: TelecomProject) => void;
  onOpenOfflineQueue: () => void;
  onLogCheckInOut?: (
    projectId: string,
    entry: {
      action: 'check_in' | 'check_out';
      date: string;
      technician: string;
      weatherCondition: WeatherOption;
      remarks: string;
      ptwDocumentName?: string;
      ptwDocumentSizeBytes?: number;
      ptwDocumentType?: string;
      ptwDocumentDataUrl?: string;
      workersOnSite?: SiteWorkerEntry[];
    }
  ) => void;
  defaultActorName?: string;
  acknowledgedAlertIds?: Set<string>;
  acknowledgedOverdueKeys?: Set<string>;
  onAcknowledgeAlerts?: (alertIds: string[]) => void;
  onAcknowledgeOverdue?: (keys: string[]) => void;
}

type KpiCardKey = 'assigned' | 'active' | 'overdue' | 'alerts' | 'avg';

function formatMonthDisplay(monthKey: string): string {
  if (!monthKey || !monthKey.includes('-')) return monthKey;
  const [yearStr, monthStr] = monthKey.split('-');
  const monthNum = parseInt(monthStr, 10);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (monthNum >= 1 && monthNum <= 12) {
    return `${monthNames[monthNum - 1]} ${yearStr}`;
  }
  return monthKey;
}

export const ContractorUpdateDashboard: React.FC<ContractorUpdateDashboardProps> = ({
  projects,
  projectTypes = [],
  contractors,
  onAddContractor,
  selectedContractor,
  onChangeContractor,
  lockedContractor,
  offlineQueue,
  isOnline,
  onOpenDailyUpdate,
  onOpenDetails,
  onOpenOfflineQueue,
  onLogCheckInOut,
  defaultActorName,
  acknowledgedAlertIds,
  acknowledgedOverdueKeys,
  onAcknowledgeAlerts,
  onAcknowledgeOverdue
}) => {
  const effectiveContractor = lockedContractor || selectedContractor;
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [projectTypeFilter, setProjectTypeFilter] = useState<string>('ALL');
  const [districtFilter, setDistrictFilter] = useState<string>('ALL');
  const [divisionFilter, setDivisionFilter] = useState<'ALL' | 'cts-project' | 'cts-network'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'overdue'>('all');
  const [activeKpiCard, setActiveKpiCard] = useState<KpiCardKey | null>(null);
  const [showProjectList, setShowProjectList] = useState<boolean>(true);
  const [showMonthlyChart, setShowMonthlyChart] = useState<boolean>(true);
  const [showAddContractorInput, setShowAddContractorInput] = useState<boolean>(false);
  const [newContractorName, setNewContractorName] = useState<string>('');

  // Contractor Site Check-In & Check-Out state
  const createBlankWorkerRow = (): SiteWorkerEntry => ({
    id: `wrk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    cidb: '',
    wahSerialNumber: '',
    sespNtsp: ''
  });

  const ptwFileInputRef = useRef<HTMLInputElement>(null);
  const [checkInSearch, setCheckInSearch] = useState<string>('');
  const [checkInProjectId, setCheckInProjectId] = useState<string>('');
  const [checkInTechnician, setCheckInTechnician] = useState<string>(defaultActorName || '');
  const [checkInWeather, setCheckInWeather] = useState<WeatherOption>('Sunny');
  const [checkInRemarks, setCheckInRemarks] = useState<string>('');
  const [checkInPtwName, setCheckInPtwName] = useState<string>('');
  const [checkInPtwSizeBytes, setCheckInPtwSizeBytes] = useState<number | undefined>(undefined);
  const [checkInPtwType, setCheckInPtwType] = useState<string>('');
  const [checkInPtwDataUrl, setCheckInPtwDataUrl] = useState<string>('');
  const [checkInPtwError, setCheckInPtwError] = useState<string | null>(null);
  const [checkInWorkers, setCheckInWorkers] = useState<SiteWorkerEntry[]>(() => [
    createBlankWorkerRow()
  ]);
  const [checkInFeedback, setCheckInFeedback] = useState<string | null>(null);
  const [previewPtwDoc, setPreviewPtwDoc] = useState<{
    name: string;
    sizeBytes?: number;
    type?: string;
    dataUrl: string;
  } | null>(null);
  const [ptwPreviewBlobUrl, setPtwPreviewBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (ptwPreviewBlobUrl) {
        URL.revokeObjectURL(ptwPreviewBlobUrl);
      }
    };
  }, [ptwPreviewBlobUrl]);

  const handleOpenPtwPreview = (doc: {
    name: string;
    sizeBytes?: number;
    type?: string;
    dataUrl: string;
  }) => {
    if (ptwPreviewBlobUrl) {
      URL.revokeObjectURL(ptwPreviewBlobUrl);
      setPtwPreviewBlobUrl(null);
    }
    const isPdf =
      (doc.type || '').toLowerCase().includes('pdf') ||
      (doc.name || '').toLowerCase().endsWith('.pdf') ||
      doc.dataUrl.startsWith('data:application/pdf');
    if (isPdf) {
      const blobUrl = createPdfBlobUrl(doc.dataUrl);
      setPtwPreviewBlobUrl(blobUrl);
    }
    setPreviewPtwDoc(doc);
  };

  const handleClosePtwPreview = () => {
    if (ptwPreviewBlobUrl) {
      URL.revokeObjectURL(ptwPreviewBlobUrl);
    }
    setPtwPreviewBlobUrl(null);
    setPreviewPtwDoc(null);
  };

  const handlePtwFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCheckInPtwError(null);
    const maxBytes = 4 * 1024 * 1024; // 4 MB
    if (file.size > maxBytes) {
      setCheckInPtwError('PTW file must be 4 MB or smaller (PDF or image).');
      e.target.value = '';
      return;
    }
    const isPdfOrImage =
      file.type === 'application/pdf' ||
      file.type.startsWith('image/') ||
      /\.(pdf|png|jpe?g|webp)$/i.test(file.name);
    if (!isPdfOrImage) {
      setCheckInPtwError('Please upload a PDF or image file (JPG, PNG, WEBP) for Permit to Work (PTW).');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setCheckInPtwError('Could not read the selected PTW file.');
        return;
      }
      setCheckInPtwName(file.name);
      setCheckInPtwSizeBytes(file.size);
      setCheckInPtwType(file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'));
      setCheckInPtwDataUrl(result);
    };
    reader.onerror = () => {
      setCheckInPtwError('Failed to read the selected PTW file.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePtwFile = () => {
    setCheckInPtwName('');
    setCheckInPtwSizeBytes(undefined);
    setCheckInPtwType('');
    setCheckInPtwDataUrl('');
    setCheckInPtwError(null);
    if (ptwFileInputRef.current) {
      ptwFileInputRef.current.value = '';
    }
  };

  const handleAddWorkerRow = () => {
    setCheckInWorkers((prev) => [...prev, createBlankWorkerRow()]);
  };

  const handleUpdateWorkerField = (
    workerId: string,
    field: keyof Omit<SiteWorkerEntry, 'id'>,
    value: string
  ) => {
    setCheckInWorkers((prev) =>
      prev.map((row) => (row.id === workerId ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveWorkerRow = (workerId: string) => {
    setCheckInWorkers((prev) => {
      if (prev.length <= 1) {
        return [createBlankWorkerRow()];
      }
      return prev.filter((row) => row.id !== workerId);
    });
  };

  const handleSaveContractor = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newContractorName.trim();
    if (!trimmed) return;
    const res = onAddContractor ? onAddContractor(trimmed) : addCustomContractor(trimmed);
    setNewContractorName('');
    setShowAddContractorInput(false);
    if (res?.contractorName) {
      onChangeContractor(res.contractorName);
    }
  };

  const handleContractorSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchInputRef.current?.focus();
      return;
    }
    if (trimmed !== searchQuery) {
      setSearchQuery(trimmed);
    }
    const listEl = document.getElementById('contractor-project-list');
    if (listEl) {
      listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setProjectTypeFilter('ALL');
    setDistrictFilter('ALL');
    setDivisionFilter('ALL');
    setStatusFilter('all');
  };

  const contractorOptions = useMemo(() => {
    const base = contractors && contractors.length > 0 ? contractors : [...CONTRACTOR_CHOICES];
    return Array.from(new Set([...base, ...projects.map((p) => p.contractor).filter(Boolean)]));
  }, [contractors, projects]);

  const contractorScopedProjects = useMemo(() => {
    if (lockedContractor) {
      return projects.filter((p) => isSameContractor(p.contractor, lockedContractor));
    }
    if (!selectedContractor || selectedContractor === 'ALL') return projects;
    return projects.filter((p) => isSameContractor(p.contractor, selectedContractor));
  }, [projects, selectedContractor, lockedContractor]);

  useEffect(() => {
    setCheckInSearch('');
  }, [lockedContractor, selectedContractor]);

  const filteredCheckInProjects = useMemo(() => {
    const tokens = checkInSearch
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return contractorScopedProjects;
    return contractorScopedProjects.filter((p) => {
      const searchable = [
        p.code,
        p.name,
        p.region,
        p.projectType,
        p.leadTechnician,
        p.siteAddress,
        p.contractor
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return tokens.every((tok) => searchable.includes(tok));
    });
  }, [contractorScopedProjects, checkInSearch]);

  useEffect(() => {
    if (filteredCheckInProjects.length === 0) {
      setCheckInProjectId('');
      return;
    }
    if (!filteredCheckInProjects.some((p) => p.id === checkInProjectId)) {
      const first = filteredCheckInProjects[0];
      setCheckInProjectId(first.id);
      setCheckInTechnician((prev) => prev || first.leadTechnician || defaultActorName || '');
    }
  }, [filteredCheckInProjects, checkInProjectId, defaultActorName]);

  const activeCheckInProject = useMemo(
    () =>
      filteredCheckInProjects.find((p) => p.id === checkInProjectId) ||
      filteredCheckInProjects[0] ||
      null,
    [filteredCheckInProjects, checkInProjectId]
  );

  const handleSubmitCheckInOut = (action: 'check_in' | 'check_out') => {
    if (!activeCheckInProject || !onLogCheckInOut) return;
    const todayIso = new Date().toISOString().split('T')[0];
    const resolvedTech =
      checkInTechnician.trim() ||
      activeCheckInProject.leadTechnician ||
      defaultActorName ||
      activeCheckInProject.contractor;
    const filledWorkers = checkInWorkers
      .map((w) => ({
        ...w,
        name: w.name.trim(),
        cidb: w.cidb.trim(),
        wahSerialNumber: w.wahSerialNumber.trim(),
        sespNtsp: w.sespNtsp.trim()
      }))
      .filter((w) => w.name || w.cidb || w.wahSerialNumber || w.sespNtsp);

    onLogCheckInOut(activeCheckInProject.id, {
      action,
      date: todayIso,
      technician: resolvedTech,
      weatherCondition: checkInWeather,
      remarks: checkInRemarks.trim(),
      ptwDocumentName: checkInPtwName || undefined,
      ptwDocumentSizeBytes: checkInPtwSizeBytes,
      ptwDocumentType: checkInPtwType || undefined,
      ptwDocumentDataUrl: checkInPtwDataUrl || undefined,
      workersOnSite: filledWorkers.length > 0 ? filledWorkers : undefined
    });
    const actionLabel = action === 'check_in' ? 'Checked In' : 'Checked Out';
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const extras: string[] = [];
    if (checkInPtwName) extras.push(`PTW: ${checkInPtwName}`);
    if (filledWorkers.length > 0) {
      extras.push(`${filledWorkers.length} worker${filledWorkers.length === 1 ? '' : 's'} on site`);
    }
    setCheckInFeedback(
      `${actionLabel} at ${activeCheckInProject.code} (${timeStr}, ${checkInWeather}${extras.length > 0 ? ` · ${extras.join(' · ')}` : ''}). Recorded in project Check-In & Check-Out logs.`
    );
    setCheckInRemarks('');
    handleRemovePtwFile();
    setCheckInWorkers([createBlankWorkerRow()]);
  };

  const projectTypeOptions = useMemo(() => {
    return getAllProjectTypes([
      ...projectTypes,
      ...projects.map((p) => p.projectType)
    ]);
  }, [projectTypes, projects]);

  const districtOptions = useMemo(() => {
    return Array.from(
      new Set([
        ...ALL_SABAH_DISTRICTS,
        ...projects.map((p) => p.region).filter(Boolean)
      ])
    ).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const visibleProjects = useMemo(() => {
    return contractorScopedProjects.filter((p) => {
      if (divisionFilter !== 'ALL' && (p.dashboardDivision || 'cts-project') !== divisionFilter) {
        return false;
      }

      if (projectTypeFilter !== 'ALL' && (p.projectType || '') !== projectTypeFilter) {
        return false;
      }

      if (districtFilter !== 'ALL' && (p.region || '') !== districtFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const match =
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q) ||
          p.leadTechnician.toLowerCase().includes(q) ||
          p.contractor.toLowerCase().includes(q) ||
          (p.projectType && p.projectType.toLowerCase().includes(q));
        if (!match) return false;
      }

      if (statusFilter === 'in_progress') {
        if (p.overallProgress >= 100) return false;
      } else if (statusFilter === 'overdue') {
        if (!evaluateRfsAlertForProject(p)) return false;
      }

      return true;
    });
  }, [contractorScopedProjects, divisionFilter, projectTypeFilter, districtFilter, searchQuery, statusFilter]);

  const summaryStats = useMemo(() => {
    let overdueStagesCount = 0;
    let sumMilestonePct = 0;
    let pendingSitesCount = 0;

    const activeProjects: TelecomProject[] = [];
    const overdueStageItems: Array<{
      project: TelecomProject;
      stage: MilestoneStage;
      percentage: number;
      targetDeadline: string;
    }> = [];
    const stageSums: Record<StandardMilestoneStage, number> = {
      'Digging Hole': 0,
      'Pole Erected': 0,
      'Pole Accessories Installation': 0,
      'Cable Laying': 0,
      'Splicing & Testing Commissioning': 0
    };

    contractorScopedProjects.forEach((p) => {
      if (p.overallProgress < 100) {
        pendingSitesCount += 1;
        activeProjects.push(p);
      }
      const totals = computeWorkMilestoneTotals(p);
      sumMilestonePct += totals.totalCompletionPercentage;
      MILESTONE_STAGES.forEach((s) => {
        const m = p.milestones[s];
        stageSums[s] += m?.percentage ?? 0;
      });
      getProjectMilestoneStages(p).forEach((s) => {
        const m = p.milestones[s];
        if (m?.status === 'overdue') {
          overdueStagesCount += 1;
          overdueStageItems.push({
            project: p,
            stage: s,
            percentage: m.percentage ?? 0,
            targetDeadline: m.targetDeadline || '-'
          });
        }
      });
    });

    const totalCount = contractorScopedProjects.length;
    const avgMilestonePct =
      totalCount > 0
        ? Math.round(sumMilestonePct / totalCount)
        : 0;

    const stageAverages = MILESTONE_STAGES.map((stage) => ({
      stage,
      label: STAGE_SHORT_LABELS[stage],
      avgPct: totalCount > 0 ? Math.round(stageSums[stage] / totalCount) : 0,
      color: STAGE_HEX_COLORS[stage]
    }));

    return {
      assignedCount: totalCount,
      pendingSitesCount,
      overdueStagesCount,
      avgMilestonePct,
      activeProjects,
      overdueStageItems,
      stageAverages
    };
  }, [contractorScopedProjects]);

  const scopedAlerts = useMemo(() => {
    return evaluateProjectAlerts(contractorScopedProjects);
  }, [contractorScopedProjects]);

  const criticalAlertsCount = useMemo(
    () => scopedAlerts.filter((a) => a.severity === 'critical').length,
    [scopedAlerts]
  );
  const majorAlertsCount = useMemo(
    () => scopedAlerts.filter((a) => a.severity === 'warning').length,
    [scopedAlerts]
  );

  const projectById = useMemo(() => {
    const map = new Map<string, TelecomProject>();
    contractorScopedProjects.forEach((p) => map.set(p.id, p));
    return map;
  }, [contractorScopedProjects]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    divisionFilter !== 'ALL' ||
    projectTypeFilter !== 'ALL' ||
    districtFilter !== 'ALL' ||
    statusFilter !== 'all';

  const monthlyBarData = useMemo(() => {
    const monthSet = new Set<string>();
    visibleProjects.forEach((p) => {
      const compDate = p.actualCompletionDate || p.targetEndDate || '';
      if (compDate !== '-' && /^\d{4}-\d{2}/.test(compDate)) monthSet.add(compDate.slice(0, 7));
      if (p.ctsRfsDate && p.ctsRfsDate.length >= 7) monthSet.add(p.ctsRfsDate.slice(0, 7));
    });

    let months = Array.from(monthSet).sort();
    if (months.length === 0) {
      months = ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01'];
    }

    return months.map((monthKey) => {
      const actualCompletionCount = visibleProjects.filter((p) => {
        const compDate = p.actualCompletionDate || p.targetEndDate || '';
        return compDate !== '-' && compDate.slice(0, 7) === monthKey;
      }).length;
      const ctsTargetRfsCount = visibleProjects.filter(
        (p) => (p.ctsRfsDate || '').slice(0, 7) === monthKey
      ).length;

      return {
        monthKey,
        monthLabel: formatMonthDisplay(monthKey),
        actualCompletionCount,
        ctsTargetRfsCount
      };
    });
  }, [visibleProjects]);

  const overdueKeys = useMemo(
    () => summaryStats.overdueStageItems.map((i) => `stage:${i.project.id}::${i.stage}`),
    [summaryStats.overdueStageItems]
  );

  const hasUnacknowledgedOverdue =
    summaryStats.overdueStagesCount > 0 &&
    (!acknowledgedOverdueKeys || overdueKeys.some((k) => !acknowledgedOverdueKeys.has(k)));

  const hasUnacknowledgedAlerts =
    scopedAlerts.length > 0 &&
    (!acknowledgedAlertIds || scopedAlerts.some((a) => !acknowledgedAlertIds.has(a.id)));

  const toggleKpiCard = (key: KpiCardKey) => {
    if (key === 'overdue' && overdueKeys.length > 0) {
      onAcknowledgeOverdue?.(overdueKeys);
    }
    if (key === 'alerts' && scopedAlerts.length > 0) {
      onAcknowledgeAlerts?.(scopedAlerts.map((a) => a.id));
    }
    setActiveKpiCard((prev) => (prev === key ? null : key));
  };

  const activePortalTheme =
    effectiveContractor !== 'ALL' ? getContractorTheme(effectiveContractor) : null;

  return (
    <div className="space-y-6">
      {/* Contractor Admin Workspace Header */}
      <div
        className={`bg-gradient-to-r ${
          activePortalTheme
            ? activePortalTheme.bannerClass
            : 'from-amber-600 via-orange-600 to-amber-700 border-amber-500/40'
        } rounded-2xl p-5 text-white shadow-md border`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white p-1.5 shadow-md border border-white/80 flex items-center justify-center shrink-0">
              <img
                src="/cts-logo.png"
                alt="CTS Company Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white border border-white/25">
                  <HardHat className="w-3.5 h-3.5" />
                  <span>{lockedContractor ? `${lockedContractor} Contractor Dashboard` : 'Contractor Organization Dashboard'}</span>
                </span>
                {lockedContractor && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-950/35 text-white/95 border border-white/20">
                    <Lock className="w-3 h-3" />
                    <span>{lockedContractor} Sites Only</span>
                  </span>
                )}
                {!isOnline && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-900/60 text-amber-200 border border-amber-300/40">
                    <WifiOff className="w-3 h-3" />
                    <span>Offline Field Mode</span>
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                {lockedContractor
                  ? `${lockedContractor} — Field Progress & Work Milestone Update Portal`
                  : 'Field Progress & Work Milestone Update Portal'}
              </h2>
              <p className={`text-xs max-w-2xl ${activePortalTheme ? activePortalTheme.bannerSubtextClass : 'text-amber-50'}`}>
                {lockedContractor
                  ? `Dedicated dashboard for ${lockedContractor}. Only ${lockedContractor} assigned sites/projects are displayed and editable here.`
                  : 'Click any summary card at the top to inspect site details, filter by project type and Sabah district, update project milestones or handover documents, and review monthly completion vs. CTS Target RFS below.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            {offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={onOpenOfflineQueue}
                className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold text-white transition-colors"
              >
                {offlineQueue.length} Queued Update{offlineQueue.length !== 1 ? 's' : ''}
              </button>
            )}
            <button
              id="btn-contractor-quick-update"
              type="button"
              onClick={() => visibleProjects[0] && onOpenDailyUpdate(visibleProjects[0])}
              disabled={visibleProjects.length === 0}
              className={`px-4 py-2.5 rounded-xl bg-white disabled:opacity-50 text-xs font-extrabold shadow-sm transition-colors flex items-center gap-1.5 ${
                activePortalTheme ? activePortalTheme.bannerActionClass : 'text-amber-800 hover:bg-amber-50'
              }`}
            >
              <PlusCircle className={`w-4 h-4 ${activePortalTheme ? activePortalTheme.iconClass : 'text-amber-600'}`} />
              <span>Log Site Daily Update</span>
            </button>
          </div>
        </div>

        {/* Contractor Organization Selector Strip (hidden in single-organization isolated dashboards) */}
        {!lockedContractor && (
        <>
        <div className="mt-4 pt-4 border-t border-white/20 flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider text-white/85 flex items-center gap-1 mr-1">
            <Building2 className="w-3.5 h-3.5" />
            <span>Contractor Org:</span>
          </span>

          <button
            type="button"
            onClick={() => onChangeContractor('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              selectedContractor === 'ALL'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
            }`}
          >
            All Contractors ({projects.length})
          </button>

          {contractorOptions.map((org) => {
            const count = projects.filter((p) => p.contractor === org).length;
            const isActive = selectedContractor === org;
            const orgTheme = getContractorTheme(org);
            return (
              <button
                key={org}
                id={`btn-contractor-org-${org.toLowerCase().replace(/\s+/g, '-')}`}
                type="button"
                onClick={() => onChangeContractor(org)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${orgTheme.dotClass} ${isActive ? '' : 'ring-1 ring-white/70'}`}
                />
                <span>{org} ({count})</span>
              </button>
            );
          })}

          <button
            id="btn-contractor-strip-add"
            type="button"
            onClick={() => setShowAddContractorInput(!showAddContractorInput)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900/40 hover:bg-slate-900/60 text-amber-100 border border-amber-300/40 transition-all flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Contractor</span>
          </button>
        </div>

        {showAddContractorInput && (
          <form onSubmit={handleSaveContractor} className="mt-3 pt-3 border-t border-white/20 flex flex-wrap items-center gap-2">
            <input
              id="input-contractor-strip-new"
              type="text"
              required
              autoFocus
              value={newContractorName}
              onChange={(e) => setNewContractorName(e.target.value)}
              placeholder="Enter new contractor organization name..."
              className="flex-1 min-w-[200px] bg-white text-slate-900 rounded-lg px-3 py-1.5 text-xs font-semibold focus:outline-hidden"
            />
            <button
              id="btn-contractor-strip-save"
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shadow-xs"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Contractor</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddContractorInput(false)}
              className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
            >
              Cancel
            </button>
          </form>
        )}
        </>
        )}
      </div>

      {/* 1. TOP SECTION: Clickable KPI Summary Cards (Click to show Detail Card or open Project Detail) */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <button
            id="card-contractor-kpi-assigned"
            type="button"
            onClick={() => toggleKpiCard('assigned')}
            className={`relative overflow-hidden text-left bg-white rounded-xl border p-4 shadow-xs transition-all hover:shadow-md cursor-pointer ${
              activePortalTheme ? activePortalTheme.hoverBorderClass : 'hover:border-slate-400'
            } ${
              activeKpiCard === 'assigned'
                ? activePortalTheme
                  ? activePortalTheme.highlightBorderClass
                  : 'border-slate-900 ring-2 ring-slate-200'
                : 'border-slate-200'
            }`}
          >
            {activePortalTheme && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ backgroundColor: activePortalTheme.hex }}
              />
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Assigned Sites
              </span>
              <span
                className={`text-[10px] font-bold flex items-center gap-0.5 ${
                  activePortalTheme ? activePortalTheme.iconClass : 'text-blue-600'
                }`}
              >
                <span>{activeKpiCard === 'assigned' ? 'Hide Detail' : 'View Detail'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-black text-slate-900">{summaryStats.assignedCount}</span>
              <span className="text-xs font-semibold text-slate-500 truncate max-w-[120px]">
                {effectiveContractor === 'ALL' ? 'All Orgs' : effectiveContractor}
              </span>
            </div>
          </button>

          <button
            id="card-contractor-kpi-active"
            type="button"
            onClick={() => toggleKpiCard('active')}
            className={`text-left bg-white rounded-xl border p-4 shadow-xs transition-all hover:shadow-md cursor-pointer ${
              activePortalTheme ? activePortalTheme.hoverBorderClass : 'hover:border-amber-400'
            } ${
              activeKpiCard === 'active'
                ? activePortalTheme
                  ? activePortalTheme.highlightBorderClass
                  : 'border-amber-600 ring-2 ring-amber-200'
                : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  activePortalTheme ? activePortalTheme.iconClass : 'text-amber-600'
                }`}
              >
                Active / Needs Update
              </span>
              <span
                className={`text-[10px] font-bold flex items-center gap-0.5 ${
                  activePortalTheme ? activePortalTheme.iconClass : 'text-amber-700'
                }`}
              >
                <span>{activeKpiCard === 'active' ? 'Hide Detail' : 'View Detail'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span
                className="text-2xl font-black"
                style={activePortalTheme ? { color: activePortalTheme.hexDark } : undefined}
              >
                {summaryStats.pendingSitesCount}
              </span>
              <span className="text-xs font-semibold text-slate-500">In progress</span>
            </div>
          </button>

          <button
            id="card-contractor-kpi-overdue"
            type="button"
            onClick={() => toggleKpiCard('overdue')}
            className={`relative overflow-hidden text-left bg-white rounded-xl border p-4 shadow-xs transition-all hover:shadow-md cursor-pointer ${
              summaryStats.overdueStagesCount > 0
                ? `border-red-500 hover:border-red-600 ${
                    hasUnacknowledgedOverdue
                      ? 'attention-pulse-red'
                      : 'attention-glow-steady-red'
                  }`
                : 'border-slate-200 hover:border-slate-300'
            } ${
              activeKpiCard === 'overdue' ? 'ring-2 ring-red-200' : ''
            }`}
          >
            {summaryStats.overdueStagesCount > 0 && (
              <span className="absolute inset-x-0 top-0 h-[3px] bg-red-500" />
            )}
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
                  summaryStats.overdueStagesCount > 0 ? 'text-red-600' : 'text-slate-500'
                }`}
              >
                <span>Overdue Stages</span>
                {summaryStats.overdueStagesCount > 0 && (
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full bg-red-500 shrink-0 ${
                      hasUnacknowledgedOverdue ? 'attention-dot-blink' : ''
                    }`}
                  />
                )}
              </span>
              <span
                className={`text-[10px] font-bold flex items-center gap-0.5 shrink-0 ${
                  summaryStats.overdueStagesCount > 0 ? 'text-red-700' : 'text-slate-600'
                }`}
              >
                <span>{activeKpiCard === 'overdue' ? 'Hide Detail' : 'View Detail'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-1">
              <span
                className={`text-2xl font-black tabular-nums ${
                  summaryStats.overdueStagesCount > 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {summaryStats.overdueStagesCount}
              </span>
              {summaryStats.overdueStagesCount === 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>All Clear</span>
                </span>
              ) : (
                <span className="text-xs font-semibold text-red-600">Action needed</span>
              )}
            </div>
          </button>

          <button
            id="card-contractor-kpi-alerts"
            type="button"
            onClick={() => toggleKpiCard('alerts')}
            className={`relative overflow-hidden text-left bg-white rounded-xl border p-4 shadow-xs transition-all hover:shadow-md cursor-pointer ${
              scopedAlerts.length > 0
                ? criticalAlertsCount > 0
                  ? `border-red-500 bg-red-50/35 hover:border-red-600 ${
                      hasUnacknowledgedAlerts
                        ? 'attention-pulse-critical'
                        : 'attention-glow-steady-critical'
                    }`
                  : `border-orange-500 bg-orange-50/35 hover:border-orange-600 ${
                      hasUnacknowledgedAlerts
                        ? 'attention-pulse-major'
                        : 'attention-glow-steady-major'
                    }`
                : 'border-slate-200 hover:border-slate-300'
            } ${
              activeKpiCard === 'alerts' ? 'ring-2 ring-red-200' : ''
            }`}
          >
            {scopedAlerts.length > 0 && (
              <span
                className={`absolute inset-x-0 top-0 h-[3px] ${
                  criticalAlertsCount > 0 ? 'bg-red-500' : 'bg-orange-500'
                }`}
              />
            )}
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                  scopedAlerts.length > 0
                    ? criticalAlertsCount > 0
                      ? 'text-red-700'
                      : 'text-orange-700'
                    : 'text-slate-500'
                }`}
              >
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    scopedAlerts.length > 0
                      ? criticalAlertsCount > 0
                        ? 'text-red-600'
                        : 'text-orange-600'
                      : 'text-slate-400'
                  }`}
                />
                <span>CTS RFS Alerts</span>
                {scopedAlerts.length > 0 && (
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      criticalAlertsCount > 0
                        ? `bg-red-500 ${hasUnacknowledgedAlerts ? 'attention-dot-blink-critical' : ''}`
                        : `bg-orange-500 ${hasUnacknowledgedAlerts ? 'attention-dot-blink-major' : ''}`
                    }`}
                  />
                )}
              </span>
              <span
                className={`text-[10px] font-bold flex items-center gap-0.5 shrink-0 ${
                  scopedAlerts.length > 0
                    ? criticalAlertsCount > 0
                      ? 'text-red-700'
                      : 'text-orange-700'
                    : 'text-slate-600'
                }`}
              >
                <span>{activeKpiCard === 'alerts' ? 'Hide Detail' : 'View Alerts'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-1">
              <span
                className={`text-2xl font-black tabular-nums ${
                  scopedAlerts.length > 0
                    ? criticalAlertsCount > 0
                      ? 'text-red-600'
                      : 'text-orange-600'
                    : 'text-slate-900'
                }`}
              >
                {scopedAlerts.length}
              </span>
              {scopedAlerts.length === 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>All Clear</span>
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-slate-600 truncate">
                  {`${criticalAlertsCount} Crit • ${majorAlertsCount} Maj`}
                </span>
              )}
            </div>
          </button>

          <button
            id="card-contractor-kpi-avg"
            type="button"
            onClick={() => toggleKpiCard('avg')}
            className={`text-left bg-white rounded-xl border p-4 shadow-xs transition-all hover:shadow-md hover:border-emerald-400 cursor-pointer ${
              activeKpiCard === 'avg' ? 'border-emerald-600 ring-2 ring-emerald-200' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                Avg Milestone Completion
              </span>
              <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-0.5">
                <span>{activeKpiCard === 'avg' ? 'Hide Detail' : 'View Detail'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-black text-emerald-700">{summaryStats.avgMilestonePct}%</span>
              <span className="text-xs font-semibold text-slate-500">Across {MILESTONE_STAGES.length} stages</span>
            </div>
          </button>
        </div>

        {/* Expandable Detail Card Panel when a Top KPI Card is clicked */}
        {activeKpiCard && (
          <div
            id="contractor-kpi-detail-card"
            className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
          >
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                {activeKpiCard === 'alerts' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                ) : (
                  <Layers className="w-4 h-4 text-amber-600" />
                )}
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    {activeKpiCard === 'assigned' && `Assigned Sites Detail (${summaryStats.assignedCount} projects)`}
                    {activeKpiCard === 'active' && `Active / Needs Update Detail (${summaryStats.pendingSitesCount} projects)`}
                    {activeKpiCard === 'overdue' && `Past-Deadline Milestone Stages (${summaryStats.overdueStagesCount} stages)`}
                    {activeKpiCard === 'alerts' && `CTS RFS Target Alerts (${scopedAlerts.length} active alerts — ${criticalAlertsCount} CRITICAL, ${majorAlertsCount} MAJOR)`}
                    {activeKpiCard === 'avg' && `Average Milestone Completion Breakdown (${summaryStats.avgMilestonePct}% overall)`}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Click any project row below to open full Project Detail &amp; Logs
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeKpiCard === 'active' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('in_progress');
                      setShowProjectList(true);
                      document.getElementById('contractor-project-list')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold transition-colors"
                  >
                    Filter List to In Progress
                  </button>
                )}
                {activeKpiCard === 'alerts' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('overdue');
                      setShowProjectList(true);
                      document.getElementById('contractor-project-list')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-bold transition-colors"
                  >
                    Filter List to CTS RFS Alerts
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveKpiCard(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
                  title="Close detail card"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4">
              {activeKpiCard === 'avg' && (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
                  {summaryStats.stageAverages.map((item) => (
                    <div key={item.stage} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span className="truncate">{item.label}</span>
                        <span>{item.avgPct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${item.avgPct}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeKpiCard === 'alerts' ? (
                scopedAlerts.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-500">
                    All CTS RFS Targets are on track — no 30-day MAJOR or 14-day CRITICAL RFS alerts triggered.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {scopedAlerts.map((alert) => {
                      const targetProj = projectById.get(alert.projectId);
                      const isCritical = alert.severity === 'critical';
                      const stageToUpdate =
                        alert.stage !== 'CTS RFS Target' ? (alert.stage as MilestoneStage) : undefined;
                      const countdownText =
                        alert.daysLateOrRemaining < 0
                          ? `${Math.abs(alert.daysLateOrRemaining)}d overdue`
                          : alert.daysLateOrRemaining === 0
                          ? 'Due Today'
                          : `${alert.daysLateOrRemaining}d left`;

                      return (
                        <div
                          key={alert.id}
                          className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 px-2 rounded-lg"
                        >
                          <button
                            type="button"
                            onClick={() => targetProj && onOpenDetails(targetProj)}
                            className="text-left min-w-0 flex-1"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-black text-white tracking-wider ${
                                  isCritical ? 'bg-rose-600' : 'bg-amber-600'
                                }`}
                              >
                                {alert.alertLabel}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold font-mono">
                                {alert.projectCode}
                              </span>
                              <span className="text-xs font-bold text-slate-900 hover:text-blue-700 truncate">
                                {alert.projectName}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                  alert.alertType === 'rfs_target'
                                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {alert.stage}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-1">{alert.message}</p>
                            <div className="text-[10.5px] text-slate-500 mt-0.5 flex items-center gap-3 flex-wrap">
                              <span>District: {alert.region}</span>
                              <span>Target Date: {alert.deadline}</span>
                              <span className={`font-bold ${isCritical ? 'text-rose-700' : 'text-amber-700'}`}>
                                {countdownText}
                              </span>
                            </div>
                          </button>

                          {targetProj && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => onOpenDetails(targetProj)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-white flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Project Detail</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenDailyUpdate(targetProj, stageToUpdate)}
                                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold"
                              >
                                Log Update
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )
              ) : activeKpiCard === 'overdue' ? (
                summaryStats.overdueStageItems.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-500">
                    No overdue milestone stages for the selected contractor scope.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {summaryStats.overdueStageItems.map((item, idx) => (
                      <div
                        key={`${item.project.id}-${item.stage}-${idx}`}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 px-2 rounded-lg"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenDetails(item.project)}
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold font-mono">
                              {item.project.code}
                            </span>
                            <span className="text-xs font-bold text-slate-900 hover:text-blue-700 truncate">
                              {item.project.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                              {getStageShortLabel(item.stage)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-3">
                            <span>District: {item.project.region}</span>
                            <span>Due: {item.targetDeadline}</span>
                            <span className="font-bold text-rose-700">{item.percentage}% complete</span>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(item.project)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-white flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Project Detail</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDailyUpdate(item.project, item.stage)}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold"
                          >
                            Update Stage
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                (() => {
                  const list =
                    activeKpiCard === 'active'
                      ? summaryStats.activeProjects
                      : contractorScopedProjects;

                  if (list.length === 0) {
                    return (
                      <div className="text-center py-6 text-xs text-slate-500">
                        No projects in this category for the current contractor selection.
                      </div>
                    );
                  }

                  return (
                    <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                      {list.map((proj) => {
                        const totals = computeWorkMilestoneTotals(proj);
                        return (
                          <div
                            key={proj.id}
                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 px-2 rounded-lg"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenDetails(proj)}
                              className="text-left min-w-0 flex-1"
                            >
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold font-mono">
                                  {proj.code}
                                </span>
                                {proj.projectType && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                      getProjectTypeMeta(proj.projectType).badgeClass
                                    }`}
                                  >
                                    {proj.projectType}
                                  </span>
                                )}
                                <span className="text-xs font-bold text-slate-900 hover:text-blue-700 truncate">
                                  {proj.name}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-3 flex-wrap">
                                <span>District: {proj.region}</span>
                                <span>CTS RFS: {proj.ctsRfsDate || '-'}</span>
                                <span className="font-bold text-blue-700">
                                  Milestone Avg: {totals.totalCompletionPercentage}%
                                </span>
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => onOpenDetails(proj)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-white flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Project Detail</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenDailyUpdate(proj)}
                                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold"
                              >
                                Log Update
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        )}
      </div>

      {/* 1B. CONTRACTOR SITE CHECK-IN & CHECK-OUT SECTION */}
      {onLogCheckInOut && (
        <div
          id="contractor-checkinout-section"
          className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Contractor Site Check-In &amp; Check-Out
                </h3>
                <p className="text-[11px] text-slate-500">
                  Record daily site attendance, weather condition, and field remarks. All entries are logged in Project Detail.
                </p>
              </div>
            </div>

            {activeCheckInProject && (() => {
              const latestLog = activeCheckInProject.checkInOutLogs?.[0];
              const totalLogs = activeCheckInProject.checkInOutLogs?.length || 0;
              return (
                <div className="flex items-center gap-2 flex-wrap">
                  {latestLog && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        latestLog.action === 'check_in'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {latestLog.action === 'check_in' ? (
                        <LogIn className="w-3 h-3" />
                      ) : (
                        <LogOut className="w-3 h-3" />
                      )}
                      <span>
                        Last: {latestLog.action === 'check_in' ? 'Checked In' : 'Checked Out'} ({latestLog.weatherCondition})
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenDetails(activeCheckInProject)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-slate-700 hover:text-teal-800 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>All Logs ({totalLogs})</span>
                  </button>
                </div>
              );
            })()}
          </div>

          {contractorScopedProjects.length === 0 ? (
            <p className="text-xs text-slate-500">
              No assigned projects available for Check-In or Check-Out yet.
            </p>
          ) : (
            <div className="space-y-3.5">
              {/* Project Search Engine for Check-In / Check-Out */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label
                    htmlFor="input-checkinout-project-search"
                    className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5"
                  >
                    <Search className="w-3.5 h-3.5 text-teal-600" />
                    <span>Find Project for Check-In / Check-Out</span>
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Showing{' '}
                    <strong className="text-slate-800">{filteredCheckInProjects.length}</strong> of{' '}
                    {contractorScopedProjects.length} site
                    {contractorScopedProjects.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="input-checkinout-project-search"
                    type="text"
                    value={checkInSearch}
                    onChange={(e) => {
                      setCheckInSearch(e.target.value);
                      setCheckInFeedback(null);
                    }}
                    placeholder="Search project by code, name, Sabah district, type, address, or engineer..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-9 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:bg-white transition-colors"
                  />
                  {checkInSearch && (
                    <button
                      type="button"
                      onClick={() => setCheckInSearch('')}
                      aria-label="Clear project search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Instant Quick-Pick Search Results */}
                {checkInSearch.trim() !== '' && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/80 overflow-hidden">
                    {filteredCheckInProjects.length === 0 ? (
                      <div className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          No projects match &ldquo;{checkInSearch.trim()}&rdquo;.
                        </span>
                        <button
                          type="button"
                          onClick={() => setCheckInSearch('')}
                          className="text-teal-700 hover:text-teal-800 font-bold underline cursor-pointer shrink-0"
                        >
                          Clear search
                        </button>
                      </div>
                    ) : (
                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-200/70">
                        {filteredCheckInProjects.map((p) => {
                          const isSelected = activeCheckInProject?.id === p.id;
                          const typeMeta = getProjectTypeMeta(p.projectType);
                          const latestLog = p.checkInOutLogs?.[0];
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setCheckInProjectId(p.id);
                                if (p.leadTechnician) {
                                  setCheckInTechnician(p.leadTechnician);
                                }
                                setCheckInFeedback(null);
                              }}
                              className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-teal-50/90 text-teal-950'
                                  : 'bg-white hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 shrink-0">
                                    {p.code}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${typeMeta.badgeClass}`}
                                  >
                                    {p.projectType}
                                  </span>
                                  <span className="text-xs font-bold truncate">
                                    {p.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 flex-wrap">
                                  <span className="inline-flex items-center gap-0.5">
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    {p.region}
                                  </span>
                                  {p.leadTechnician && (
                                    <span className="truncate">• PIC: {p.leadTechnician}</span>
                                  )}
                                  {latestLog && (
                                    <span
                                      className={`inline-flex items-center gap-0.5 font-semibold ${
                                        latestLog.action === 'check_in'
                                          ? 'text-emerald-700'
                                          : 'text-amber-700'
                                      }`}
                                    >
                                      • {latestLog.action === 'check_in' ? 'Checked In' : 'Checked Out'}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {isSelected ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-600 text-white text-[10.5px] font-bold shrink-0">
                                  <Check className="w-3 h-3" />
                                  Selected
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-teal-700 shrink-0">
                                  Select
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {/* Project Selector */}
                <div className="md:col-span-5">
                  <label
                    htmlFor="select-checkinout-project"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1"
                  >
                    Site / Project
                  </label>
                  <select
                    id="select-checkinout-project"
                    value={activeCheckInProject?.id || ''}
                    disabled={filteredCheckInProjects.length === 0}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setCheckInProjectId(nextId);
                      const chosen = filteredCheckInProjects.find((p) => p.id === nextId);
                      if (chosen?.leadTechnician) {
                        setCheckInTechnician(chosen.leadTechnician);
                      }
                      setCheckInFeedback(null);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 disabled:opacity-60 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  >
                    {filteredCheckInProjects.length === 0 ? (
                      <option value="">No matching sites found</option>
                    ) : (
                      filteredCheckInProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.code}] {p.name} ({p.region})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* Engineer / PIC */}
                <div className="md:col-span-3">
                  <label
                    htmlFor="input-checkinout-technician"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1"
                  >
                    Field PIC / Engineer
                  </label>
                  <input
                    id="input-checkinout-technician"
                    type="text"
                    value={checkInTechnician}
                    onChange={(e) => setCheckInTechnician(e.target.value)}
                    placeholder="Technician or engineer name"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {/* Weather Selector */}
                <div className="md:col-span-4">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Weather Condition
                  </span>
                  <div className="grid grid-cols-5 gap-1">
                    {(
                      [
                        { value: 'Sunny', label: 'Sunny', Icon: Sun },
                        { value: 'Cloudy', label: 'Cloudy', Icon: Cloud },
                        { value: 'Rainy', label: 'Rainy', Icon: CloudRain },
                        { value: 'Stormy', label: 'Storm', Icon: CloudLightning },
                        { value: 'High Wind', label: 'Windy', Icon: Wind }
                      ] as const
                    ).map(({ value, label, Icon }) => {
                      const active = checkInWeather === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setCheckInWeather(value)}
                          className={`py-1.5 px-1 rounded-lg border text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50 hover:text-sky-700'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Permit to Work (PTW) Upload Strip */}
              <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/90 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-emerald-950">
                        Permit to Work (PTW)
                      </span>
                      <span className="block text-[11px] text-emerald-800/80">
                        Upload approved PTW document (PDF or photo, max 4 MB) before Check-In / Check-Out.
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={ptwFileInputRef}
                      id="input-checkinout-ptw-file"
                      type="file"
                      accept=".pdf,image/*"
                      onChange={handlePtwFileChange}
                      className="hidden"
                    />
                    <button
                      id="btn-upload-checkinout-ptw"
                      type="button"
                      onClick={() => ptwFileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{checkInPtwName ? 'Replace PTW' : 'Upload Permit to Work (PTW)'}</span>
                    </button>
                  </div>
                </div>

                {checkInPtwError && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                    {checkInPtwError}
                  </div>
                )}

                {checkInPtwName && (
                  <div className="px-3 py-2 rounded-lg bg-white border border-emerald-200 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {checkInPtwName}
                      </span>
                      {checkInPtwSizeBytes ? (
                        <span className="text-[11px] font-mono text-slate-500 shrink-0">
                          ({formatPoDocSize(checkInPtwSizeBytes)})
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {checkInPtwDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenPtwPreview({
                              name: checkInPtwName,
                              sizeBytes: checkInPtwSizeBytes,
                              type: checkInPtwType,
                              dataUrl: checkInPtwDataUrl
                            })
                          }
                          className="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Preview</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleRemovePtwFile}
                        className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Workers on Site Table (Worker Name, CIDB, WAH Serial Number, SESP / NTSP) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                <div className="px-3 py-2 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-teal-700 shrink-0" />
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                        Workers on Site ({checkInWorkers.filter((w) => w.name.trim() || w.cidb.trim() || w.wahSerialNumber.trim() || w.sespNtsp.trim()).length} filled)
                      </span>
                      <span className="text-[11px] text-slate-500 ml-2 hidden sm:inline">
                        Record all personnel working on site with CIDB, WAH Serial Number &amp; SESP/NTSP.
                      </span>
                    </div>
                  </div>
                  <button
                    id="btn-add-checkin-worker"
                    type="button"
                    onClick={handleAddWorkerRow}
                    className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Worker</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr className="bg-white border-b border-slate-200 text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="px-2.5 py-2 w-10 text-center">#</th>
                        <th className="px-2.5 py-2">Worker Name</th>
                        <th className="px-2.5 py-2">CIDB</th>
                        <th className="px-2.5 py-2">WAH Serial Number</th>
                        <th className="px-2.5 py-2">SESP / NTSP</th>
                        <th className="px-2.5 py-2 w-14 text-center">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 bg-white">
                      {checkInWorkers.map((worker, idx) => (
                        <tr key={worker.id} className="hover:bg-slate-50/70">
                          <td className="px-2.5 py-1.5 text-center text-[11px] font-mono font-bold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={worker.name}
                              onChange={(e) =>
                                handleUpdateWorkerField(worker.id, 'name', e.target.value)
                              }
                              placeholder="Full worker name"
                              className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={worker.cidb}
                              onChange={(e) =>
                                handleUpdateWorkerField(worker.id, 'cidb', e.target.value)
                              }
                              placeholder="e.g. CIDB Green Card No."
                              className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={worker.wahSerialNumber}
                              onChange={(e) =>
                                handleUpdateWorkerField(worker.id, 'wahSerialNumber', e.target.value)
                              }
                              placeholder="e.g. WAH-2025-XXXX"
                              className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={worker.sespNtsp}
                              onChange={(e) =>
                                handleUpdateWorkerField(worker.id, 'sespNtsp', e.target.value)
                              }
                              placeholder="e.g. SESP / NTSP No."
                              className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveWorkerRow(worker.id)}
                              title={checkInWorkers.length > 1 ? 'Remove worker row' : 'Clear row'}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Remarks Space + Check-In / Check-Out Buttons */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                <div className="lg:col-span-8">
                  <label
                    htmlFor="textarea-checkinout-remarks"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1"
                  >
                    Site Remarks (Crew size, access status, work safety, weather impact, etc.)
                  </label>
                  <textarea
                    id="textarea-checkinout-remarks"
                    rows={2}
                    value={checkInRemarks}
                    onChange={(e) => setCheckInRemarks(e.target.value)}
                    placeholder="Enter remarks for Check-In or Check-Out (e.g. 4 crew arrived on site, trenching zone clear, tools inspected...)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500 resize-y"
                  />
                </div>

                <div className="lg:col-span-4 flex items-center gap-2">
                  <button
                    id="btn-contractor-check-in"
                    type="button"
                    onClick={() => handleSubmitCheckInOut('check_in')}
                    disabled={!activeCheckInProject}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Check In</span>
                  </button>
                  <button
                    id="btn-contractor-check-out"
                    type="button"
                    onClick={() => handleSubmitCheckInOut('check_out')}
                    disabled={!activeCheckInProject}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Check Out</span>
                  </button>
                </div>
              </div>

              {checkInFeedback && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{checkInFeedback}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckInFeedback(null)}
                    className="text-emerald-700 hover:text-emerald-950 p-0.5 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Latest 3 Check-In / Check-Out Entries Preview for Active Site */}
              {activeCheckInProject && (activeCheckInProject.checkInOutLogs?.length || 0) > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                    Recent Check-In / Check-Out Logs — {activeCheckInProject.code}
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {(activeCheckInProject.checkInOutLogs || []).slice(0, 3).map((log) => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-bold text-[10px] border ${
                              log.action === 'check_in'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {log.action === 'check_in' ? 'Check In' : 'Check Out'}
                          </span>
                          <span className="text-[10px] font-semibold text-sky-700">
                            {log.weatherCondition}
                          </span>
                        </div>
                        <div className="text-slate-700 font-medium truncate">
                          {log.technician} ·{' '}
                          <span className="font-mono text-slate-500">
                            {new Date(log.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}{' '}
                            ({log.date})
                          </span>
                        </div>
                        {log.remarks && (
                          <p className="text-slate-600 line-clamp-2">{log.remarks}</p>
                        )}
                        {log.ptwDocumentName && (
                          <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-[10px]">
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-800 truncate">
                              <ShieldCheck className="w-3 h-3 shrink-0" />
                              <span className="truncate">PTW: {log.ptwDocumentName}</span>
                            </span>
                            {log.ptwDocumentDataUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenPtwPreview({
                                    name: log.ptwDocumentName || 'Permit-to-Work',
                                    sizeBytes: log.ptwDocumentSizeBytes,
                                    type: log.ptwDocumentType,
                                    dataUrl: log.ptwDocumentDataUrl!
                                  })
                                }
                                className="shrink-0 text-emerald-700 hover:text-emerald-950 font-bold underline cursor-pointer"
                              >
                                View
                              </button>
                            )}
                          </div>
                        )}
                        {log.workersOnSite && log.workersOnSite.length > 0 && (
                          <div className="rounded bg-white border border-slate-200 p-1.5 space-y-1">
                            <span className="text-[10px] font-bold text-teal-800 flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              <span>Workers on Site ({log.workersOnSite.length})</span>
                            </span>
                            <div className="space-y-0.5 max-h-24 overflow-y-auto">
                              {log.workersOnSite.map((w, wIdx) => (
                                <div
                                  key={w.id || `${log.id}-w-${wIdx}`}
                                  className="text-[10px] text-slate-700 leading-snug border-t border-slate-100 pt-0.5 first:border-t-0 first:pt-0"
                                >
                                  <span className="font-bold text-slate-900">
                                    {wIdx + 1}. {w.name || '-'}
                                  </span>
                                  <div className="text-[9.5px] font-mono text-slate-500">
                                    CIDB: {w.cidb || '-'} · WAH: {w.wahSerialNumber || '-'} · SESP/NTSP:{' '}
                                    {w.sespNtsp || '-'}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. NEXT SECTION: Search Engine with Filter for Project Type & District */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-amber-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Search Engine &amp; Filters (Project Type &amp; District)
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                id="btn-contractor-reset-filters"
                type="button"
                onClick={handleResetFilters}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Filters</span>
              </button>
            )}
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
              Showing <strong>{visibleProjects.length}</strong> of {contractorScopedProjects.length} site{contractorScopedProjects.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Search Input */}
          <form onSubmit={handleContractorSearchSubmit} className="md:col-span-6 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                id="input-contractor-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lockedContractor
                    ? `Search ${lockedContractor} sites by code, name, Sabah district, project type, or technician...`
                    : 'Search assigned project by code, name, Sabah district, project type, or technician...'
                }
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-hidden transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  title="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              id="btn-contractor-admin-search"
              type="submit"
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 shadow-xs transition-colors shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
            </button>
          </form>

          {/* Filter: Project Type */}
          <div className="md:col-span-3">
            <label
              htmlFor="select-contractor-project-type"
              className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1"
            >
              <Tag className="w-3 h-3 text-amber-600" />
              <span>Project Type</span>
            </label>
            <select
              id="select-contractor-project-type"
              value={projectTypeFilter}
              onChange={(e) => setProjectTypeFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-hidden"
            >
              <option value="ALL">All Project Types ({contractorScopedProjects.length})</option>
              {projectTypeOptions.map((typeName) => {
                const count = contractorScopedProjects.filter((p) => (p.projectType || '') === typeName).length;
                return (
                  <option key={typeName} value={typeName}>
                    {typeName} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Filter: District */}
          <div className="md:col-span-3">
            <label
              htmlFor="select-contractor-district"
              className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1"
            >
              <MapPin className="w-3 h-3 text-amber-600" />
              <span>Sabah District</span>
            </label>
            <select
              id="select-contractor-district"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-hidden"
            >
              <option value="ALL">All Districts ({contractorScopedProjects.length})</option>
              {districtOptions.map((dist) => {
                const count = contractorScopedProjects.filter((p) => (p.region || '') === dist).length;
                return (
                  <option key={dist} value={dist}>
                    {dist} ({count})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Status Quick Filter Pills */}
        <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                statusFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({contractorScopedProjects.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('in_progress')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                statusFilter === 'in_progress' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              In Progress ({summaryStats.pendingSitesCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('overdue')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                statusFilter === 'overdue' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              CTS RFS Alert
            </button>
          </div>
        </div>
      </div>

      {/* 2B. Project List (Directly below Search Engine & Filters) */}
      <div id="contractor-project-list" className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div
          onClick={() => setShowProjectList(!showProjectList)}
          className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-100/70 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Project List ({visibleProjects.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Filtered site directory • Click any project to inspect details or log daily progress
              </p>
            </div>
          </div>

          <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
            <span>{showProjectList ? 'Hide List' : 'Show List'}</span>
            {showProjectList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>

        {showProjectList && (
          visibleProjects.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {lockedContractor && contractorScopedProjects.length === 0
                ? `No projects are currently assigned to ${lockedContractor}.`
                : 'No projects match your current Project Type, District, or search filters.'}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[840px]">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">Project Code</th>
                    <th className="py-2.5 px-3 font-bold min-w-[240px] max-w-[310px]">Project Name</th>
                    <th className="py-2.5 px-2.5 font-bold whitespace-nowrap">Type</th>
                    <th className="py-2.5 px-2.5 font-bold whitespace-nowrap">District</th>
                    <th className="py-2.5 px-2.5 font-bold whitespace-nowrap">Contractor</th>
                    <th className="py-2.5 px-2.5 font-bold whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-2.5 font-bold whitespace-nowrap">RFS Date</th>
                    <th className="py-2.5 px-2.5 font-bold whitespace-nowrap">Progress</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleProjects.map((project) => {
                    const milestoneTotals = computeWorkMilestoneTotals(project);
                    const rfsAlert = evaluateRfsAlertForProject(project);
                    const wayleave = getEffectiveWayleave(project);
                    const wlMeta = getWayleaveStatusMeta(wayleave.wayleaveStatus);
                    const showStatus =
                      project.projectStatus &&
                      CONTRACTOR_PROJECT_STATUS_OPTIONS.includes(project.projectStatus);

                    return (
                      <tr key={project.id} className="hover:bg-amber-50/40 transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(project)}
                            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-blue-700 text-white font-mono text-[10.5px] font-bold transition-colors cursor-pointer"
                          >
                            {project.code}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 min-w-[240px] max-w-[310px] whitespace-normal align-middle">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(project)}
                            className="text-left group cursor-pointer w-full"
                          >
                            <div className="text-[12.5px] font-bold text-slate-900 group-hover:text-blue-700 leading-snug break-words transition-colors">
                              {project.name}
                            </div>
                            {project.siteAddress && (
                              <div className="text-[10.5px] text-slate-500 line-clamp-1 mt-0.5">
                                {project.siteAddress}
                              </div>
                            )}
                          </button>
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap align-middle">
                          {project.projectType ? (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                getProjectTypeMeta(project.projectType).badgeClass
                              }`}
                            >
                              {project.projectType}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-700 font-medium align-middle">
                          {project.region}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap align-middle">
                          <div className="font-semibold text-slate-800">{project.contractor}</div>
                          {project.leadTechnician && (
                            <div className="text-[10px] text-slate-500">{project.leadTechnician}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap align-middle">
                          {showStatus && project.projectStatus ? (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-flex items-center gap-1 ${
                                PROJECT_STATUS_METAS[project.projectStatus]?.badgeClass ||
                                'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  PROJECT_STATUS_METAS[project.projectStatus]?.dotClass || 'bg-slate-500'
                                }`}
                              />
                              <span>{project.projectStatus}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">-</span>
                          )}
                          <div className="mt-1 text-[10.5px] font-medium tabular-nums">
                            <span className="text-slate-400">WL: </span>
                            <span className={wlMeta.textClass}>
                              {wlMeta.shortLabel} ({wayleave.progressPercentage}%)
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap align-middle">
                          {(() => {
                            const latestEot = getLatestEotApplication(project);
                            const approvedEot = getLatestApprovedEot(project);
                            const approvedNewRfs =
                              project.approvedEotRfsDate ||
                              approvedEot?.approvedNewRfsDate ||
                              approvedEot?.requestedNewRfsDate;
                            return (
                              <>
                                <div className={`font-semibold font-mono tabular-nums ${approvedNewRfs ? 'text-emerald-700' : 'text-blue-700'}`}>
                                  {approvedNewRfs || project.ctsRfsDate || '-'}
                                </div>
                                {approvedNewRfs && (
                                  <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    EOT Approved
                                  </span>
                                )}
                                {latestEot && latestEot.status === 'Pending CTS Approval' && (
                                  <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    EOT Pending
                                  </span>
                                )}
                                {latestEot && latestEot.status === 'Rejected' && !approvedNewRfs && (
                                  <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                    EOT Rejected
                                  </span>
                                )}
                                {rfsAlert && (
                                  <div
                                    className={`mt-0.5 text-[10px] font-bold tabular-nums ${
                                      rfsAlert.label === 'CRITICAL' ? 'text-rose-600' : 'text-amber-600'
                                    }`}
                                  >
                                    {rfsAlert.daysRemaining < 0
                                      ? `${Math.abs(rfsAlert.daysRemaining)}d late`
                                      : `${rfsAlert.daysRemaining}d left`}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap align-middle">
                          <div className="flex items-center gap-2">
                            <div className="w-14 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-amber-600"
                                style={{ width: `${milestoneTotals.totalCompletionPercentage}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {milestoneTotals.totalCompletionPercentage}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-right align-middle">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenDetails(project)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-white transition-colors inline-flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3 text-slate-500" />
                              <span>Detail</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenDailyUpdate(project)}
                              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition-colors"
                            >
                              Log Work
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* 3. BOTTOM: Per Month: Total Actual Completion vs. CTS Target RFS */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div
          onClick={() => setShowMonthlyChart(!showMonthlyChart)}
          className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-100/70 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <BarChart3 className={`w-4 h-4 ${activePortalTheme ? activePortalTheme.iconClass : 'text-amber-600'}`} />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Per Month: Total Actual Completion vs. CTS Target RFS ({effectiveContractor === 'ALL' ? 'All Contractors' : effectiveContractor})
              </h3>
              <p className="text-[11px] text-slate-500">
                Monthly delivery targets for {visibleProjects.length} matching site{visibleProjects.length !== 1 ? 's' : ''}
                {projectTypeFilter !== 'ALL' ? ` • Type: ${projectTypeFilter}` : ''}
                {districtFilter !== 'ALL' ? ` • District: ${districtFilter}` : ''}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
            <span>{showMonthlyChart ? 'Hide Chart' : 'Show Chart'}</span>
            {showMonthlyChart ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>

        {showMonthlyChart && (
          <div className="p-5">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyBarData} margin={{ top: 20, right: 20, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="monthLabel" tick={{ fill: '#334155', fontSize: 11, fontWeight: 700 }} />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, (dataMax: number) => Math.max(dataMax + 1, 3)]}
                    tick={{ fill: '#475569', fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(val: any, name: any) => [`${val} project${Number(val) === 1 ? '' : 's'}`, name]}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="actualCompletionCount"
                    name="Total Actual Completion"
                    fill={activePortalTheme ? activePortalTheme.hex : '#059669'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  >
                    <LabelList
                      dataKey="actualCompletionCount"
                      position="top"
                      formatter={(val: any) => (Number(val) > 0 ? String(val) : '')}
                      style={{
                        fill: activePortalTheme ? activePortalTheme.hexDark : '#047857',
                        fontSize: 11,
                        fontWeight: 800
                      }}
                    />
                  </Bar>
                  <Bar
                    dataKey="ctsTargetRfsCount"
                    name="CTS Target RFS"
                    fill={activePortalTheme ? activePortalTheme.hexLight : '#2563eb'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  >
                    <LabelList
                      dataKey="ctsTargetRfsCount"
                      position="top"
                      formatter={(val: any) => (Number(val) > 0 ? String(val) : '')}
                      style={{
                        fill: activePortalTheme ? activePortalTheme.hex : '#1d4ed8',
                        fontSize: 11,
                        fontWeight: 800
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* In-App Permit to Work (PTW) Preview Modal */}
      {previewPtwDoc && (
        <div
          id="modal-contractor-ptw-preview"
          className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={handleClosePtwPreview}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                  Permit to Work (PTW)
                </span>
                <h4 className="text-sm font-bold truncate flex items-center gap-2">
                  <span className="truncate">{previewPtwDoc.name}</span>
                  {previewPtwDoc.sizeBytes ? (
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      ({formatPoDocSize(previewPtwDoc.sizeBytes)})
                    </span>
                  ) : null}
                </h4>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={ptwPreviewBlobUrl || previewPtwDoc.dataUrl}
                  download={previewPtwDoc.name}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={handleClosePtwPreview}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Close PTW preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-4 flex items-center justify-center min-h-[420px] overflow-auto">
              {ptwPreviewBlobUrl ? (
                <iframe
                  title={`PTW - ${previewPtwDoc.name}`}
                  src={ptwPreviewBlobUrl}
                  className="w-full h-[72vh] rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                <img
                  src={previewPtwDoc.dataUrl}
                  alt={previewPtwDoc.name}
                  className="max-w-full max-h-[72vh] rounded-lg border border-slate-300 bg-white object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
