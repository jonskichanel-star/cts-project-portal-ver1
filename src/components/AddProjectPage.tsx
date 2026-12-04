import React, { useState, useEffect, useRef } from 'react';
import { 
  TelecomProject, 
  DashboardDivision,
  MilestoneStage, 
  StandardMilestoneStage,
  MilestoneProgress, 
  ProjectType, 
  ProjectStatusChoice,
  SitePhoto,
  DailyUpdateLog,
  VoPoItem,
  FinanceUploadedPo,
  KmlRouteSegment,
  KmlPlacemark
} from '../types';
import { 
  SABAH_DISTRICTS_BY_DIVISION, 
  ALL_SABAH_DISTRICTS, 
  SabahDivision,
  PROJECT_TYPES_LIST, 
  getProjectTypeMeta,
  addCustomProjectType,
  derivePrefixFromTypeName,
  generateProjectCode
} from '../data/projectTypes';
import { CONTRACTOR_CHOICES, getContractorBadgeClass, addCustomContractor } from '../data/contractors';
import { PROJECT_STATUS_OPTIONS, PROJECT_STATUS_METAS } from '../data/projectStatus';
import { SABAH_DISTRICT_COORDINATES } from '../data/sabahDistricts';
import { SabahMap } from './SabahMap';
import { formatDistanceSpan, GeoPoint } from '../utils/geo';
import { parseKmlFile, generateSampleSabahKml } from '../utils/kmlParser';
import { computeProjectPoSummary, PO_PROGRESS_OPTIONS } from '../utils/poUtils';
import { MILESTONE_STAGES } from '../utils/alertEngine';
import { 
  ArrowLeft, 
  Check, 
  RotateCcw, 
  Plus, 
  Save, 
  Calendar, 
  MapPin, 
  User, 
  Building, 
  FileText, 
  Receipt, 
  DollarSign, 
  Layers, 
  Clock, 
  Camera, 
  Upload, 
  X, 
  Activity, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  Zap,
  HelpCircle,
  Route as RouteIcon,
  Edit2,
  Trash2,
  FileCode2,
  Download
} from 'lucide-react';

interface CustomMilestoneDraft {
  id: string;
  stage: string;
  targetQuantity: number;
  unit: string;
  targetDeadline: string;
  notes: string;
}

const CUSTOM_STAGE_SUGGESTIONS: Array<{ label: string; unit: string; qty: number }> = [
  { label: 'Manhole Construction', unit: 'manholes', qty: 6 },
  { label: 'Trenching & Ducting', unit: 'meters', qty: 500 },
  { label: 'Cabinet / FDC Installation', unit: 'units', qty: 2 },
  { label: 'Road Reinstatement', unit: 'meters', qty: 300 },
  { label: 'Wayleave / Permit Approval', unit: 'permits', qty: 1 }
];

interface AddProjectPageProps {
  onBackToDashboard: () => void;
  onSubmitProject: (project: TelecomProject, openDetailImmediately?: boolean) => void;
  editingProject?: TelecomProject | null;
  onUpdateProject?: (updatedProject: TelecomProject, openDetailImmediately?: boolean) => void;
  existingProjectsCount: number;
  projectTypes?: string[];
  contractors?: string[];
  financePos?: FinanceUploadedPo[];
  defaultDivision?: DashboardDivision;
  canChooseDivision?: boolean;
  onAddProjectType?: (input: { name: string; prefix?: string; description?: string }) => { meta: { type: string } };
  onAddContractor?: (name: string) => { contractorName: string };
}

