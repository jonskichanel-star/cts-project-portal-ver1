import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  TelecomProject, 
  MilestoneStage,
  SitePhoto,
  PoStatusChoice,
  VoPoItem,
  WayleaveStageStatus,
  WayleaveTracking,
  WayleaveUpdateLog,
  AdditionalPermitAuthority,
  FinanceUploadedPo,
  ContractorCheckInOutLog
} from '../types';
import { getProjectMilestoneStages } from '../utils/alertEngine';
import { 
  X, 
  Calendar, 
  MapPin, 
  User, 
  Camera, 
  Clock, 
  CheckCircle2, 
  PlusCircle, 
  ExternalLink,
  Edit2,
  Check,
  Building,
  Receipt,
  DollarSign,
  TrendingUp,
  FolderCheck,
  FileText,
  Download,
  Lock,
  FileCheck2,
  Save,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  CalendarClock,
  Send,
  XCircle,
  AlertTriangle,
  Eye,
  LogIn,
  LogOut,
  Sun,
  Cloud,
  CloudRain,
  CloudLightning,
  Wind,
  Users,
  ShieldCheck,
  BookOpenCheck,
  Paperclip,
  Upload
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { getProjectTypeMeta } from '../data/projectTypes';
import { getContractorBadgeClass } from '../data/contractors';
import { PROJECT_STATUS_METAS, CONTRACTOR_PROJECT_STATUS_OPTIONS } from '../data/projectStatus';
import { SabahMap, getProjectStartEnd } from './SabahMap';
import { calculateDistanceKm, formatDistanceSpan, getGoogleMapsRouteUrl } from '../utils/geo';
import {
  computeProjectPoSummary,
  getPoStatusBadgeClass,
  getPoProgressBadgeClass,
  getEffectivePoStatus,
  PO_STATUS_OPTIONS,
  PO_PROGRESS_OPTIONS,
  formatPoDocSize,
  createPdfBlobUrl,
  readPdfFileAsDataUrl
} from '../utils/poUtils';
import { STANDARD_HANDOVER_CATEGORIES, computeHandoverSummary, formatFileSize } from '../utils/handoverUtils';
import {
  WAYLEAVE_AUTHORITY_OPTIONS,
  WAYLEAVE_STATUS_OPTIONS,
  WAYLEAVE_STATUS_METAS,
  formatWayleaveAuthorities,
  formatWayleaveAuthorityLabel,
  getEffectiveWayleave,
  getWayleaveStatusMeta,
  isWayleaveTargetOverdue
} from '../utils/wayleaveUtils';
import type { WayleaveSavePayload } from './WayleaveDashboard';
import {
  buildStageDayByDayHistory,
  buildSingleStageChartSeries,
  buildAllStagesChartSeries,
  getStageLogCounts,
  computeWorkMilestoneTotals,
  getStageShortLabel,
  getStageHexColor
} from '../utils/stageAccumulation';

import {
  EOT_JUSTIFICATION_CATEGORIES,
  computeEotExtensionDays,
  getEotStatusBadgeClass,
  getProjectEotApplications,
  getLatestApprovedEot
} from '../utils/eotUtils';
import { generateEotPdf } from '../utils/eotPdfGenerator';
import {
  GREENBOOK_FLOW_STEPS,
  GreenbookSubmitPayload,
  getGreenbookFlowStepIndex,
  getGreenbookStatusBadgeClass,
  getProjectGreenbookPoTargets
} from '../utils/greenbookUtils';

export interface EotSubmitPayload {
  requestedNewRfsDate: string;
  justificationCategory: string;
  detailedJustification: string;
  mitigationPlan?: string;
  submittedBy: string;
}

interface ProjectDetailModalProps {
  isOpen: boolean;
  project: TelecomProject | null;
  onClose: () => void;
  onOpenDailyUpdate?: (project: TelecomProject) => void;
  onEditProject?: (project: TelecomProject) => void;
  onDeleteProject?: (project: TelecomProject) => void;
  onUpdateStageDeadline?: (projectId: string, stage: MilestoneStage, newDeadline: string) => void;
  onUpdateActualCompletionDate?: (projectId: string, newActualCompletionDate: string) => void;
  canEditPoVoProgress?: boolean;
  onUpdateProjectPoVo?: (updatedProject: TelecomProject) => void;
  contractorMode?: boolean;
  wayleaveMode?: boolean;
  financeMode?: boolean;
  rolloutMode?: boolean;
  masterAdminMode?: boolean;
  onUpdateWayleave?: (payload: WayleaveSavePayload) => void;
  onSubmitEot?: (projectId: string, payload: EotSubmitPayload) => void;
  onReviewEot?: (
    projectId: string,
    eotId: string,
    decision: 'Approved' | 'Rejected',
    approvedNewRfsDate?: string,
    decisionRemarks?: string
  ) => void;
  onSubmitGreenbook?: (projectId: string, payload: GreenbookSubmitPayload) => void;
  defaultActorName?: string;
  financePos?: FinanceUploadedPo[];
  onLinkFinancePo?: (projectId: string, financePoId: string) => void;
  isOnline?: boolean;
}

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  isOpen,
  project,
  onClose,
  onOpenDailyUpdate,
  onEditProject,
  onDeleteProject,
  onUpdateStageDeadline,
  onUpdateActualCompletionDate,
  canEditPoVoProgress = false,
  onUpdateProjectPoVo,
  contractorMode = false,
  wayleaveMode = false,
  financeMode = false,
  rolloutMode = false,
  masterAdminMode = false,
  onUpdateWayleave,
  onSubmitEot,
  onReviewEot,
  onSubmitGreenbook,
  defaultActorName,
  financePos = [],
  onLinkFinancePo,
  isOnline = true
}) => {
  const canMasterEdit = masterAdminMode;
  const canEditWayleaveHere = (wayleaveMode || canMasterEdit) && Boolean(onUpdateWayleave);
  const canEditPoVoFull = !contractorMode && (financeMode || canMasterEdit);
  const [activeTab, setActiveTab] = useState<'overview' | 'monitoring' | 'photos' | 'logs'>('overview');
  const [monitoringStageFilter, setMonitoringStageFilter] = useState<MilestoneStage | 'all'>('all');
  const [photoFilterStage, setPhotoFilterStage] = useState<string>('all');
  const [selectedPhotoForZoom, setSelectedPhotoForZoom] = useState<SitePhoto | null>(null);
  const [poPdfPreviewBlobUrl, setPoPdfPreviewBlobUrl] = useState<string | null>(null);
  const [isPoPdfPreviewOpen, setIsPoPdfPreviewOpen] = useState<boolean>(false);
  const [previewPtwLog, setPreviewPtwLog] = useState<ContractorCheckInOutLog | null>(null);
  const [ptwPreviewBlobUrl, setPtwPreviewBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (poPdfPreviewBlobUrl) {
        URL.revokeObjectURL(poPdfPreviewBlobUrl);
      }
    };
  }, [poPdfPreviewBlobUrl]);

  useEffect(() => {
    return () => {
      if (ptwPreviewBlobUrl) {
        URL.revokeObjectURL(ptwPreviewBlobUrl);
      }
    };
  }, [ptwPreviewBlobUrl]);

  const handleOpenProjectPoPdf = () => {
    if (!project?.poDocumentDataUrl) return;
    if (poPdfPreviewBlobUrl) {
      URL.revokeObjectURL(poPdfPreviewBlobUrl);
    }
    const blobUrl = createPdfBlobUrl(project.poDocumentDataUrl);
    setPoPdfPreviewBlobUrl(blobUrl);
    setIsPoPdfPreviewOpen(true);
  };

  const handleCloseProjectPoPdf = () => {
    if (poPdfPreviewBlobUrl) {
      URL.revokeObjectURL(poPdfPreviewBlobUrl);
    }
    setPoPdfPreviewBlobUrl(null);
    setIsPoPdfPreviewOpen(false);
  };

  const handleOpenPtwPreview = (log: ContractorCheckInOutLog) => {
    if (!log.ptwDocumentDataUrl) return;
    if (ptwPreviewBlobUrl) {
      URL.revokeObjectURL(ptwPreviewBlobUrl);
      setPtwPreviewBlobUrl(null);
    }
    const isPdf =
      (log.ptwDocumentType || '').toLowerCase().includes('pdf') ||
      (log.ptwDocumentName || '').toLowerCase().endsWith('.pdf') ||
      log.ptwDocumentDataUrl.startsWith('data:application/pdf');
    if (isPdf) {
      const blobUrl = createPdfBlobUrl(log.ptwDocumentDataUrl);
      setPtwPreviewBlobUrl(blobUrl);
    }
    setPreviewPtwLog(log);
  };

  const handleClosePtwPreview = () => {
    if (ptwPreviewBlobUrl) {
      URL.revokeObjectURL(ptwPreviewBlobUrl);
    }
    setPtwPreviewBlobUrl(null);
    setPreviewPtwLog(null);
  };

  // Editing deadline state
  const [editingStage, setEditingStage] = useState<MilestoneStage | null>(null);
  const [tempDeadline, setTempDeadline] = useState<string>('');

  // Editing Actual Completion Date state
  const [isEditingActualDate, setIsEditingActualDate] = useState<boolean>(false);
  const [tempActualDate, setTempActualDate] = useState<string>('-');

  // Editing Main PO & VO Progress state (CTS Admin & Finance Dept)
  const [isEditingPoVo, setIsEditingPoVo] = useState<boolean>(false);
  const [draftPoNumber, setDraftPoNumber] = useState<string>('');
  const [draftPoValue, setDraftPoValue] = useState<string>('');
  const [draftPoDate, setDraftPoDate] = useState<string>('');
  const [draftSofDate, setDraftSofDate] = useState<string>('');
  const [draftPoStatus, setDraftPoStatus] = useState<PoStatusChoice>('Open PO');
  const [draftPoProgress, setDraftPoProgress] = useState<string>('');
  const [draftVoPos, setDraftVoPos] = useState<VoPoItem[]>([]);

  // Selected small milestone card inside Detail Work Progress per Milestone (shows deadline editor, notes & published logs)
  const [selectedMilestoneStage, setSelectedMilestoneStage] = useState<MilestoneStage | null>(null);
  const [showAllMilestonesMonitoring, setShowAllMilestonesMonitoring] = useState<boolean>(false);
  const [allMilestonesMonitoringScope, setAllMilestonesMonitoringScope] = useState<'all' | MilestoneStage>('all');
  const [showCheckInOutLogs, setShowCheckInOutLogs] = useState<boolean>(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);

  // Editing Wayleave Portion ONLY (Wayleave Admin)
  const [isEditingWayleave, setIsEditingWayleave] = useState<boolean>(false);
  const [draftWlStatus, setDraftWlStatus] = useState<WayleaveStageStatus>('Wayleave Application');
  const [draftWlPct, setDraftWlPct] = useState<number>(25);
  const [draftWlAuthority, setDraftWlAuthority] = useState<string>('DBKK');
  const [draftWlCustomAuthority, setDraftWlCustomAuthority] = useState<string>('');
  const [draftWlPlantationName, setDraftWlPlantationName] = useState<string>('');
  const [draftWlRefNo, setDraftWlRefNo] = useState<string>('');
  const [draftWlExtraAuthorities, setDraftWlExtraAuthorities] = useState<
    Array<{ id: string; authority: string; customAuthority: string; plantationName: string; referenceNo: string }>
  >([]);
  const [draftWlSubmissionDate, setDraftWlSubmissionDate] = useState<string>('');
  const [draftWlTargetDate, setDraftWlTargetDate] = useState<string>('');
  const [draftWlActualDate, setDraftWlActualDate] = useState<string>('');
  const [draftWlFee, setDraftWlFee] = useState<string>('');
  const [draftWlOfficer, setDraftWlOfficer] = useState<string>('');
  const [draftWlRemarks, setDraftWlRemarks] = useState<string>('');

  // Contractor EOT Application State
  const [isApplyingEot, setIsApplyingEot] = useState<boolean>(false);
  const [draftEotNewRfsDate, setDraftEotNewRfsDate] = useState<string>('');
  const [draftEotCategory, setDraftEotCategory] = useState<string>(EOT_JUSTIFICATION_CATEGORIES[0]);
  const [draftEotJustification, setDraftEotJustification] = useState<string>('');
  const [draftEotMitigation, setDraftEotMitigation] = useState<string>('');
  const [draftEotSubmittedBy, setDraftEotSubmittedBy] = useState<string>('');
  const [eotFormError, setEotFormError] = useState<string>('');

  // CTS Admin EOT Review Inline State (inside Detail modal)
  const [reviewApprovedDates, setReviewApprovedDates] = useState<Record<string, string>>({});
  const [reviewRemarks, setReviewRemarks] = useState<Record<string, string>>({});

  // Contractor Greenbook / Final Claim Inline State (inside Project Detail modal)
  const [isGreenbookOpen, setIsGreenbookOpen] = useState<boolean>(false);
  const [draftGbSubmittedTo, setDraftGbSubmittedTo] = useState<string>('');
  const [draftGbDate, setDraftGbDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [draftGbSubmittedBy, setDraftGbSubmittedBy] = useState<string>(defaultActorName || '');
  const [draftGbRemarks, setDraftGbRemarks] = useState<string>('');
  const [draftGbDocFile, setDraftGbDocFile] = useState<{
    name: string;
    sizeBytes: number;
    type: string;
    dataUrl: string;
  } | null>(null);
  const [gbFormError, setGbFormError] = useState<string>('');
  const [gbSubmitSuccess, setGbSubmitSuccess] = useState<string>('');
  const gbFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setEditingStage(null);
    setIsEditingActualDate(false);
    setIsEditingPoVo(false);
    setIsEditingWayleave(false);
    setIsApplyingEot(false);
    setEotFormError('');
    setIsGreenbookOpen(false);
    setDraftGbSubmittedTo('');
    setDraftGbDate(new Date().toISOString().split('T')[0]);
    setDraftGbSubmittedBy(defaultActorName || '');
    setDraftGbRemarks('');
    setDraftGbDocFile(null);
    setGbFormError('');
    setGbSubmitSuccess('');
    setSelectedMilestoneStage(null);
    setShowAllMilestonesMonitoring(false);
    setAllMilestonesMonitoringScope('all');
    setShowCheckInOutLogs(false);
    setConfirmDeleteOpen(false);
  }, [project?.id, isOpen, contractorMode, wayleaveMode, financeMode, defaultActorName]);

  const stageLogCounts = useMemo(() => {
    if (!project) {
      return {
        'Digging Hole': 0,
        'Pole Erected': 0,
        'Pole Accessories Installation': 0,
        'Cable Laying': 0,
        'Splicing & Testing Commissioning': 0
      };
    }
    return getStageLogCounts(project);
  }, [project]);

  const monitoringHistory = useMemo(() => {
    if (!project) return [];
    return buildStageDayByDayHistory(project, monitoringStageFilter);
  }, [project, monitoringStageFilter]);

  const singleStageChartData = useMemo(() => {
    if (!project || monitoringStageFilter === 'all') return [];
    return buildSingleStageChartSeries(project, monitoringStageFilter);
  }, [project, monitoringStageFilter]);

  const allStagesChartData = useMemo(() => {
    if (!project || monitoringStageFilter !== 'all') return [];
    return buildAllStagesChartSeries(project);
  }, [project, monitoringStageFilter]);

  const enrichedAllLogs = useMemo(() => {
    if (!project) return [];
    return [...buildStageDayByDayHistory(project, 'all')].reverse();
  }, [project]);

  const milestoneTotals = useMemo(() => {
    if (!project) return null;
    return computeWorkMilestoneTotals(project);
  }, [project]);

  if (!isOpen || !project) return null;

  const handleStartEditDeadline = (stage: MilestoneStage, currentDeadline: string) => {
    if ((!canMasterEdit && (contractorMode || wayleaveMode || financeMode)) || !onUpdateStageDeadline) return;
    setEditingStage(stage);
    setTempDeadline(currentDeadline);
  };

  const handleSaveDeadline = (stage: MilestoneStage) => {
    if ((!canMasterEdit && (contractorMode || wayleaveMode || financeMode)) || !onUpdateStageDeadline) {
      setEditingStage(null);
      return;
    }
    if (tempDeadline) {
      onUpdateStageDeadline(project.id, stage, tempDeadline);
    }
    setEditingStage(null);
  };

  const todayIso = new Date().toISOString().split('T')[0];

  const handleOpenApplyEot = () => {
    if (!contractorMode || !onSubmitEot) return;
    const baseRfs = project.ctsRfsDate || (project.targetEndDate && project.targetEndDate !== '-' ? project.targetEndDate : todayIso);
    const parsedBase = new Date(`${baseRfs}T00:00:00`);
    const suggestedDate = !Number.isNaN(parsedBase.getTime())
      ? new Date(parsedBase.getTime() + 14 * 86400000).toISOString().split('T')[0]
      : '';
    setDraftEotNewRfsDate(suggestedDate);
    setDraftEotCategory(EOT_JUSTIFICATION_CATEGORIES[0]);
    setDraftEotJustification('');
    setDraftEotMitigation('');
    setDraftEotSubmittedBy(project.leadTechnician || project.contractor || '');
    setEotFormError('');
    setActiveTab('overview');
    setIsApplyingEot(true);
    setTimeout(() => {
      document.getElementById('eot-section-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleToggleGreenbookPanel = () => {
    const nextOpen = !isGreenbookOpen;
    setActiveTab('overview');
    setIsGreenbookOpen(nextOpen);
    setGbFormError('');
    setGbSubmitSuccess('');
    if (nextOpen) {
      if (!draftGbSubmittedBy) {
        setDraftGbSubmittedBy(defaultActorName || project.leadTechnician || project.contractor || '');
      }
      setTimeout(() => {
        document.getElementById('greenbook-section-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleGbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGbFormError('');
    if (file.size > 12 * 1024 * 1024) {
      setGbFormError('Document exceeds 12MB limit. Please attach a smaller PDF or document.');
      return;
    }
    try {
      const dataUrl = await readPdfFileAsDataUrl(file);
      setDraftGbDocFile({
        name: file.name,
        sizeBytes: file.size,
        type: file.type || 'application/pdf',
        dataUrl
      });
    } catch {
      setGbFormError('Unable to read the attached file. Please try again.');
    }
  };

  const handleSubmitGreenbookForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractorMode || !onSubmitGreenbook) return;
    setGbFormError('');
    setGbSubmitSuccess('');

    if (!draftGbSubmittedTo.trim()) {
      setGbFormError('Please enter who the Greenbook / Final Claim is submitted to.');
      return;
    }
    if (!draftGbDate) {
      setGbFormError('Please enter the submission date.');
      return;
    }

    const connectedPoList = getProjectGreenbookPoTargets(project);
    const primaryPo = connectedPoList[0];
    const resolvedPoNumber =
      primaryPo?.poNumber || (project.poNumber || '').trim() || project.code;

    onSubmitGreenbook(project.id, {
      targetType: primaryPo?.targetType || 'BASE_PO',
      poNumber: resolvedPoNumber,
      voId: primaryPo?.voId,
      submittedTo: draftGbSubmittedTo.trim(),
      submittedDate: draftGbDate,
      submittedBy:
        draftGbSubmittedBy.trim() || defaultActorName || `${project.contractor} Officer`,
      remarks: draftGbRemarks.trim() || undefined,
      documentName: draftGbDocFile?.name,
      documentSizeBytes: draftGbDocFile?.sizeBytes,
      documentType: draftGbDocFile?.type,
      documentDataUrl: draftGbDocFile?.dataUrl
    });

    setDraftGbRemarks('');
    setDraftGbDocFile(null);
    if (gbFileInputRef.current) gbFileInputRef.current.value = '';
    setGbSubmitSuccess(
      `Greenbook / Final Claim submitted to ${draftGbSubmittedTo.trim()} for ${project.code}.`
    );
  };

  const handleSubmitEotForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractorMode || !onSubmitEot) return;

    const currentRfs = project.ctsRfsDate || (project.targetEndDate && project.targetEndDate !== '-' ? project.targetEndDate : '');
    if (!draftEotNewRfsDate) {
      setEotFormError('Please select the Requested New RFS Date.');
      return;
    }
    if (currentRfs && draftEotNewRfsDate <= currentRfs) {
      setEotFormError(`Requested New RFS Date must be later than current CTS RFS Date (${currentRfs}).`);
      return;
    }
    if (!draftEotJustification.trim() || draftEotJustification.trim().length < 10) {
      setEotFormError('Please provide a detailed justification (at least 10 characters) explaining the extension request.');
      return;
    }
    if (!draftEotSubmittedBy.trim()) {
      setEotFormError('Please enter the name of the contractor officer submitting this EOT.');
      return;
    }

    onSubmitEot(project.id, {
      requestedNewRfsDate: draftEotNewRfsDate,
      justificationCategory: draftEotCategory,
      detailedJustification: draftEotJustification.trim(),
      mitigationPlan: draftEotMitigation.trim() || undefined,
      submittedBy: draftEotSubmittedBy.trim()
    });
    setIsApplyingEot(false);
    setEotFormError('');
  };

  const handleStartEditActualDate = () => {
    if (!canMasterEdit && (wayleaveMode || financeMode)) return;
    const currentVal = project.actualCompletionDate || project.targetEndDate || '-';
    setTempActualDate(currentVal && currentVal !== '-' ? currentVal : todayIso);
    setIsEditingActualDate(true);
  };

  const handleSaveActualDate = () => {
    if (!canMasterEdit && (wayleaveMode || financeMode)) {
      setIsEditingActualDate(false);
      return;
    }
    if (onUpdateActualCompletionDate) {
      onUpdateActualCompletionDate(project.id, tempActualDate || '-');
    }
    setIsEditingActualDate(false);
  };

  const handleStartEditWayleave = () => {
    if (!canEditWayleaveHere) return;
    const wl = getEffectiveWayleave(project);
    const isStdAuth = WAYLEAVE_AUTHORITY_OPTIONS.includes(wl.authority as any);
    setDraftWlStatus(wl.wayleaveStatus);
    setDraftWlPct(wl.progressPercentage);
    setDraftWlAuthority(isStdAuth ? wl.authority : 'Multi-Agency / Other');
    setDraftWlCustomAuthority(isStdAuth ? '' : wl.authority);
    setDraftWlPlantationName(wl.plantationName || '');
    setDraftWlRefNo(wl.referenceNo || '');
    setDraftWlExtraAuthorities(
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
    setDraftWlSubmissionDate(wl.submissionDate || project.startDate || todayIso);
    setDraftWlTargetDate(wl.targetApprovalDate || '');
    setDraftWlActualDate(wl.actualApprovalDate || '');
    setDraftWlFee(wl.permitFee || '');
    setDraftWlOfficer(wl.assignedOfficer || project.leadTechnician || '');
    setDraftWlRemarks(wl.remarks || '');
    setIsEditingWayleave(true);
  };

  const handleSaveDetailWayleave = () => {
    if (!canEditWayleaveHere || !onUpdateWayleave) return;
    const resolvedAuthority =
      draftWlAuthority === 'Multi-Agency / Other' && draftWlCustomAuthority.trim()
        ? draftWlCustomAuthority.trim()
        : draftWlAuthority;
    const resolvedPlantationName =
      resolvedAuthority === 'Estate/Plantation' && draftWlPlantationName.trim()
        ? draftWlPlantationName.trim()
        : undefined;

    const resolvedExtras: AdditionalPermitAuthority[] = draftWlExtraAuthorities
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

    const cleanPct = Math.min(100, Math.max(0, Math.round(Number(draftWlPct) || 0)));
    const existingLogs = project.wayleave?.logs || [];
    const officerName = draftWlOfficer.trim() || 'Wayleave Officer';
    const noteText =
      draftWlRemarks.trim() ||
      `${draftWlStatus} (${cleanPct}%) under ${combinedAuthorityLabel}${draftWlRefNo.trim() ? ` · Ref ${draftWlRefNo.trim()}` : ''}`;

    const newLog: WayleaveUpdateLog = {
      id: `wl-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: todayIso,
      timestamp: new Date().toISOString(),
      updatedBy: officerName,
      wayleaveStatus: draftWlStatus,
      progressPercentage: cleanPct,
      authority: combinedAuthorityLabel,
      additionalAuthorities: resolvedExtras.length > 0 ? resolvedExtras : undefined,
      referenceNo: draftWlRefNo.trim() || undefined,
      notes: noteText,
      isSynced: isOnline
    };

    const updatedWayleave: WayleaveTracking = {
      wayleaveStatus: draftWlStatus,
      progressPercentage: cleanPct,
      authority: resolvedAuthority,
      plantationName: resolvedPlantationName,
      additionalAuthorities: resolvedExtras,
      referenceNo: draftWlRefNo.trim() || undefined,
      submissionDate: draftWlSubmissionDate || undefined,
      targetApprovalDate: draftWlTargetDate || undefined,
      actualApprovalDate: draftWlActualDate || undefined,
      permitFee: draftWlFee.trim() || undefined,
      assignedOfficer: officerName,
      remarks: draftWlRemarks.trim() || undefined,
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
    setIsEditingWayleave(false);
  };

  const handleStartEditPoVo = () => {
    if (!canEditPoVoProgress && !canEditPoVoFull) return;
    setDraftPoNumber(project.poNumber || '');
    setDraftPoValue(project.poValue || project.budget || '');
    setDraftPoDate(project.poDate || project.startDate || todayIso);
    setDraftSofDate(project.sofDate || '');
    setDraftPoStatus(getEffectivePoStatus(project));
    setDraftPoProgress(project.poProgress || '');
    setDraftVoPos(
      Array.isArray(project.voPos)
        ? project.voPos.map((v) => ({
            ...v,
            issuedDate: v.issuedDate || todayIso,
            voStatus: v.voStatus || 'Open PO'
          }))
        : []
    );
    setIsEditingPoVo(true);
  };

  const handleAddDetailDraftVo = () => {
    const nextIdx = draftVoPos.length + 1;
    const basePoNum = (canEditPoVoFull ? draftPoNumber : project.poNumber) || '';
    const prefix = basePoNum.trim()
      ? `VO-${basePoNum.trim()}`
      : `VO-PO-${new Date().getFullYear()}`;
    setDraftVoPos((prev) => [
      ...prev,
      {
        id: `vo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        voPoNumber: `${prefix}-${nextIdx}`,
        voPoValue: '',
        description: '',
        issuedDate: todayIso,
        voStatus: 'Open PO',
        voProgress: ''
      }
    ]);
  };

  const handleRemoveDetailDraftVo = (id: string) => {
    setDraftVoPos((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateDetailDraftVo = (id: string, field: keyof VoPoItem, value: string) => {
    setDraftVoPos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveDetailPoVo = () => {
    if (!onUpdateProjectPoVo) return;
    const cleanedVos: VoPoItem[] = (
      canEditPoVoFull
        ? draftVoPos.filter((v) => v.voPoNumber.trim() || v.voPoValue.trim())
        : draftVoPos
    ).map((v) => ({
      ...v,
      voPoNumber: v.voPoNumber.trim() || 'VO-PO',
      voPoValue: v.voPoValue.trim() || 'RM 0',
      description: v.description?.trim() || undefined,
      issuedDate: v.issuedDate || todayIso,
      voStatus: v.voStatus || 'Open PO',
      voProgress: v.voProgress || undefined
    }));
    const effectivePoValue = canEditPoVoFull ? draftPoValue.trim() : project.poValue;
    const summary = computeProjectPoSummary({
      poValue: effectivePoValue,
      budget: project.budget,
      poStatus: draftPoStatus,
      voPos: cleanedVos,
      overallProgress: project.overallProgress,
      projectStatus: project.projectStatus
    });
    const updatedProj: TelecomProject = {
      ...project,
      poNumber: canEditPoVoFull ? draftPoNumber.trim() || project.poNumber : project.poNumber,
      poValue: effectivePoValue,
      poDate: canEditPoVoFull ? draftPoDate.trim() || project.poDate || project.startDate : project.poDate,
      sofDate: canEditPoVoFull ? draftSofDate.trim() || undefined : project.sofDate,
      poStatus: draftPoStatus,
      poProgress: draftPoProgress || undefined,
      voPos: cleanedVos,
      totalPoValue: summary.formattedTotal,
      budget: summary.formattedTotal,
      lastSyncAt: new Date().toISOString()
    };
    onUpdateProjectPoVo(updatedProj);
    setIsEditingPoVo(false);
  };

  const filteredPhotos = (project.photos || []).filter((p) => {
    if (photoFilterStage === 'all') return true;
    return p.stage === photoFilterStage;
  });

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0B1424]/70 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-white text-slate-900 rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-white/25">
        
        {/* Header Strip */}
        <div className="px-5 py-4 border-b border-slate-200 bg-[#F7F9FC] space-y-2.5">
          {/* Top Row: Project Badges (Left) & Action Buttons (Right) */}
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-slate-900 text-white font-mono tracking-wider">
                {project.code}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-xs font-bold border ${
                  project.dashboardDivision === 'cts-network'
                    ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                    : 'bg-blue-50 text-blue-800 border-blue-200'
                }`}
              >
                {project.dashboardDivision === 'cts-network' ? 'CTS Project (Rollout)' : 'CTS Project'}
              </span>
              {project.projectType && (
                <span className={`px-2.5 py-0.5 rounded text-xs font-bold border ${
                  getProjectTypeMeta(project.projectType).badgeClass
                }`}>
                  {project.projectType}
                </span>
              )}
              {project.clientOperator && (
                <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-100">
                  {project.clientOperator}
                </span>
              )}
              {project.projectStatus && (!contractorMode || CONTRACTOR_PROJECT_STATUS_OPTIONS.includes(project.projectStatus)) && (
                <span className={`px-2.5 py-0.5 rounded text-xs font-bold border flex items-center gap-1.5 ${
                  PROJECT_STATUS_METAS[project.projectStatus]?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'
                }`}>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${PROJECT_STATUS_METAS[project.projectStatus]?.dotClass || 'bg-slate-500'}`} />
                  <span>{project.projectStatus}</span>
                </span>
              )}
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                project.status === 'Critical Overdue'
                  ? 'bg-rose-100 text-rose-800 animate-pulse'
                  : project.status === 'Delayed'
                  ? 'bg-amber-100 text-amber-800'
                  : project.status === 'Completed'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-blue-100 text-blue-800'
              }`}>
                {project.status}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-end ml-auto">
              {wayleaveMode && !canMasterEdit && (
                <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>View-Only (Wayleave Editable)</span>
                </span>
              )}

              {financeMode && !canMasterEdit && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>View-Only (PO &amp; VO Editable)</span>
                </span>
              )}

              {canMasterEdit && (wayleaveMode || financeMode || contractorMode) && (
                <span className="px-2.5 py-1 rounded-lg bg-blue-950 border border-blue-800 text-blue-100 text-[11px] font-bold inline-flex items-center gap-1">
                  <span>Master Admin · Full Edit</span>
                </span>
              )}

              {(canMasterEdit || (!wayleaveMode && !financeMode)) && onEditProject && (
                <button
                  id="btn-modal-edit-project"
                  type="button"
                  onClick={() => onEditProject(project)}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold hover:bg-amber-100 transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Project</span>
                </button>
              )}

              {canMasterEdit && !rolloutMode && !wayleaveMode && !financeMode && !contractorMode && onDeleteProject && (
                <button
                  id="btn-modal-delete-project"
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-600 hover:text-white transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                  title="Delete Project"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}

              {contractorMode && onSubmitEot && (
                <button
                  id="btn-apply-eot"
                  type="button"
                  onClick={handleOpenApplyEot}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>Apply EOT</span>
                </button>
              )}

              {contractorMode && onSubmitGreenbook && (
                <button
                  id="btn-modal-submit-greenbook"
                  type="button"
                  onClick={handleToggleGreenbookPanel}
                  aria-expanded={isGreenbookOpen}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <span>{isGreenbookOpen ? 'Hide Greenbook' : 'Submit / View Greenbook'}</span>
                  {isGreenbookOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}

              {(canMasterEdit || (!wayleaveMode && !financeMode)) && onOpenDailyUpdate && (
                <button
                  id="btn-modal-log-update"
                  onClick={() => onOpenDailyUpdate(project)}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Log Update</span>
                </button>
              )}

              <button
                id="btn-close-detail-modal"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                aria-label="Close project detail"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Full-Width Title, Description & Metadata */}
          <div className="space-y-2">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
              {project.name}
            </h2>

            {project.description && (
              <p className="text-xs text-slate-600 leading-relaxed bg-white/80 px-3 py-2 rounded-lg border border-slate-200/90 max-h-20 overflow-y-auto">
                {project.description}
              </p>
            )}

            <div className="flex items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 flex-wrap pt-0.5">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>District: <strong className="text-slate-800 font-semibold">{project.region}</strong></span>
              </span>
              <span className="flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Contractor:</span>
                <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                  getContractorBadgeClass(project.contractor)
                }`}>
                  {project.contractor}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Lead: <strong className="text-slate-800 font-semibold">{project.leadTechnician}</strong></span>
              </span>
            </div>
          </div>
        </div>

        {/* Oversight Tabs */}
        <div className="px-5 border-b border-slate-200 bg-white flex items-center gap-6 overflow-x-auto text-xs sm:text-sm font-semibold min-h-[50px]">
          <button
            onClick={() => setActiveTab('overview')}
            className={`shrink-0 py-3.5 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'overview'
                ? 'border-blue-600 text-blue-700 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>Milestone Oversight &amp; Deadlines</span>
          </button>

          <button
            onClick={() => setActiveTab('monitoring')}
            className={`shrink-0 py-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'monitoring'
                ? 'border-blue-600 text-blue-700 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-4 h-4 shrink-0" />
            <span>Day-by-Day Accumulative</span>
          </button>

          <button
            onClick={() => setActiveTab('photos')}
            className={`shrink-0 py-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'photos'
                ? 'border-blue-600 text-blue-700 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Site Photos ({project.photos?.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('logs')}
            className={`shrink-0 py-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'logs'
                ? 'border-blue-600 text-blue-700 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>Daily Updates Log ({project.recentUpdates?.length || 0})</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-5 text-sm bg-slate-50/50">
          
          {/* TAB 1: OVERVIEW & MILESTONES */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Prominent Section Title Banner */}
              <div className="flex items-center justify-between flex-wrap gap-2 pb-1 border-b border-slate-200/80">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                      Milestone Oversight &amp; Deadlines
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Site progress summary, RFS target tracking, PO/wayleave status, Check-In/Out logs, and per-stage deadlines.
                    </p>
                  </div>
                </div>
              </div>
              
              {/* 1. Site Total Progress */}
              <div className="p-4 bg-white rounded-xl border border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Site Total Progress
                    </h3>
                    <p className="text-2xl font-black text-slate-900 tabular-nums">{project.overallProgress}%</p>
                  </div>
                  <div className="text-right text-xs text-slate-500 space-y-1">
                    <p>Start Date: <strong className="text-slate-800">{project.startDate}</strong></p>
                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                      <span>Actual Completion Date:</span>
                      <strong className="text-slate-800">{project.actualCompletionDate || project.targetEndDate || '-'}</strong>
                      {(canMasterEdit || (!wayleaveMode && !financeMode)) && onUpdateActualCompletionDate && !isEditingActualDate && (
                        <button
                          id="btn-ribbon-edit-actual-completion"
                          type="button"
                          onClick={handleStartEditActualDate}
                          className="ml-1 px-1.5 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold inline-flex items-center gap-0.5 transition-colors"
                        >
                          <Edit2 className="w-2.5 h-2.5" />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>
                    {(() => {
                      const approvedEot = getLatestApprovedEot(project);
                      const eotList = getProjectEotApplications(project);
                      const pendingEot = eotList.find((item) => item.status === 'Pending CTS Approval');
                      const approvedNewRfs =
                        project.approvedEotRfsDate || approvedEot?.approvedNewRfsDate || approvedEot?.requestedNewRfsDate;
                      const originalRfs = project.originalCtsRfsDate || approvedEot?.currentRfsDate;
                      if (!project.ctsRfsDate && !approvedNewRfs) return null;
                      return (
                        <div className="space-y-0.5">
                          <p className="text-blue-700 font-medium flex items-center justify-end gap-1.5 flex-wrap">
                            <span>{approvedNewRfs ? 'New RFS Date (EOT Approved):' : 'CTS RFS Date:'}</span>
                            <strong
                              className={`font-bold ${
                                approvedNewRfs ? 'text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded' : 'text-blue-800'
                              }`}
                            >
                              {approvedNewRfs || project.ctsRfsDate}
                            </strong>
                            {pendingEot && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                                EOT Pending ({pendingEot.requestedNewRfsDate})
                              </span>
                            )}
                            {contractorMode && (
                              <span title="Locked for Contractor Admin — Apply EOT to request extension">
                                <Lock className="w-3 h-3 text-blue-400 inline" />
                              </span>
                            )}
                          </p>
                          {approvedNewRfs && originalRfs && originalRfs !== approvedNewRfs && (
                            <p className="text-[10.5px] text-slate-400">
                              Original RFS Date: <span className="line-through">{originalRfs}</span>
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                  <div 
                    className="h-full bg-blue-600 rounded-full transition-all duration-500"
                    style={{ width: `${project.overallProgress}%` }}
                  />
                </div>
              </div>

              {/* 2. Wayleave Status & Wayleave Progress */}
              {(() => {
                const wl = getEffectiveWayleave(project);
                const wlMeta = getWayleaveStatusMeta(wl.wayleaveStatus);
                const overdueCheck = isWayleaveTargetOverdue(wl);
                return (
                  <div className="p-4 bg-white rounded-xl border border-teal-200 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <FileCheck2 className="w-4 h-4 text-teal-600" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Wayleave Status &amp; Progress
                        </h3>
                      </div>
                      <div className="flex items-center gap-2 text-xs tabular-nums flex-wrap">
                        <span className={`px-2 py-0.5 rounded font-bold border ${wlMeta.badgeClass}`}>
                          {wlMeta.stepNumber}. {wl.wayleaveStatus}
                        </span>
                        <span className="font-black text-slate-900 text-sm">{wl.progressPercentage}%</span>
                        {canEditWayleaveHere && !isEditingWayleave && (
                          <button
                            id="btn-detail-edit-wayleave"
                            type="button"
                            onClick={handleStartEditWayleave}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit Wayleave</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {canEditWayleaveHere && isEditingWayleave ? (
                      <div className="p-4 rounded-xl bg-teal-50/40 border border-teal-200 space-y-3.5">
                        <div className="flex items-center justify-between border-b border-teal-100 pb-2">
                          <span className="text-xs font-bold text-slate-900">
                            Edit Wayleave Portion Only — {project.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsEditingWayleave(false)}
                            className="text-slate-400 hover:text-slate-700 p-0.5 rounded"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Wayleave Stages *
                            </label>
                            <select
                              id="detail-edit-wayleave-status"
                              value={draftWlStatus}
                              onChange={(e) => {
                                const next = e.target.value as WayleaveStageStatus;
                                setDraftWlStatus(next);
                                const m = getWayleaveStatusMeta(next);
                                setDraftWlPct(m.defaultPct);
                                if (m.isCleared && !draftWlActualDate) {
                                  setDraftWlActualDate(todayIso);
                                }
                              }}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900"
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
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                value={draftWlPct}
                                onChange={(e) => setDraftWlPct(Number(e.target.value))}
                                className="flex-1 accent-teal-600"
                              />
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={draftWlPct}
                                onChange={(e) =>
                                  setDraftWlPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                                }
                                className="w-16 bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 text-right tabular-nums"
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <label className="block text-[11px] font-semibold text-slate-700">
                                Permit Authority *
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftWlExtraAuthorities((prev) => [
                                    ...prev,
                                    {
                                      id: `wl-auth-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                      authority: 'JKR Sabah',
                                      customAuthority: '',
                                      plantationName: '',
                                      referenceNo: ''
                                    }
                                  ])
                                }
                                className="text-[10px] font-bold text-teal-700 hover:text-teal-900 bg-white border border-teal-200 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5"
                              >
                                <Plus className="w-2.5 h-2.5" />
                                <span>Add</span>
                              </button>
                            </div>
                            <select
                              id="detail-edit-wayleave-authority"
                              value={draftWlAuthority}
                              onChange={(e) => setDraftWlAuthority(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                            >
                              {WAYLEAVE_AUTHORITY_OPTIONS.map((auth) => (
                                <option key={auth} value={auth}>
                                  {auth}
                                </option>
                              ))}
                            </select>
                            {draftWlAuthority === 'Estate/Plantation' && (
                              <input
                                id="detail-edit-wayleave-plantation-name"
                                type="text"
                                value={draftWlPlantationName}
                                onChange={(e) => setDraftWlPlantationName(e.target.value)}
                                placeholder="Write name of plantation / estate..."
                                className="mt-1.5 w-full bg-white border border-teal-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                              />
                            )}
                            {draftWlAuthority === 'Multi-Agency / Other' && (
                              <input
                                type="text"
                                value={draftWlCustomAuthority}
                                onChange={(e) => setDraftWlCustomAuthority(e.target.value)}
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
                              type="text"
                              value={draftWlRefNo}
                              onChange={(e) => setDraftWlRefNo(e.target.value)}
                              placeholder="e.g. WL-JKR-2026-014"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Submission Date
                            </label>
                            <input
                              type="date"
                              value={draftWlSubmissionDate}
                              onChange={(e) => setDraftWlSubmissionDate(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Target Approval Date
                            </label>
                            <input
                              type="date"
                              value={draftWlTargetDate}
                              onChange={(e) => setDraftWlTargetDate(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Actual Approval Date
                            </label>
                            <input
                              type="date"
                              value={draftWlActualDate}
                              onChange={(e) => setDraftWlActualDate(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Wayleave Officer / PIC
                            </label>
                            <input
                              type="text"
                              value={draftWlOfficer}
                              onChange={(e) => setDraftWlOfficer(e.target.value)}
                              placeholder="Officer name"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </div>
                        </div>

                        {draftWlExtraAuthorities.length > 0 && (
                          <div className="space-y-2 pt-1">
                            {draftWlExtraAuthorities.map((item, idx) => (
                              <div
                                key={item.id}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start bg-white p-2 rounded-lg border border-teal-100"
                              >
                                <div className="sm:col-span-5">
                                  <select
                                    value={item.authority}
                                    onChange={(e) =>
                                      setDraftWlExtraAuthorities((prev) =>
                                        prev.map((x) =>
                                          x.id === item.id ? { ...x, authority: e.target.value } : x
                                        )
                                      )
                                    }
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-900"
                                  >
                                    {WAYLEAVE_AUTHORITY_OPTIONS.map((auth) => (
                                      <option key={auth} value={auth}>
                                        {auth}
                                      </option>
                                    ))}
                                  </select>
                                  {item.authority === 'Estate/Plantation' && (
                                    <input
                                      id={`detail-edit-extra-plantation-${idx}`}
                                      type="text"
                                      value={item.plantationName}
                                      onChange={(e) =>
                                        setDraftWlExtraAuthorities((prev) =>
                                          prev.map((x) =>
                                            x.id === item.id
                                              ? { ...x, plantationName: e.target.value }
                                              : x
                                          )
                                        )
                                      }
                                      placeholder="Write name of plantation / estate..."
                                      className="mt-1.5 w-full bg-white border border-teal-300 rounded-lg px-2 py-1 text-xs text-slate-900"
                                    />
                                  )}
                                  {item.authority === 'Multi-Agency / Other' && (
                                    <input
                                      type="text"
                                      value={item.customAuthority}
                                      onChange={(e) =>
                                        setDraftWlExtraAuthorities((prev) =>
                                          prev.map((x) =>
                                            x.id === item.id
                                              ? { ...x, customAuthority: e.target.value }
                                              : x
                                          )
                                        )
                                      }
                                      placeholder="Specify authority name..."
                                      className="mt-1.5 w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs text-slate-900"
                                    />
                                  )}
                                </div>
                                <div className="sm:col-span-5">
                                  <input
                                    type="text"
                                    value={item.referenceNo}
                                    onChange={(e) =>
                                      setDraftWlExtraAuthorities((prev) =>
                                        prev.map((x) =>
                                          x.id === item.id ? { ...x, referenceNo: e.target.value } : x
                                        )
                                      )
                                    }
                                    placeholder="Application Ref No. (Optional)"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900"
                                  />
                                </div>
                                <div className="sm:col-span-2 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDraftWlExtraAuthorities((prev) =>
                                        prev.filter((x) => x.id !== item.id)
                                      )
                                    }
                                    className="px-2 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Remove</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Permit / Deposit Fee (Optional)
                            </label>
                            <input
                              type="text"
                              value={draftWlFee}
                              onChange={(e) => setDraftWlFee(e.target.value)}
                              placeholder="e.g. RM 3,500"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Remarks / Authority Notes
                            </label>
                            <input
                              type="text"
                              value={draftWlRemarks}
                              onChange={(e) => setDraftWlRemarks(e.target.value)}
                              placeholder="e.g. Drawing endorsed by JKR district engineer"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-teal-100">
                          <button
                            type="button"
                            onClick={() => setIsEditingWayleave(false)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                          <button
                            id="btn-detail-save-wayleave"
                            type="button"
                            onClick={handleSaveDetailWayleave}
                            className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save Wayleave Update</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${wl.progressPercentage}%`,
                              backgroundColor: wlMeta.hexColor
                            }}
                          />
                        </div>

                        {/* Wayleave Current Stage & Core Fields Only */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs pt-1 tabular-nums">
                          <div>
                            <span className="text-[11px] text-slate-500 block">Current Stage</span>
                            <span className={`font-bold block mt-0.5 ${wlMeta.textClass}`}>
                              {wlMeta.stepNumber}. {wl.wayleaveStatus}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-500 block">
                              {(wl.additionalAuthorities || []).length > 0 ? 'Authorities' : 'Authority'}
                            </span>
                            <span className="font-bold text-slate-900 block mt-0.5">
                              {formatWayleaveAuthorityLabel(wl.authority, wl.plantationName)}
                            </span>
                            {(wl.additionalAuthorities || []).map((extra, idx) => (
                              <span
                                key={extra.id || idx}
                                className="text-[11px] font-semibold text-teal-800 block mt-0.5"
                              >
                                + {formatWayleaveAuthorityLabel(extra.authority, extra.plantationName)}
                              </span>
                            ))}
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-500 block">Ref No.</span>
                            <span className="font-mono font-semibold text-slate-900 block mt-0.5">
                              {wl.referenceNo || 'Pending'}
                            </span>
                            {(wl.additionalAuthorities || []).map((extra, idx) =>
                              extra.referenceNo ? (
                                <span
                                  key={extra.id || idx}
                                  className="text-[10.5px] font-mono text-slate-600 block mt-0.5"
                                >
                                  {extra.referenceNo}
                                </span>
                              ) : null
                            )}
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-500 block">Submitted</span>
                            <span className="font-semibold text-slate-900 block mt-0.5">
                              {wl.submissionDate || '-'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-500 block">Target Approval</span>
                            <span className={`font-semibold block mt-0.5 ${overdueCheck.isOverdue ? 'text-rose-700' : 'text-slate-900'}`}>
                              {wl.targetApprovalDate || '-'}
                              {overdueCheck.isOverdue ? ` (${Math.abs(overdueCheck.daysDiff)}d late)` : ''}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-500 block">Actual Approval</span>
                            <span className="font-semibold text-emerald-700 block mt-0.5">
                              {wl.actualApprovalDate || '-'}
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* 3. Detail PO & VO and PO / VO Status */}
              {(() => {
                const poSummary = computeProjectPoSummary(project);
                return (
                  <div className="space-y-3">
                    <div className={`grid grid-cols-2 ${contractorMode ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-3`}>
                      <div className="p-3 bg-white rounded-xl border border-slate-200">
                        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1 mb-1">
                          <Receipt className="w-3 h-3 text-slate-400" />
                          <span>PO Number &amp; Date</span>
                        </span>
                        <p className="text-sm font-bold text-slate-900 font-mono truncate">
                          {project.poNumber || 'N/A'}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getPoStatusBadgeClass(poSummary.poStatus)}`}>
                            {poSummary.poStatus}
                          </span>
                          {(project.poDate || project.startDate) && (
                            <span className="text-[10px] font-mono text-slate-500">
                              PO: {project.poDate || project.startDate}
                            </span>
                          )}
                          {project.sofDate && (
                            <span className="text-[10px] font-mono text-blue-700 font-semibold">
                              SOF: {project.sofDate}
                            </span>
                          )}
                        </div>
                        {project.poProgress && (
                          <p
                            className={`mt-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold border leading-snug ${getPoProgressBadgeClass(
                              project.poProgress
                            )}`}
                          >
                            {project.poProgress}
                          </p>
                        )}
                        {contractorMode ? (() => {
                          const linkedPo = financePos.find(
                            (fp) => fp.id === project.linkedFinancePoId
                          );
                          return (
                            <div className="mt-2 pt-2 border-t border-slate-100">
                              <span className="flex items-center justify-between gap-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                <span>PO from Finance Upload</span>
                                <span className="inline-flex items-center gap-0.5 text-[9px] text-slate-400">
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>View Only</span>
                                </span>
                              </span>
                              <div className="w-full bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-[10.5px] font-mono font-bold text-slate-700 truncate">
                                {linkedPo
                                  ? `${linkedPo.poNumber}${linkedPo.rfsDate ? ` (RFS ${linkedPo.rfsDate})` : ''}`
                                  : project.poNumber
                                  ? `${project.poNumber}${project.ctsRfsDate ? ` (RFS ${project.ctsRfsDate})` : ''}`
                                  : 'No Finance PO linked'}
                              </div>
                            </div>
                          );
                        })() : (
                          !rolloutMode &&
                          (canMasterEdit || (!wayleaveMode && !financeMode)) &&
                          onLinkFinancePo &&
                          (() => {
                            const selectablePos = financePos.filter(
                              (fp) => !fp.linkedProjectId || fp.linkedProjectId === project.id
                            );
                            if (selectablePos.length === 0) return null;
                            return (
                              <div className="mt-2 pt-2 border-t border-slate-100">
                                <label
                                  htmlFor="select-detail-modal-finance-po"
                                  className="block text-[9.5px] font-bold uppercase tracking-wider text-emerald-700 mb-1"
                                >
                                  Select PO from Finance Upload
                                </label>
                                <select
                                  id="select-detail-modal-finance-po"
                                  value={project.linkedFinancePoId || ''}
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      onLinkFinancePo(project.id, e.target.value);
                                    }
                                  }}
                                  className="w-full bg-emerald-50/60 border border-emerald-300 rounded-md px-2 py-1 text-[10.5px] font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                                >
                                  <option value="">-- Choose Finance PO --</option>
                                  {selectablePos.map((fp) => (
                                    <option key={fp.id} value={fp.id}>
                                      {fp.poNumber} · {fp.poTotalValue} (RFS {fp.rfsDate})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          })()
                        )}
                        {!contractorMode && project.poDocumentDataUrl && (
                          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                            <button
                              id="btn-project-detail-view-po-pdf"
                              type="button"
                              onClick={handleOpenProjectPoPdf}
                              className="px-2 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                              title={project.poDocumentName || 'View attached PO PDF'}
                            >
                              <Eye className="w-3 h-3" />
                              <span>View PO PDF</span>
                            </button>
                            <a
                              href={project.poDocumentDataUrl}
                              download={project.poDocumentName || `${project.poNumber || 'PO'}.pdf`}
                              className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-semibold inline-flex items-center gap-1 transition-colors"
                              title="Download PO PDF"
                            >
                              <Download className="w-3 h-3" />
                              <span>PDF</span>
                            </a>
                          </div>
                        )}
                      </div>

                      {!contractorMode && (
                        <div className="p-3 bg-white rounded-xl border border-slate-200">
                          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1 mb-1">
                            <DollarSign className="w-3 h-3 text-slate-400" />
                            <span>{poSummary.voCount > 0 ? 'Total PO Issuance' : 'PO Value'}</span>
                          </span>
                          <p className={`text-sm font-bold truncate tabular-nums ${poSummary.isCancelled ? 'text-rose-700' : 'text-emerald-700'}`}>
                            {poSummary.formattedTotal}
                          </p>
                          {poSummary.voCount > 0 && !poSummary.isCancelled && (
                            <p className="text-[10px] text-slate-500 mt-0.5 truncate tabular-nums">
                              Base {poSummary.formattedBase} + VO {poSummary.formattedVoTotal}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="p-3 bg-white rounded-xl border border-slate-200">
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-emerald-600" />
                            <span>Actual Completion</span>
                          </span>
                          {(canMasterEdit || (!wayleaveMode && !financeMode)) && onUpdateActualCompletionDate && !isEditingActualDate && (
                            <button
                              id="btn-card-edit-actual-completion"
                              type="button"
                              onClick={handleStartEditActualDate}
                              className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded flex items-center gap-0.5 transition-colors"
                            >
                              <Edit2 className="w-2.5 h-2.5" />
                              <span>Edit</span>
                            </button>
                          )}
                        </div>
                        {(canMasterEdit || (!wayleaveMode && !financeMode)) && isEditingActualDate ? (
                          <div className="space-y-1.5 mt-1">
                            <div className="flex items-center gap-1">
                              <input
                                id="input-modal-actual-completion-date"
                                type="date"
                                value={tempActualDate === '-' ? '' : tempActualDate}
                                onChange={(e) => setTempActualDate(e.target.value || '-')}
                                className="w-full min-w-0 border border-emerald-400 rounded px-1.5 py-1 text-xs bg-white text-slate-900 font-semibold"
                              />
                              <button
                                id="btn-save-actual-completion-date"
                                type="button"
                                onClick={handleSaveActualDate}
                                className="p-1.5 bg-emerald-600 text-white rounded hover:bg-emerald-700 shrink-0"
                                title="Save Actual Completion Date"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsEditingActualDate(false)}
                                className="p-1.5 bg-slate-200 text-slate-700 rounded hover:bg-slate-300 shrink-0"
                                title="Cancel"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (onUpdateActualCompletionDate) {
                                  onUpdateActualCompletionDate(project.id, '-');
                                }
                                setIsEditingActualDate(false);
                              }}
                              className="w-full px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-colors"
                            >
                              Set &quot;-&quot; (Not Complete Yet)
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {project.actualCompletionDate || project.targetEndDate || '-'}
                            </p>
                            {(canMasterEdit || (!wayleaveMode && !financeMode)) && onUpdateActualCompletionDate && (
                              <span className="text-[10px] text-emerald-700 font-medium block mt-0.5">
                                {contractorMode && !canMasterEdit ? 'Editable by Contractor' : 'Click Edit to update'}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      {(() => {
                        const approvedEot = getLatestApprovedEot(project);
                        const eotList = getProjectEotApplications(project);
                        const pendingEot = eotList.find((item) => item.status === 'Pending CTS Approval');
                        const approvedNewRfs =
                          project.approvedEotRfsDate || approvedEot?.approvedNewRfsDate || approvedEot?.requestedNewRfsDate;
                        const originalRfs = project.originalCtsRfsDate || approvedEot?.currentRfsDate;
                        return (
                          <div className={`p-3 rounded-xl border ${approvedNewRfs ? 'bg-emerald-50/40 border-emerald-300' : 'bg-blue-50/30 border-blue-200'}`}>
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1 ${approvedNewRfs ? 'text-emerald-700' : 'text-blue-600'}`}>
                                <Clock className={`w-3 h-3 ${approvedNewRfs ? 'text-emerald-600' : 'text-blue-500'}`} />
                                <span>{approvedNewRfs ? 'New RFS Date' : 'CTS RFS Date'}</span>
                              </span>
                              {contractorMode && (
                                <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold text-blue-600 bg-blue-100/80 px-1.5 py-0.5 rounded">
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>Locked</span>
                                </span>
                              )}
                            </div>
                            <p className={`text-xs font-bold truncate ${approvedNewRfs ? 'text-emerald-800' : 'text-blue-800'}`}>
                              {approvedNewRfs || project.ctsRfsDate || 'Pending Commissioning'}
                            </p>
                            {approvedNewRfs && (
                              <span className="mt-1 inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9.5px] font-bold">
                                EOT Approved {originalRfs && originalRfs !== approvedNewRfs ? `(was ${originalRfs})` : ''}
                              </span>
                            )}
                            {!approvedNewRfs && pendingEot && (
                              <span className="mt-1 inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[9.5px] font-bold">
                                EOT Req: {pendingEot.requestedNewRfsDate}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Detail PO & VO Issuance Status Panel */}
                    <div className="p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-2.5">
                      <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                        <span className="font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                          <Receipt className="w-3.5 h-3.5 text-indigo-700" />
                          <span>
                            Detail PO &amp; VO Status (Base PO + {poSummary.voCount} VO PO)
                          </span>
                        </span>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          {contractorMode && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                              <Lock className="w-2.5 h-2.5" />
                              <span>View Only</span>
                            </span>
                          )}
                          {!contractorMode && (
                            <span className="font-black text-emerald-700 tabular-nums">
                              Total Issuance: {poSummary.formattedTotal}
                            </span>
                          )}
                          {!contractorMode && (canEditPoVoProgress || canEditPoVoFull) && onUpdateProjectPoVo && !isEditingPoVo && (
                            <button
                              id="btn-detail-edit-po-vo"
                              type="button"
                              onClick={handleStartEditPoVo}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>{canEditPoVoFull ? 'Edit PO & VO' : 'Edit PO & VO Progress'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {!contractorMode && isEditingPoVo ? (
                        <div className="space-y-3 bg-white rounded-xl border border-indigo-200 p-3.5">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="text-xs font-bold text-slate-900">
                              {canEditPoVoFull ? 'Edit PO & VO (Finance / Master Admin)' : 'Update Main PO & VO Progress'}
                            </span>
                            <span className="text-[11px] text-indigo-700 font-semibold">
                              Syncs to CTS Project, CTS Project (Rollout) &amp; Finance Dashboards
                            </span>
                          </div>

                          {/* Editable Main PO Card */}
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <span className="text-xs font-bold text-slate-900 font-mono">
                                MAIN PO: {(canEditPoVoFull ? draftPoNumber : project.poNumber) || 'N/A'} ({canEditPoVoFull ? (draftPoValue || 'RM 0') : poSummary.formattedBase})
                              </span>
                              <select
                                id="detail-select-main-po-status"
                                value={draftPoStatus}
                                onChange={(e) => setDraftPoStatus(e.target.value as PoStatusChoice)}
                                className={`rounded-lg px-2 py-1 text-[11px] font-bold border ${getPoStatusBadgeClass(draftPoStatus)}`}
                              >
                                {PO_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt} className="bg-white text-slate-900">
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {canEditPoVoFull && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    PO Number
                                  </label>
                                  <input
                                    id="detail-input-po-number"
                                    type="text"
                                    value={draftPoNumber}
                                    onChange={(e) => setDraftPoNumber(e.target.value)}
                                    placeholder="e.g. PO-2026-8812"
                                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    Base PO Value (RM)
                                  </label>
                                  <input
                                    id="detail-input-po-value"
                                    type="text"
                                    value={draftPoValue}
                                    onChange={(e) => setDraftPoValue(e.target.value)}
                                    placeholder="e.g. RM 195,000"
                                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    Date PO
                                  </label>
                                  <input
                                    id="detail-input-po-date"
                                    type="date"
                                    value={draftPoDate}
                                    onChange={(e) => setDraftPoDate(e.target.value)}
                                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-blue-600 mb-1">
                                    SOF Date
                                  </label>
                                  <input
                                    id="detail-input-sof-date"
                                    type="date"
                                    value={draftSofDate}
                                    onChange={(e) => setDraftSofDate(e.target.value)}
                                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900"
                                  />
                                </div>
                              </div>
                            )}

                            <div>
                              <label className="block text-[10px] font-bold uppercase text-amber-800 mb-1">
                                Main PO Progress
                              </label>
                              <select
                                id="detail-select-main-po-progress"
                                value={draftPoProgress}
                                onChange={(e) => setDraftPoProgress(e.target.value)}
                                className={`w-full rounded-lg px-2.5 py-2 text-xs font-semibold border ${getPoProgressBadgeClass(
                                  draftPoProgress
                                )}`}
                              >
                                <option value="" className="bg-white text-slate-700">
                                  -- Select Main PO Progress --
                                </option>
                                {PO_PROGRESS_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt} className="bg-white text-slate-900">
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Editable VO PO Cards */}
                          {canEditPoVoFull && (
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[11px] font-bold uppercase text-indigo-800">
                                Variation Order POs (+VO PO)
                              </span>
                              <button
                                id="detail-btn-add-vo"
                                type="button"
                                onClick={handleAddDetailDraftVo}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                <span>+VO PO</span>
                              </button>
                            </div>
                          )}

                          {draftVoPos.length === 0 ? (
                            <p className="text-[11px] text-slate-500 italic px-1">
                              {canEditPoVoFull
                                ? 'No +VO PO items attached. Click "+VO PO" to add one.'
                                : 'No +VO PO items attached to this project.'}
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {draftVoPos.map((vo, idx) => {
                                const voStat = vo.voStatus || 'Open PO';
                                return (
                                  <div
                                    key={vo.id}
                                    className="p-3 rounded-lg bg-indigo-50/50 border border-indigo-200 space-y-2"
                                  >
                                    <div className="flex items-center justify-between flex-wrap gap-2">
                                      <span className="text-xs font-bold text-indigo-950 font-mono">
                                        +VO #{idx + 1}: {vo.voPoNumber || 'VO PO'} ({vo.voPoValue || 'RM 0'})
                                      </span>
                                      <div className="flex items-center gap-2">
                                        <select
                                          id={`detail-select-vo-status-${idx}`}
                                          value={voStat}
                                          onChange={(e) =>
                                            handleUpdateDetailDraftVo(vo.id, 'voStatus', e.target.value)
                                          }
                                          className={`rounded-lg px-2 py-1 text-[11px] font-bold border ${getPoStatusBadgeClass(
                                            voStat
                                          )}`}
                                        >
                                          {PO_STATUS_OPTIONS.map((opt) => (
                                            <option key={opt} value={opt} className="bg-white text-slate-900">
                                              {opt}
                                            </option>
                                          ))}
                                        </select>
                                        {canEditPoVoFull && (
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveDetailDraftVo(vo.id)}
                                            className="p-1 rounded text-rose-600 hover:bg-rose-100"
                                            title="Remove VO PO"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {canEditPoVoFull && (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                        <div>
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO #{idx + 1} No.
                                          </label>
                                          <input
                                            type="text"
                                            value={vo.voPoNumber}
                                            onChange={(e) =>
                                              handleUpdateDetailDraftVo(vo.id, 'voPoNumber', e.target.value)
                                            }
                                            placeholder="VO-PO-..."
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-mono font-bold text-slate-900"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO Value (RM)
                                          </label>
                                          <input
                                            type="text"
                                            value={vo.voPoValue}
                                            onChange={(e) =>
                                              handleUpdateDetailDraftVo(vo.id, 'voPoValue', e.target.value)
                                            }
                                            placeholder="RM 25,000"
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-bold text-indigo-900"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO Date
                                          </label>
                                          <input
                                            type="date"
                                            value={vo.issuedDate || ''}
                                            onChange={(e) =>
                                              handleUpdateDetailDraftVo(vo.id, 'issuedDate', e.target.value)
                                            }
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-mono text-slate-900"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO Scope / Notes
                                          </label>
                                          <input
                                            type="text"
                                            value={vo.description || ''}
                                            onChange={(e) =>
                                              handleUpdateDetailDraftVo(vo.id, 'description', e.target.value)
                                            }
                                            placeholder="Reason / remarks"
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-800"
                                          />
                                        </div>
                                      </div>
                                    )}

                                    <div>
                                      <label className="block text-[10px] font-bold uppercase text-indigo-800 mb-1">
                                        VO #{idx + 1} PO Progress
                                      </label>
                                      <select
                                        id={`detail-select-vo-progress-${idx}`}
                                        value={vo.voProgress || ''}
                                        onChange={(e) =>
                                          handleUpdateDetailDraftVo(vo.id, 'voProgress', e.target.value)
                                        }
                                        className={`w-full rounded-lg px-2.5 py-2 text-xs font-semibold border ${getPoProgressBadgeClass(
                                          vo.voProgress
                                        )}`}
                                      >
                                        <option value="" className="bg-white text-slate-700">
                                          -- Select VO #{idx + 1} PO Progress --
                                        </option>
                                        {PO_PROGRESS_OPTIONS.map((opt) => (
                                          <option key={opt} value={opt} className="bg-white text-slate-900">
                                            {opt}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => setIsEditingPoVo(false)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                            <button
                              id="btn-detail-save-po-vo"
                              type="button"
                              onClick={handleSaveDetailPoVo}
                              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{financeMode ? 'Save PO & VO' : 'Save PO & VO Progress'}</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] text-slate-500 font-bold">
                                  MAIN PO · {project.poDate || project.startDate || '-'}
                                  {project.sofDate ? ` · SOF ${project.sofDate}` : ''}
                                </span>
                                <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold border ${getPoStatusBadgeClass(poSummary.poStatus)}`}>
                                  {poSummary.poStatus}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-slate-900 block mt-0.5">
                                {project.poNumber || 'N/A'}
                              </span>
                              {project.poProgress ? (
                                <span
                                  className={`mt-1 inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold border leading-snug ${getPoProgressBadgeClass(
                                    project.poProgress
                                  )}`}
                                >
                                  {project.poProgress}
                                </span>
                              ) : (
                                <span className="mt-1 inline-block text-[10px] text-slate-400 italic">
                                  Main PO Progress: Not updated
                                </span>
                              )}
                            </div>
                            {!contractorMode && (
                              <span className={`font-bold shrink-0 tabular-nums ${poSummary.isCancelled ? 'line-through text-rose-500' : 'text-slate-900'}`}>
                                {poSummary.formattedBase}
                              </span>
                            )}
                          </div>

                          {poSummary.voCount === 0 ? (
                            <div className="bg-white/70 rounded-lg border border-dashed border-indigo-200 px-3 py-2 flex items-center justify-between text-[11px] text-slate-500">
                              <span>+VO PO (Variation Orders)</span>
                              <span className="font-semibold text-slate-600">No VO PO issued</span>
                            </div>
                          ) : (
                            poSummary.voPos.map((vo) => {
                              const voStat = vo.voStatus || 'Open PO';
                              return (
                                <div key={vo.id} className="bg-white rounded-lg border border-indigo-200 px-3 py-2 flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-[10px] text-indigo-600 font-bold">
                                        +VO PO {vo.issuedDate ? `· ${vo.issuedDate}` : ''}
                                      </span>
                                      <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold border ${getPoStatusBadgeClass(voStat)}`}>
                                        {voStat}
                                      </span>
                                    </div>
                                    <span className="font-mono font-bold text-slate-800 block truncate mt-0.5">
                                      {vo.voPoNumber || 'VO PO'}
                                    </span>
                                    {vo.description && (
                                      <span className="text-[10px] text-slate-500 block truncate">{vo.description}</span>
                                    )}
                                    {vo.voProgress ? (
                                      <span
                                        className={`mt-1 inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold border leading-snug ${getPoProgressBadgeClass(
                                          vo.voProgress
                                        )}`}
                                      >
                                        {vo.voProgress}
                                      </span>
                                    ) : (
                                      <span className="mt-1 inline-block text-[10px] text-slate-400 italic">
                                        VO Progress: Not updated
                                      </span>
                                    )}
                                  </div>
                                  {!contractorMode && (
                                    <span className={`font-bold shrink-0 tabular-nums ${voStat === 'PO Cancelled' ? 'line-through text-rose-500' : 'text-indigo-700'}`}>
                                      {vo.voPoValue || 'RM 0'}
                                    </span>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* 3B. Extension of Time (EOT) Applications & CTS Approval */}
              {(() => {
                const eotList = getProjectEotApplications(project);
                const approvedEot = getLatestApprovedEot(project);
                const currentRfs = project.ctsRfsDate || (project.targetEndDate && project.targetEndDate !== '-' ? project.targetEndDate : '');
                const computedExtDays = computeEotExtensionDays(currentRfs, draftEotNewRfsDate);
                const canCtsReviewEot =
                  (canMasterEdit || (!contractorMode && !wayleaveMode && !financeMode)) &&
                  Boolean(onReviewEot);

                if (!contractorMode && eotList.length === 0) return null;

                return (
                  <div
                    id="eot-section-card"
                    className="p-4 bg-white rounded-xl border border-amber-200 space-y-3"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CalendarClock className="w-4 h-4 text-amber-600" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                          Extension of Time (EOT) &amp; CTS Approval
                        </h3>
                        {approvedEot && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            New RFS Date: {project.approvedEotRfsDate || approvedEot.approvedNewRfsDate || approvedEot.requestedNewRfsDate}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {contractorMode && onSubmitEot && !isApplyingEot && (
                          <button
                            id="btn-section-apply-eot"
                            type="button"
                            onClick={handleOpenApplyEot}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs"
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>Apply EOT</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Contractor Apply EOT Inline Form */}
                    {contractorMode && isApplyingEot && (
                      <form
                        onSubmit={handleSubmitEotForm}
                        className="p-4 rounded-xl bg-amber-50/50 border border-amber-200 space-y-3"
                      >
                        <div className="flex items-center justify-between border-b border-amber-200/70 pb-2">
                          <span className="text-xs font-bold text-slate-900">
                            Apply Extension of Time (EOT) — {project.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setIsApplyingEot(false);
                              setEotFormError('');
                            }}
                            className="text-slate-400 hover:text-slate-700 p-0.5 rounded"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {eotFormError && (
                          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>{eotFormError}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Current CTS RFS Date
                            </label>
                            <input
                              type="text"
                              readOnly
                              value={currentRfs || 'Not Set'}
                              className="w-full bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-700"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="input-eot-new-rfs-date"
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Requested New RFS Date *
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                id="input-eot-new-rfs-date"
                                type="date"
                                required
                                value={draftEotNewRfsDate}
                                onChange={(e) => {
                                  setDraftEotNewRfsDate(e.target.value);
                                  setEotFormError('');
                                }}
                                className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                              />
                              {computedExtDays > 0 && (
                                <span className="px-2 py-1 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black whitespace-nowrap">
                                  +{computedExtDays}d
                                </span>
                              )}
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="select-eot-category"
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Delay / Justification Category *
                            </label>
                            <select
                              id="select-eot-category"
                              value={draftEotCategory}
                              onChange={(e) => setDraftEotCategory(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                            >
                              {EOT_JUSTIFICATION_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="textarea-eot-justification"
                            className="block text-[11px] font-semibold text-slate-700 mb-1"
                          >
                            Detailed Justification *
                          </label>
                          <textarea
                            id="textarea-eot-justification"
                            required
                            rows={3}
                            value={draftEotJustification}
                            onChange={(e) => {
                              setDraftEotJustification(e.target.value);
                              setEotFormError('');
                            }}
                            placeholder="Explain in detail why the Extension of Time (EOT) is required (e.g., authority permit hold, weather stoppage dates, landowner obstruction, material lead time)..."
                            className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="textarea-eot-mitigation"
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Recovery / Mitigation Plan (Optional)
                            </label>
                            <input
                              id="textarea-eot-mitigation"
                              type="text"
                              value={draftEotMitigation}
                              onChange={(e) => setDraftEotMitigation(e.target.value)}
                              placeholder="e.g. Deploy 2 additional splicing & pole erection teams"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="input-eot-submitted-by"
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Submitted By (Contractor PIC) *
                            </label>
                            <input
                              id="input-eot-submitted-by"
                              type="text"
                              required
                              value={draftEotSubmittedBy}
                              onChange={(e) => setDraftEotSubmittedBy(e.target.value)}
                              placeholder="Officer / Project Manager name"
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-amber-200/70">
                          <button
                            type="button"
                            onClick={() => {
                              setIsApplyingEot(false);
                              setEotFormError('');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                          <button
                            id="btn-submit-eot"
                            type="submit"
                            className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Submit EOT for CTS Approval</span>
                          </button>
                        </div>
                      </form>
                    )}

                    {/* EOT Submissions History */}
                    {eotList.length === 0 ? (
                      <div className="p-3 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 flex items-center justify-between gap-2">
                        <span>No Extension of Time (EOT) applications submitted for this site yet.</span>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {eotList.map((eot) => {
                          const targetApprovedDate = reviewApprovedDates[eot.id] ?? eot.requestedNewRfsDate;
                          const targetRemarks = reviewRemarks[eot.id] ?? '';
                          return (
                            <div
                              key={eot.id}
                              className={`p-3 rounded-xl border space-y-2 ${
                                eot.status === 'Approved'
                                  ? 'bg-emerald-50/40 border-emerald-200'
                                  : eot.status === 'Rejected'
                                  ? 'bg-rose-50/40 border-rose-200'
                                  : 'bg-amber-50/40 border-amber-200'
                              }`}
                            >
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10.5px] font-bold">
                                    {eot.eotRefNo}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${getEotStatusBadgeClass(
                                      eot.status
                                    )}`}
                                  >
                                    {eot.status}
                                  </span>
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    {eot.justificationCategory}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    id={`btn-detail-eot-pdf-${eot.id}`}
                                    type="button"
                                    onClick={() => generateEotPdf(project, eot)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                                    title="Generate and download EOT PDF document"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Generate EOT PDF</span>
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-white/80 p-2.5 rounded-lg border border-slate-200/80">
                                <div>
                                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                    Previous / Current RFS
                                  </span>
                                  <span className="font-mono font-semibold text-slate-800">
                                    {eot.currentRfsDate || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] font-bold uppercase text-amber-600 block">
                                    Requested New RFS
                                  </span>
                                  <span className="font-mono font-bold text-amber-800">
                                    {eot.requestedNewRfsDate}{' '}
                                    {eot.extensionDays > 0 && (
                                      <span className="text-[10px]">(+{eot.extensionDays}d)</span>
                                    )}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                    {eot.status === 'Approved' ? 'Approved New RFS Date' : 'Submitted By'}
                                  </span>
                                  {eot.status === 'Approved' ? (
                                    <span className="font-mono font-black text-emerald-700">
                                      {eot.approvedNewRfsDate || eot.requestedNewRfsDate}
                                    </span>
                                  ) : (
                                    <span className="font-semibold text-slate-800">
                                      {eot.submittedBy} ({eot.submittedDate})
                                    </span>
                                  )}
                                </div>
                                <div>
                                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                    {eot.status === 'Approved' ? 'Submitted / Reviewed' : 'Contractor Org'}
                                  </span>
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    {eot.status === 'Approved'
                                      ? `${eot.submittedDate} · ${eot.reviewedBy || 'CTS Admin'}`
                                      : eot.contractor}
                                  </span>
                                </div>
                              </div>

                              <div className="text-xs text-slate-700 space-y-1">
                                <p>
                                  <strong className="text-slate-800">Justification:</strong> {eot.detailedJustification}
                                </p>
                                {eot.mitigationPlan && (
                                  <p className="text-[11px] text-slate-600">
                                    <strong className="text-slate-700">Mitigation Plan:</strong> {eot.mitigationPlan}
                                  </p>
                                )}
                                {eot.decisionRemarks && (
                                  <p className="text-[11px] text-slate-600 italic">
                                    <strong>CTS Remarks:</strong> {eot.decisionRemarks}
                                  </p>
                                )}
                              </div>

                              {canCtsReviewEot && eot.status === 'Pending CTS Approval' && (
                                <div className="pt-2 border-t border-amber-200/80 flex flex-wrap items-end justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                                    <div>
                                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                                        Approved New RFS Date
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
                                        className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono font-bold text-slate-900"
                                      />
                                    </div>
                                    <div className="flex-1 min-w-[160px]">
                                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                                        CTS Decision Remarks (Optional)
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
                                        placeholder="Approval or rejection notes..."
                                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs text-slate-900"
                                      />
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      id={`btn-detail-approve-eot-${eot.id}`}
                                      type="button"
                                      onClick={() =>
                                        onReviewEot?.(
                                          project.id,
                                          eot.id,
                                          'Approved',
                                          targetApprovedDate,
                                          targetRemarks
                                        )
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Approve EOT</span>
                                    </button>
                                    <button
                                      id={`btn-detail-reject-eot-${eot.id}`}
                                      type="button"
                                      onClick={() =>
                                        onReviewEot?.(
                                          project.id,
                                          eot.id,
                                          'Rejected',
                                          undefined,
                                          targetRemarks
                                        )
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>Reject EOT</span>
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
                );
              })()}

              {/* 3C. Greenbook / Final Claim Submission & Live Flow (Per Project) */}
              {(() => {
                const gbList = [...(project.greenbookSubmissions || [])].sort((a, b) =>
                  (b.submittedAt || b.submittedDate || '').localeCompare(
                    a.submittedAt || a.submittedDate || ''
                  )
                );
                const connectedPos = getProjectGreenbookPoTargets(project);
                const returnedCount = gbList.filter(
                  (g) => g.status === 'Returned to Contractor'
                ).length;

                if (!contractorMode && gbList.length === 0) return null;

                return (
                  <div
                    id="greenbook-section-card"
                    className={`rounded-xl border bg-white overflow-hidden transition-all ${
                      returnedCount > 0
                        ? 'border-rose-300 ring-1 ring-rose-200'
                        : 'border-emerald-200'
                    }`}
                  >
                    <div className="px-4 py-3 bg-gradient-to-r from-emerald-50 via-teal-50/60 to-white flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <BookOpenCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                          Greenbook / Final Claim
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 tabular-nums">
                          {gbList.length} Registered
                        </span>
                        {returnedCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white tabular-nums">
                            {returnedCount} Returned
                          </span>
                        )}
                      </div>

                      <button
                        id="btn-section-toggle-greenbook"
                        type="button"
                        onClick={handleToggleGreenbookPanel}
                        aria-expanded={isGreenbookOpen}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer ${
                          isGreenbookOpen
                            ? 'bg-slate-900 hover:bg-slate-800 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        <span>
                          {isGreenbookOpen
                            ? 'Hide Greenbook'
                            : contractorMode && onSubmitGreenbook
                            ? 'Submit / View Greenbook'
                            : 'View Greenbook Flow'}
                        </span>
                        {isGreenbookOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {isGreenbookOpen && (
                      <div className="p-4 border-t border-emerald-100 space-y-4">
                        {/* Contractor Submission Form — Scoped Strictly to This Project */}
                        {contractorMode && onSubmitGreenbook && (
                          <form
                            onSubmit={handleSubmitGreenbookForm}
                            className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                          >
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                                <Send className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Register Greenbook / Final Claim — {project.code}</span>
                              </span>
                            </div>

                            {/* Connected PO & VO (View Only — No Selection, No PO Value) */}
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                Connected PO &amp; VO · {project.code} (View Only)
                              </label>
                              <div className="w-full min-h-[34px] bg-slate-100/90 border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center flex-wrap gap-1.5">
                                {connectedPos.length === 0 ? (
                                  <span className="text-xs font-medium text-slate-500">
                                    No PO / VO connected to this project
                                  </span>
                                ) : (
                                  connectedPos.map((opt) => (
                                    <span
                                      key={opt.key}
                                      className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                        opt.targetType === 'VO_PO'
                                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                          : 'bg-white text-slate-800 border-slate-300'
                                      }`}
                                    >
                                      {opt.targetType === 'BASE_PO' ? 'Base PO' : '+VO PO'}:{' '}
                                      {opt.poNumber} · {opt.status}
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>

                            {/* Submitted To, Date, Submitted By, File */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                              <div className="sm:col-span-3">
                                <label
                                  htmlFor="input-modal-gb-submitted-to"
                                  className="block text-[10px] font-bold uppercase text-slate-500 mb-1"
                                >
                                  Submitted To *
                                </label>
                                <input
                                  id="input-modal-gb-submitted-to"
                                  type="text"
                                  list="modal-gb-submitted-to-suggestions"
                                  value={draftGbSubmittedTo}
                                  onChange={(e) => setDraftGbSubmittedTo(e.target.value)}
                                  required
                                  placeholder="e.g. CTS Project PIC / Dept"
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                                />
                                <datalist id="modal-gb-submitted-to-suggestions">
                                  {project.leadTechnician && project.leadTechnician !== '-' && (
                                    <option value={project.leadTechnician} />
                                  )}
                                  <option value="CTS Project (Master)" />
                                  <option value="CTS Project (Rollout)" />
                                  <option value="CTS Finance Department" />
                                </datalist>
                              </div>

                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Submission Date *
                                </label>
                                <input
                                  type="date"
                                  value={draftGbDate}
                                  onChange={(e) => setDraftGbDate(e.target.value)}
                                  required
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                                />
                              </div>

                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Submitted By
                                </label>
                                <input
                                  type="text"
                                  value={draftGbSubmittedBy}
                                  onChange={(e) => setDraftGbSubmittedBy(e.target.value)}
                                  placeholder="Officer / PIC name"
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                                />
                              </div>

                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Greenbook File (Optional)
                                </label>
                                <input
                                  ref={gbFileInputRef}
                                  type="file"
                                  accept=".pdf,.xlsx,.xls,.doc,.docx,.png,.jpg,.jpeg"
                                  onChange={handleGbFileChange}
                                  className="hidden"
                                />
                                {draftGbDocFile ? (
                                  <div className="flex items-center justify-between gap-1.5 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1.5 text-[11px]">
                                    <span className="truncate font-semibold text-emerald-900 flex items-center gap-1">
                                      <Paperclip className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{draftGbDocFile.name}</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDraftGbDocFile(null);
                                        if (gbFileInputRef.current) gbFileInputRef.current.value = '';
                                      }}
                                      className="text-rose-600 hover:text-rose-800 shrink-0 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => gbFileInputRef.current?.click()}
                                    className="w-full py-1.5 px-2.5 rounded-lg border border-dashed border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-400 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Attach PDF / Doc</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Remarks + Submit */}
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
                              <div className="flex-1">
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Submission Remarks / Supporting Notes
                                </label>
                                <input
                                  type="text"
                                  value={draftGbRemarks}
                                  onChange={(e) => setDraftGbRemarks(e.target.value)}
                                  placeholder="e.g. Hardcopy Greenbook delivered to CTS office, ABD & OTDR completed..."
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                                />
                              </div>
                              <button
                                id="btn-modal-confirm-submit-greenbook"
                                type="submit"
                                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Submit to CTS Dashboard</span>
                              </button>
                            </div>

                            {gbFormError && (
                              <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{gbFormError}</span>
                              </div>
                            )}
                            {gbSubmitSuccess && (
                              <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{gbSubmitSuccess}</span>
                              </div>
                            )}
                          </form>
                        )}

                        {/* Registered Greenbooks for This Project */}
                        {gbList.length === 0 ? (
                          <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
                            No Greenbook / Final Claim submitted for {project.code} yet.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {gbList.map((submission) => {
                              const activeStepIdx = getGreenbookFlowStepIndex(submission.status);
                              const isReturned = submission.status === 'Returned to Contractor';
                              return (
                                <div
                                  key={submission.id}
                                  className={`p-3 rounded-xl border space-y-2 ${
                                    isReturned
                                      ? 'bg-rose-50/40 border-rose-200'
                                      : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <div className="flex items-start justify-between flex-wrap gap-2">
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                                          {submission.greenbookRefNo}
                                        </span>
                                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                          To: {submission.submittedTo || 'CTS Project'}
                                        </span>
                                        {submission.poNumber && (
                                          <span
                                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                              submission.targetType === 'VO_PO'
                                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                                : 'bg-slate-100 text-slate-800 border-slate-200'
                                            }`}
                                          >
                                            {submission.targetType === 'VO_PO' ? '+VO PO' : 'Base PO'}:{' '}
                                            {submission.poNumber}
                                          </span>
                                        )}
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getGreenbookStatusBadgeClass(
                                            submission.status
                                          )}`}
                                        >
                                          {submission.status}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-500 flex items-center gap-2.5 flex-wrap">
                                        <span>Submitted: {submission.submittedDate}</span>
                                        <span>By: {submission.submittedBy}</span>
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

                                    {submission.documentDataUrl && (
                                      <a
                                        href={submission.documentDataUrl}
                                        download={submission.documentName || `${submission.greenbookRefNo}.pdf`}
                                        className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                                      >
                                        <Download className="w-3 h-3" />
                                        <span>Download</span>
                                      </a>
                                    )}
                                  </div>

                                  {/* 4-Step Flow Strip */}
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
                                          <span className="tabular-nums">{idx + 1}.</span>
                                          <span className="truncate">{step.shortLabel}</span>
                                        </div>
                                      );
                                    })}
                                  </div>

                                  {(submission.remarks ||
                                    submission.ctsRemarks ||
                                    submission.financeRemarks) && (
                                    <div className="text-[11px] space-y-1 pt-1 border-t border-slate-100">
                                      {submission.remarks && (
                                        <p className="text-slate-600">
                                          <strong className="text-slate-800">Contractor Note:</strong>{' '}
                                          {submission.remarks}
                                        </p>
                                      )}
                                      {submission.ctsRemarks && (
                                        <p
                                          className={
                                            isReturned
                                              ? 'text-rose-700 font-semibold'
                                              : 'text-blue-800'
                                          }
                                        >
                                          <strong>
                                            CTS Review ({submission.reviewedBy || 'CTS'}):
                                          </strong>{' '}
                                          {submission.ctsRemarks}
                                        </p>
                                      )}
                                      {submission.financeRemarks && (
                                        <p className="text-teal-800">
                                          <strong>
                                            Finance Note ({submission.financeReceivedBy || 'Finance'}):
                                          </strong>{' '}
                                          {submission.financeRemarks}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 4. Detail Work Progress per Milestone */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Detail Work Progress per Milestone
                    </h3>
                    <span className="text-[11px] text-slate-400 block">
                      {wayleaveMode
                        ? 'View-only in Wayleave Dashboard (cannot edit milestones or log updates)'
                        : financeMode
                        ? 'View-only in Finance Dashboard (only PO & VO editable; cannot edit milestones or log updates)'
                        : contractorMode
                        ? 'Target deadlines can be updated from Log Site Daily Update'
                        : 'Alerts are triggered strictly by CTS RFS Target date'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      id="btn-toggle-checkinout-logs"
                      type="button"
                      onClick={() => setShowCheckInOutLogs((prev) => !prev)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer ${
                        showCheckInOutLogs
                          ? 'bg-teal-600 text-white border-teal-600 hover:bg-teal-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-teal-50 hover:border-teal-400 hover:text-teal-800'
                      }`}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Check-In &amp; Check-Out Logs</span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${
                          showCheckInOutLogs
                            ? 'bg-teal-500 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {project.checkInOutLogs?.length || 0}
                      </span>
                      {showCheckInOutLogs ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      id="btn-toggle-all-milestone-daybyday"
                      type="button"
                      onClick={() => setShowAllMilestonesMonitoring((prev) => !prev)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer ${
                        showAllMilestonesMonitoring
                          ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 hover:border-blue-400 hover:text-blue-700'
                      }`}
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Day-by-Day Accumulative Monitoring (Published logs)</span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${
                          showAllMilestonesMonitoring
                            ? 'bg-blue-500 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {enrichedAllLogs.length}
                      </span>
                      {showAllMilestonesMonitoring ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Contractor Check-In & Check-Out Logs Panel */}
                {showCheckInOutLogs && (
                  <div
                    id="panel-project-checkinout-logs"
                    className="p-4 rounded-xl bg-teal-50/40 border border-teal-200 space-y-3"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2 border-b border-teal-200/70 pb-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-teal-700" />
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-teal-950">
                            All Contractor Site Check-In &amp; Check-Out Logs ({project.checkInOutLogs?.length || 0})
                          </h4>
                          <p className="text-[11px] text-teal-800/80">
                            Complete attendance, weather conditions, and site remarks recorded by field teams.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCheckInOutLogs(false)}
                        className="p-1 rounded-lg text-teal-700 hover:bg-teal-100 cursor-pointer"
                        title="Collapse Check-In & Check-Out Logs"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Site-Level One-Time PTW & HIRARC Documents Status */}
                    {(project.safetyDocuments?.ptw || project.safetyDocuments?.hirarc) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {project.safetyDocuments?.ptw && (() => {
                          const ptw = project.safetyDocuments.ptw;
                          const todayIso = new Date().toISOString().split('T')[0];
                          const isExpired = Boolean(ptw.expiryDate && ptw.expiryDate < todayIso);
                          return (
                            <div
                              className={`p-2.5 rounded-xl border bg-white flex items-center justify-between gap-2 ${
                                isExpired ? 'border-rose-300' : 'border-emerald-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>Site PTW {isExpired ? '(EXPIRED)' : '(Active)'}</span>
                                </span>
                                <span className="text-xs font-bold text-slate-900 truncate block">
                                  {ptw.fileName}
                                </span>
                                {ptw.expiryDate && (
                                  <span
                                    className={`text-[10.5px] font-mono block ${
                                      isExpired ? 'text-rose-700 font-bold' : 'text-slate-500'
                                    }`}
                                  >
                                    {isExpired ? `Expired: ${ptw.expiryDate}` : `Valid until: ${ptw.expiryDate}`}
                                  </span>
                                )}
                              </div>
                              {ptw.fileDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenPtwPreview({
                                      id: 'site-ptw',
                                      projectId: project.id,
                                      action: 'check_in',
                                      date: ptw.expiryDate || todayIso,
                                      timestamp: ptw.uploadedAt,
                                      contractor: project.contractor,
                                      technician: ptw.uploadedBy,
                                      weatherCondition: 'Sunny',
                                      remarks: '',
                                      isSynced: true,
                                      ptwDocumentName: ptw.fileName,
                                      ptwDocumentSizeBytes: ptw.fileSizeBytes,
                                      ptwDocumentType: ptw.fileType,
                                      ptwDocumentDataUrl: ptw.fileDataUrl
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>View</span>
                                </button>
                              )}
                            </div>
                          );
                        })()}

                        {project.safetyDocuments?.hirarc && (() => {
                          const hirarc = project.safetyDocuments.hirarc;
                          const todayIso = new Date().toISOString().split('T')[0];
                          return (
                            <div className="p-2.5 rounded-xl border border-teal-200 bg-white flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1">
                                  <FileText className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                                  <span>Site HIRARC (Active · No Expiry)</span>
                                </span>
                                <span className="text-xs font-bold text-slate-900 truncate block">
                                  {hirarc.fileName}
                                </span>
                                <span className="text-[10.5px] font-mono text-slate-500 block">
                                  No expiry date · Uploaded on file
                                </span>
                              </div>
                              {hirarc.fileDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenPtwPreview({
                                      id: 'site-hirarc',
                                      projectId: project.id,
                                      action: 'check_in',
                                      date: hirarc.uploadedAt
                                        ? hirarc.uploadedAt.split('T')[0]
                                        : todayIso,
                                      timestamp: hirarc.uploadedAt,
                                      contractor: project.contractor,
                                      technician: hirarc.uploadedBy,
                                      weatherCondition: 'Sunny',
                                      remarks: '',
                                      isSynced: true,
                                      ptwDocumentName: hirarc.fileName,
                                      ptwDocumentSizeBytes: hirarc.fileSizeBytes,
                                      ptwDocumentType: hirarc.fileType,
                                      ptwDocumentDataUrl: hirarc.fileDataUrl
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>View</span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {(!project.checkInOutLogs || project.checkInOutLogs.length === 0) ? (
                      <div className="p-5 text-center rounded-xl bg-white border border-slate-200 text-xs text-slate-500">
                        No contractor Check-In or Check-Out logs recorded for this site yet. Contractors can log site Check-In &amp; Check-Out from their Contractor Portal.
                      </div>
                    ) : (
                      <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                        {project.checkInOutLogs.map((log) => {
                          const isCheckIn = log.action === 'check_in';
                          const formattedTime = (() => {
                            try {
                              return new Date(log.timestamp).toLocaleString(undefined, {
                                year: 'numeric',
                                month: 'short',
                                day: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit'
                              });
                            } catch {
                              return `${log.date} ${log.timestamp}`;
                            }
                          })();
                          const WeatherIcon =
                            log.weatherCondition === 'Sunny'
                              ? Sun
                              : log.weatherCondition === 'Rainy'
                              ? CloudRain
                              : log.weatherCondition === 'Stormy'
                              ? CloudLightning
                              : log.weatherCondition === 'High Wind'
                              ? Wind
                              : Cloud;

                          return (
                            <div
                              key={log.id}
                              className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5 text-xs"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                <div className="space-y-1 min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                                        isCheckIn
                                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                          : 'bg-amber-50 text-amber-800 border-amber-200'
                                      }`}
                                    >
                                      {isCheckIn ? (
                                        <LogIn className="w-3 h-3" />
                                      ) : (
                                        <LogOut className="w-3 h-3" />
                                      )}
                                      <span>{isCheckIn ? 'Check In' : 'Check Out'}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[10.5px] font-semibold">
                                      <WeatherIcon className="w-3 h-3" />
                                      <span>{log.weatherCondition}</span>
                                    </span>
                                    <span className="font-semibold text-slate-800">
                                      {log.technician}
                                    </span>
                                    <span className="text-[11px] text-slate-400">
                                      ({log.contractor})
                                    </span>
                                  </div>
                                  <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                                    {log.remarks || 'No remarks provided.'}
                                  </p>
                                </div>
                                <div className="text-right shrink-0 text-[11px] font-mono text-slate-500 tabular-nums">
                                  <div>{formattedTime}</div>
                                </div>
                              </div>

                              {/* Permit to Work (PTW) Attachment */}
                              {log.ptwDocumentName && (
                                <div className="px-2.5 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                                        Permit to Work (PTW)
                                      </span>
                                      <span className="text-xs font-semibold text-slate-900 truncate block">
                                        {log.ptwDocumentName}
                                        {log.ptwDocumentSizeBytes ? (
                                          <span className="text-[10.5px] font-mono text-slate-500 ml-1.5">
                                            ({formatPoDocSize(log.ptwDocumentSizeBytes)})
                                          </span>
                                        ) : null}
                                      </span>
                                    </div>
                                  </div>
                                  {log.ptwDocumentDataUrl ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenPtwPreview(log)}
                                        className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Eye className="w-3 h-3" />
                                        <span>View PTW</span>
                                      </button>
                                      <a
                                        href={log.ptwDocumentDataUrl}
                                        download={log.ptwDocumentName}
                                        className="px-2 py-1 rounded-md bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold inline-flex items-center gap-1"
                                      >
                                        <Download className="w-3 h-3" />
                                        <span>Download</span>
                                      </a>
                                    </div>
                                  ) : (
                                    <span className="text-[10.5px] font-semibold text-emerald-800/80">
                                      Recorded on site
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* HIRARC Reference */}
                              {log.hirarcDocumentName && (
                                <div className="px-2.5 py-1.5 rounded-lg bg-indigo-50/70 border border-indigo-200 flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-800 block">
                                        HIRARC Active
                                      </span>
                                      <span className="text-xs font-semibold text-slate-900 truncate block">
                                        {log.hirarcDocumentName}
                                      </span>
                                    </div>
                                  </div>
                                  <span className="text-[10.5px] font-semibold text-indigo-700/80">
                                    Site HIRARC linked
                                  </span>
                                </div>
                              )}

                              {/* Workers on Site Table */}
                              {log.workersOnSite && log.workersOnSite.length > 0 && (
                                <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50/70">
                                  <div className="px-2.5 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center gap-1.5">
                                    <Users className="w-3.5 h-3.5 text-teal-700" />
                                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
                                      Workers on Site ({log.workersOnSite.length})
                                    </span>
                                  </div>
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left text-[11px] border-collapse">
                                      <thead>
                                        <tr className="bg-white text-slate-500 border-b border-slate-200">
                                          <th className="px-2.5 py-1.5 font-bold">#</th>
                                          <th className="px-2.5 py-1.5 font-bold">Worker Name</th>
                                          <th className="px-2.5 py-1.5 font-bold">CIDB</th>
                                          <th className="px-2.5 py-1.5 font-bold">WAH Serial Number</th>
                                          <th className="px-2.5 py-1.5 font-bold">SESP / NTSP</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-200/80 bg-white">
                                        {log.workersOnSite.map((worker, wIdx) => (
                                          <tr key={worker.id || `${log.id}-w-${wIdx}`}>
                                            <td className="px-2.5 py-1.5 font-mono text-slate-400">
                                              {wIdx + 1}
                                            </td>
                                            <td className="px-2.5 py-1.5 font-semibold text-slate-900">
                                              {worker.name || '-'}
                                            </td>
                                            <td className="px-2.5 py-1.5 font-mono text-slate-700">
                                              {worker.cidb || '-'}
                                            </td>
                                            <td className="px-2.5 py-1.5 font-mono text-slate-700">
                                              {worker.wahSerialNumber || '-'}
                                            </td>
                                            <td className="px-2.5 py-1.5 font-mono text-slate-700">
                                              {worker.sespNtsp || '-'}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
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

                {milestoneTotals && (
                  <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-900 block">
                          Total Work Milestone Stage Completion (All {milestoneTotals.totalStagesCount} Stages Added)
                        </span>
                        <span className="text-xs text-blue-700">
                          {getProjectMilestoneStages(project).map((stg) => `${getStageShortLabel(stg)} ${milestoneTotals.stagePercentages[stg] ?? 0}%`).join(' + ')}
                          {' = '}
                          <strong className="text-blue-950">{milestoneTotals.sumPercentages}% / {milestoneTotals.maxPossibleSum}%</strong>
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-xl font-black text-blue-700 tabular-nums">
                          {milestoneTotals.totalCompletionPercentage}%
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-500">
                          {milestoneTotals.completedStagesCount}/{milestoneTotals.totalStagesCount} stages completed
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-white border border-blue-200 overflow-hidden flex">
                      {getProjectMilestoneStages(project).map((stg, idx) => {
                        const stgPct = milestoneTotals.stagePercentages[stg] ?? 0;
                        const widthPct = stgPct / milestoneTotals.totalStagesCount;
                        return (
                          <div
                            key={stg}
                            style={{ width: `${widthPct}%`, backgroundColor: getStageHexColor(stg, idx) }}
                            title={`${stg}: ${stgPct}%`}
                            className="h-full transition-all duration-300"
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Small Milestone Stage Progress Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {getProjectMilestoneStages(project).map((stageName, idx) => {
                    const m = project.milestones[stageName];
                    if (!m) return null;

                    const isDone = m.percentage >= 100;
                    const isSelected = selectedMilestoneStage === stageName;
                    const stageLogCount = stageLogCounts[stageName] || 0;
                    const stageColor = isDone ? '#10b981' : getStageHexColor(stageName, idx);

                    return (
                      <button
                        key={stageName}
                        type="button"
                        onClick={() => {
                          setSelectedMilestoneStage((prev) => (prev === stageName ? null : stageName));
                          if (editingStage && editingStage !== stageName) {
                            setEditingStage(null);
                          }
                        }}
                        aria-expanded={isSelected}
                        title={`${stageName} — ${m.completedQuantity} of ${m.targetQuantity} ${m.unit} (${m.percentage}%) · Click for details & logs`}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-100 shadow-xs'
                            : isDone
                            ? 'bg-emerald-50/35 border-emerald-200 hover:border-emerald-400'
                            : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="space-y-1.5 w-full">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: stageColor }}
                              />
                              <h4 className="text-[11.5px] font-bold text-slate-900 leading-tight truncate">
                                {getStageShortLabel(stageName)}
                              </h4>
                            </div>
                            <span
                              className={`text-sm font-black tabular-nums leading-none shrink-0 ${
                                isDone ? 'text-emerald-600' : 'text-slate-900'
                              }`}
                            >
                              {m.percentage}%
                            </span>
                          </div>

                          {/* Compact progress bar */}
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${Math.min(100, Math.max(0, m.percentage))}%`,
                                backgroundColor: stageColor
                              }}
                            />
                          </div>

                          <p className="text-[10.5px] text-slate-600 font-medium tabular-nums truncate">
                            {m.completedQuantity} / {m.targetQuantity} {m.unit}
                          </p>
                        </div>

                        <div className="pt-1.5 border-t border-slate-100/90 flex items-center justify-between gap-1 text-[10px] w-full">
                          <span className="inline-flex items-center gap-1 text-slate-500 truncate min-w-0">
                            <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="font-mono truncate">{m.targetDeadline || '—'}</span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 font-bold shrink-0 ${
                              isSelected
                                ? 'text-blue-700'
                                : stageLogCount > 0
                                ? 'text-blue-600'
                                : 'text-slate-400'
                            }`}
                          >
                            <span className="tabular-nums">{stageLogCount}</span>
                            {isSelected ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Expanded Detail Drawer for Selected Milestone Card */}
                {selectedMilestoneStage && project.milestones[selectedMilestoneStage] && (() => {
                  const stageName = selectedMilestoneStage;
                  const m = project.milestones[stageName];
                  const isDone = m.percentage >= 100;
                  const isEditingThisStage = editingStage === stageName;
                  const stageLogs = [...buildStageDayByDayHistory(project, stageName)].reverse();

                  return (
                    <div className="p-4 rounded-xl border border-blue-200 bg-white shadow-xs space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap border-b border-slate-100 pb-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isDone ? 'bg-emerald-500' : 'bg-blue-600'
                              }`}
                            />
                            <h4 className="text-sm font-bold text-slate-900">{stageName}</h4>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
                                isDone
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-blue-50 text-blue-700'
                              }`}
                            >
                              {m.percentage}%
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {m.completedQuantity} of {m.targetQuantity} {m.unit} installed
                          </p>
                        </div>

                        <div className="flex items-center gap-3 flex-wrap">
                          {/* Target Deadline with in-place editor */}
                          <div className="flex items-center gap-1.5 text-xs bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-slate-500">Deadline:</span>
                            {(canMasterEdit || (!contractorMode && !wayleaveMode && !financeMode)) && onUpdateStageDeadline && isEditingThisStage ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="date"
                                  value={tempDeadline}
                                  onChange={(e) => setTempDeadline(e.target.value)}
                                  className="border border-blue-400 rounded px-1.5 py-0.5 text-xs bg-white text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveDeadline(stageName)}
                                  className="p-1 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingStage(null)}
                                  className="p-1 bg-slate-200 text-slate-700 rounded hover:bg-slate-300 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <strong className="text-slate-800 font-mono">{m.targetDeadline}</strong>
                                {(canMasterEdit || (!contractorMode && !wayleaveMode && !financeMode)) && onUpdateStageDeadline ? (
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditDeadline(stageName, m.targetDeadline)}
                                    title="Adjust stage target deadline"
                                    className="ml-1 text-blue-600 hover:text-blue-800 flex items-center gap-0.5 text-[11px] font-semibold cursor-pointer"
                                  >
                                    <Edit2 className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                ) : (
                                  <span
                                    className="ml-1 text-slate-400 flex items-center gap-0.5 text-[10px] font-semibold"
                                    title="Stage deadlines can only be changed by CTS Admin"
                                  >
                                    <Lock className="w-3 h-3" />
                                    <span>Read-only</span>
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMilestoneStage(null);
                              setEditingStage(null);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                            title="Close stage details"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Stage specific technical notes */}
                      {m.notes && (
                        <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 italic">
                          &quot;{m.notes}&quot;
                        </p>
                      )}

                      {/* Stage Day-by-Day Accumulative Monitoring (Published logs) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                            <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                            <span>Day-by-Day Accumulative Monitoring (Published logs)</span>
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 tabular-nums">
                            {stageLogs.length} {stageLogs.length === 1 ? 'log' : 'logs'}
                          </span>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                          {stageLogs.length === 0 ? (
                            <div className="p-3 text-center text-[11px] text-slate-400 italic">
                              No published contractor daily logs recorded for {stageName} yet.
                            </div>
                          ) : (
                            <div className="overflow-x-auto max-h-52 overflow-y-auto">
                              <table className="w-full text-left border-collapse text-[11px]">
                                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider sticky top-0 border-b border-slate-200">
                                  <tr>
                                    <th className="py-1.5 px-2.5 font-semibold">Date</th>
                                    <th className="py-1.5 px-2.5 font-semibold text-right">Daily Added</th>
                                    <th className="py-1.5 px-2.5 font-semibold text-right">Accumulative</th>
                                    <th className="py-1.5 px-2.5 font-semibold text-right">%</th>
                                    <th className="py-1.5 px-2.5 font-semibold">Contractor / Tech</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {stageLogs.map((entry) => (
                                    <tr key={entry.id} className="hover:bg-slate-50 text-slate-700">
                                      <td className="py-1.5 px-2.5 whitespace-nowrap font-medium text-slate-900">
                                        {entry.date}
                                      </td>
                                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap font-semibold text-emerald-700">
                                        +{entry.dailyAdded} {entry.unit}
                                        {entry.dailyPercentGain > 0 && (
                                          <span className="text-[10px] text-slate-400 ml-1">
                                            (+{entry.dailyPercentGain}%)
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap font-mono text-slate-800">
                                        {entry.accumulativeQuantity}/{entry.targetQuantity} {entry.unit}
                                      </td>
                                      <td className="py-1.5 px-2.5 text-right font-bold text-slate-900 tabular-nums">
                                        {entry.accumulativePercentage}%
                                      </td>
                                      <td className="py-1.5 px-2.5 text-slate-600">
                                        <span className="font-medium text-slate-800 block truncate max-w-[200px]" title={entry.contractorCompany}>
                                          {entry.contractorCompany} · {entry.technician}
                                        </span>
                                        {entry.notes && (
                                          <span className="text-[10px] text-slate-400 block truncate max-w-[240px]" title={entry.notes}>
                                            {entry.notes}
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Expanded Contractor Day-by-Day Accumulative Monitoring (All / Filtered Milestones) */}
                {showAllMilestonesMonitoring && (() => {
                  const scopedLogs =
                    allMilestonesMonitoringScope === 'all'
                      ? enrichedAllLogs
                      : [...buildStageDayByDayHistory(project, allMilestonesMonitoringScope)].reverse();
                  return (
                    <div className="p-4 rounded-xl border border-blue-200 bg-white space-y-3 shadow-xs">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <TrendingUp className="w-4 h-4 text-blue-600" />
                          <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                            Contractor Day-by-Day Accumulative Monitoring
                          </h4>
                          <span className="text-[11px] font-semibold text-slate-500">
                            (Published logs · {scopedLogs.length} entr{scopedLogs.length === 1 ? 'y' : 'ies'})
                          </span>
                        </div>

                        <div className="flex items-center gap-1 flex-wrap bg-slate-100 p-1 rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setAllMilestonesMonitoringScope('all')}
                            className={`px-2 py-1 rounded text-[11px] font-bold transition-colors ${
                              allMilestonesMonitoringScope === 'all'
                                ? 'bg-white text-blue-700 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            All Stages ({enrichedAllLogs.length})
                          </button>
                          {getProjectMilestoneStages(project).map((stg) => (
                            <button
                              key={stg}
                              type="button"
                              onClick={() => setAllMilestonesMonitoringScope(stg)}
                              className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                                allMilestonesMonitoringScope === stg
                                  ? 'bg-white text-blue-700 shadow-2xs font-bold'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {getStageShortLabel(stg)} ({stageLogCounts[stg] || 0})
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50 text-[11px] text-slate-500 uppercase tracking-wider sticky top-0 border-b border-slate-200">
                            <tr>
                              <th className="py-2 px-3 font-semibold">Date</th>
                              <th className="py-2 px-3 font-semibold">Milestone Stage</th>
                              <th className="py-2 px-3 font-semibold text-right">Daily Added</th>
                              <th className="py-2 px-3 font-semibold text-right">Accumulative Qty</th>
                              <th className="py-2 px-3 font-semibold text-right">Accumulative %</th>
                              <th className="py-2 px-3 font-semibold">Contractor / Technician</th>
                              <th className="py-2 px-3 font-semibold">Published Notes</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {scopedLogs.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-6 px-3 text-center text-xs text-slate-400 italic">
                                  No published contractor daily logs recorded for this selection yet.
                                </td>
                              </tr>
                            ) : (
                              scopedLogs.map((entry) => (
                                <tr key={entry.id} className="hover:bg-slate-50 text-slate-700">
                                  <td className="py-2 px-3 whitespace-nowrap font-semibold text-slate-900">
                                    {entry.date}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800">
                                      <span
                                        className="w-2 h-2 rounded-full"
                                        style={{ backgroundColor: getStageHexColor(entry.stage) }}
                                      />
                                      {getStageShortLabel(entry.stage)}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap font-bold text-emerald-700">
                                    +{entry.dailyAdded} {entry.unit}
                                    {entry.dailyPercentGain > 0 && (
                                      <span className="text-[10px] text-emerald-600 ml-1">
                                        (+{entry.dailyPercentGain}%)
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap font-mono text-slate-800">
                                    <strong>{entry.accumulativeQuantity}</strong> / {entry.targetQuantity} {entry.unit}
                                  </td>
                                  <td className="py-2 px-3 text-right font-bold text-slate-900 tabular-nums">
                                    {entry.accumulativePercentage}%
                                  </td>
                                  <td className="py-2 px-3 text-[11px]">
                                    <span className="font-semibold text-slate-800 block">{entry.contractorCompany}</span>
                                    <span className="text-slate-500">{entry.technician}</span>
                                  </td>
                                  <td className="py-2 px-3 text-[11px] text-slate-600 max-w-[240px]">
                                    <span className="line-clamp-2" title={entry.notes}>{entry.notes}</span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* 5. Sabah Map: Start Point, End Point & Corridor Span */}
              {(() => {
                const { start, end, hasDistinctEnd } = getProjectStartEnd(project);
                const distKm = calculateDistanceKm(start, end);
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200">
                        <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5 mb-1">
                          <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] font-black inline-flex items-center justify-center">S</span>
                          <span>Start Point GPS</span>
                        </span>
                        <p className="text-xs font-mono font-bold text-slate-900">
                          {start.lat.toFixed(4)}°N, {start.lng.toFixed(4)}°E
                        </p>
                      </div>

                      <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-200">
                        <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider flex items-center gap-1.5 mb-1">
                          <span className="w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-black inline-flex items-center justify-center">E</span>
                          <span>End Point GPS</span>
                        </span>
                        <p className="text-xs font-mono font-bold text-slate-900">
                          {end.lat.toFixed(4)}°N, {end.lng.toFixed(4)}°E
                        </p>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-0.5">
                            Corridor Span
                          </span>
                          <p className="text-xs font-bold text-blue-700">
                            {hasDistinctEnd ? formatDistanceSpan(distKm) : 'Single Site Pin'}
                          </p>
                        </div>
                        <a
                          href={getGoogleMapsRouteUrl(start, end)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 flex items-center gap-1 shrink-0"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Google Maps</span>
                        </a>
                      </div>
                    </div>

                    <SabahMap
                      mode="single"
                      projects={[project]}
                      selectedProjectId={project.id}
                      heightClass="h-[260px]"
                      title={`Sabah Corridor Map — ${project.code}`}
                      subtitle={project.siteAddress || `${project.region}, Sabah`}
                    />
                  </div>
                );
              })()}

              {/* 6. Handover Documents (Completion Report) */}
              {(() => {
                const handoverSum = computeHandoverSummary(project);
                const docs = project.handoverDocuments || [];
                return (
                  <div className="p-4 bg-white rounded-xl border border-emerald-200 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <FolderCheck className="w-4 h-4 text-emerald-600" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Handover Documents (Completion Report)
                        </h3>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                          handoverSum.isAllStandardComplete
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {handoverSum.uploadedStandardCount}/{handoverSum.totalStandardCount} Standard Docs
                        {handoverSum.customOtherCount > 0 ? ` + ${handoverSum.customOtherCount} Other` : ''}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {STANDARD_HANDOVER_CATEGORIES.map((meta) => {
                        const catDocs = docs.filter((d) => !d.isCustom && d.category === meta.category);
                        return (
                          <div
                            key={meta.category}
                            className={`p-2.5 rounded-lg border text-xs ${
                              catDocs.length > 0
                                ? 'bg-emerald-50/50 border-emerald-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-bold text-slate-800">
                              <span className="truncate">{meta.roman} {meta.category}</span>
                              <span className={`text-[10px] ${catDocs.length > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                                {catDocs.length > 0 ? `${catDocs.length} file${catDocs.length > 1 ? 's' : ''}` : 'Pending'}
                              </span>
                            </div>
                            {catDocs.length > 0 && (
                              <div className="mt-1.5 space-y-1">
                                {catDocs.map((d) => (
                                  <div key={d.id} className="flex items-center justify-between gap-1.5 text-[11px] bg-white px-2 py-1 rounded border border-emerald-100">
                                    <span className="truncate flex items-center gap-1 text-slate-700">
                                      <FileText className="w-3 h-3 text-emerald-600 shrink-0" />
                                      <span className="truncate">{d.fileName || d.title}</span>
                                    </span>
                                    {d.fileDataUrl && (
                                      <a
                                        href={d.fileDataUrl}
                                        download={d.fileName || `${meta.shortLabel}-report`}
                                        className="text-emerald-700 hover:text-emerald-900 shrink-0"
                                        title={`Download ${d.fileName || d.title} ${formatFileSize(d.fileSizeBytes)}`}
                                      >
                                        <Download className="w-3 h-3" />
                                      </a>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {handoverSum.otherDocuments.map((d) => (
                        <div
                          key={d.id}
                          className="p-2.5 rounded-lg border border-indigo-200 bg-indigo-50/40 text-xs"
                        >
                          <div className="flex items-center justify-between gap-1 font-bold text-indigo-950">
                            <span className="truncate">Other: {d.customCategoryName || d.title}</span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-1.5 text-[11px] bg-white px-2 py-1 rounded border border-indigo-100">
                            <span className="truncate flex items-center gap-1 text-slate-700">
                              <FileText className="w-3 h-3 text-indigo-600 shrink-0" />
                              <span className="truncate">{d.fileName || 'No file attached'}</span>
                            </span>
                            {d.fileDataUrl && (
                              <a
                                href={d.fileDataUrl}
                                download={d.fileName || `${d.title}-report`}
                                className="text-indigo-700 hover:text-indigo-900 shrink-0"
                                title="Download File"
                              >
                                <Download className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

            </div>
          )}

          {/* TAB 2: DAY-BY-DAY ACCUMULATIVE MONITORING PER WORK MILESTONE STAGE */}
          {activeTab === 'monitoring' && (
            <div className="space-y-4">
              {/* Header + Log CTA */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Day-by-Day Monitoring & Accumulative Work per Milestone Stage
                  </h3>
                  <p className="text-xs text-slate-500">
                    Track daily physical output and running accumulative progress across each construction stage
                  </p>
                </div>
                {(canMasterEdit || (!wayleaveMode && !financeMode)) && onOpenDailyUpdate && (
                  <button
                    type="button"
                    onClick={() => onOpenDailyUpdate(project)}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors flex items-center gap-1.5 shadow-xs"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Log Daily Progress</span>
                  </button>
                )}
              </div>

              {/* Total Work Milestone Completion across All Stages */}
              {milestoneTotals && (
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-900 block">
                      Total Work Milestone Stage Completion (All {milestoneTotals.totalStagesCount} Stages Added)
                    </span>
                    <span className="text-[11px] text-blue-700">
                      {getProjectMilestoneStages(project).map((stg) => `${getStageShortLabel(stg)} ${milestoneTotals.stagePercentages[stg] ?? 0}%`).join(' + ')}
                      {' = '}
                      <strong className="text-blue-950">{milestoneTotals.sumPercentages}% / {milestoneTotals.maxPossibleSum}%</strong>
                    </span>
                  </div>
                  <span className="px-3 py-1 rounded-lg bg-white border border-blue-200 text-sm font-black text-blue-700">
                    Total: {milestoneTotals.totalCompletionPercentage}%
                  </span>
                </div>
              )}

              {/* Stage Selector Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <button
                  type="button"
                  onClick={() => setMonitoringStageFilter('all')}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    monitoringStageFilter === 'all'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-[11px] font-bold block">All {getProjectMilestoneStages(project).length} Stages</span>
                  <span className={`text-[10px] block mt-0.5 ${
                    monitoringStageFilter === 'all' ? 'text-slate-300' : 'text-slate-500'
                  }`}>
                    {milestoneTotals ? `${milestoneTotals.totalCompletionPercentage}% (${milestoneTotals.sumPercentages}/${milestoneTotals.maxPossibleSum}%)` : `${project.recentUpdates?.length || 0} logs`}
                  </span>
                </button>

                {getProjectMilestoneStages(project).map((stg) => {
                  const m = project.milestones[stg];
                  const isActive = monitoringStageFilter === stg;
                  const count = stageLogCounts[stg] || 0;
                  return (
                    <button
                      key={stg}
                      type="button"
                      onClick={() => setMonitoringStageFilter(stg)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        isActive
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold truncate">{getStageShortLabel(stg)}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                          isActive ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {m?.percentage ?? 0}%
                        </span>
                      </div>
                      <span className={`text-[10px] block mt-0.5 truncate ${
                        isActive ? 'text-blue-100' : 'text-slate-500'
                      }`}>
                        {m?.completedQuantity ?? 0}/{m?.targetQuantity ?? 0} {m?.unit} ({count}d)
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Chart Section */}
              <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    {monitoringStageFilter === 'all'
                      ? 'Accumulative % Progression Across All Stages'
                      : `${monitoringStageFilter} — Daily Work Added vs. Accumulative %`}
                  </span>
                  {monitoringStageFilter !== 'all' && project.milestones[monitoringStageFilter] && (
                    <span className="text-xs font-semibold text-blue-700">
                      Current: {project.milestones[monitoringStageFilter].completedQuantity} / {project.milestones[monitoringStageFilter].targetQuantity} {project.milestones[monitoringStageFilter].unit} ({project.milestones[monitoringStageFilter].percentage}%)
                    </span>
                  )}
                </div>

                {monitoringStageFilter === 'all' ? (
                  allStagesChartData.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      No daily logs recorded yet to plot accumulative curves.
                    </div>
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={allStagesChartData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                          <XAxis dataKey="shortDate" tick={{ fill: '#475569', fontSize: 11 }} />
                          <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748b', fontSize: 11 }} />
                          <Tooltip
                            formatter={(val: any, name: any) => [`${val}%`, name]}
                            labelFormatter={(label) => `Date: ${label}`}
                            contentStyle={{
                              backgroundColor: '#ffffff',
                              borderColor: '#e2e8f0',
                              borderRadius: '8px',
                              fontSize: '12px'
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          {getProjectMilestoneStages(project).map((stg, idx) => (
                            <Bar
                              key={stg}
                              dataKey={stg}
                              name={getStageShortLabel(stg)}
                              fill={getStageHexColor(stg, idx)}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={22}
                            />
                          ))}
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )
                ) : singleStageChartData.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    No daily logs recorded yet for {monitoringStageFilter}. Click "Log Daily Progress" to record Day 1.
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={singleStageChartData} margin={{ top: 10, right: 16, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="shortDate" tick={{ fill: '#475569', fontSize: 11 }} />
                        <YAxis
                          yAxisId="left"
                          tick={{ fill: '#059669', fontSize: 11 }}
                          label={{
                            value: project.milestones[monitoringStageFilter]?.unit || 'Qty',
                            angle: -90,
                            position: 'insideLeft',
                            fill: '#059669',
                            fontSize: 10
                          }}
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          domain={[0, 100]}
                          unit="%"
                          tick={{ fill: '#2563eb', fontSize: 11 }}
                        />
                        <Tooltip
                          formatter={(val: any, name: any) => {
                            const unit = project.milestones[monitoringStageFilter]?.unit || 'units';
                            if (name === 'Daily Work Done') return [`+${val} ${unit}`, name];
                            return [`${val}%`, name];
                          }}
                          labelFormatter={(label) => `Date: ${label}`}
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderColor: '#e2e8f0',
                            borderRadius: '8px',
                            fontSize: '12px'
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar
                          yAxisId="left"
                          dataKey="dailyAdded"
                          name="Daily Work Done"
                          fill="#10b981"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={24}
                        />
                        <Bar
                          yAxisId="right"
                          dataKey="accumulativePercentage"
                          name="Accumulative %"
                          fill="#2563eb"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={24}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Chronological Day-by-Day Table */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Chronological Day-by-Day Accumulative Ledger
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {monitoringHistory.length} entr{monitoringHistory.length === 1 ? 'y' : 'ies'}
                  </span>
                </div>

                {monitoringHistory.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No daily site entries logged for this selection yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50/80 text-[11px] text-slate-500 uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Date</th>
                          <th className="py-2.5 px-3 font-semibold">Milestone Stage</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Daily Added</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Accumulative Work</th>
                          <th className="py-2.5 px-3 font-semibold">Accumulative %</th>
                          <th className="py-2.5 px-3 font-semibold">Technician / Weather</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...monitoringHistory].reverse().map((entry) => (
                          <tr key={entry.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                              {entry.date}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800"
                              >
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: getStageHexColor(entry.stage) }}
                                />
                                {getStageShortLabel(entry.stage)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <span className="font-bold text-emerald-700">
                                +{entry.dailyAdded} {entry.unit}
                              </span>
                              {entry.dailyPercentGain > 0 && (
                                <span className="block text-[10px] text-emerald-600">
                                  +{entry.dailyPercentGain}% gain
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono text-slate-800">
                              <strong>{entry.accumulativeQuantity}</strong> / {entry.targetQuantity} {entry.unit}
                            </td>
                            <td className="py-2.5 px-3 min-w-[130px]">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${entry.accumulativePercentage}%`,
                                      backgroundColor: getStageHexColor(entry.stage)
                                    }}
                                  />
                                </div>
                                <span className="font-bold text-slate-900 w-9 text-right">
                                  {entry.accumulativePercentage}%
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600">
                              <span className="font-medium text-slate-800 block">{entry.technician}</span>
                              <span className="text-slate-400">{entry.weatherCondition}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SITE PHOTOS */}
          {activeTab === 'photos' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Filter Stage:</span>
                  <select
                    value={photoFilterStage}
                    onChange={(e) => setPhotoFilterStage(e.target.value)}
                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-800"
                  >
                    <option value="all">All Work Stages</option>
                    {getProjectMilestoneStages(project).map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                {(canMasterEdit || (!wayleaveMode && !financeMode)) && onOpenDailyUpdate && (
                  <button
                    onClick={() => onOpenDailyUpdate(project)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>+ Upload Site Photo</span>
                  </button>
                )}
              </div>

              {filteredPhotos.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-200">
                  <Camera className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-600">No photos uploaded for this stage yet</p>
                  <p className="text-xs text-slate-400 mt-1">Contractor field updates can attach site audit photos</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {filteredPhotos.map((photo) => (
                    <div 
                      key={photo.id}
                      onClick={() => setSelectedPhotoForZoom(photo)}
                      className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow cursor-pointer group"
                    >
                      <div className="relative h-44 overflow-hidden bg-slate-100">
                        <img 
                          src={photo.url} 
                          alt={photo.caption} 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          referrerPolicy="no-referrer"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-900/80 text-white backdrop-blur-xs">
                          {photo.stage}
                        </span>
                        {photo.offlineQueued && (
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-white">
                            Offline Queued
                          </span>
                        )}
                      </div>
                      <div className="p-3 space-y-1">
                        <p className="text-xs font-semibold text-slate-800 line-clamp-2">
                          {photo.caption}
                        </p>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                          <span>{photo.uploadedBy}</span>
                          <span>{photo.uploadedAt.split('T')[0]}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: DAILY UPDATES LOG */}
          {activeTab === 'logs' && (
            <div className="space-y-3">
              {enrichedAllLogs.length > 0 ? (
                enrichedAllLogs.map((log) => (
                  <div 
                    key={log.id}
                    className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-xs">
                          {log.date}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                          {log.stage}
                        </span>
                        {log.projectStatus && (!contractorMode || CONTRACTOR_PROJECT_STATUS_OPTIONS.includes(log.projectStatus)) && (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 ${
                            PROJECT_STATUS_METAS[log.projectStatus]?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PROJECT_STATUS_METAS[log.projectStatus]?.dotClass || 'bg-slate-500'}`} />
                            <span>{log.projectStatus}</span>
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-600">
                          Weather: {log.weatherCondition}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          +{log.dailyAdded} {log.unit}
                        </span>
                        <span className="text-xs font-bold text-slate-800">
                          Accumulative: {log.accumulativeQuantity}/{log.targetQuantity} {log.unit} ({log.accumulativePercentage}%)
                        </span>
                        {log.isSynced ? (
                          <span className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Synced</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-[11px] text-amber-600 font-medium">
                            <Clock className="w-3 h-3" />
                            <span>Queued Offline</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-700">
                      {log.notes}
                    </p>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                      <span>Logged by: <strong>{log.technician}</strong> ({log.contractorCompany})</span>
                      <span>{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-10 bg-white rounded-xl border border-slate-200">
                  <p className="text-xs text-slate-500">No daily logs recorded yet for this site.</p>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between">
          <div className="text-xs text-slate-500">
            Last Synchronized: <strong>{new Date(project.lastSyncAt).toLocaleString()}</strong>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
          >
            Close Oversight
          </button>
        </div>

      </div>

      {/* Lightbox / Full Photo Zoom Modal */}
      {selectedPhotoForZoom && (
        <div 
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setSelectedPhotoForZoom(null)}
        >
          <div 
            className="max-w-3xl w-full bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative max-h-[70vh] bg-black flex items-center justify-center">
              <img 
                src={selectedPhotoForZoom.url} 
                alt={selectedPhotoForZoom.caption} 
                className="max-h-[70vh] w-auto object-contain"
                referrerPolicy="no-referrer"
              />
              <button
                onClick={() => setSelectedPhotoForZoom(null)}
                className="absolute top-3 right-3 p-1.5 rounded-full bg-black/60 text-white hover:bg-black"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-900 text-white space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold text-blue-400 uppercase">{selectedPhotoForZoom.stage}</span>
                <span>{selectedPhotoForZoom.uploadedAt}</span>
              </div>
              <p className="text-sm font-semibold">{selectedPhotoForZoom.caption}</p>
              <p className="text-xs text-slate-400">Captured by {selectedPhotoForZoom.uploadedBy}</p>
            </div>
          </div>
        </div>
      )}

      {/* Attached PO PDF Preview Modal */}
      {isPoPdfPreviewOpen && project.poDocumentDataUrl && (
        <div
          id="modal-project-detail-po-pdf-preview"
          className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={handleCloseProjectPoPdf}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                  Registered Purchase Order PDF · {project.poNumber || project.code}
                </span>
                <h4 className="text-sm font-bold truncate flex items-center gap-2">
                  <span className="truncate">
                    {project.poDocumentName || `${project.poNumber || 'PO'}.pdf`}
                  </span>
                  {project.poDocumentSizeBytes ? (
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      ({formatPoDocSize(project.poDocumentSizeBytes)})
                    </span>
                  ) : null}
                </h4>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={poPdfPreviewBlobUrl || project.poDocumentDataUrl}
                  download={project.poDocumentName || `${project.poNumber || 'PO'}.pdf`}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
                <button
                  type="button"
                  onClick={handleCloseProjectPoPdf}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  aria-label="Close PO PDF preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-4 flex items-center justify-center min-h-[420px]">
              <iframe
                title={`PO PDF - ${project.poDocumentName || project.poNumber || 'Document'}`}
                src={poPdfPreviewBlobUrl || project.poDocumentDataUrl}
                className="w-full h-[72vh] rounded-lg border border-slate-300 bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* Attached Permit to Work (PTW) Preview Modal */}
      {previewPtwLog && previewPtwLog.ptwDocumentDataUrl && (
        <div
          id="modal-project-detail-ptw-preview"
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
                  Permit to Work (PTW) · {project.code} · {previewPtwLog.date}
                </span>
                <h4 className="text-sm font-bold truncate flex items-center gap-2">
                  <span className="truncate">
                    {previewPtwLog.ptwDocumentName || 'Permit-to-Work'}
                  </span>
                  {previewPtwLog.ptwDocumentSizeBytes ? (
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      ({formatPoDocSize(previewPtwLog.ptwDocumentSizeBytes)})
                    </span>
                  ) : null}
                </h4>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={ptwPreviewBlobUrl || previewPtwLog.ptwDocumentDataUrl}
                  download={previewPtwLog.ptwDocumentName || 'Permit-to-Work'}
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
                  title={`PTW - ${previewPtwLog.ptwDocumentName || 'Document'}`}
                  src={ptwPreviewBlobUrl}
                  className="w-full h-[72vh] rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                <img
                  src={previewPtwLog.ptwDocumentDataUrl}
                  alt={previewPtwLog.ptwDocumentName || 'Permit to Work'}
                  className="max-w-full max-h-[72vh] rounded-lg border border-slate-300 bg-white object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Project Confirmation Modal */}
      {confirmDeleteOpen && onDeleteProject && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[#0B1424]/75 backdrop-blur-sm p-4"
          onClick={() => setConfirmDeleteOpen(false)}
        >
          <div
            className="bg-white text-slate-900 rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-rose-950">Delete Project</h4>
                  <p className="text-[11px] text-rose-700">
                    Removes this site from all dashboards &amp; cloud sync.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="p-1 rounded-lg text-rose-500 hover:text-rose-800 hover:bg-rose-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Are you sure you want to permanently delete this project?
              </p>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                    {project.code}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {project.region} · {project.contractor}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900">{project.name}</p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="btn-modal-confirm-delete-project"
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onDeleteProject(project);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Project</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
