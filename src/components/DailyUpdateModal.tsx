import React, { useState, useEffect, useMemo } from 'react';
import { 
  TelecomProject, 
  MilestoneStage, 
  DailyUpdateLog, 
  SitePhoto,
  ProjectStatusChoice,
  HandoverDocumentItem,
  StandardHandoverCategory
} from '../types';
import { MILESTONE_STAGES, getProjectMilestoneStages } from '../utils/alertEngine';
import { PROJECT_STATUS_OPTIONS, CONTRACTOR_PROJECT_STATUS_OPTIONS } from '../data/projectStatus';
import { getProjectTypeMeta, getAllProjectTypes } from '../data/projectTypes';
import { getContractorBadgeClass } from '../data/contractors';
import {
  STANDARD_HANDOVER_CATEGORIES,
  computeHandoverSummary,
  formatFileSize,
  readFileAsDataUrlSafe
} from '../utils/handoverUtils';
import { 
  buildStageDayByDayHistory, 
  getStageLogCounts,
  computeWorkMilestoneTotals,
  getStageShortLabel,
  getStageHexColor
} from '../utils/stageAccumulation';
import { 
  X, 
  Camera, 
  Upload, 
  MapPin, 
  Calendar, 
  HardHat, 
  WifiOff, 
  CheckCircle2, 
  Trash2,
  Activity,
  Search,
  TrendingUp,
  Layers,
  Plus,
  Building,
  Save,
  FolderCheck,
  FileText,
  Download,
  Eye,
  PlusCircle,
  Check,
  Edit2
} from 'lucide-react';

interface DailyUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: TelecomProject[];
  projectTypes?: string[];
  defaultProject?: TelecomProject | null;
  defaultStage?: MilestoneStage | null;
  isOnline: boolean;
  contractorMode?: boolean;
  lockedContractor?: string;
  onSubmitUpdate: (
    projectId: string, 
    stage: MilestoneStage, 
    newPercentage: number, 
    newQuantity: number,
    updateLog: DailyUpdateLog,
    updatedProjectStatus?: ProjectStatusChoice
  ) => void;
  onUpdateProjectHandoverDocs?: (updatedProject: TelecomProject, toastText?: string) => void;
  onUpdateStageDeadline?: (projectId: string, stage: MilestoneStage, newDeadline: string) => void;
}