export const AddProjectPage: React.FC<AddProjectPageProps> = ({
  onBackToDashboard,
  onSubmitProject,
  editingProject = null,
  onUpdateProject,
  existingProjectsCount,
  projectTypes = PROJECT_TYPES_LIST as unknown as string[],
  contractors = CONTRACTOR_CHOICES as unknown as string[],
  financePos = [],
  defaultDivision = 'cts-project',
  canChooseDivision = false,
  onAddProjectType,
  onAddContractor
}) => {
  const isEditMode = Boolean(editingProject);
  const todayStr = new Date().toISOString().split('T')[0];

  const getFutureDateStr = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  };

  // Form State
  const [dashboardDivision, setDashboardDivision] = useState<DashboardDivision>(
    editingProject?.dashboardDivision || defaultDivision
  );
  const [projectType, setProjectType] = useState<ProjectType>('KKOM Protection');
  const [region, setRegion] = useState<string>('Kota Kinabalu');
  const [code, setCode] = useState<string>(() => generateProjectCode('KKOM Protection', 'Kota Kinabalu'));
  const [name, setName] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [clientOperator, setClientOperator] = useState<string>('');
  const [projectStatus, setProjectStatus] = useState<ProjectStatusChoice>('1_Wayleave Application');
  const [leadTechnician, setLeadTechnician] = useState<string>('');
  const [contractor, setContractor] = useState<string>(CONTRACTOR_CHOICES[0]);
  const [poNumber, setPoNumber] = useState<string>('');
  const [poValue, setPoValue] = useState<string>('');
  const [poDate, setPoDate] = useState<string>('');
  const [sofDate, setSofDate] = useState<string>('');
  const [poProgress, setPoProgress] = useState<string>('');
  const [linkedFinancePoId, setLinkedFinancePoId] = useState<string>('');
  const [poVendor, setPoVendor] = useState<string>('');
  const [poRemarks, setPoRemarks] = useState<string>('');
  const [isManualPoEntry, setIsManualPoEntry] = useState<boolean>(false);
  const [voPos, setVoPos] = useState<VoPoItem[]>([]);
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [actualCompletionDate, setActualCompletionDate] = useState<string>('-');
  const [ctsRfsDate, setCtsRfsDate] = useState<string>('');

  // Location Details (KML File Route Sync)
  const [kmlFileName, setKmlFileName] = useState<string>('');
  const [kmlUploadedAt, setKmlUploadedAt] = useState<string>('');
  const [kmlRoutes, setKmlRoutes] = useState<KmlRouteSegment[]>([]);
  const [kmlRoutePoints, setKmlRoutePoints] = useState<GeoPoint[]>([]);
  const [kmlPlacemarks, setKmlPlacemarks] = useState<KmlPlacemark[]>([]);
  const [kmlTotalDistanceKm, setKmlTotalDistanceKm] = useState<number | null>(null);
  const [kmlError, setKmlError] = useState<string>('');
  const [isDraggingKml, setIsDraggingKml] = useState<boolean>(false);
  const kmlFileInputRef = useRef<HTMLInputElement | null>(null);
  const [savedRouteStart, setSavedRouteStart] = useState<GeoPoint | null>(
    SABAH_DISTRICT_COORDINATES['Kota Kinabalu'] || { lat: 5.9804, lng: 116.0735 }
  );
  const [savedRouteEnd, setSavedRouteEnd] = useState<GeoPoint | null>(null);
  const [routeFocusTrigger, setRouteFocusTrigger] = useState<number>(0);

  // Milestone Targets & Deadlines
  const [enabledCoreStages, setEnabledCoreStages] = useState<Record<StandardMilestoneStage, boolean>>({
    'Digging Hole': true,
    'Pole Erected': true,
    'Pole Accessories Installation': true,
    'Cable Laying': true,
    'Splicing & Testing Commissioning': true
  });
  const [holeTarget, setHoleTarget] = useState<number>(36);
  const [holeDeadline, setHoleDeadline] = useState<string>(getFutureDateStr(10));
  const [poleTarget, setPoleTarget] = useState<number>(36);
  const [poleDeadline, setPoleDeadline] = useState<string>(getFutureDateStr(20));
  const [poleAccessoriesTarget, setPoleAccessoriesTarget] = useState<number>(36);
  const [poleAccessoriesDeadline, setPoleAccessoriesDeadline] = useState<string>(getFutureDateStr(26));
  const [cableTarget, setCableTarget] = useState<number>(2600);
  const [cableDeadline, setCableDeadline] = useState<string>(getFutureDateStr(32));
  const [splicingTarget, setSplicingTarget] = useState<number>(18);
  const [splicingDeadline, setSplicingDeadline] = useState<string>(getFutureDateStr(42));
  const [customMilestones, setCustomMilestones] = useState<CustomMilestoneDraft[]>([]);

  const activeCoreStages = MILESTONE_STAGES.filter((stg) => enabledCoreStages[stg]);
  const removedCoreStages = MILESTONE_STAGES.filter((stg) => !enabledCoreStages[stg]);
  const totalActiveStagesCount = activeCoreStages.length + customMilestones.length;

  const handleRemoveCoreStage = (stage: StandardMilestoneStage) => {
    setEnabledCoreStages((prev) => ({ ...prev, [stage]: false }));
  };

  const handleRestoreCoreStage = (stage: StandardMilestoneStage) => {
    setEnabledCoreStages((prev) => ({ ...prev, [stage]: true }));
    setValidationErrors((prev) => {
      if (!prev.customMilestones) return prev;
      const next = { ...prev };
      delete next.customMilestones;
      return next;
    });
  };

  // Initial Photo & Notes
  const [initialPhotos, setInitialPhotos] = useState<SitePhoto[]>([]);
  const [initialNote, setInitialNote] = useState<string>('');

  // Validation & UI State
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<'all' | 'general' | 'status' | 'location' | 'milestones'>('all');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Quick-add Project Type & Contractor inline form state
  const [showAddTypeForm, setShowAddTypeForm] = useState<boolean>(false);
  const [newTypeName, setNewTypeName] = useState<string>('');
  const [newTypePrefix, setNewTypePrefix] = useState<string>('');
  const [newTypeDesc, setNewTypeDesc] = useState<string>('');
  const [showAddContractorForm, setShowAddContractorForm] = useState<boolean>(false);
  const [newContractorName, setNewContractorName] = useState<string>('');

  const handleCreateProjectType = () => {
    const trimmed = newTypeName.trim();
    if (!trimmed) return;
    const res = onAddProjectType
      ? onAddProjectType({ name: trimmed, prefix: newTypePrefix.trim() || undefined, description: newTypeDesc.trim() || undefined })
      : addCustomProjectType({ name: trimmed, prefix: newTypePrefix.trim() || undefined, description: newTypeDesc.trim() || undefined });
    handleProjectTypeChange(res.meta.type);
    setNewTypeName('');
    setNewTypePrefix('');
    setNewTypeDesc('');
    setShowAddTypeForm(false);
  };

  const handleCreateContractor = () => {
    const trimmed = newContractorName.trim();
    if (!trimmed) return;
    const res = onAddContractor ? onAddContractor(trimmed) : addCustomContractor(trimmed);
    setContractor(res.contractorName);
    setNewContractorName('');
    setShowAddContractorForm(false);
  };

  const handleAddVoPo = () => {
    const nextIdx = voPos.length + 1;
    const basePrefix = poNumber.trim() ? `VO-${poNumber.trim()}` : `VO-PO-${new Date().getFullYear()}`;
    setVoPos((prev) => [
      ...prev,
      {
        id: `vo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        voPoNumber: `${basePrefix}-${nextIdx}`,
        voPoValue: '',
        description: '',
        issuedDate: todayStr,
        voProgress: ''
      }
    ]);
  };

  const handleUpdateVoPo = (id: string, field: keyof VoPoItem, value: string) => {
    setVoPos((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const handleRemoveVoPo = (id: string) => {
    setVoPos((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddCustomMilestone = () => {
    setCustomMilestones((prev) => [
      ...prev,
      {
        id: `custom-stage-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        stage: '',
        targetQuantity: 10,
        unit: 'units',
        targetDeadline: splicingDeadline || getFutureDateStr(45),
        notes: ''
      }
    ]);
    setValidationErrors((prev) => {
      if (!prev.customMilestones) return prev;
      const next = { ...prev };
      delete next.customMilestones;
      return next;
    });
  };

  const handleUpdateCustomMilestone = (
    id: string,
    field: keyof Omit<CustomMilestoneDraft, 'id'>,
    value: string | number
  ) => {
    setCustomMilestones((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
    setValidationErrors((prev) => {
      if (!prev.customMilestones) return prev;
      const next = { ...prev };
      delete next.customMilestones;
      return next;
    });
  };

  const handleRemoveCustomMilestone = (id: string) => {
    setCustomMilestones((prev) => prev.filter((item) => item.id !== id));
  };

  const poSummary = computeProjectPoSummary({
    poValue,
    voPos,
    poStatus: editingProject?.poStatus
  });

  const populateFromProject = (proj: TelecomProject) => {
    setProjectType(proj.projectType || 'KKOM Protection');
    setRegion(proj.region || 'Kota Kinabalu');
    setCode(proj.code || '');
    setName(proj.name || '');
    setDescription(proj.description || '');
    setClientOperator(proj.clientOperator || '');
    setProjectStatus(proj.projectStatus || '1_Wayleave Application');
    setLeadTechnician(proj.leadTechnician || '');
    setContractor(proj.contractor || CONTRACTOR_CHOICES[0]);
    setPoNumber(proj.poNumber || '');
    setPoValue(proj.poValue || proj.budget || '');
    setPoDate(proj.poDate || proj.startDate || todayStr);
    setSofDate(proj.sofDate || '');
    setPoProgress(proj.poProgress || '');
    setLinkedFinancePoId(proj.linkedFinancePoId || '');
    setPoVendor(proj.poVendor || '');
    setPoRemarks(proj.poRemarks || '');
    setIsManualPoEntry(false);
    setVoPos(proj.voPos ? proj.voPos.map((v) => ({ ...v })) : []);
    setStartDate(proj.startDate || todayStr);
    setActualCompletionDate(proj.actualCompletionDate || proj.targetEndDate || '-');
    setCtsRfsDate(proj.ctsRfsDate || '');

    const existingKmlRoutes: KmlRouteSegment[] =
      proj.kmlRoutes && proj.kmlRoutes.length > 0
        ? proj.kmlRoutes
        : proj.kmlRoutePoints && proj.kmlRoutePoints.length >= 2
        ? [{ name: proj.kmlFileName || proj.code, points: proj.kmlRoutePoints }]
        : [];
    const existingKmlPlacemarks = proj.kmlPlacemarks || [];
    setKmlFileName(proj.kmlFileName || '');
    setKmlUploadedAt(proj.kmlUploadedAt || '');
    setKmlRoutes(existingKmlRoutes);
    setKmlRoutePoints(proj.kmlRoutePoints || existingKmlRoutes.flatMap((r) => r.points));
    setKmlPlacemarks(existingKmlPlacemarks);
    setKmlTotalDistanceKm(
      typeof proj.kmlTotalDistanceKm === 'number' ? proj.kmlTotalDistanceKm : null
    );
    setKmlError('');

    const districtCoord = SABAH_DISTRICT_COORDINATES[proj.region] || { lat: 5.9804, lng: 116.0735 };
    const startPt = proj.startCoordinates || proj.coordinates || districtCoord;
    const endPt = proj.endCoordinates || null;
    setSavedRouteStart(startPt);
    setSavedRouteEnd(existingKmlRoutes.length > 0 || proj.endCoordinates ? endPt : null);
    if (existingKmlRoutes.length > 0 || existingKmlPlacemarks.length > 0) {
      setRouteFocusTrigger((v) => v + 1);
    }

    const milestoneKeys = Object.keys(proj.milestones || {});
    const hasDefinedMilestones = milestoneKeys.length > 0;
    setEnabledCoreStages({
      'Digging Hole': hasDefinedMilestones ? Boolean(proj.milestones?.['Digging Hole']) : true,
      'Pole Erected': hasDefinedMilestones ? Boolean(proj.milestones?.['Pole Erected']) : true,
      'Pole Accessories Installation': hasDefinedMilestones
        ? Boolean(proj.milestones?.['Pole Accessories Installation'])
        : true,
      'Cable Laying': hasDefinedMilestones ? Boolean(proj.milestones?.['Cable Laying']) : true,
      'Splicing & Testing Commissioning': hasDefinedMilestones
        ? Boolean(proj.milestones?.['Splicing & Testing Commissioning'])
        : true
    });

    const mHole = proj.milestones?.['Digging Hole'];
    const mPole = proj.milestones?.['Pole Erected'];
    const mPoleAcc = proj.milestones?.['Pole Accessories Installation'];
    const mCable = proj.milestones?.['Cable Laying'];
    const mSplicing = proj.milestones?.['Splicing & Testing Commissioning'];

    setHoleTarget(mHole?.targetQuantity ?? 36);
    setHoleDeadline(mHole?.targetDeadline || getFutureDateStr(10));
    setPoleTarget(mPole?.targetQuantity ?? 36);
    setPoleDeadline(mPole?.targetDeadline || getFutureDateStr(20));
    setPoleAccessoriesTarget(mPoleAcc?.targetQuantity ?? mPole?.targetQuantity ?? 36);
    setPoleAccessoriesDeadline(mPoleAcc?.targetDeadline || mPole?.targetDeadline || getFutureDateStr(26));
    setCableTarget(mCable?.targetQuantity ?? 2600);
    setCableDeadline(mCable?.targetDeadline || getFutureDateStr(32));
    setSplicingTarget(mSplicing?.targetQuantity ?? 18);
    setSplicingDeadline(mSplicing?.targetDeadline || getFutureDateStr(42));

    const extraEntries = Object.entries(proj.milestones || {}).filter(
      ([stageKey]) => !(MILESTONE_STAGES as string[]).includes(stageKey)
    );
    setCustomMilestones(
      extraEntries.map(([stageKey, m], idx) => ({
        id: `custom-edit-${idx}-${Date.now()}`,
        stage: m.stage || stageKey,
        targetQuantity: m.targetQuantity ?? 10,
        unit: m.unit || 'units',
        targetDeadline: m.targetDeadline || getFutureDateStr(45),
        notes: m.notes || ''
      }))
    );

    setInitialPhotos(proj.photos || []);
    setInitialNote('');
    setValidationErrors({});
    setIsSubmitting(false);
  };

  useEffect(() => {
    if (editingProject) {
      populateFromProject(editingProject);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingProject]);

  // Handler to auto-generate code
  const handleRegenerateCode = () => {
    setCode(generateProjectCode(projectType, region));
  };

  // Handle Project Type change
  const handleProjectTypeChange = (newType: ProjectType) => {
    setProjectType(newType);
    if (!isEditMode) {
      setCode(generateProjectCode(newType, region));
    }
  };

  // Handle District change
  const handleDistrictChange = (newDistrict: string) => {
    setRegion(newDistrict);
    if (isEditMode) {
      return;
    }
    setCode(generateProjectCode(projectType, newDistrict));

    // Update reference district center on map when no KML route is uploaded yet
    if (kmlRoutes.length === 0 && kmlPlacemarks.length === 0 && SABAH_DISTRICT_COORDINATES[newDistrict]) {
      const dc = SABAH_DISTRICT_COORDINATES[newDistrict];
      setSavedRouteStart({ lat: Number(dc.lat.toFixed(4)), lng: Number(dc.lng.toFixed(4)) });
      setSavedRouteEnd(null);
      setRouteFocusTrigger((v) => v + 1);
    }
  };

  // Clear / Reset Form (or Revert Changes when editing)
  const handleResetForm = () => {
    if (editingProject) {
      populateFromProject(editingProject);
      return;
    }
    setCode(generateProjectCode('KKOM Protection', 'Kota Kinabalu'));
    setName('');
    setDescription('');
    setClientOperator('');
    setProjectStatus('1_Wayleave Application');
    setLeadTechnician('');
    setContractor(CONTRACTOR_CHOICES[0]);
    setPoNumber('');
    setPoValue('');
    setPoDate('');
    setSofDate('');
    setPoProgress('');
    setLinkedFinancePoId('');
    setPoVendor('');
    setPoRemarks('');
    setIsManualPoEntry(false);
    setVoPos([]);
    setStartDate(todayStr);
    setActualCompletionDate('-');
    setCtsRfsDate('');
    setKmlFileName('');
    setKmlUploadedAt('');
    setKmlRoutes([]);
    setKmlRoutePoints([]);
    setKmlPlacemarks([]);
    setKmlTotalDistanceKm(null);
    setKmlError('');
    setSavedRouteStart(SABAH_DISTRICT_COORDINATES['Kota Kinabalu'] || { lat: 5.9804, lng: 116.0735 });
    setSavedRouteEnd(null);
    setInitialPhotos([]);
    setInitialNote('');
    setEnabledCoreStages({
      'Digging Hole': true,
      'Pole Erected': true,
      'Pole Accessories Installation': true,
      'Cable Laying': true,
      'Splicing & Testing Commissioning': true
    });
    setCustomMilestones([]);
    setValidationErrors({});
  };

  // Auto-Distribute Milestones based on start and completion/RFS dates
  const handleAutoDistributeSchedule = () => {
    const start = new Date(startDate).getTime();
    const dayMs = 86400000;
    const hasActualComp =
      actualCompletionDate &&
      actualCompletionDate !== '-' &&
      !isNaN(new Date(actualCompletionDate).getTime());
    const hasCtsRfs =
      ctsRfsDate &&
      ctsRfsDate !== '-' &&
      !isNaN(new Date(ctsRfsDate).getTime());

    const end = hasActualComp
      ? new Date(actualCompletionDate).getTime()
      : hasCtsRfs
      ? new Date(ctsRfsDate).getTime() - 10 * dayMs
      : start + 45 * dayMs;
    const totalMs = Math.max(end - start, 10 * dayMs);

    const d1 = new Date(start + totalMs * 0.20).toISOString().split('T')[0];
    const d2 = new Date(start + totalMs * 0.40).toISOString().split('T')[0];
    const d3 = new Date(start + totalMs * 0.60).toISOString().split('T')[0];
    const d4 = new Date(start + totalMs * 0.80).toISOString().split('T')[0];
    const d5 = new Date(start + totalMs * 0.95).toISOString().split('T')[0];
    const rfs = hasCtsRfs
      ? ctsRfsDate
      : new Date(end + 10 * dayMs).toISOString().split('T')[0];

    setHoleDeadline(d1);
    setPoleDeadline(d2);
    setPoleAccessoriesDeadline(d3);
    setCableDeadline(d4);
    setSplicingDeadline(d5);
    setCustomMilestones((prev) =>
      prev.map((item, idx) => {
        const fraction = Math.min(0.98, 0.85 + ((idx + 1) / (prev.length + 1)) * 0.13);
        const distributed = new Date(start + totalMs * fraction).toISOString().split('T')[0];
        return { ...item, targetDeadline: distributed };
      })
    );
    setCtsRfsDate(rfs);
  };

  // KML File Upload & Parse Handler (syncs directly with Sabah Route Map Preview)
  const processKmlFile = async (file: File) => {
    setKmlError('');
    try {
      const parsed = await parseKmlFile(file);
      setKmlFileName(parsed.fileName);
      setKmlUploadedAt(new Date().toISOString());
      setKmlRoutes(parsed.routes);
      setKmlRoutePoints(parsed.flattenedPoints);
      setKmlPlacemarks(parsed.placemarks);
      setKmlTotalDistanceKm(parsed.totalDistanceKm);
      setSavedRouteStart(parsed.startPoint);
      setSavedRouteEnd(parsed.endPoint);
      setRouteFocusTrigger((v) => v + 1);
      setValidationErrors((prev) => {
        if (!prev.kmlFile) return prev;
        const next = { ...prev };
        delete next.kmlFile;
        return next;
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to parse KML file. Please upload a valid .kml file.';
      setKmlError(message);
    }
  };

  const handleKmlInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processKmlFile(file);
    e.target.value = '';
  };

  const handleKmlDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingKml(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processKmlFile(file);
  };

  const handleClearKml = () => {
    setKmlFileName('');
    setKmlUploadedAt('');
    setKmlRoutes([]);
    setKmlRoutePoints([]);
    setKmlPlacemarks([]);
    setKmlTotalDistanceKm(null);
    setKmlError('');
    const dc = SABAH_DISTRICT_COORDINATES[region] || { lat: 5.9804, lng: 116.0735 };
    setSavedRouteStart(dc);
    setSavedRouteEnd(null);
    if (kmlFileInputRef.current) {
      kmlFileInputRef.current.value = '';
    }
  };

  const handleDownloadSampleKml = () => {
    const dc = SABAH_DISTRICT_COORDINATES[region] || { lat: 5.9804, lng: 116.0735 };
    const kmlXml = generateSampleSabahKml(region, dc, code.trim() || 'SABAH-FIBER');
    const blob = new Blob([kmlXml], { type: 'application/vnd.google-earth.kml+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(code.trim() || region).replace(/[^a-zA-Z0-9_-]+/g, '_')}_sample_route.kml`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Photo Upload Simulation
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const defaultPhotoStage =
      activeCoreStages[0] || customMilestones[0]?.stage.trim() || 'Digging Hole';

    Array.from(files).forEach((file: File, index: number) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const photo: SitePhoto = {
          id: `photo-${Date.now()}-${index}`,
          url: (event.target?.result as string) || '',
          caption: `${file.name.replace(/\.[^/.]+$/, '')} (Initial Site Audit)`,
          uploadedAt: new Date().toISOString(),
          stage: defaultPhotoStage,
          uploadedBy: leadTechnician || 'Field Engineer'
        };
        setInitialPhotos((prev) => [photo, ...prev]);
      };
      reader.readAsDataURL(file);
    });
  };

  // Validate form
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!code.trim()) errors.code = 'Project Code is required';
    if (!name.trim()) errors.name = 'Project Name is required';
    if (!leadTechnician.trim()) errors.leadTechnician = 'Project Engineer (Contractor) is required';

    if (activeCoreStages.length === 0 && customMilestones.length === 0) {
      errors.customMilestones =
        'Please keep at least one Milestone Stage (Stage 1–5) or click Add Milestone Stage.';
    } else if (customMilestones.length > 0) {
      const seenNames = new Set((activeCoreStages as string[]).map((s) => s.toLowerCase()));
      for (const cm of customMilestones) {
        const trimmedName = cm.stage.trim();
        if (!trimmedName) {
          errors.customMilestones = 'Please enter a Stage Name for every additional Milestone Stage (or remove empty rows).';
          break;
        }
        const normalized = trimmedName.toLowerCase();
        if (seenNames.has(normalized)) {
          errors.customMilestones = `Duplicate milestone stage name "${trimmedName}". Please use a unique task name.`;
          break;
        }
        seenNames.add(normalized);
      }
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Construct and Submit
  const handleFormSubmit = (openDetailImmediately: boolean) => {
    if (!validateForm()) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);

    const districtFallback = SABAH_DISTRICT_COORDINATES[region] || { lat: 5.9804, lng: 116.0735 };
    const startPt = savedRouteStart || districtFallback;
    const endPt = savedRouteEnd || startPt;
    const hasUploadedKml = kmlRoutes.length > 0 || kmlPlacemarks.length > 0;

    if (isEditMode && editingProject) {
      const buildEditedMilestone = (
        stage: MilestoneStage,
        targetQty: number,
        deadline: string,
        defaultUnit: string,
        defaultNotes: string
      ): MilestoneProgress => {
        const existing = editingProject.milestones?.[stage];
        const safeTarget = Math.max(1, targetQty || 1);
        const completedQty = existing?.completedQuantity ?? 0;
        const recalculatedPct =
          completedQty > 0
            ? Math.min(100, Math.round((completedQty / safeTarget) * 100))
            : existing?.percentage ?? 0;

        return {
          stage,
          targetQuantity: safeTarget,
          completedQuantity: completedQty,
          unit: existing?.unit || defaultUnit,
          percentage: recalculatedPct,
          targetDeadline: deadline,
          actualCompletionDate: recalculatedPct >= 100 ? (existing?.actualCompletionDate || todayStr) : undefined,
          status: recalculatedPct >= 100 ? 'completed' : existing?.status || 'not_started',
          notes: existing?.notes || defaultNotes
        };
      };

      const updatedMilestones: Record<string, MilestoneProgress> = {};
      if (enabledCoreStages['Digging Hole']) {
        updatedMilestones['Digging Hole'] = buildEditedMilestone(
          'Digging Hole',
          holeTarget,
          holeDeadline,
          'holes',
          'Ground excavation and foundation clearing for poles and vaults.'
        );
      }
      if (enabledCoreStages['Pole Erected']) {
        updatedMilestones['Pole Erected'] = buildEditedMilestone(
          'Pole Erected',
          poleTarget,
          poleDeadline,
          'poles',
          'Treated wood / spun concrete pole raising, backfill and alignment.'
        );
      }
      if (enabledCoreStages['Pole Accessories Installation']) {
        updatedMilestones['Pole Accessories Installation'] = buildEditedMilestone(
          'Pole Accessories Installation',
          poleAccessoriesTarget,
          poleAccessoriesDeadline,
          'sets',
          'Installation of pole brackets, clamps, cross-arms, guy wires, and splice hardware.'
        );
      }
      if (enabledCoreStages['Cable Laying']) {
        updatedMilestones['Cable Laying'] = buildEditedMilestone(
          'Cable Laying',
          cableTarget,
          cableDeadline,
          'meters',
          'Aerial strand tensioning and sub-duct armored cable pulling.'
        );
      }
      if (enabledCoreStages['Splicing & Testing Commissioning']) {
        updatedMilestones['Splicing & Testing Commissioning'] = buildEditedMilestone(
          'Splicing & Testing Commissioning',
          splicingTarget,
          splicingDeadline,
          'joints',
          'Fiber core alignment fusion splicing, OTDR trace & calibration.'
        );
      }

      customMilestones.forEach((cm) => {
        const stageName = cm.stage.trim();
        if (!stageName) return;
        updatedMilestones[stageName] = buildEditedMilestone(
          stageName,
          cm.targetQuantity,
          cm.targetDeadline || splicingDeadline || getFutureDateStr(45),
          cm.unit.trim() || 'units',
          cm.notes.trim() || `Additional task milestone: ${stageName}`
        );
      });

      const firstEditedStage = Object.keys(updatedMilestones)[0] || 'Digging Hole';
      const existingUpdates = editingProject.recentUpdates || [];
      const updatedLogs: DailyUpdateLog[] = initialNote.trim()
        ? [
            {
              id: `log-edit-${Date.now()}`,
              projectId: editingProject.id,
              date: todayStr,
              technician: leadTechnician.trim(),
              contractorCompany: contractor.trim(),
              stageUpdated: firstEditedStage,
              progressIncrement: 0,
              currentStagePercentage: updatedMilestones[firstEditedStage]?.percentage ?? 0,
              notes: `[Project Details Edited] ${initialNote.trim()}`,
              weatherCondition: 'Sunny',
              photos: [],
              timestamp: new Date().toISOString(),
              isSynced: true,
              projectStatus
            },
            ...existingUpdates
          ]
        : existingUpdates;

      const updatedProj: TelecomProject = {
        ...editingProject,
        dashboardDivision,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || `Telecom infrastructure enhancement project in ${region}, Sabah.`,
        projectType,
        region,
        leadTechnician: leadTechnician.trim(),
        contractor: contractor.trim(),
        clientOperator: clientOperator.trim(),
        startDate,
        actualCompletionDate: actualCompletionDate.trim() || '-',
        targetEndDate: actualCompletionDate.trim() || '-',
        ctsRfsDate: ctsRfsDate.trim(),
        poNumber: poNumber.trim() || undefined,
        poValue: poValue.trim() || undefined,
        poDate: poDate.trim() || (poNumber.trim() ? startDate : undefined),
        sofDate: sofDate.trim() || undefined,
        poStatus: editingProject.poStatus || 'Open PO',
        poProgress: poProgress || undefined,
        linkedFinancePoId: linkedFinancePoId || undefined,
        poVendor: poVendor || undefined,
        poRemarks: poRemarks.trim() || undefined,
        voPos: poSummary.voPos.map((v) => ({
          ...v,
          voPoNumber: v.voPoNumber.trim(),
          voPoValue: v.voPoValue.trim(),
          description: v.description?.trim() || undefined,
          voProgress: v.voProgress || undefined
        })),
        totalPoValue: poSummary.formattedTotal,
        budget: poSummary.formattedTotal,
        projectStatus,
        coordinates: { lat: startPt.lat, lng: startPt.lng },
        startCoordinates: { lat: startPt.lat, lng: startPt.lng },
        endCoordinates: { lat: endPt.lat, lng: endPt.lng },
        kmlFileName: hasUploadedKml ? kmlFileName : undefined,
        kmlUploadedAt: hasUploadedKml ? kmlUploadedAt || new Date().toISOString() : undefined,
        kmlRoutePoints: hasUploadedKml && kmlRoutePoints.length > 0 ? kmlRoutePoints : undefined,
        kmlRoutes: hasUploadedKml && kmlRoutes.length > 0 ? kmlRoutes : undefined,
        kmlPlacemarks: hasUploadedKml && kmlPlacemarks.length > 0 ? kmlPlacemarks : undefined,
        kmlTotalDistanceKm: hasUploadedKml && kmlTotalDistanceKm !== null ? kmlTotalDistanceKm : undefined,
        siteAddress: editingProject.siteAddress || `${region}, Sabah`,
        lastSyncAt: new Date().toISOString(),
        milestones: updatedMilestones,
        photos: initialPhotos,
        recentUpdates: updatedLogs
      };

      setIsSubmitting(false);
      if (onUpdateProject) {
        onUpdateProject(updatedProj, openDetailImmediately);
      } else {
        onSubmitProject(updatedProj, openDetailImmediately);
      }
      return;
    }

    const initialMilestones: Record<string, MilestoneProgress> = {};
    if (enabledCoreStages['Digging Hole']) {
      initialMilestones['Digging Hole'] = {
        stage: 'Digging Hole',
        targetQuantity: holeTarget,
        completedQuantity: 0,
        unit: 'holes',
        percentage: 0,
        targetDeadline: holeDeadline,
        status: 'not_started',
        notes: 'Ground excavation and foundation clearing for poles and vaults.'
      };
    }
    if (enabledCoreStages['Pole Erected']) {
      initialMilestones['Pole Erected'] = {
        stage: 'Pole Erected',
        targetQuantity: poleTarget,
        completedQuantity: 0,
        unit: 'poles',
        percentage: 0,
        targetDeadline: poleDeadline,
        status: 'not_started',
        notes: 'Treated wood / spun concrete pole raising, backfill and alignment.'
      };
    }
    if (enabledCoreStages['Pole Accessories Installation']) {
      initialMilestones['Pole Accessories Installation'] = {
        stage: 'Pole Accessories Installation',
        targetQuantity: poleAccessoriesTarget,
        completedQuantity: 0,
        unit: 'sets',
        percentage: 0,
        targetDeadline: poleAccessoriesDeadline,
        status: 'not_started',
        notes: 'Installation of pole brackets, clamps, cross-arms, guy wires, and splice hardware.'
      };
    }
    if (enabledCoreStages['Cable Laying']) {
      initialMilestones['Cable Laying'] = {
        stage: 'Cable Laying',
        targetQuantity: cableTarget,
        completedQuantity: 0,
        unit: 'meters',
        percentage: 0,
        targetDeadline: cableDeadline,
        status: 'not_started',
        notes: 'Aerial strand tensioning and sub-duct armored cable pulling.'
      };
    }
    if (enabledCoreStages['Splicing & Testing Commissioning']) {
      initialMilestones['Splicing & Testing Commissioning'] = {
        stage: 'Splicing & Testing Commissioning',
        targetQuantity: splicingTarget,
        completedQuantity: 0,
        unit: 'joints',
        percentage: 0,
        targetDeadline: splicingDeadline,
        status: 'not_started',
        notes: 'Fiber core alignment fusion splicing, OTDR trace & calibration.'
      };
    }

    customMilestones.forEach((cm) => {
      const stageName = cm.stage.trim();
      if (!stageName) return;
      initialMilestones[stageName] = {
        stage: stageName,
        targetQuantity: Math.max(1, cm.targetQuantity || 1),
        completedQuantity: 0,
        unit: cm.unit.trim() || 'units',
        percentage: 0,
        targetDeadline: cm.targetDeadline || splicingDeadline || getFutureDateStr(45),
        status: 'not_started',
        notes: cm.notes.trim() || `Additional task milestone: ${stageName}`
      };
    });

    const firstInitialStage = Object.keys(initialMilestones)[0] || 'Digging Hole';
    const projectId = `proj-${Date.now()}`;
    const initialUpdateLogs: DailyUpdateLog[] = [];
    if (initialNote.trim()) {
      initialUpdateLogs.push({
        id: `log-init-${Date.now()}`,
        projectId,
        date: startDate,
        technician: leadTechnician.trim(),
        contractorCompany: contractor,
        stageUpdated: firstInitialStage,
        progressIncrement: 0,
        currentStagePercentage: 0,
        notes: initialNote.trim(),
        weatherCondition: 'Sunny',
        photos: initialPhotos,
        timestamp: new Date().toISOString(),
        isSynced: true,
        projectStatus
      });
    }

    const newProj: TelecomProject = {
      id: projectId,
      dashboardDivision,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim() || `Telecom infrastructure enhancement project in ${region}, Sabah.`,
      projectType,
      region,
      leadTechnician: leadTechnician.trim(),
      contractor: contractor.trim(),
      clientOperator: clientOperator.trim(),
      startDate,
      actualCompletionDate: actualCompletionDate.trim() || '-',
      targetEndDate: actualCompletionDate.trim() || '-',
      ctsRfsDate: ctsRfsDate.trim(),
      poNumber: poNumber.trim() || undefined,
      poValue: poValue.trim() || undefined,
      poDate: poDate.trim() || (poNumber.trim() ? startDate : undefined),
      sofDate: sofDate.trim() || undefined,
      poStatus: 'Open PO',
      poProgress: poProgress || undefined,
      linkedFinancePoId: linkedFinancePoId || undefined,
      poVendor: poVendor || undefined,
      poRemarks: poRemarks.trim() || undefined,
      voPos: poSummary.voPos.map((v) => ({
        ...v,
        voPoNumber: v.voPoNumber.trim(),
        voPoValue: v.voPoValue.trim(),
        description: v.description?.trim() || undefined,
        voProgress: v.voProgress || undefined
      })),
      totalPoValue: poSummary.formattedTotal,
      budget: poSummary.formattedTotal,
      overallProgress: 0,
      status: 'On Track',
      projectStatus,
      coordinates: { lat: startPt.lat, lng: startPt.lng },
      startCoordinates: { lat: startPt.lat, lng: startPt.lng },
      endCoordinates: { lat: endPt.lat, lng: endPt.lng },
      kmlFileName: hasUploadedKml ? kmlFileName : undefined,
      kmlUploadedAt: hasUploadedKml ? kmlUploadedAt || new Date().toISOString() : undefined,
      kmlRoutePoints: hasUploadedKml && kmlRoutePoints.length > 0 ? kmlRoutePoints : undefined,
      kmlRoutes: hasUploadedKml && kmlRoutes.length > 0 ? kmlRoutes : undefined,
      kmlPlacemarks: hasUploadedKml && kmlPlacemarks.length > 0 ? kmlPlacemarks : undefined,
      kmlTotalDistanceKm: hasUploadedKml && kmlTotalDistanceKm !== null ? kmlTotalDistanceKm : undefined,
      siteAddress: `${region}, Sabah`,
      lastSyncAt: new Date().toISOString(),
      milestones: initialMilestones,
      photos: initialPhotos,
      recentUpdates: initialUpdateLogs
    };

    setIsSubmitting(false);
    onSubmitProject(newProj, openDetailImmediately);
  };

  const hasKmlSynced = kmlRoutes.length > 0 || kmlPlacemarks.length > 0;
  const kmlVertexCount = kmlRoutes.reduce((sum, seg) => sum + seg.points.length, 0);

  // Calculate readiness score
  const readinessChecks = [
    { label: 'Project Code & Type', done: Boolean(code.trim() && projectType) },
    { label: 'Project Name', done: Boolean(name.trim()) },
    { label: 'Project Status & Lifecycle', done: Boolean(projectStatus) },
    { label: 'Project Engineer (Contractor)', done: Boolean(leadTechnician.trim() && contractor) },
    { label: 'PO Number & Value', done: Boolean(poNumber.trim() && poValue.trim()) },
    { label: 'KML Route File Synced', done: Boolean(region && hasKmlSynced) },
    { label: 'Milestone Targets Configured', done: holeTarget > 0 && poleTarget > 0 && cableTarget > 0 }
  ];
  const completedChecksCount = readinessChecks.filter(c => c.done).length;
  const readinessPercent = Math.round((completedChecksCount / readinessChecks.length) * 100);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-16">
      
      {/* Top Sticky Header */}
      <div className="bg-white border-b border-slate-200 sticky top-16 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          
          {/* Back & Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              id="btn-back-to-dashboard-top"
              onClick={onBackToDashboard}
              className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              title="Return to projects dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Dashboard</span>
            </button>
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  {isEditMode
                    ? `Edit Project — ${editingProject?.code}`
                    : 'Add Project & Input Detail'}
                </h1>
                {canChooseDivision ? (
                  <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
                    <button
                      id="btn-division-cts-project"
                      type="button"
                      onClick={() => setDashboardDivision('cts-project')}
                      className={`px-2 py-0.5 rounded-md transition-colors ${
                        dashboardDivision === 'cts-project'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      CTS Project
                    </button>
                    <button
                      id="btn-division-cts-network"
                      type="button"
                      onClick={() => setDashboardDivision('cts-network')}
                      className={`px-2 py-0.5 rounded-md transition-colors ${
                        dashboardDivision === 'cts-network'
                          ? 'bg-cyan-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      CTS Project (Rollout)
                    </button>
                  </div>
                ) : (
                  <span className={`hidden md:inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${
                    dashboardDivision === 'cts-network'
                      ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                      : isEditMode
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    {dashboardDivision === 'cts-network' ? 'CTS Project Dashboard (Rollout)' : 'CTS Project Dashboard'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate hidden sm:block">
                {isEditMode
                  ? 'Correct any keyed-in project details, contractor, GPS coordinates, or milestone targets while keeping existing progress'
                  : 'Complete engineering specifications, milestone targets, PO financials & GPS coordinates'}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-reset-add-project-form"
              onClick={handleResetForm}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEditMode ? 'Revert Changes' : 'Reset Form'}</span>
            </button>

            <button
              id="btn-save-and-add-another"
              onClick={() => handleFormSubmit(false)}
              disabled={isSubmitting}
              className="px-3 py-1.5 text-xs font-semibold bg-white text-blue-700 border border-blue-300 hover:bg-blue-50 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
            >
              {isEditMode ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isEditMode ? 'Save & Dashboard' : 'Save & Add Another'}</span>
              <span className="sm:hidden">{isEditMode ? 'Save' : '+ Another'}</span>
            </button>

            <button
              id="btn-save-project-primary"
              onClick={() => handleFormSubmit(true)}
              disabled={isSubmitting}
              className="px-4 py-1.5 text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isEditMode ? 'Save Changes' : 'Save & View Project'}</span>
            </button>
          </div>

        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        
        {/* Edit Banner OR Quick Presets Banner */}
        {isEditMode && editingProject && (
          <div className="bg-gradient-to-r from-amber-900 via-slate-900 to-blue-950 rounded-2xl p-4 sm:p-5 text-white shadow-md mb-6 border border-amber-700/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Editing Existing Project: {editingProject.code}
                  </span>
                </div>
                <p className="text-xs text-slate-200 max-w-2xl">
                  Update any mistaken fields below (Project Code, Type, District, Contractor, PO Details, Start/End GPS, or Milestone Targets & Deadlines). Existing milestone completed quantities ({editingProject.overallProgress}% overall progress) and daily logs are safely preserved.
                </p>
              </div>
              <div className="text-right shrink-0 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 font-mono font-semibold text-amber-200 inline-block">
                  Progress Preserved: {editingProject.overallProgress}%
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Global Error Banner */}
        {Object.keys(validationErrors).length > 0 && (
          <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 text-rose-800 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-sm text-rose-900">Please complete required fields before saving:</p>
              <ul className="list-disc list-inside space-y-0.5 text-rose-700">
                {Object.values(validationErrors).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Main 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left / Main Form Column (8 of 12 cols on desktop) */}
          <div className="lg:col-span-8 space-y-6">

            {/* SECTION 1: Identity & Classification */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                    1
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Project Identity & Classification</h2>
                    <p className="text-xs text-slate-500">Project category, unique tracking code, and designation</p>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-400">Section 1 of 5</span>
              </div>

              {/* Project Type Visual Pills */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Select Project Type *
                  </label>
                  <button
                    id="btn-add-project-type"
                    type="button"
                    onClick={() => setShowAddTypeForm(!showAddTypeForm)}
                    className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 text-[11px] font-bold transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Project Type</span>
                  </button>
                </div>

                {showAddTypeForm && (
                  <div className="mb-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-900">New Custom Project Type</span>
                      <button
                        type="button"
                        onClick={() => setShowAddTypeForm(false)}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        id="input-new-project-type-name"
                        type="text"
                        value={newTypeName}
                        onChange={(e) => setNewTypeName(e.target.value)}
                        placeholder="Type name (e.g. Solar Hybrid)"
                        className="bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                      />
                      <input
                        id="input-new-project-type-prefix"
                        type="text"
                        maxLength={6}
                        value={newTypePrefix}
                        onChange={(e) => setNewTypePrefix(e.target.value.toUpperCase())}
                        placeholder={`Prefix (e.g. ${newTypeName ? derivePrefixFromTypeName(newTypeName) : 'SOLR'})`}
                        className="bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                      />
                      <input
                        id="input-new-project-type-desc"
                        type="text"
                        value={newTypeDesc}
                        onChange={(e) => setNewTypeDesc(e.target.value)}
                        placeholder="Short description (optional)"
                        className="bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddTypeForm(false)}
                        className="px-3 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        id="btn-save-new-project-type"
                        type="button"
                        onClick={handleCreateProjectType}
                        disabled={!newTypeName.trim()}
                        className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save & Select Type</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {projectTypes.map((type) => {
                    const meta = getProjectTypeMeta(type);
                    const isSelected = projectType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        id={`btn-select-type-${type}`}
                        onClick={() => handleProjectTypeChange(type)}
                        className={`p-2.5 rounded-xl border text-left transition-all relative ${
                          isSelected
                            ? `${meta.badgeClass} ring-2 shadow-xs`
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs">{type}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-black/5 font-semibold">
                            {meta.prefix}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 line-clamp-1">
                          {meta.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row: Project Code & District */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="input-project-code" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between">
                    <span>Project Code *</span>
                    <button
                      type="button"
                      onClick={handleRegenerateCode}
                      className="text-[11px] text-blue-600 hover:underline flex items-center gap-1 font-normal"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Regenerate</span>
                    </button>
                  </label>
                  <input
                    id="input-project-code"
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. KKOM-KK-104"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden ${
                      validationErrors.code ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Standard Sabah prefix: <span className="font-mono text-slate-600">{getProjectTypeMeta(projectType).prefix}</span> + District + Serial
                  </p>
                </div>

                <div>
                  <label htmlFor="select-project-district" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      <span>Sabah District *</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-normal">27 Districts</span>
                  </label>
                  <select
                    id="select-project-district"
                    value={region}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  >
                    {Object.entries(SABAH_DISTRICTS_BY_DIVISION).map(([division, districts]) => (
                      <optgroup key={division} label={`${division} Division`}>
                        {districts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-400 mt-1">
                    State of Sabah, East Malaysia
                  </p>
                </div>
              </div>

              {/* Project Name */}
              <div>
                <label htmlFor="input-project-name" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between gap-2">
                  <span>Project Name &amp; Title *</span>
                  {linkedFinancePoId && name.trim() ? (
                    <span className="text-[10px] font-bold text-emerald-700 normal-case">
                      Auto-filled from PO Site Name
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400 font-normal">Formal scope title</span>
                  )}
                </label>
                <input
                  id="input-project-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Likas 5G Macro Tower & Fiber Backhaul Link"
                  className={`w-full border rounded-lg px-3 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden ${
                    validationErrors.name
                      ? 'border-rose-400 bg-rose-50/50'
                      : linkedFinancePoId && name.trim()
                      ? 'bg-emerald-50/50 border-emerald-300 font-semibold'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                />
              </div>

              {/* Description & Client Operator */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="input-client-operator" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Client / Network Operator
                  </label>
                  <input
                    id="input-client-operator"
                    type="text"
                    value={clientOperator}
                    onChange={(e) => setClientOperator(e.target.value)}
                    placeholder="e.g. TM Fiber, CelcomDigi, Maxis"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                  {/* Quick suggestion tags */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    {['TM Fiber', 'CelcomDigi', 'Maxis', 'U Mobile', 'Sabah Net'].map((op) => (
                      <button
                        key={op}
                        type="button"
                        onClick={() => setClientOperator(op)}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors"
                      >
                        {op}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="textarea-project-description" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Project Scope & Description
                  </label>
                  <textarea
                    id="textarea-project-description"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of cable routing, tower interfaces, and civil excavation parameters..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
              </div>

            </div>

            {/* SECTION 2: Project Status (8 Choices) & Commercial Governance */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                    2
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Lifecycle Status & Commercial Contract</h2>
                    <p className="text-xs text-slate-500">8 Project Status lifecycle stages, contractor assignment & PO details</p>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-400">Section 2 of 5</span>
              </div>

              {/* 8 Project Status Choices */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-blue-700">
                    <Activity className="w-4 h-4" />
                    <span>Select Project Status (8 Lifecycle Stages) *</span>
                  </span>
                  <span className="text-[11px] text-slate-500 font-normal">
                    Current: <strong>{projectStatus}</strong>
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {PROJECT_STATUS_OPTIONS.map((statusOpt) => {
                    const meta = PROJECT_STATUS_METAS[statusOpt];
                    const isSelected = projectStatus === statusOpt;
                    return (
                      <button
                        key={statusOpt}
                        type="button"
                        id={`btn-status-choice-${meta.code}`}
                        onClick={() => setProjectStatus(statusOpt)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                          isSelected
                            ? `${meta.badgeClass} ring-2 ring-blue-500 shadow-xs`
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                            <span>{statusOpt}</span>
                          </span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-slate-500 line-clamp-2">
                          {meta.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Contractor & Lead Technician */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="select-contractor" className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                      <Building className="w-3.5 h-3.5 text-slate-400" />
                      <span>Contractor Organization *</span>
                    </label>
                    <button
                      id="btn-add-contractor"
                      type="button"
                      onClick={() => setShowAddContractorForm(!showAddContractorForm)}
                      className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-[11px] font-bold transition-colors flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Contractor</span>
                    </button>
                  </div>
                  <select
                    id="select-contractor"
                    value={contractor}
                    onChange={(e) => setContractor(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  >
                    {contractors.map((choice) => (
                      <option key={choice} value={choice}>
                        {choice}
                      </option>
                    ))}
                  </select>

                  {showAddContractorForm && (
                    <div className="mt-2 p-2.5 rounded-xl bg-indigo-50/80 border border-indigo-200 flex items-center gap-2">
                      <input
                        id="input-new-contractor-name"
                        type="text"
                        value={newContractorName}
                        onChange={(e) => setNewContractorName(e.target.value)}
                        placeholder="New contractor organization..."
                        className="flex-1 bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                      />
                      <button
                        id="btn-save-new-contractor"
                        type="button"
                        onClick={handleCreateContractor}
                        disabled={!newContractorName.trim()}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1 shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddContractorForm(false)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="input-lead-technician" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>Project Engineer (Contractor) *</span>
                    </span>
                  </label>
                  <input
                    id="input-lead-technician"
                    type="text"
                    required
                    value={leadTechnician}
                    onChange={(e) => setLeadTechnician(e.target.value)}
                    placeholder="e.g. Ahmad Firdaus, Dave Vance"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden ${
                      validationErrors.leadTechnician ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200'
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-1 mt-1.5">
                    {['Ahmad Firdaus', 'Dave Vance', 'Marcus Rodriguez', 'Sarah Jenkins'].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setLeadTechnician(t)}
                        className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 hover:bg-slate-200"
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Purchase Order (PO) Number Dropdown (from Finance Upload) + Auto-filled Date PO, PO Value & RFS Date */}
              {(() => {
                const availableFinancePos = financePos.filter(
                  (fp) => !fp.linkedProjectId || (editingProject && fp.linkedProjectId === editingProject.id)
                );
                const selectedFinancePo = linkedFinancePoId
                  ? availableFinancePos.find((fp) => fp.id === linkedFinancePoId)
                  : undefined;

                const hasExistingCustomPo =
                  Boolean(isEditMode && editingProject?.poNumber) &&
                  !selectedFinancePo &&
                  poNumber === editingProject?.poNumber;

                const dropdownValue = isManualPoEntry
                  ? '__MANUAL__'
                  : selectedFinancePo
                  ? selectedFinancePo.id
                  : hasExistingCustomPo
                  ? '__CURRENT__'
                  : '';

                const handlePoDropdownChange = (val: string) => {
                  if (!val) {
                    setIsManualPoEntry(false);
                    setLinkedFinancePoId('');
                    setPoVendor('');
                    setPoNumber('');
                    setPoRemarks('');
                    return;
                  }
                  if (val === '__MANUAL__') {
                    setIsManualPoEntry(true);
                    setLinkedFinancePoId('');
                    setPoVendor('');
                    return;
                  }
                  if (val === '__CURRENT__' && editingProject) {
                    setIsManualPoEntry(false);
                    setLinkedFinancePoId('');
                    setPoNumber(editingProject.poNumber || '');
                    setPoValue(editingProject.poValue || editingProject.budget || '');
                    setPoDate(editingProject.poDate || editingProject.startDate || todayStr);
                    setPoVendor(editingProject.poVendor || '');
                    setPoRemarks(editingProject.poRemarks || '');
                    return;
                  }
                  const chosen = availableFinancePos.find((fp) => fp.id === val);
                  if (!chosen) return;
                  setIsManualPoEntry(false);
                  setLinkedFinancePoId(chosen.id);
                  setPoNumber(chosen.poNumber);
                  setPoDate(chosen.poDate);
                  setPoValue(chosen.poTotalValue);
                  setPoRemarks(chosen.linkName || chosen.remarks || '');
                  setPoVendor(chosen.vendor);
                  if (chosen.siteName && chosen.siteName.trim()) {
                    setName(chosen.siteName.trim());
                    setValidationErrors((prev) => {
                      if (!prev.name) return prev;
                      const next = { ...prev };
                      delete next.name;
                      return next;
                    });
                  }
                  const cleanVendor = chosen.vendor.trim().toLowerCase();
                  const matchedContractor =
                    contractors.find((c) => c.trim().toLowerCase() === cleanVendor) ||
                    contractors.find((c) => {
                      const nc = c.trim().toLowerCase();
                      return nc.length >= 3 && (cleanVendor.includes(nc) || nc.includes(cleanVendor));
                    });
                  if (matchedContractor) {
                    setContractor(matchedContractor);
                  }
                };

                return (
                  <div className="space-y-4">
                    {/* Purchase Order (PO) Number Dropdown sourced from Finance Uploads */}
                    <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="select-po-number-finance"
                          className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5"
                        >
                          <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Purchase Order (PO) Number (Optional)</span>
                        </label>
                        <span className="text-[11px] font-semibold text-emerald-800">
                          {selectedFinancePo
                            ? `Auto-filled from Finance Upload (${selectedFinancePo.vendor})`
                            : availableFinancePos.length > 0
                            ? `${availableFinancePos.length} Finance PO${availableFinancePos.length !== 1 ? 's' : ''} ready — auto-fills Project Name & Title, Date PO, PO Value & Link Name (fill RFS Date manually)`
                            : 'Upload New PO in Finance Card 1 to populate dropdown'}
                        </span>
                      </div>

                      <select
                        id="select-po-number-finance"
                        value={dropdownValue}
                        onChange={(e) => handlePoDropdownChange(e.target.value)}
                        className={`w-full bg-white border rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden ${
                          validationErrors.poNumber ? 'border-rose-400 bg-rose-50/50' : 'border-emerald-300'
                        }`}
                      >
                        <option value="">
                          {availableFinancePos.length > 0
                            ? '-- Select PO Number & Site Name --'
                            : '-- No Finance PO Uploaded Yet (Upload in Finance Card 1) --'}
                        </option>
                        {availableFinancePos.map((fp) => (
                          <option key={fp.id} value={fp.id}>
                            {fp.siteName ? `${fp.poNumber} — ${fp.siteName}` : fp.poNumber}
                          </option>
                        ))}
                        {hasExistingCustomPo && editingProject?.poNumber && (
                          <option value="__CURRENT__">
                            {editingProject.poNumber} (Current Project PO)
                          </option>
                        )}
                        <option value="__MANUAL__">+ Enter PO Number Manually...</option>
                      </select>

                      {selectedFinancePo && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-900 pt-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 font-bold">
                            <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                            <span>Linked: {selectedFinancePo.poNumber}</span>
                          </span>
                          {selectedFinancePo.siteName && (
                            <span>Site: <strong>{selectedFinancePo.siteName}</strong></span>
                          )}
                          {selectedFinancePo.siteName && <span aria-hidden="true">·</span>}
                          <span>Date PO: <strong className="font-mono">{selectedFinancePo.poDate}</strong></span>
                          <span aria-hidden="true">·</span>
                          <span>PO Value: <strong className="font-mono">{selectedFinancePo.poTotalValue}</strong></span>
                          <span aria-hidden="true">·</span>
                          <span>Vendor: <strong>{selectedFinancePo.vendor}</strong></span>
                          {selectedFinancePo.linkName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Link Name: <strong>{selectedFinancePo.linkName}</strong></span>
                            </>
                          )}
                          {selectedFinancePo.poDocumentName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-blue-800 font-semibold">
                                PDF: {selectedFinancePo.poDocumentName}
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      {isManualPoEntry && (
                        <div className="pt-1">
                          <input
                            id="input-po-number"
                            type="text"
                            value={poNumber}
                            onChange={(e) => {
                              setPoNumber(e.target.value);
                              if (linkedFinancePoId) setLinkedFinancePoId('');
                            }}
                            placeholder="Enter PO Number manually (optional, e.g. PO-2026-8812)"
                            className={`w-full bg-white border rounded-lg px-3 py-2 text-sm font-mono text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden ${
                              validationErrors.poNumber ? 'border-rose-400 bg-rose-50/50' : 'border-slate-300'
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    {/* Commercial Fields: Date PO, PO Value (Auto-filled), RFS Date (Manual) & SOF Date */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label htmlFor="input-po-date" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between gap-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>Date PO</span>
                          </span>
                          {selectedFinancePo && (
                            <span className="text-[10px] font-bold text-emerald-700 normal-case">Auto-filled</span>
                          )}
                        </label>
                        <input
                          id="input-po-date"
                          type="date"
                          value={poDate}
                          onChange={(e) => setPoDate(e.target.value)}
                          className={`w-full border rounded-lg px-3 py-2 text-sm font-mono text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden ${
                            selectedFinancePo
                              ? 'bg-emerald-50/50 border-emerald-300 font-semibold'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                        <p className="text-[10px] text-slate-400 mt-1">
                          PO issuance date from Finance upload
                        </p>
                      </div>

                      <div>
                        <label htmlFor="input-po-value" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between gap-1">
                          <span className="flex items-center gap-1">
                            <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                            <span>PO Value (Optional)</span>
                          </span>
                          {selectedFinancePo && (
                            <span className="text-[10px] font-bold text-emerald-700 normal-case">Auto-filled</span>
                          )}
                        </label>
                        <input
                          id="input-po-value"
                          type="text"
                          value={poValue}
                          onChange={(e) => setPoValue(e.target.value)}
                          placeholder="Optional (e.g. RM 195,000)"
                          className={`w-full border rounded-lg px-3 py-2 text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden ${
                            validationErrors.poValue
                              ? 'border-rose-400 bg-rose-50/50'
                              : selectedFinancePo
                              ? 'bg-emerald-50/50 border-emerald-300 text-emerald-900 font-mono font-bold'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>

                      <div>
                        <label htmlFor="input-commercial-rfs-date" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between gap-1">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-blue-500" />
                            <span>RFS Date</span>
                          </span>
                          <span className="text-[10px] font-medium text-slate-400 normal-case">Manual</span>
                        </label>
                        <input
                          id="input-commercial-rfs-date"
                          type="date"
                          value={ctsRfsDate}
                          onChange={(e) => setCtsRfsDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                        />
                        <p className="text-[10px] text-slate-400 mt-1">
                          Fill RFS Date manually (synced with CTS RFS Date)
                        </p>
                      </div>

                      <div>
                        <label htmlFor="input-sof-date" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-blue-500" />
                          <span>SOF Date</span>
                        </label>
                        <input
                          id="input-sof-date"
                          type="date"
                          value={sofDate}
                          onChange={(e) => setSofDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                        />
                        <p className="text-[10px] text-slate-400 mt-1">
                          Service Order Form (SOF) date
                        </p>
                      </div>
                    </div>

                    {/* Link Name */}
                    <div>
                      <label htmlFor="input-po-remarks" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-slate-400" />
                          <span>Link Name</span>
                        </span>
                        {selectedFinancePo && poRemarks.trim() && (
                          <span className="text-[10px] font-bold text-emerald-700 normal-case">Auto-filled</span>
                        )}
                      </label>
                      <input
                        id="input-po-remarks"
                        type="text"
                        value={poRemarks}
                        onChange={(e) => setPoRemarks(e.target.value)}
                        maxLength={1000}
                        placeholder="Auto-filled Link Name from PO (e.g. Site A - Site B)..."
                        className={`w-full border rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden ${
                          selectedFinancePo && poRemarks.trim()
                            ? 'bg-emerald-50/50 border-emerald-300 font-medium'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* PO Progress (Contractor Organization Claim & Submission Tracking) */}
              <div>
                <label htmlFor="select-po-progress" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5 text-amber-600" />
                  <span>PO Progress (Contractor Claim / Submission Status)</span>
                </label>
                <select
                  id="select-po-progress"
                  value={poProgress}
                  onChange={(e) => setPoProgress(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  <option value="">-- Select PO Progress --</option>
                  {PO_PROGRESS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {/* +VO PO (Variation Order / Additional PO Tracking) & Total PO Issuance */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Additional Purchase Orders (+VO PO)
                      </span>
                      {voPos.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                          {voPos.length} VO PO{voPos.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Track Variation Order / additional POs. Automatically summed into Total PO Issuance.
                    </p>
                  </div>
                  <button
                    id="btn-add-vo-po"
                    type="button"
                    onClick={handleAddVoPo}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+VO PO</span>
                  </button>
                </div>

                {voPos.length > 0 && (
                  <div className="space-y-2.5">
                    {voPos.map((vo, idx) => (
                      <div
                        key={vo.id}
                        className="bg-white border border-indigo-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                      >
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            VO PO #{idx + 1} Number
                          </label>
                          <input
                            type="text"
                            value={vo.voPoNumber}
                            onChange={(e) => handleUpdateVoPo(vo.id, 'voPoNumber', e.target.value)}
                            placeholder={`VO-PO-2026-00${idx + 1}`}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            VO PO Value (RM)
                          </label>
                          <input
                            type="text"
                            value={vo.voPoValue}
                            onChange={(e) => handleUpdateVoPo(vo.id, 'voPoValue', e.target.value)}
                            placeholder="e.g. RM 25,000"
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-indigo-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            VO Date
                          </label>
                          <input
                            type="date"
                            value={vo.issuedDate || ''}
                            onChange={(e) => handleUpdateVoPo(vo.id, 'issuedDate', e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            VO Reason / Scope (Optional)
                          </label>
                          <input
                            type="text"
                            value={vo.description || ''}
                            onChange={(e) => handleUpdateVoPo(vo.id, 'description', e.target.value)}
                            placeholder="e.g. Extra trenching / pole span"
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleRemoveVoPo(vo.id)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
                            title="Remove this +VO PO"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="sm:col-span-12 pt-1.5 border-t border-slate-100">
                          <label className="block text-[10px] font-bold text-indigo-700 uppercase mb-1">
                            VO #{idx + 1} PO Progress
                          </label>
                          <select
                            value={vo.voProgress || ''}
                            onChange={(e) => handleUpdateVoPo(vo.id, 'voProgress', e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                          >
                            <option value="">-- Select VO PO Progress --</option>
                            {PO_PROGRESS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Total PO Issuance Calculation Strip */}
                <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">Base PO Value</span>
                      <span className="font-bold text-slate-800">{poSummary.formattedBase}</span>
                    </div>
                    <div className="text-slate-300 font-bold">+</div>
                    <div>
                      <span className="text-[10px] text-indigo-600 uppercase font-semibold block">
                        +VO PO Total ({poSummary.voCount})
                      </span>
                      <span className="font-bold text-indigo-700">{poSummary.formattedVoTotal}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-emerald-700 uppercase font-bold block tracking-wider">
                      Total Value for PO Issuance
                    </span>
                    <span id="text-total-po-issuance" className="text-base font-black text-emerald-700">
                      {poSummary.formattedTotal}
                    </span>
                  </div>
                </div>
              </div>

            </div>

            {/* SECTION 3: Geographic Location & Field GPS (KML File Upload synced with Sabah Route Map) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs">
                    3
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Geographic Location &amp; Field GPS</h2>
                    <p className="text-xs text-slate-500">
                      Upload a KML route file (.kml) to automatically plot and sync the fiber corridor with the Sabah Route Map Preview
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {hasKmlSynced && kmlTotalDistanceKm !== null && kmlTotalDistanceKm > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold flex items-center gap-1">
                      <RouteIcon className="w-3.5 h-3.5" />
                      <span>KML Length: {formatDistanceSpan(kmlTotalDistanceKm)}</span>
                    </span>
                  )}
                  <span className="text-xs font-mono text-slate-400">Section 3 of 5</span>
                </div>
              </div>

              {/* Hidden KML File Input */}
              <input
                ref={kmlFileInputRef}
                id="input-kml-file-upload"
                type="file"
                accept=".kml,.xml,application/vnd.google-earth.kml+xml"
                onChange={handleKmlInputChange}
                className="hidden"
              />

              {/* KML Upload Dropzone / Synced KML Summary Card */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingKml(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingKml(false);
                }}
                onDrop={handleKmlDrop}
                className={`rounded-xl border-2 border-dashed p-5 transition-colors ${
                  isDraggingKml
                    ? 'border-blue-500 bg-blue-50/70'
                    : hasKmlSynced
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/30'
                }`}
              >
                {!hasKmlSynced ? (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                        <FileCode2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          Upload KML Route File (.kml)
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Drag and drop a Google Earth / GIS <span className="font-mono font-semibold text-slate-700">.kml</span> file here, or click Upload to sync routes &amp; waypoints directly onto the Sabah map.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        id="btn-upload-kml-file"
                        type="button"
                        onClick={() => kmlFileInputRef.current?.click()}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload KML File</span>
                      </button>
                      <button
                        id="btn-download-sample-kml"
                        type="button"
                        onClick={handleDownloadSampleKml}
                        className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        title={`Download a sample Sabah .kml file for ${region}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Sample KML</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 truncate max-w-xs sm:max-w-md" title={kmlFileName}>
                              {kmlFileName || 'Uploaded KML Route'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Synced to Sabah Map
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {kmlRoutes.length} route path{kmlRoutes.length !== 1 ? 's' : ''} ({kmlVertexCount} vertices)
                            {kmlPlacemarks.length > 0 ? ` · ${kmlPlacemarks.length} placemark${kmlPlacemarks.length !== 1 ? 's' : ''}` : ''}
                            {kmlTotalDistanceKm !== null && kmlTotalDistanceKm > 0
                              ? ` · Total Length: ${formatDistanceSpan(kmlTotalDistanceKm)}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          id="btn-replace-kml-file"
                          type="button"
                          onClick={() => kmlFileInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Replace KML</span>
                        </button>
                        <button
                          id="btn-remove-kml-file"
                          type="button"
                          onClick={handleClearKml}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                          title="Remove uploaded KML file"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>

                    {savedRouteStart && savedRouteEnd && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-emerald-200/70 text-[11px] font-mono">
                        <div className="bg-white/90 border border-emerald-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                          <span className="text-emerald-700 font-bold">KML START:</span>
                          <span className="text-slate-700">
                            {savedRouteStart.lat.toFixed(5)}°N, {savedRouteStart.lng.toFixed(5)}°E
                          </span>
                        </div>
                        <div className="bg-white/90 border border-rose-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                          <span className="text-rose-700 font-bold">KML END:</span>
                          <span className="text-slate-700">
                            {savedRouteEnd.lat.toFixed(5)}°N, {savedRouteEnd.lng.toFixed(5)}°E
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {kmlError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{kmlError}</span>
                </div>
              )}

              {/* Sabah Map Route Preview synced with uploaded KML */}
              <SabahMap
                mode="route"
                startPoint={savedRouteStart}
                endPoint={savedRouteEnd}
                kmlRoutes={kmlRoutes}
                kmlPlacemarks={kmlPlacemarks}
                kmlFileName={kmlFileName || undefined}
                kmlTotalDistanceKm={kmlTotalDistanceKm}
                routeFocusTrigger={routeFocusTrigger}
                heightClass="h-[360px]"
                title="Sabah Route Map Preview (KML Route Sync)"
                subtitle={
                  hasKmlSynced
                    ? `${region}, Sabah • ${kmlFileName || 'KML Route'} • ${kmlRoutes.length} route${kmlRoutes.length !== 1 ? 's' : ''}${
                        kmlTotalDistanceKm ? ` (${formatDistanceSpan(kmlTotalDistanceKm)})` : ''
                      }`
                    : `${region}, Sabah • Waiting for KML file upload`
                }
              />

            </div>

            {/* SECTION 4: Milestones & Engineering Targets */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-xs">
                    4
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Milestone Deadlines &amp; Civil Quantities</h2>
                    <p className="text-xs text-slate-500">
                      Automated deadline monitoring targets for {totalActiveStagesCount} stage{totalActiveStagesCount !== 1 ? 's' : ''} ({activeCoreStages.length} core{customMilestones.length > 0 ? ` + ${customMilestones.length} additional` : ''})
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    id="btn-add-milestone-stage"
                    onClick={handleAddCustomMilestone}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Milestone Stage</span>
                  </button>
                  <button
                    type="button"
                    id="btn-auto-distribute-schedule"
                    onClick={handleAutoDistributeSchedule}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold hover:bg-amber-100 transition-colors flex items-center gap-1"
                  >
                    <Zap className="w-3 h-3 text-amber-600" />
                    <span>Auto-Distribute Dates</span>
                  </button>
                </div>
              </div>

              {validationErrors.customMilestones && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{validationErrors.customMilestones}</span>
                </div>
              )}

              {/* Master Dates: Project Start Date, CTS RFS Date & Actual Completion Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="input-start-date" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Project Start Date *</span>
                  </label>
                  <input
                    id="input-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Site mobilization &amp; work start
                  </p>
                </div>

                <div>
                  <label htmlFor="input-cts-date" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-blue-500" />
                    <span>CTS RFS Date</span>
                  </label>
                  <input
                    id="input-cts-date"
                    type="date"
                    value={ctsRfsDate}
                    onChange={(e) => setCtsRfsDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Target Ready For Service date
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="input-completion-date" className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Actual Completion Date</span>
                    </label>
                    {actualCompletionDate && actualCompletionDate !== '-' && (
                      <button
                        id="btn-completion-date-not-complete"
                        type="button"
                        onClick={() => setActualCompletionDate('-')}
                        className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200 transition-colors"
                      >
                        Clear (-)
                      </button>
                    )}
                  </div>
                  <input
                    id="input-completion-date"
                    type="date"
                    value={actualCompletionDate === '-' ? '' : actualCompletionDate}
                    onChange={(e) => setActualCompletionDate(e.target.value || '-')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    {actualCompletionDate && actualCompletionDate !== '-'
                      ? 'Actual site completion date'
                      : 'Not complete yet ("-") — pick a date when completed'}
                  </p>
                </div>
              </div>

              {/* Detailed Milestones Cards (Core Stages 1-5 removable + Additional Stages) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                
                {/* 1. Digging Hole */}
                {enabledCoreStages['Digging Hole'] && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        <span>Stage 1: Digging Hole</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400">Foundation</span>
                        <button
                          id="btn-remove-stage-1"
                          type="button"
                          onClick={() => handleRemoveCoreStage('Digging Hole')}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200/80 bg-white transition-colors cursor-pointer"
                          title="Remove Stage 1 if not in project job scope"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="input-hole-target" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target (holes)</label>
                        <input
                          id="input-hole-target"
                          type="number"
                          min="1"
                          value={holeTarget}
                          onChange={(e) => setHoleTarget(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="input-hole-deadline" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target Deadline</label>
                        <input
                          id="input-hole-deadline"
                          type="date"
                          value={holeDeadline}
                          onChange={(e) => setHoleDeadline(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Pole Erected */}
                {enabledCoreStages['Pole Erected'] && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                        <span>Stage 2: Pole Erected</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400">Poles Raising</span>
                        <button
                          id="btn-remove-stage-2"
                          type="button"
                          onClick={() => handleRemoveCoreStage('Pole Erected')}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200/80 bg-white transition-colors cursor-pointer"
                          title="Remove Stage 2 if not in project job scope"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="input-pole-target" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target (poles)</label>
                        <input
                          id="input-pole-target"
                          type="number"
                          min="1"
                          value={poleTarget}
                          onChange={(e) => setPoleTarget(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="input-pole-deadline" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target Deadline</label>
                        <input
                          id="input-pole-deadline"
                          type="date"
                          value={poleDeadline}
                          onChange={(e) => setPoleDeadline(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. Pole Accessories Installation */}
                {enabledCoreStages['Pole Accessories Installation'] && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-sky-500" />
                        <span>Stage 3: Pole Accessories Installation</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400">Brackets &amp; Clamps</span>
                        <button
                          id="btn-remove-stage-3"
                          type="button"
                          onClick={() => handleRemoveCoreStage('Pole Accessories Installation')}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200/80 bg-white transition-colors cursor-pointer"
                          title="Remove Stage 3 if not in project job scope"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="input-pole-acc-target" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target (sets)</label>
                        <input
                          id="input-pole-acc-target"
                          type="number"
                          min="1"
                          value={poleAccessoriesTarget}
                          onChange={(e) => setPoleAccessoriesTarget(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="input-pole-acc-deadline" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target Deadline</label>
                        <input
                          id="input-pole-acc-deadline"
                          type="date"
                          value={poleAccessoriesDeadline}
                          onChange={(e) => setPoleAccessoriesDeadline(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. Cable Laying */}
                {enabledCoreStages['Cable Laying'] && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-indigo-500" />
                        <span>Stage 4: Cable Laying</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400">Fiber Stringing</span>
                        <button
                          id="btn-remove-stage-4"
                          type="button"
                          onClick={() => handleRemoveCoreStage('Cable Laying')}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200/80 bg-white transition-colors cursor-pointer"
                          title="Remove Stage 4 if not in project job scope"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="input-cable-target" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target (meters)</label>
                        <input
                          id="input-cable-target"
                          type="number"
                          step="100"
                          min="100"
                          value={cableTarget}
                          onChange={(e) => setCableTarget(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="input-cable-deadline" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target Deadline</label>
                        <input
                          id="input-cable-deadline"
                          type="date"
                          value={cableDeadline}
                          onChange={(e) => setCableDeadline(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. Splicing & Testing */}
                {enabledCoreStages['Splicing & Testing Commissioning'] && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-purple-500" />
                        <span>Stage 5: Splicing &amp; Testing</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400">OTDR Jointing</span>
                        <button
                          id="btn-remove-stage-5"
                          type="button"
                          onClick={() => handleRemoveCoreStage('Splicing & Testing Commissioning')}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200/80 bg-white transition-colors cursor-pointer"
                          title="Remove Stage 5 if not in project job scope"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="input-splicing-target" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target (joints)</label>
                        <input
                          id="input-splicing-target"
                          type="number"
                          min="1"
                          value={splicingTarget}
                          onChange={(e) => setSplicingTarget(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="input-splicing-deadline" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Target Deadline</label>
                        <input
                          id="input-splicing-deadline"
                          type="date"
                          value={splicingDeadline}
                          onChange={(e) => setSplicingDeadline(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Additional Custom Milestone Stages */}
                {customMilestones.map((cm, idx) => (
                  <div
                    key={cm.id}
                    className="bg-blue-50/40 border border-blue-200 rounded-xl p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-cyan-600" />
                        <span>Stage {activeCoreStages.length + 1 + idx}: Additional Task</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomMilestone(cm.id)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200/80 bg-white transition-colors cursor-pointer"
                        title="Remove additional milestone stage"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                        Milestone Stage Name *
                      </label>
                      <input
                        type="text"
                        value={cm.stage}
                        onChange={(e) => handleUpdateCustomMilestone(cm.id, 'stage', e.target.value)}
                        placeholder="e.g., Manhole Construction, Trenching & Ducting..."
                        className="w-full bg-white border border-blue-200 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-blue-500"
                      />
                      {!cm.stage.trim() && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {CUSTOM_STAGE_SUGGESTIONS.map((sugg) => (
                            <button
                              key={sugg.label}
                              type="button"
                              onClick={() => {
                                handleUpdateCustomMilestone(cm.id, 'stage', sugg.label);
                                handleUpdateCustomMilestone(cm.id, 'unit', sugg.unit);
                                handleUpdateCustomMilestone(cm.id, 'targetQuantity', sugg.qty);
                              }}
                              className="px-2 py-0.5 rounded bg-white hover:bg-blue-100 border border-blue-200 text-[10px] font-semibold text-blue-800 transition-colors"
                            >
                              + {sugg.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Target Qty
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={cm.targetQuantity}
                          onChange={(e) =>
                            handleUpdateCustomMilestone(
                              cm.id,
                              'targetQuantity',
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Unit
                        </label>
                        <input
                          type="text"
                          value={cm.unit}
                          onChange={(e) => handleUpdateCustomMilestone(cm.id, 'unit', e.target.value)}
                          placeholder="units / m / pcs"
                          className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Target Deadline
                        </label>
                        <input
                          type="date"
                          value={cm.targetDeadline}
                          onChange={(e) => handleUpdateCustomMilestone(cm.id, 'targetDeadline', e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                ))}

              </div>

              {removedCoreStages.length > 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Removed stages (click to restore):
                  </span>
                  {removedCoreStages.map((stg) => {
                    const stageNum = MILESTONE_STAGES.indexOf(stg) + 1;
                    return (
                      <button
                        key={stg}
                        type="button"
                        onClick={() => handleRestoreCoreStage(stg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] font-semibold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-blue-600" />
                        <span>Stage {stageNum}: {stg}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SECTION 5: Initial Site Photo & Kickoff Note */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center font-bold text-xs">
                    5
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      {isEditMode ? 'Site Photos & Edit Audit Note (Optional)' : 'Initial Site Audit & Kickoff Notes (Optional)'}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isEditMode
                        ? 'Manage project site photos or record why details were corrected'
                        : 'Attach initial site handover photo, route permit, or baseline notes'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-400">Section 5 of 5</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Upload Site Inspection Photos
                </label>
                <div className="border-2 border-dashed border-slate-200 rounded-xl p-5 text-center hover:border-blue-400 transition-colors bg-slate-50 relative">
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  <div className="flex flex-col items-center justify-center gap-1.5 pointer-events-none">
                    <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                      <Upload className="w-4 h-4" />
                    </div>
                    <p className="text-xs font-semibold text-slate-800">
                      Drop photos here or click to browse
                    </p>
                    <p className="text-[11px] text-slate-500">
                      PNG, JPG up to 10MB each (Camera or file explorer)
                    </p>
                  </div>
                </div>

                {initialPhotos.length > 0 && (
                  <div className="flex flex-wrap gap-3 mt-3">
                    {initialPhotos.map((p, idx) => (
                      <div key={p.id} className="relative group w-20 h-20 rounded-lg overflow-hidden border border-slate-200">
                        <img src={p.url} alt={p.caption} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setInitialPhotos(prev => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 p-1 bg-black/60 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="textarea-initial-note" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Kickoff / Statutory Handover Note
                </label>
                <textarea
                  id="textarea-initial-note"
                  rows={2}
                  value={initialNote}
                  onChange={(e) => setInitialNote(e.target.value)}
                  placeholder="Record preliminary wayleave approvals, contractor orientation notes, or utility corridor clearance..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

            </div>

            {/* Bottom Form Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <button
                type="button"
                id="btn-back-bottom"
                onClick={onBackToDashboard}
                className="w-full sm:w-auto px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Cancel & Return to Dashboard</span>
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  id="btn-save-and-add-another-bottom"
                  onClick={() => handleFormSubmit(false)}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold bg-white text-blue-700 border border-blue-300 hover:bg-blue-50 rounded-xl transition-colors shadow-xs flex items-center justify-center gap-1.5"
                >
                  {isEditMode ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{isEditMode ? 'Save & Return to Dashboard' : 'Save & Add Another'}</span>
                </button>

                <button
                  type="button"
                  id="btn-save-primary-bottom"
                  onClick={() => handleFormSubmit(true)}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl transition-colors shadow-md flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>{isEditMode ? 'Save Project Changes' : 'Publish Project to Dashboard'}</span>
                </button>
              </div>
            </div>

          </div>

          {/* Right Column: Live Card Preview & Readiness Tracker (4 of 12 cols on desktop) */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Sticky Card Container */}
            <div className="sticky top-32 space-y-5">
              
              {/* Live Card Preview Box */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-blue-600" />
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Live Dashboard Preview
                    </span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-50 text-blue-700">
                    Real-Time
                  </span>
                </div>

                {/* Simulated Project Card */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3 relative overflow-hidden">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${getProjectTypeMeta(projectType).badgeClass}`}>
                        {code || 'CODE-PENDING'}
                      </span>
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>{region}</span>
                      </span>
                    </div>

                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      On Track
                    </span>
                  </div>

                  {/* Title & Description */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                      {name || 'Untitled Telecom Infrastructure Project'}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                      {description || 'No project description entered yet.'}
                    </p>
                  </div>

                  {/* Badges: Project Status, Contractor, Client */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {projectStatus && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 ${
                        PROJECT_STATUS_METAS[projectStatus]?.badgeClass || 'bg-slate-100 text-slate-700'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PROJECT_STATUS_METAS[projectStatus]?.dotClass || 'bg-slate-500'}`} />
                        <span>{projectStatus}</span>
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      getContractorBadgeClass(contractor)
                    }`}>
                      {contractor}
                    </span>
                    {clientOperator.trim() && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                        {clientOperator}
                      </span>
                    )}
                  </div>

                  {/* Metrics Row */}
                  <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">
                        {poSummary.voCount > 0 ? 'PO ISSUANCE (INCL. +VO PO)' : 'PO ISSUANCE VALUE'}
                      </span>
                      <span className="font-bold text-slate-900">{poSummary.formattedTotal}</span>
                      {poSummary.voCount > 0 && (
                        <span className="text-[10px] text-indigo-700 font-semibold block">
                          Base {poSummary.formattedBase} + {poSummary.voCount} VO ({poSummary.formattedVoTotal})
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">PROJECT ENGINEER (CONTRACTOR)</span>
                      <span className="font-semibold text-slate-800 truncate block">
                        {leadTechnician || 'Unassigned'}
                      </span>
                    </div>
                  </div>

                  {/* KML Route Preview Summary */}
                  <div className="bg-slate-50 border border-slate-100 rounded-lg p-2 text-[10px] space-y-1">
                    {hasKmlSynced ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-emerald-700 font-bold flex items-center gap-1 shrink-0">
                            <FileCode2 className="w-3 h-3" />
                            <span>KML FILE:</span>
                          </span>
                          <span className="text-slate-700 font-mono truncate" title={kmlFileName}>
                            {kmlFileName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-slate-200 pt-1 font-semibold text-blue-700">
                          <span>
                            {kmlRoutes.length} route{kmlRoutes.length !== 1 ? 's' : ''}
                            {kmlPlacemarks.length > 0 ? ` · ${kmlPlacemarks.length} pts` : ''}
                          </span>
                          {kmlTotalDistanceKm !== null && kmlTotalDistanceKm > 0 && (
                            <span>{formatDistanceSpan(kmlTotalDistanceKm)}</span>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="font-semibold flex items-center gap-1">
                          <FileCode2 className="w-3 h-3 text-slate-400" />
                          <span>KML Route:</span>
                        </span>
                        <span>Not uploaded yet</span>
                      </div>
                    )}
                  </div>

                  {/* Simulated Milestone Progress Bar */}
                  <div className="pt-1">
                    <div className="flex justify-between text-[11px] font-semibold mb-1 text-slate-600">
                      <span>Overall Progress</span>
                      <span>{isEditMode && editingProject ? `${editingProject.overallProgress}%` : '0%'}</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-blue-600 h-2 rounded-full transition-all"
                        style={{ width: `${isEditMode && editingProject ? editingProject.overallProgress : 0}%` }}
                      />
                    </div>
                  </div>

                </div>
              </div>

              {/* Form Readiness Checklist */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Intake Readiness
                  </span>
                  <span className="text-xs font-bold text-blue-600">
                    {readinessPercent}% Complete
                  </span>
                </div>

                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div 
                    className={`h-2 rounded-full transition-all duration-300 ${
                      readinessPercent === 100 ? 'bg-emerald-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${readinessPercent}%` }}
                  />
                </div>

                <div className="space-y-2 text-xs">
                  {readinessChecks.map((check, idx) => (
                    <div key={idx} className="flex items-center justify-between text-slate-600">
                      <span className="flex items-center gap-2">
                        {check.done ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-slate-300 shrink-0" />
                        )}
                        <span className={check.done ? 'text-slate-900 font-medium' : 'text-slate-500'}>
                          {check.label}
                        </span>
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {check.done ? 'Ready' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => handleFormSubmit(true)}
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-3 bg-emerald-600 text-white rounded-xl font-bold text-xs hover:bg-emerald-700 transition-colors shadow-xs flex items-center justify-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{isEditMode ? 'Save Changes to CTS Project Live Dashboard' : 'Publish Project to CTS Project Live Dashboard'}</span>
                </button>
              </div>

              {/* Quick Tip Box */}
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-800 space-y-1">
                <p className="font-bold flex items-center gap-1 text-blue-900">
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Field Tip</span>
                </p>
                <p className="text-[11px] text-blue-700 leading-relaxed">
                  Projects saved in offline mode will automatically sync to the Sabah oversight database once network signal is re-established.
                </p>
              </div>

            </div>

          </div>

        </div>

      </div>

    </div>
  );
};