export const DailyUpdateModal: React.FC<DailyUpdateModalProps> = ({
  isOpen,
  onClose,
  projects,
  projectTypes,
  defaultProject,
  defaultStage,
  isOnline,
  contractorMode = false,
  lockedContractor,
  onSubmitUpdate,
  onUpdateProjectHandoverDocs,
  onUpdateStageDeadline
}) => {
  const [projectTypeFilter, setProjectTypeFilter] = useState<string>('ALL');
  const [districtFilter, setDistrictFilter] = useState<string>('ALL');
  const [projectSearch, setProjectSearch] = useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    defaultProject ? defaultProject.id : projects[0]?.id || ''
  );
  const [modalSectionView, setModalSectionView] = useState<'all' | 'work-photos' | 'handover'>('all');
  const [stage, setStage] = useState<MilestoneStage>('Digging Hole');
  const [projectStatus, setProjectStatus] = useState<ProjectStatusChoice>('3_Work In Progress');
  const [hasEditedProjectStatus, setHasEditedProjectStatus] = useState<boolean>(false);
  const [percentage, setPercentage] = useState<number>(0);
  const [completedQuantity, setCompletedQuantity] = useState<number>(0);
  const [dailyQuantityAdded, setDailyQuantityAdded] = useState<number>(0);
  const [technician, setTechnician] = useState<string>('Dave Vance');
  const [contractorCompany, setContractorCompany] = useState<string>('Maribumi');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [weather, setWeather] = useState<'Sunny' | 'Rainy' | 'Stormy' | 'Cloudy' | 'High Wind'>('Sunny');
  const [notes, setNotes] = useState<string>('');
  const [uploadedPhotos, setUploadedPhotos] = useState<SitePhoto[]>([]);
  const [photoCaption, setPhotoCaption] = useState<string>('');
  const [monitoringScope, setMonitoringScope] = useState<'stage' | 'all'>('stage');

  // Handover Documents (Completion Report) state inside Log Daily Work, Photos & Handover Document modal
  const [showOtherForm, setShowOtherForm] = useState<boolean>(false);
  const [otherReportTitle, setOtherReportTitle] = useState<string>('');
  const [otherReportNotes, setOtherReportNotes] = useState<string>('');
  const [otherReportFile, setOtherReportFile] = useState<File | null>(null);
  const [handoverFeedback, setHandoverFeedback] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<HandoverDocumentItem | null>(null);

  // Per-milestone inline save tracking (allows saving each milestone sequentially without closing modal)
  const [savedStagesInSession, setSavedStagesInSession] = useState<
    Record<string, { percentage: number; completedQuantity: number; savedAt: string }>
  >({});
  const [stageSaveNotice, setStageSaveNotice] = useState<string | null>(null);
  const [isEditingStageDeadline, setIsEditingStageDeadline] = useState<boolean>(false);
  const [draftStageDeadline, setDraftStageDeadline] = useState<string>('');

  const projectTypeOptions = useMemo(() => {
    const extraTypes = projects.map((p) => p.projectType);
    return getAllProjectTypes([...(projectTypes || []), ...extraTypes]);
  }, [projectTypes, projects]);

  const districtOptions = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.region && p.region.trim()) set.add(p.region.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  // Filter projects by Project Type, District, and Search query
  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return projects.filter((p) => {
      if (projectTypeFilter !== 'ALL' && (p.projectType || '') !== projectTypeFilter) {
        return false;
      }
      if (districtFilter !== 'ALL' && (p.region || '').trim() !== districtFilter) {
        return false;
      }
      if (q) {
        return (
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q) ||
          p.contractor.toLowerCase().includes(q) ||
          (p.projectType && p.projectType.toLowerCase().includes(q)) ||
          p.leadTechnician.toLowerCase().includes(q) ||
          (p.siteAddress && p.siteAddress.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [projects, projectTypeFilter, districtFilter, projectSearch]);

  // Ensure selectedProjectId tracks search, district & type filter matches cleanly
  useEffect(() => {
    if (!isOpen) return;
    if (filteredProjects.length > 0 && !filteredProjects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(filteredProjects[0].id);
    }
  }, [filteredProjects, selectedProjectId, isOpen]);

  // Reset modal context when opened
  useEffect(() => {
    if (!isOpen) return;
    setProjectTypeFilter('ALL');
    setDistrictFilter('ALL');
    setProjectSearch('');
    setModalSectionView('all');
    setShowOtherForm(false);
    setOtherReportTitle('');
    setOtherReportNotes('');
    setOtherReportFile(null);
    setHandoverFeedback(null);
    setPreviewDoc(null);
    const targetProj = defaultProject || projects[0];
    if (targetProj) {
      setSelectedProjectId(targetProj.id);
      if (defaultStage && targetProj.milestones[defaultStage]) {
        setStage(defaultStage);
      } else {
        // Pick first incomplete active stage if available, else first active stage
        const activeStages = getProjectMilestoneStages(targetProj);
        const firstIncomplete =
          activeStages.find((s) => (targetProj.milestones[s]?.percentage ?? 0) < 100) ||
          activeStages[0] ||
          'Digging Hole';
        setStage(firstIncomplete);
      }
    }
    setDate(new Date().toISOString().split('T')[0]);
    setNotes('');
    setUploadedPhotos([]);
    setPhotoCaption('');
    setDailyQuantityAdded(0);
    setHasEditedProjectStatus(false);
    setSavedStagesInSession({});
    setStageSaveNotice(null);
  }, [isOpen, defaultProject, defaultStage]);

  const currentProject =
    filteredProjects.find((p) => p.id === selectedProjectId) ||
    filteredProjects[0] ||
    null;

  const activeMilestone = currentProject?.milestones[stage];
  const prevQuantity = activeMilestone?.completedQuantity ?? 0;
  const prevPercentage = activeMilestone?.percentage ?? 0;
  const targetQuantity = activeMilestone?.targetQuantity ?? 0;
  const stageUnit = activeMilestone?.unit ?? 'units';

  const availableProjectStatusOptions = contractorMode
    ? CONTRACTOR_PROJECT_STATUS_OPTIONS
    : PROJECT_STATUS_OPTIONS;

  // Synchronize fields when selected project or stage changes
  useEffect(() => {
    if (!currentProject) return;
    setHasEditedProjectStatus(false);
    if (currentProject.projectStatus) {
      if (contractorMode) {
        setProjectStatus(
          CONTRACTOR_PROJECT_STATUS_OPTIONS.includes(currentProject.projectStatus)
            ? currentProject.projectStatus
            : '6_Integrated'
        );
      } else {
        setProjectStatus(currentProject.projectStatus);
      }
    }
    setTechnician(currentProject.leadTechnician || 'Dave Vance');
    setContractorCompany(currentProject.contractor || 'Maribumi');
    const m = currentProject.milestones[stage];
    if (m) {
      setPercentage(m.percentage);
      setCompletedQuantity(m.completedQuantity);
      setDailyQuantityAdded(0);
      setDraftStageDeadline(m.targetDeadline || '');
    }
    setIsEditingStageDeadline(false);
  }, [currentProject?.id, stage, contractorMode]);

  useEffect(() => {
    setSavedStagesInSession({});
    setStageSaveNotice(null);
  }, [currentProject?.id]);

  // Day-by-day history for selected project
  const stageLogCounts = useMemo(() => {
    if (!currentProject) {
      return {
        'Digging Hole': 0,
        'Pole Erected': 0,
        'Pole Accessories Installation': 0,
        'Cable Laying': 0,
        'Splicing & Testing Commissioning': 0
      };
    }
    return getStageLogCounts(currentProject);
  }, [currentProject]);

  const dayByDayEntries = useMemo(() => {
    if (!currentProject) return [];
    const all = buildStageDayByDayHistory(
      currentProject,
      monitoringScope === 'stage' ? stage : 'all'
    );
    return [...all].reverse(); // Show latest dates first in compact ledger
  }, [currentProject, stage, monitoringScope]);

  const liveMilestoneTotals = useMemo(() => {
    if (!currentProject) return null;
    return computeWorkMilestoneTotals(currentProject, stage, percentage);
  }, [currentProject, stage, percentage]);

  const currentHandoverSummary = useMemo(() => {
    return currentProject ? computeHandoverSummary(currentProject) : null;
  }, [currentProject]);

  if (!isOpen) return null;

  // Handover Document (Completion Report) Upload Handlers
  const handleUploadStandardFiles = async (
    category: StandardHandoverCategory,
    fileList: FileList | null
  ) => {
    if (!currentProject || !fileList || fileList.length === 0 || !onUpdateProjectHandoverDocs) {
      return;
    }
    const files = Array.from(fileList);
    const newItems: HandoverDocumentItem[] = [];
    let anyOversized = false;

    for (const file of files) {
      const { dataUrl, oversized } = await readFileAsDataUrlSafe(file);
      if (oversized) anyOversized = true;
      newItems.push({
        id: `handover-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category,
        title: category,
        fileName: file.name,
        fileSizeBytes: file.size,
        fileType: file.type || 'application/octet-stream',
        fileDataUrl: dataUrl,
        uploadedAt: new Date().toISOString(),
        uploadedBy: `${contractorCompany} (${technician})`,
        notes: oversized ? 'Large file (>1.5 MB): metadata recorded for handover checklist.' : undefined,
        isCustom: false
      });
    }

    const updatedDocs = [...(currentProject.handoverDocuments || []), ...newItems];
    onUpdateProjectHandoverDocs(
      {
        ...currentProject,
        handoverDocuments: updatedDocs,
        lastSyncAt: new Date().toISOString()
      },
      `Uploaded ${newItems.length} ${category} file${newItems.length > 1 ? 's' : ''} for ${currentProject.code}.`
    );
    setHandoverFeedback(
      anyOversized
        ? `Recorded ${newItems.length} file(s) under ${category}. Note: files over 1.5 MB store filename & size metadata only.`
        : `Uploaded ${newItems.length} file(s) under ${category}.`
    );
  };

  const handleAddOtherHandoverReport = async () => {
    if (!currentProject || !onUpdateProjectHandoverDocs) return;
    const cleanTitle = otherReportTitle.trim();
    if (!cleanTitle) return;

    let fileDataUrl: string | undefined;
    let oversized = false;
    if (otherReportFile) {
      const res = await readFileAsDataUrlSafe(otherReportFile);
      fileDataUrl = res.dataUrl;
      oversized = res.oversized;
    }

    const newItem: HandoverDocumentItem = {
      id: `handover-other-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category: 'Other',
      customCategoryName: cleanTitle,
      title: cleanTitle,
      fileName: otherReportFile?.name,
      fileSizeBytes: otherReportFile?.size,
      fileType: otherReportFile?.type || (otherReportFile ? 'application/octet-stream' : undefined),
      fileDataUrl,
      uploadedAt: new Date().toISOString(),
      uploadedBy: `${contractorCompany} (${technician})`,
      notes: otherReportNotes.trim() || (oversized ? 'Large file (>1.5 MB): metadata recorded.' : undefined),
      isCustom: true
    };

    const updatedDocs = [...(currentProject.handoverDocuments || []), newItem];
    onUpdateProjectHandoverDocs(
      {
        ...currentProject,
        handoverDocuments: updatedDocs,
        lastSyncAt: new Date().toISOString()
      },
      `Added completion report "${cleanTitle}" to ${currentProject.code}.`
    );

    setOtherReportTitle('');
    setOtherReportNotes('');
    setOtherReportFile(null);
    setShowOtherForm(false);
    setHandoverFeedback(`Added custom completion report "${cleanTitle}".`);
  };

  const handleAttachFileToCustomReport = async (docId: string, fileList: FileList | null) => {
    if (!currentProject || !fileList || fileList.length === 0 || !onUpdateProjectHandoverDocs) {
      return;
    }
    const file = fileList[0];
    const { dataUrl, oversized } = await readFileAsDataUrlSafe(file);
    const updatedDocs = (currentProject.handoverDocuments || []).map((doc) =>
      doc.id === docId
        ? {
            ...doc,
            fileName: file.name,
            fileSizeBytes: file.size,
            fileType: file.type || 'application/octet-stream',
            fileDataUrl: dataUrl,
            uploadedAt: new Date().toISOString(),
            notes: oversized
              ? `${doc.notes ? `${doc.notes} • ` : ''}Large file (>1.5 MB): metadata recorded.`
              : doc.notes
          }
        : doc
    );

    onUpdateProjectHandoverDocs(
      {
        ...currentProject,
        handoverDocuments: updatedDocs,
        lastSyncAt: new Date().toISOString()
      },
      `Uploaded file "${file.name}" for ${currentProject.code}.`
    );
    setHandoverFeedback(`Attached "${file.name}" to custom report.`);
  };

  const handleRemoveHandoverDoc = (docId: string) => {
    if (!currentProject || !onUpdateProjectHandoverDocs) return;
    const updatedDocs = (currentProject.handoverDocuments || []).filter((d) => d.id !== docId);
    onUpdateProjectHandoverDocs(
      {
        ...currentProject,
        handoverDocuments: updatedDocs,
        lastSyncAt: new Date().toISOString()
      },
      `Removed handover document from ${currentProject.code}.`
    );
  };

  // Handle stage switch
  const handleStageChange = (newStage: MilestoneStage) => {
    setStage(newStage);
    setStageSaveNotice(null);
    const m = currentProject?.milestones[newStage];
    if (m) {
      setPercentage(m.percentage);
      setCompletedQuantity(m.completedQuantity);
      setDailyQuantityAdded(0);
    }
  };

  // Update via Today's Daily Increment (+qty)
  const handleDailyIncrementChange = (addedVal: number) => {
    const safeAdded = Math.max(0, addedVal);
    setDailyQuantityAdded(safeAdded);
    const newTotal = prevQuantity + safeAdded;
    setCompletedQuantity(newTotal);
    if (targetQuantity > 0) {
      setPercentage(Math.min(100, Math.round((newTotal / targetQuantity) * 100)));
    }
  };

  // Update via Accumulative Quantity input
  const handleAccumulativeQtyChange = (newTotalVal: number) => {
    const safeTotal = Math.max(0, newTotalVal);
    setCompletedQuantity(safeTotal);
    setDailyQuantityAdded(Math.max(0, safeTotal - prevQuantity));
    if (targetQuantity > 0) {
      setPercentage(Math.min(100, Math.round((safeTotal / targetQuantity) * 100)));
    }
  };

  // Update via Percentage Slider / Input
  const handlePercentageChange = (newPctVal: number) => {
    const clampedPct = Math.min(100, Math.max(0, newPctVal));
    setPercentage(clampedPct);
    if (targetQuantity > 0) {
      const calcTotal = Math.round((clampedPct / 100) * targetQuantity);
      setCompletedQuantity(calcTotal);
      setDailyQuantityAdded(Math.max(0, calcTotal - prevQuantity));
    }
  };

  // Quick increment helpers
  const handleQuickAddPercent = (pctGain: number) => {
    const nextPct = Math.min(100, prevPercentage + pctGain);
    handlePercentageChange(nextPct);
  };

  // File Upload handler (converts to data URL)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lat = currentProject?.startCoordinates?.lat ?? currentProject?.coordinates?.lat ?? 5.9804;
    const lng = currentProject?.startCoordinates?.lng ?? currentProject?.coordinates?.lng ?? 116.0735;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const newPhoto: SitePhoto = {
        id: `photo-upload-${Date.now()}`,
        url: dataUrl,
        caption: photoCaption.trim() || `${stage} field inspection photo on ${date}`,
        stage,
        uploadedAt: new Date().toISOString(),
        uploadedBy: `${technician} (${contractorCompany})`,
        latitude: lat,
        longitude: lng,
        offlineQueued: !isOnline
      };
      setUploadedPhotos([...uploadedPhotos, newPhoto]);
      setPhotoCaption('');
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = (photoId: string) => {
    setUploadedPhotos(uploadedPhotos.filter((p) => p.id !== photoId));
  };

  const buildUpdateLog = (statusOverride?: ProjectStatusChoice): DailyUpdateLog | null => {
    if (!currentProject) return null;
    const pctGain = Math.max(0, percentage - prevPercentage);
    const qtyGain = Math.max(0, completedQuantity - prevQuantity);

    return {
      id: `log-${Date.now()}`,
      projectId: currentProject.id,
      date,
      technician,
      contractorCompany,
      stageUpdated: stage,
      progressIncrement: pctGain,
      currentStagePercentage: percentage,
      quantityAdded: qtyGain,
      cumulativeQuantity: completedQuantity,
      targetQuantity,
      unit: stageUnit,
      notes:
        notes.trim() ||
        `Logged +${qtyGain} ${stageUnit} (+${pctGain}%) for ${stage} on ${date}. Accumulative total: ${completedQuantity}/${targetQuantity} ${stageUnit} (${percentage}%).`,
      weatherCondition: weather,
      photos: uploadedPhotos,
      timestamp: new Date().toISOString(),
      isSynced: isOnline,
      projectStatus: statusOverride
    };
  };

  const submitMilestoneUpdate = (closeAfterSave: boolean) => {
    if (!currentProject) return;
    const shouldApplyStatus =
      !contractorMode ||
      hasEditedProjectStatus ||
      (currentProject.projectStatus &&
        CONTRACTOR_PROJECT_STATUS_OPTIONS.includes(currentProject.projectStatus));
    const statusToSubmit = shouldApplyStatus ? projectStatus : undefined;
    const updateLog = buildUpdateLog(statusToSubmit);
    if (!updateLog) return;

    onSubmitUpdate(
      currentProject.id,
      stage,
      percentage,
      completedQuantity,
      updateLog,
      statusToSubmit
    );

    if (closeAfterSave) {
      onClose();
      return;
    }

    const savedTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
    setSavedStagesInSession((prev) => ({
      ...prev,
      [stage]: {
        percentage,
        completedQuantity,
        savedAt: savedTime
      }
    }));
    setStageSaveNotice(
      isOnline
        ? `Saved "${stage}" at ${percentage}% (${completedQuantity}/${targetQuantity} ${stageUnit}). Select another milestone below or click Done / Close when finished.`
        : `Queued "${stage}" (${percentage}%) for offline sync. You can continue updating the next milestone.`
    );
    setDailyQuantityAdded(0);
    setNotes('');
    setUploadedPhotos([]);
    setPhotoCaption('');
    setHasEditedProjectStatus(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitMilestoneUpdate(true);
  };

  const hasUnsavedStageChanges =
    percentage !== prevPercentage ||
    completedQuantity !== prevQuantity ||
    dailyQuantityAdded > 0 ||
    notes.trim().length > 0 ||
    uploadedPhotos.length > 0 ||
    hasEditedProjectStatus;

  const prevBarPct = Math.min(100, prevPercentage);
  const addedBarPct = Math.max(0, Math.min(100 - prevBarPct, percentage - prevBarPct));

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0B1424]/70 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-white text-slate-900 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-white/25">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-white/15 bg-[#0F1B2D]/95 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#14B8A6]/18 border border-[#14B8A6]/35 text-[#2DD4BF] flex items-center justify-center shrink-0">
              <HardHat className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[15px] font-semibold text-white">
                  Log Daily Work, Photos &amp; Handover Document
                </h2>
                {lockedContractor && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/20 text-amber-200 border border-amber-400/35">
                    {lockedContractor} Sites Only
                  </span>
                )}
              </div>
              <p className="text-xs text-white/65">
                {lockedContractor
                  ? `Showing and updating only projects assigned to ${lockedContractor}`
                  : 'Filter project type, search project, log daily progress, upload photos & submit handover completion reports'}
              </p>
            </div>
          </div>

          <button
            id="btn-close-daily-update-modal"
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Offline Warning / Status Bar */}
        {!isOnline && (
          <div className="bg-amber-500 text-white px-4 py-2 text-xs font-semibold flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Offline Mode Active (Remote Field Site): Updates, photos and handover records queue locally and auto-sync when online.
            </span>
          </div>
        )}

        {/* Form Body */}
        {projects.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Layers className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">
              {lockedContractor
                ? `No projects assigned to ${lockedContractor}`
                : 'No projects registered in CTS Project Live Dashboard'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {lockedContractor
                ? `Only sites assigned to ${lockedContractor} can be viewed and edited from this dashboard.`
                : 'Add a project first using the Add Project page before logging daily site progress.'}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-5 flex-1 text-sm">
          
          {/* Section 1: Filter by Project Type, District, Search & Select Telecom Project */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label htmlFor="input-search-daily-update-project" className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-blue-600" />
                <span>Filter by Project Type, District, Search &amp; Select Project</span>
              </label>
              <div className="flex items-center gap-2">
                {(projectTypeFilter !== 'ALL' || districtFilter !== 'ALL' || projectSearch.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      setProjectTypeFilter('ALL');
                      setDistrictFilter('ALL');
                      setProjectSearch('');
                    }}
                    className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                  Showing {filteredProjects.length} of {projects.length} site{projects.length !== 1 ? 's' : ''}
                </span>
              </div>
            </div>

            {/* Project Type Filter + District Filter + Search Input */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-3">
                <label htmlFor="select-daily-update-project-type" className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Filter by Project Type
                </label>
                <select
                  id="select-daily-update-project-type"
                  value={projectTypeFilter}
                  onChange={(e) => setProjectTypeFilter(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg py-2 px-2.5 text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ALL">All Types ({projects.length})</option>
                  {projectTypeOptions.map((typeName) => {
                    const count = projects.filter((p) => (p.projectType || '') === typeName).length;
                    return (
                      <option key={typeName} value={typeName}>
                        {typeName} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="select-daily-update-district" className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Filter by District
                </label>
                <select
                  id="select-daily-update-district"
                  value={districtFilter}
                  onChange={(e) => setDistrictFilter(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg py-2 px-2.5 text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ALL">All Districts ({projects.length})</option>
                  {districtOptions.map((districtName) => {
                    const count = projects.filter((p) => (p.region || '').trim() === districtName).length;
                    return (
                      <option key={districtName} value={districtName}>
                        {districtName} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="input-search-daily-update-project" className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Search Project for Daily Work &amp; Handover Report
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="input-search-daily-update-project"
                    type="text"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    placeholder="Search code (e.g. UM5G-KK-101), name, district, or type..."
                    className="w-full pl-9 pr-8 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                  {projectSearch && (
                    <button
                      type="button"
                      onClick={() => setProjectSearch('')}
                      title="Clear project search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quick-Pick Matches when searching */}
            {projectSearch.trim() !== '' && (
              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                {filteredProjects.length === 0 ? (
                  <div className="p-3 text-center text-xs text-slate-500">
                    No telecom projects match "{projectSearch}". Try another code, Sabah district, or project type.
                  </div>
                ) : (
                  filteredProjects.map((p) => {
                    const isSelected = currentProject?.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedProjectId(p.id)}
                        className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                          isSelected
                            ? 'bg-blue-50 text-blue-900 font-semibold'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-slate-900 text-white">
                              {p.code}
                            </span>
                            {p.projectType && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                {p.projectType}
                              </span>
                            )}
                            <span className="truncate font-semibold text-slate-900">{p.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-2">
                            <span>{p.region}</span>
                            <span>•</span>
                            <span>{p.contractor}</span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="text-xs font-bold text-blue-700">{p.overallProgress}%</span>
                          {isSelected && (
                            <span className="block text-[10px] text-blue-600 font-bold">Selected</span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Active Project Dropdown (+ Project Code in Contractor Portals) + Work Date + Project Status */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {contractorMode ? (
                <>
                  <div className="sm:col-span-4">
                    <label htmlFor="select-update-project" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Active Project ({filteredProjects.length})
                    </label>
                    <select
                      id="select-update-project"
                      value={currentProject?.id || ''}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      disabled={filteredProjects.length === 0}
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 font-semibold"
                    >
                      {filteredProjects.length === 0 ? (
                        <option value="">No matching sites</option>
                      ) : (
                        filteredProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.code}] {p.name} ({p.region})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Project Code
                    </span>
                    <div
                      id="display-update-project-code"
                      title={currentProject?.code || '-'}
                      className="w-full min-h-[34px] bg-slate-100/90 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-slate-900 flex items-center tabular-nums"
                    >
                      <span className="truncate">
                        {currentProject ? currentProject.code : '-'}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="sm:col-span-5">
                  <label htmlFor="select-update-project" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Active Project ({filteredProjects.length})
                  </label>
                  <select
                    id="select-update-project"
                    value={currentProject?.id || ''}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    disabled={filteredProjects.length === 0}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 font-semibold"
                  >
                    {filteredProjects.length === 0 ? (
                      <option value="">No matching sites</option>
                    ) : (
                      filteredProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.code}] {p.name} ({p.region})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              <div className="sm:col-span-3">
                <label htmlFor="input-update-date" className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-blue-600" />
                  <span>Work Log Date *</span>
                </label>
                <input
                  id="input-update-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className={contractorMode ? 'sm:col-span-3' : 'sm:col-span-4'}>
                <label htmlFor="select-update-project-status" className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  <Activity className="w-3 h-3 text-blue-600" />
                  <span>Project Status *</span>
                </label>
                <select
                  id="select-update-project-status"
                  value={projectStatus}
                  onChange={(e) => {
                    setProjectStatus(e.target.value as ProjectStatusChoice);
                    setHasEditedProjectStatus(true);
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500"
                >
                  {availableProjectStatusOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Selected Project Quick Context Pill Strip */}
            {currentProject && (
              <div className="flex items-center justify-between flex-wrap gap-2 pt-1.5 border-t border-slate-200/80 text-[11px]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                    {currentProject.code}
                  </span>
                  {currentProject.projectType && (
                    <span className={`px-2 py-0.5 rounded font-bold border ${
                      getProjectTypeMeta(currentProject.projectType).badgeClass
                    }`}>
                      {currentProject.projectType}
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-slate-600">
                    <MapPin className="w-3 h-3 text-slate-400" />
                    <strong>{currentProject.region}</strong>
                  </span>
                  <span className={`px-2 py-0.5 rounded font-semibold border flex items-center gap-1 ${
                    getContractorBadgeClass(currentProject.contractor)
                  }`}>
                    <Building className="w-3 h-3" />
                    {currentProject.contractor}
                  </span>
                </div>
                <span className="text-slate-600">
                  Site Overall: <strong className="text-blue-700">{currentProject.overallProgress}%</strong>
                </span>
              </div>
            )}
          </div>

          {/* Section Switcher Pills inside Log Daily Work, Photos & Handover Document */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setModalSectionView('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  modalSectionView === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                All (Work, Photos &amp; Handover)
              </button>
              <button
                type="button"
                onClick={() => setModalSectionView('work-photos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  modalSectionView === 'work-photos'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Daily Work &amp; Photos</span>
              </button>
              <button
                id="btn-modal-tab-handover"
                type="button"
                onClick={() => setModalSectionView('handover')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  modalSectionView === 'handover'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-emerald-800 hover:bg-white'
                }`}
              >
                <FolderCheck className="w-3.5 h-3.5" />
                <span>
                  Handover Documents ({currentHandoverSummary ? `${currentHandoverSummary.uploadedStandardCount}/${currentHandoverSummary.totalStandardCount}` : '0/5'}
                  {currentHandoverSummary && currentHandoverSummary.customOtherCount > 0 ? ` +${currentHandoverSummary.customOtherCount}` : ''})
                </span>
              </button>
            </div>
          </div>

          {modalSectionView !== 'handover' && (
          <>
          {/* Section 2: Work Milestone Stage Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>Work Milestone Stage</span>
              </label>
              <span className="text-[11px] text-slate-500">
                Select stage to log daily progress & monitor accumulation
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {getProjectMilestoneStages(currentProject).map((stg, idx) => {
                const m = currentProject?.milestones[stg];
                const logCount = stageLogCounts[stg] || 0;
                const isSelected = stage === stg;
                const savedMeta = savedStagesInSession[stg];
                const displayPct = isSelected ? percentage : (m?.percentage ?? 0);
                const displayQty = isSelected ? completedQuantity : (m?.completedQuantity ?? 0);
                return (
                  <div
                    key={stg}
                    className={`rounded-xl border text-xs transition-all flex flex-col justify-between overflow-hidden ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs ring-2 ring-blue-200'
                        : savedMeta
                        ? 'bg-emerald-50/70 text-slate-800 border-emerald-300'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleStageChange(stg)}
                      className="p-2.5 text-left w-full focus:outline-hidden"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-bold">{getStageShortLabel(stg)}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          isSelected
                            ? 'bg-blue-500 text-white'
                            : savedMeta
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}>
                          {displayPct}%
                        </span>
                      </div>
                      <div className={`text-[10px] font-normal mt-1 flex items-center justify-between ${
                        isSelected ? 'text-blue-100' : 'text-slate-500'
                      }`}>
                        <span>{displayQty}/{m?.targetQuantity ?? 0} {m?.unit}</span>
                        <span>{logCount} log{logCount !== 1 ? 's' : ''}</span>
                      </div>
                    </button>

                    <div className={`px-2 py-1.5 border-t flex items-center justify-between gap-1 ${
                      isSelected
                        ? 'border-blue-500/70 bg-blue-700/40'
                        : savedMeta
                        ? 'border-emerald-200 bg-emerald-100/70'
                        : 'border-slate-200/80 bg-white/70'
                    }`}>
                      {isSelected ? (
                        <button
                          id={`btn-save-milestone-card-${idx}`}
                          type="button"
                          onClick={() => submitMilestoneUpdate(false)}
                          className={`w-full py-1 px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                            hasUnsavedStageChanges
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-2xs'
                              : savedMeta
                              ? 'bg-emerald-500/30 hover:bg-emerald-500 text-white border border-emerald-300/60'
                              : 'bg-white text-blue-700 hover:bg-emerald-50'
                          }`}
                        >
                          {savedMeta && !hasUnsavedStageChanges ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Saved ({savedMeta.savedAt})</span>
                            </>
                          ) : (
                            <>
                              <Save className="w-3 h-3" />
                              <span>{isOnline ? 'Save' : 'Queue Save'}</span>
                            </>
                          )}
                        </button>
                      ) : savedMeta ? (
                        <button
                          type="button"
                          onClick={() => handleStageChange(stg)}
                          className="w-full py-0.5 px-1.5 rounded text-[10px] font-bold text-emerald-800 flex items-center justify-center gap-1 hover:bg-emerald-200/50 transition-colors"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Saved {savedMeta.percentage}%</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStageChange(stg)}
                          className="w-full py-0.5 px-1.5 rounded text-[10px] font-semibold text-slate-500 hover:text-blue-700 transition-colors"
                        >
                          Select &amp; Update
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {stageSaveNotice && (
              <div className="mt-2.5 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{stageSaveNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStageSaveNotice(null)}
                  className="text-emerald-700 hover:text-emerald-950 p-0.5 rounded"
                  aria-label="Dismiss save notice"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {activeMilestone && currentProject && (
              <div className="mt-2 flex items-center justify-between flex-wrap gap-2 text-xs text-slate-600 bg-slate-100 px-3 py-2 rounded-lg border border-slate-200/80">
                <div className="flex items-center gap-2 flex-wrap">
                  <span>Target Deadline:</span>
                  {isEditingStageDeadline && onUpdateStageDeadline ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <input
                        id="input-daily-update-stage-deadline"
                        type="date"
                        value={draftStageDeadline}
                        onChange={(e) => setDraftStageDeadline(e.target.value)}
                        className="bg-white border border-blue-400 rounded-md px-2 py-0.5 text-xs font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        id="btn-save-daily-update-stage-deadline"
                        type="button"
                        onClick={() => {
                          if (!draftStageDeadline.trim()) return;
                          onUpdateStageDeadline(currentProject.id, stage, draftStageDeadline.trim());
                          setIsEditingStageDeadline(false);
                          setStageSaveNotice(
                            `Updated target deadline for "${stage}" to ${draftStageDeadline.trim()}.`
                          );
                        }}
                        className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                      <button
                        id="btn-cancel-daily-update-stage-deadline"
                        type="button"
                        onClick={() => {
                          setDraftStageDeadline(activeMilestone.targetDeadline || '');
                          setIsEditingStageDeadline(false);
                        }}
                        className="px-2 py-0.5 rounded-md border border-slate-300 bg-white hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <strong className="text-slate-900 font-mono tabular-nums">
                        {activeMilestone.targetDeadline}
                      </strong>
                      {onUpdateStageDeadline && (
                        <button
                          id="btn-edit-daily-update-stage-deadline"
                          type="button"
                          onClick={() => {
                            setDraftStageDeadline(activeMilestone.targetDeadline || '');
                            setIsEditingStageDeadline(true);
                          }}
                          className="px-2 py-0.5 rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit Target Deadline</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
                <span>
                  Stage Scope Target: <strong className="text-slate-900">{activeMilestone.targetQuantity} {activeMilestone.unit}</strong>
                </span>
              </div>
            )}

            {/* Total Percentage Completion across ALL Work Milestone Stages */}
            {liveMilestoneTotals && (
              <div className="mt-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-900 block">
                      Total Work Milestone Stage Completion (All {liveMilestoneTotals.totalStagesCount} Stages Added)
                    </span>
                    <span className="text-[11px] text-blue-700">
                      {getProjectMilestoneStages(currentProject).map((stg) => `${getStageShortLabel(stg)} ${liveMilestoneTotals.stagePercentages[stg] ?? 0}%`).join(' + ')}
                      {' = '}
                      <strong className="text-blue-950">{liveMilestoneTotals.sumPercentages}% / {liveMilestoneTotals.maxPossibleSum}%</strong>
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-lg font-black text-blue-700">
                      {liveMilestoneTotals.totalCompletionPercentage}%
                    </span>
                    <span className="block text-[10px] font-semibold text-slate-500">
                      {liveMilestoneTotals.completedStagesCount}/{liveMilestoneTotals.totalStagesCount} stages completed
                    </span>
                  </div>
                </div>

                {/* Multi-Stage Combined Segmented Bar */}
                <div className="w-full h-2.5 rounded-full bg-white border border-blue-200 overflow-hidden flex">
                  {getProjectMilestoneStages(currentProject).map((stg, idx) => {
                    const stgPct = liveMilestoneTotals.stagePercentages[stg] ?? 0;
                    const widthPct = (stgPct / liveMilestoneTotals.totalStagesCount);
                    return (
                      <div
                        key={stg}
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: getStageHexColor(stg, idx)
                        }}
                        title={`${stg}: ${stgPct}%`}
                        className="h-full transition-all duration-300"
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Daily Work Done + Accumulative Progress Calculator */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <label htmlFor="slider-stage-progress" className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Daily Work Increment & Accumulative Total — {stage}
                </label>
                <p className="text-[11px] text-slate-500">
                  Enter today's work output or adjust accumulative stage completion
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={percentage}
                  onChange={(e) => handlePercentageChange(parseInt(e.target.value, 10) || 0)}
                  className="w-16 p-1 border border-slate-300 rounded-md text-center font-bold text-base bg-white text-slate-900"
                />
                <span className="font-bold text-slate-700">%</span>
              </div>
            </div>

            {/* 3-Box Accumulative Formula Row */}
            {activeMilestone && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Box 1: Previous Accumulative */}
                <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Previous Accumulative
                  </span>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-sm font-bold text-slate-800">
                      {prevQuantity} <span className="text-xs font-normal text-slate-500">/ {targetQuantity} {stageUnit}</span>
                    </span>
                    <span className="text-xs font-bold text-slate-600">{prevPercentage}%</span>
                  </div>
                </div>

                {/* Box 2: Today's Daily Work Added */}
                <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-300">
                  <label htmlFor="input-daily-qty-added" className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                    <Plus className="w-3 h-3" />
                    <span>Work Added ({date})</span>
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      id="input-daily-qty-added"
                      type="number"
                      min="0"
                      max={Math.max(targetQuantity * 2, 10000)}
                      value={dailyQuantityAdded}
                      onChange={(e) => handleDailyIncrementChange(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-white border border-emerald-400 rounded-md px-2 py-1 text-sm font-bold text-emerald-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    />
                    <span className="text-[11px] font-semibold text-emerald-800 shrink-0">{stageUnit}</span>
                  </div>
                </div>

                {/* Box 3: New Accumulative Total */}
                <div className="p-2.5 rounded-lg bg-blue-50/80 border border-blue-300">
                  <label htmlFor="input-new-accumulative-qty" className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
                    New Accumulative Total
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      id="input-new-accumulative-qty"
                      type="number"
                      min="0"
                      max={Math.max(targetQuantity * 2, 10000)}
                      value={completedQuantity}
                      onChange={(e) => handleAccumulativeQtyChange(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-white border border-blue-400 rounded-md px-2 py-1 text-sm font-bold text-blue-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    <span className="text-[11px] font-semibold text-blue-800 shrink-0">
                      / {targetQuantity}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Increment Chips */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-500">Quick Add:</span>
                {[5, 10, 20, 25].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => handleQuickAddPercent(inc)}
                    disabled={prevPercentage >= 100}
                    className="px-2 py-0.5 rounded bg-white border border-slate-300 hover:border-blue-400 hover:text-blue-700 disabled:opacity-40 text-[11px] font-semibold text-slate-700 transition-colors"
                  >
                    +{inc}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handlePercentageChange(100)}
                  disabled={prevPercentage >= 100}
                  className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 disabled:opacity-40 text-[11px] font-bold text-emerald-700 transition-colors"
                >
                  Complete 100%
                </button>
              </div>
              {dailyQuantityAdded > 0 && (
                <span className="text-[11px] font-bold text-emerald-700">
                  +{dailyQuantityAdded} {stageUnit} (+{Math.max(0, percentage - prevPercentage)}%) today
                </span>
              )}
            </div>

            {/* Dual-segment visual accumulation bar + slider */}
            <div className="space-y-1.5">
              <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden flex">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${prevBarPct}%` }}
                  title={`Previous Accumulative: ${prevBarPct}%`}
                />
                {addedBarPct > 0 && (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${addedBarPct}%` }}
                    title={`Added Today: +${addedBarPct}%`}
                  />
                )}
              </div>
              <input
                id="slider-stage-progress"
                type="range"
                min="0"
                max="100"
                value={percentage}
                onChange={(e) => handlePercentageChange(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    Previous ({prevPercentage}%)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Today (+{Math.max(0, percentage - prevPercentage)}%)
                  </span>
                </span>
                <span>
                  Remaining: <strong className="text-slate-700">{Math.max(0, targetQuantity - completedQuantity)} {stageUnit}</strong>
                </span>
              </div>
            </div>

            {/* Save Milestone Progress Action Row */}
            <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between flex-wrap gap-2.5">
              <span className="text-[11px] text-slate-600">
                Save <strong>{getStageShortLabel(stage)}</strong> ({percentage}% • {completedQuantity}/{targetQuantity} {stageUnit}) to Day-by-Day Monitoring and continue updating other milestones.
              </span>
              <button
                id="btn-save-active-milestone"
                type="button"
                onClick={() => submitMilestoneUpdate(false)}
                disabled={!currentProject}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {isOnline
                    ? `Save ${getStageShortLabel(stage)}`
                    : `Queue ${getStageShortLabel(stage)}`}
                </span>
              </button>
            </div>
          </div>

          {/* Section 4: Day-by-Day Monitoring & Accumulative Ledger (Recorded Logs Only) */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Day-by-Day Accumulative Monitoring
                </h3>
                <span className="text-[10px] font-semibold text-slate-500">
                  (Published logs)
                </span>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setMonitoringScope('stage')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    monitoringScope === 'stage'
                      ? 'bg-white text-blue-700 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {getStageShortLabel(stage)}
                </button>
                <button
                  type="button"
                  onClick={() => setMonitoringScope('all')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    monitoringScope === 'all'
                      ? 'bg-white text-blue-700 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All {getProjectMilestoneStages(currentProject).length} Stages
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-44 overflow-y-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2.5 font-semibold">Date</th>
                    {monitoringScope === 'all' && (
                      <th className="py-2 px-2.5 font-semibold">Work Stage</th>
                    )}
                    <th className="py-2 px-2.5 font-semibold text-right">Daily Added</th>
                    <th className="py-2 px-2.5 font-semibold text-right">Accumulative Qty</th>
                    <th className="py-2 px-2.5 font-semibold text-right">Accumulative %</th>
                    <th className="py-2 px-2.5 font-semibold">Technician</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dayByDayEntries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={monitoringScope === 'all' ? 6 : 5}
                        className="py-4 px-3 text-center text-slate-400 italic"
                      >
                        No recorded daily logs for {monitoringScope === 'stage' ? stage : 'this site'} yet. Click Save &amp; Publish Update to record a log.
                      </td>
                    </tr>
                  ) : (
                    dayByDayEntries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50 text-slate-700">
                        <td className="py-1.5 px-2.5 whitespace-nowrap font-medium text-slate-900">
                          {entry.date}
                        </td>
                        {monitoringScope === 'all' && (
                          <td className="py-1.5 px-2.5 font-medium">
                            {getStageShortLabel(entry.stage)}
                          </td>
                        )}
                        <td className="py-1.5 px-2.5 text-right text-emerald-700 font-semibold">
                          +{entry.dailyAdded} {entry.unit}
                          {entry.dailyPercentGain > 0 && (
                            <span className="text-[10px] text-slate-400 ml-1">(+{entry.dailyPercentGain}%)</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-slate-800">
                          {entry.accumulativeQuantity} / {entry.targetQuantity} {entry.unit}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-bold text-slate-900">
                          {entry.accumulativePercentage}%
                        </td>
                        <td className="py-1.5 px-2.5 truncate max-w-[120px] text-slate-500">
                          {entry.technician}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 5: Technician & Contractor & Weather */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="input-technician-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Technician / Inspector
              </label>
              <input
                id="input-technician-name"
                type="text"
                value={technician}
                onChange={(e) => setTechnician(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
              />
            </div>

            <div>
              <label htmlFor="input-contractor-company" className="block text-xs font-semibold text-slate-700 mb-1">
                Contractor Company
              </label>
              <input
                id="input-contractor-company"
                type="text"
                value={contractorCompany}
                onChange={(e) => setContractorCompany(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
              />
            </div>

            <div>
              <label htmlFor="select-weather-condition" className="block text-xs font-semibold text-slate-700 mb-1">
                Site Weather
              </label>
              <select
                id="select-weather-condition"
                value={weather}
                onChange={(e) => setWeather(e.target.value as any)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
              >
                <option value="Sunny">Sunny / Clear</option>
                <option value="Cloudy">Cloudy</option>
                <option value="Rainy">Rainy (Mud/Wet)</option>
                <option value="Stormy">Stormy</option>
                <option value="High Wind">High Wind</option>
              </select>
            </div>
          </div>

          {/* Work Notes */}
          <div>
            <label htmlFor="textarea-update-notes" className="block text-xs font-semibold text-slate-700 mb-1">
              Field Work Progress & Inspection Notes
            </label>
            <textarea
              id="textarea-update-notes"
              rows={2}
              placeholder="e.g., Completed fusion splicing on cores 1-24. Tensioned messenger wire across 6 spans. No soil cave-ins observed..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Photo Upload & Site Oversight Documentation */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-slate-600" />
                <span>Site Photo Oversight & Audit Upload</span>
              </label>
              <span className="text-[11px] text-slate-500">
                {uploadedPhotos.length} photo{uploadedPhotos.length !== 1 ? 's' : ''} added
              </span>
            </div>

            <input
              type="text"
              placeholder="Optional photo caption / location note (e.g. Pit #12 or Splice Dome 4)"
              value={photoCaption}
              onChange={(e) => setPhotoCaption(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-800"
            />

            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors">
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span>Upload from Device</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {uploadedPhotos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                {uploadedPhotos.map((photo) => (
                  <div key={photo.id} className="relative group rounded-lg overflow-hidden border border-slate-300 bg-white">
                    <img 
                      src={photo.url} 
                      alt={photo.caption} 
                      className="w-full h-24 object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div className="p-1.5 bg-white text-[10px] text-slate-600 truncate">
                      {photo.caption}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.id)}
                      className="absolute top-1 right-1 p-1 rounded-full bg-rose-600 text-white opacity-90 hover:opacity-100"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          </>
          )}

          {/* Section 7: Handover Documents — Completion Report Upload (i. ABD, ii. SLD, iii. OTDR, iv. Power Meter, v. GIS Data, vi. + Other) */}
          {modalSectionView !== 'work-photos' && (
            <div
              id="modal-handover-documents-section"
              className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/25 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-200 pb-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <FolderCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs sm:text-sm font-black text-slate-900">
                        Handover Documents — Completion Report Upload
                      </h3>
                      {currentHandoverSummary && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            currentHandoverSummary.isAllStandardComplete
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                          }`}
                        >
                          {currentHandoverSummary.uploadedStandardCount}/{currentHandoverSummary.totalStandardCount} Standard Docs
                          {currentHandoverSummary.customOtherCount > 0
                            ? ` + ${currentHandoverSummary.customOtherCount} Other`
                            : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Upload completion reports for <strong>{currentProject ? `${currentProject.code} — ${currentProject.name}` : 'selected project'}</strong>: ABD, SLD, OTDR Result, Power Meter Result, GIS Data, or custom + Other reports.
                    </p>
                  </div>
                </div>

                <button
                  id="btn-add-other-handover-doc"
                  type="button"
                  disabled={!currentProject}
                  onClick={() => setShowOtherForm(!showOtherForm)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 shrink-0 self-start sm:self-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Other</span>
                </button>
              </div>

              {handoverFeedback && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{handoverFeedback}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setHandoverFeedback(null)}
                    className="text-emerald-600 hover:text-emerald-900"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Inline "+ Other" Report Form */}
              {showOtherForm && currentProject && (
                <div className="p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                      <PlusCircle className="w-4 h-4 text-indigo-600" />
                      <span>vi. Add Other Completion Report ({currentProject.code})</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowOtherForm(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Report / Document Name *
                      </label>
                      <input
                        id="input-other-handover-title"
                        type="text"
                        value={otherReportTitle}
                        onChange={(e) => setOtherReportTitle(e.target.value)}
                        placeholder="e.g. UAT Checklist, SAT Report, Wayleave..."
                        className="w-full bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Notes / Reference No. (Optional)
                      </label>
                      <input
                        id="input-other-handover-notes"
                        type="text"
                        value={otherReportNotes}
                        onChange={(e) => setOtherReportNotes(e.target.value)}
                        placeholder="e.g. Rev 2 signed by site lead"
                        className="w-full bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Attach Report File (Optional)
                      </label>
                      <input
                        id="input-other-handover-file"
                        type="file"
                        onChange={(e) => setOtherReportFile(e.target.files?.[0] || null)}
                        className="w-full bg-white border border-indigo-200 rounded-lg px-2 py-1 text-xs text-slate-700 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[11px] file:font-bold file:bg-indigo-100 file:text-indigo-800 hover:file:bg-indigo-200"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowOtherForm(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      id="btn-save-other-handover-report"
                      type="button"
                      disabled={!otherReportTitle.trim()}
                      onClick={() => void handleAddOtherHandoverReport()}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Add Completion Report</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 5 Standard Completion Report Categories + vi. Other Slot */}
              {!currentProject ? (
                <div className="p-6 text-center bg-white rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  Select a matching project above to upload handover completion reports.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {STANDARD_HANDOVER_CATEGORIES.map((meta) => {
                    const docsForCategory = (currentProject.handoverDocuments || []).filter(
                      (d) => !d.isCustom && d.category === meta.category
                    );
                    const hasFiles = docsForCategory.length > 0;
                    const inputId = `modal-upload-handover-${currentProject.id}-${meta.shortLabel
                      .toLowerCase()
                      .replace(/\s+/g, '-')}`;

                    return (
                      <div
                        key={meta.category}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 bg-white ${
                          hasFiles ? 'border-emerald-300 ring-1 ring-emerald-100' : 'border-slate-200'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black font-mono">
                                  {meta.roman}
                                </span>
                                <h4 className="text-xs font-bold text-slate-900">
                                  {meta.category}
                                </h4>
                              </div>
                              <p className="text-[10.5px] text-slate-500 mt-1 leading-snug">
                                {meta.hint}
                              </p>
                            </div>
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 border ${
                                hasFiles
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {hasFiles ? `Uploaded (${docsForCategory.length})` : 'Pending'}
                            </span>
                          </div>

                          {docsForCategory.length > 0 && (
                            <div className="space-y-1 pt-1">
                              {docsForCategory.map((doc) => {
                                const canPreview =
                                  !!doc.fileDataUrl &&
                                  (doc.fileType?.startsWith('image/') ||
                                    doc.fileType === 'application/pdf' ||
                                    doc.fileName?.toLowerCase().endsWith('.pdf'));

                                return (
                                  <div
                                    key={doc.id}
                                    className="p-1.5 rounded-lg bg-emerald-50/50 border border-emerald-200 flex items-center justify-between gap-1.5 text-[10.5px]"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="font-bold text-slate-800 truncate flex items-center gap-1">
                                        <FileText className="w-3 h-3 text-emerald-600 shrink-0" />
                                        <span className="truncate">{doc.fileName || doc.title}</span>
                                      </div>
                                      <div className="text-[9.5px] text-slate-400 flex items-center gap-1.5">
                                        {doc.fileSizeBytes ? <span>{formatFileSize(doc.fileSizeBytes)}</span> : null}
                                        <span>{doc.uploadedAt.split('T')[0]}</span>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      {canPreview && (
                                        <button
                                          type="button"
                                          onClick={() => setPreviewDoc(doc)}
                                          className="p-1 rounded bg-white text-blue-700 hover:bg-blue-50 border border-blue-200"
                                          title="Preview Document"
                                        >
                                          <Eye className="w-3 h-3" />
                                        </button>
                                      )}
                                      {doc.fileDataUrl && (
                                        <a
                                          href={doc.fileDataUrl}
                                          download={doc.fileName || `${meta.shortLabel}-report`}
                                          className="p-1 rounded bg-white text-emerald-700 hover:bg-emerald-50 border border-emerald-200"
                                          title="Download File"
                                        >
                                          <Download className="w-3 h-3" />
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveHandoverDoc(doc.id)}
                                        className="p-1 rounded bg-white text-rose-600 hover:bg-rose-50 border border-rose-200"
                                        title="Remove Document"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <label
                          htmlFor={inputId}
                          className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5 border ${
                            hasFiles
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600 shadow-2xs'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{hasFiles ? '+ Upload Another' : `Upload ${meta.shortLabel}`}</span>
                          <input
                            id={inputId}
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              void handleUploadStandardFiles(meta.category, e.target.files);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    );
                  })}

                  {/* vi. + Other Custom Reports Slot */}
                  <div className="rounded-xl border border-indigo-200 bg-white p-3 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-1.5">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-700 text-white text-[10px] font-black font-mono">
                              vi.
                            </span>
                            <h4 className="text-xs font-bold text-indigo-950">
                              Other Completion Reports
                            </h4>
                          </div>
                          <p className="text-[10.5px] text-slate-500 mt-1 leading-snug">
                            Add extra completion reports (UAT, SAT, BOQ, Permits, etc.).
                          </p>
                        </div>
                        <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 shrink-0">
                          {currentHandoverSummary?.customOtherCount || 0} Added
                        </span>
                      </div>

                      {currentHandoverSummary && currentHandoverSummary.otherDocuments.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {currentHandoverSummary.otherDocuments.map((doc) => {
                            const canPreview =
                              !!doc.fileDataUrl &&
                              (doc.fileType?.startsWith('image/') ||
                                doc.fileType === 'application/pdf' ||
                                doc.fileName?.toLowerCase().endsWith('.pdf'));

                            return (
                              <div
                                key={doc.id}
                                className="p-1.5 rounded-lg bg-indigo-50/40 border border-indigo-200 flex items-start justify-between gap-1.5 text-[10.5px]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold text-indigo-950 truncate">
                                    {doc.customCategoryName || doc.title}
                                  </div>
                                  {doc.fileName ? (
                                    <div className="text-[9.5px] text-slate-600 truncate flex items-center gap-1">
                                      <FileText className="w-3 h-3 text-indigo-600 shrink-0" />
                                      <span className="truncate">{doc.fileName}</span>
                                    </div>
                                  ) : (
                                    <span className="text-[9.5px] text-amber-600 italic block">
                                      No file attached yet
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <label
                                    className="p-1 rounded bg-white text-indigo-700 hover:bg-indigo-50 border border-indigo-200 cursor-pointer"
                                    title={doc.fileName ? 'Replace File' : 'Upload File'}
                                  >
                                    <Upload className="w-3 h-3" />
                                    <input
                                      type="file"
                                      className="hidden"
                                      onChange={(e) => {
                                        void handleAttachFileToCustomReport(doc.id, e.target.files);
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                  {canPreview && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewDoc(doc)}
                                      className="p-1 rounded bg-white text-blue-700 hover:bg-blue-50 border border-blue-200"
                                      title="Preview Document"
                                    >
                                      <Eye className="w-3 h-3" />
                                    </button>
                                  )}
                                  {doc.fileDataUrl && (
                                    <a
                                      href={doc.fileDataUrl}
                                      download={doc.fileName || `${doc.title}-report`}
                                      className="p-1 rounded bg-white text-emerald-700 hover:bg-emerald-50 border border-emerald-200"
                                      title="Download File"
                                    >
                                      <Download className="w-3 h-3" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveHandoverDoc(doc.id)}
                                    className="p-1 rounded bg-white text-rose-600 hover:bg-rose-50 border border-rose-200"
                                    title="Remove Report"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowOtherForm(true)}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Other Report</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              {handoverFeedback || Object.keys(savedStagesInSession).length > 0 ? 'Done / Close' : 'Cancel'}
            </button>

            {modalSectionView !== 'handover' && (
              <button
                id="btn-submit-daily-update"
                type="submit"
                disabled={!currentProject}
                className="px-5 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center gap-1.5 shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>{isOnline ? 'Save & Publish Update' : 'Save to Offline Queue'}</span>
              </button>
            )}
          </div>

        </form>
        )}

      </div>

      {/* In-App Handover Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-60 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                  {previewDoc.customCategoryName || previewDoc.category}
                </span>
                <h4 className="text-sm font-bold truncate">{previewDoc.fileName || previewDoc.title}</h4>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewDoc.fileDataUrl && (
                  <a
                    href={previewDoc.fileDataUrl}
                    download={previewDoc.fileName || 'handover-document'}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto p-4 flex items-center justify-center min-h-[360px]">
              {previewDoc.fileDataUrl && previewDoc.fileType?.startsWith('image/') ? (
                <img
                  src={previewDoc.fileDataUrl}
                  alt={previewDoc.fileName || previewDoc.title}
                  className="max-h-[70vh] w-auto object-contain rounded-lg shadow-sm"
                />
              ) : previewDoc.fileDataUrl &&
                (previewDoc.fileType === 'application/pdf' ||
                  previewDoc.fileName?.toLowerCase().endsWith('.pdf')) ? (
                <iframe
                  title={previewDoc.fileName || previewDoc.title}
                  src={previewDoc.fileDataUrl}
                  className="w-full h-[70vh] rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                <div className="text-center p-8 text-xs text-slate-500">
                  Preview is available for Images and PDFs. Use the Download button above to open this file.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
