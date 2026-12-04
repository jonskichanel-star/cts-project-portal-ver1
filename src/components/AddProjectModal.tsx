import React, { useState, useRef } from 'react';
import { 
  X, 
  Plus, 
  Radio, 
  MapPin, 
  User, 
  Building, 
  Calendar, 
  DollarSign, 
  CheckCircle2, 
  AlertTriangle, 
  Layers, 
  Tag,
  FileText,
  Clock,
  Receipt,
  WifiOff,
  Activity,
  Trash2,
  Upload,
  FileCode2
} from 'lucide-react';
import {
  TelecomProject,
  MilestoneStage,
  StandardMilestoneStage,
  MilestoneProgress,
  ProjectType,
  ProjectStatusChoice,
  VoPoItem,
  FinanceUploadedPo,
  KmlRouteSegment,
  KmlPlacemark
} from '../types';
import { MILESTONE_STAGES } from '../utils/alertEngine';
import { computeProjectPoSummary, PO_PROGRESS_OPTIONS } from '../utils/poUtils';
import { parseKmlFile } from '../utils/kmlParser';
import { formatDistanceSpan, GeoPoint } from '../utils/geo';
import { SabahMap } from './SabahMap';
import { 
  SABAH_DISTRICTS_BY_DIVISION, 
  ALL_SABAH_DISTRICTS, 
  SABAH_DISTRICT_COORDINATES 
} from '../data/sabahDistricts';
import {
  PROJECT_TYPES_LIST,
  getProjectTypeMeta,
  addCustomProjectType,
  derivePrefixFromTypeName,
  generateProjectCode
} from '../data/projectTypes';
import { CONTRACTOR_CHOICES, addCustomContractor } from '../data/contractors';
import { PROJECT_STATUS_OPTIONS, PROJECT_STATUS_METAS } from '../data/projectStatus';

interface AddProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitProject: (newProject: TelecomProject) => void;
  isOnline: boolean;
  projectTypes?: string[];
  contractors?: string[];
  financePos?: FinanceUploadedPo[];
  onAddProjectType?: (input: { name: string; prefix?: string; description?: string }) => { meta: { type: string } };
  onAddContractor?: (name: string) => { contractorName: string };
}

export const AddProjectModal: React.FC<AddProjectModalProps> = ({
  isOpen,
  onClose,
  onSubmitProject,
  isOnline,
  projectTypes = PROJECT_TYPES_LIST as unknown as string[],
  contractors = CONTRACTOR_CHOICES as unknown as string[],
  financePos = [],
  onAddProjectType,
  onAddContractor
}) => {
  // Today's date in YYYY-MM-DD format
  const todayStr = new Date().toISOString().split('T')[0];

  // Helper to calculate a date N days in the future
  const getFutureDateStr = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  };

  // Form State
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
  const [voPos, setVoPos] = useState<VoPoItem[]>([]);
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [actualCompletionDate, setActualCompletionDate] = useState<string>('-');
  const [ctsRfsDate, setCtsRfsDate] = useState<string>('');

  // KML Route Upload State
  const [kmlFileName, setKmlFileName] = useState<string>('');
  const [kmlUploadedAt, setKmlUploadedAt] = useState<string>('');
  const [kmlRoutes, setKmlRoutes] = useState<KmlRouteSegment[]>([]);
  const [kmlRoutePoints, setKmlRoutePoints] = useState<GeoPoint[]>([]);
  const [kmlPlacemarks, setKmlPlacemarks] = useState<KmlPlacemark[]>([]);
  const [kmlTotalDistanceKm, setKmlTotalDistanceKm] = useState<number | null>(null);
  const [kmlError, setKmlError] = useState<string>('');
  const [routeStart, setRouteStart] = useState<GeoPoint>(
    SABAH_DISTRICT_COORDINATES['Kota Kinabalu'] || { lat: 5.9804, lng: 116.0735 }
  );
  const [routeEnd, setRouteEnd] = useState<GeoPoint | null>(null);
  const [routeFocusTrigger, setRouteFocusTrigger] = useState<number>(0);
  const modalKmlInputRef = useRef<HTMLInputElement | null>(null);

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

  const [cableTarget, setCableTarget] = useState<number>(2400);
  const [cableDeadline, setCableDeadline] = useState<string>(getFutureDateStr(32));

  const [splicingTarget, setSplicingTarget] = useState<number>(16);
  const [splicingDeadline, setSplicingDeadline] = useState<string>(getFutureDateStr(42));
  const [customMilestones, setCustomMilestones] = useState<
    Array<{ id: string; stage: string; targetQuantity: number; unit: string; targetDeadline: string }>
  >([]);

  const activeCoreStages = MILESTONE_STAGES.filter((stg) => enabledCoreStages[stg]);
  const removedCoreStages = MILESTONE_STAGES.filter((stg) => !enabledCoreStages[stg]);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [showAddType, setShowAddType] = useState<boolean>(false);
  const [newTypeName, setNewTypeName] = useState<string>('');
  const [newTypePrefix, setNewTypePrefix] = useState<string>('');
  const [showAddContractor, setShowAddContractor] = useState<boolean>(false);
  const [newContractorName, setNewContractorName] = useState<string>('');

  if (!isOpen) return null;

  const handleCreateModalType = () => {
    const trimmed = newTypeName.trim();
    if (!trimmed) return;
    const res = onAddProjectType
      ? onAddProjectType({ name: trimmed, prefix: newTypePrefix.trim() || undefined })
      : addCustomProjectType({ name: trimmed, prefix: newTypePrefix.trim() || undefined });
    handleProjectTypeChange(res.meta.type);
    setNewTypeName('');
    setNewTypePrefix('');
    setShowAddType(false);
  };

  const handleCreateModalContractor = () => {
    const trimmed = newContractorName.trim();
    if (!trimmed) return;
    const res = onAddContractor ? onAddContractor(trimmed) : addCustomContractor(trimmed);
    setContractor(res.contractorName);
    setNewContractorName('');
    setShowAddContractor(false);
  };

  const handleAddModalVoPo = () => {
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

  const handleUpdateModalVoPo = (id: string, field: keyof VoPoItem, value: string) => {
    setVoPos((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const handleRemoveModalVoPo = (id: string) => {
    setVoPos((prev) => prev.filter((item) => item.id !== id));
  };

  const poSummary = computeProjectPoSummary({ poValue, voPos });

  // Handle Project Type change and auto-generate type-specific project code
  const handleProjectTypeChange = (newType: ProjectType) => {
    setProjectType(newType);
    setCode(generateProjectCode(newType, region));
  };

  // Handle District change
  const handleDistrictChange = (newDistrict: string) => {
    setRegion(newDistrict);
    setCode(generateProjectCode(projectType, newDistrict));
    const dc = SABAH_DISTRICT_COORDINATES[newDistrict];
    if (dc && kmlRoutes.length === 0 && kmlPlacemarks.length === 0) {
      setRouteStart(dc);
      setRouteEnd(null);
      setRouteFocusTrigger((v) => v + 1);
    }
  };

  const handleModalKmlUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setKmlError('');
    try {
      const parsed = await parseKmlFile(file);
      setKmlFileName(parsed.fileName);
      setKmlUploadedAt(new Date().toISOString());
      setKmlRoutes(parsed.routes);
      setKmlRoutePoints(parsed.flattenedPoints);
      setKmlPlacemarks(parsed.placemarks);
      setKmlTotalDistanceKm(parsed.totalDistanceKm);
      setRouteStart(parsed.startPoint);
      setRouteEnd(parsed.endPoint);
      setRouteFocusTrigger((v) => v + 1);
    } catch (err) {
      setKmlError(err instanceof Error ? err.message : 'Unable to parse KML file.');
    }
    e.target.value = '';
  };

  const handleClearModalKml = () => {
    setKmlFileName('');
    setKmlUploadedAt('');
    setKmlRoutes([]);
    setKmlRoutePoints([]);
    setKmlPlacemarks([]);
    setKmlTotalDistanceKm(null);
    setKmlError('');
    setRouteStart(SABAH_DISTRICT_COORDINATES[region] || { lat: 5.9804, lng: 116.0735 });
    setRouteEnd(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!code.trim()) {
      setValidationError('Please specify a valid Project Code.');
      return;
    }
    if (!name.trim()) {
      setValidationError('Please provide a Project Name.');
      return;
    }
    if (!leadTechnician.trim()) {
      setValidationError('Please provide the Project Engineer (Contractor) name.');
      return;
    }

    if (activeCoreStages.length === 0 && customMilestones.length === 0) {
      setValidationError('Please keep at least one Milestone Stage (Stage 1–5) or add a custom Milestone Stage.');
      return;
    }

    if (customMilestones.some((cm) => !cm.stage.trim())) {
      setValidationError('Please enter a name for every additional milestone stage.');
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
        notes: 'Foundation excavation for mast and feeder poles.'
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
        notes: 'Pole raising and concrete stabilization.'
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
        notes: 'Fiber optic aerial and conduit cable stringing.'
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
        notes: 'Fusion splicing, OTDR trace testing, and signal calibration.'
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
        notes: `Additional task milestone: ${stageName}`
      };
    });

    const startPt = routeStart || SABAH_DISTRICT_COORDINATES[region] || { lat: 5.9804, lng: 116.0735 };
    const endPt = routeEnd || startPt;
    const hasUploadedKml = kmlRoutes.length > 0 || kmlPlacemarks.length > 0;

    const newProj: TelecomProject = {
      id: `proj-${Date.now()}`,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim(),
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
      lastSyncAt: new Date().toISOString(),
      milestones: initialMilestones,
      photos: [],
      recentUpdates: []
    };

    onSubmitProject(newProj);
    setCustomMilestones([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1424]/70 backdrop-blur-md p-4 overflow-y-auto">
      <div 
        className="relative bg-white text-slate-900 rounded-2xl shadow-2xl border border-white/25 w-full max-w-3xl my-8 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 bg-[#0F1B2D]/95 border-b border-white/15 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#14B8A6]/18 border border-[#14B8A6]/35 text-[#2DD4BF] flex items-center justify-center font-bold">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight">Add New Project</h2>
              <p className="text-xs text-white/65">
                Register site, assign engineer, and establish work milestone deadlines
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-close-add-project-modal"
              onClick={onClose}
              className="text-white/65 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors duration-150 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Offline Warning Banner if offline */}
        {!isOnline && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-xs text-amber-800 flex items-center gap-2 shrink-0">
            <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Offline Mode Active:</strong> This project will be saved locally immediately and queued for synchronization when connectivity is restored.
            </span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          
          {validationError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Section 1: General Project Information */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
              <Radio className="w-4 h-4 text-blue-600" />
              <span>Site & Project Classification</span>
            </div>

            {/* Row 1: Project Type, Generated Project Code, and Sabah District */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Project Type */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700 flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-blue-600" />
                    <span>Project Type *</span>
                  </label>
                  <button
                    id="btn-modal-add-project-type"
                    type="button"
                    onClick={() => setShowAddType(!showAddType)}
                    className="text-[10px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>Add Type</span>
                  </button>
                </div>
                <select
                  id="select-project-type"
                  value={projectType}
                  onChange={(e) => handleProjectTypeChange(e.target.value as ProjectType)}
                  className="w-full bg-blue-50/50 border border-blue-200 rounded-lg px-3 py-2 text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  {projectTypes.map((t) => {
                    const meta = getProjectTypeMeta(t);
                    return (
                      <option key={t} value={t}>
                        {t} ({meta.prefix})
                      </option>
                    );
                  })}
                </select>
                {showAddType && (
                  <div className="mt-2 p-2 rounded-lg bg-blue-50 border border-blue-200 space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        id="input-modal-new-project-type"
                        type="text"
                        value={newTypeName}
                        onChange={(e) => setNewTypeName(e.target.value)}
                        placeholder="Type name..."
                        className="flex-1 bg-white border border-blue-200 rounded px-2 py-1 text-[11px]"
                      />
                      <input
                        type="text"
                        maxLength={6}
                        value={newTypePrefix}
                        onChange={(e) => setNewTypePrefix(e.target.value.toUpperCase())}
                        placeholder={newTypeName ? derivePrefixFromTypeName(newTypeName) : 'CODE'}
                        className="w-16 bg-white border border-blue-200 rounded px-2 py-1 text-[11px] font-mono"
                      />
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button type="button" onClick={() => setShowAddType(false)} className="px-2 py-0.5 text-[10px] text-slate-600">Cancel</button>
                      <button
                        type="button"
                        onClick={handleCreateModalType}
                        disabled={!newTypeName.trim()}
                        className="px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold disabled:opacity-50"
                      >
                        Save Type
                      </button>
                    </div>
                  </div>
                )}
                <p className="text-[10px] text-slate-500 mt-1 truncate" title={getProjectTypeMeta(projectType).description}>
                  {getProjectTypeMeta(projectType).description}
                </p>
              </div>

              {/* Project Code (Generated Specific to Type) */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Project Code *</span>
                  <span className="text-[10px] text-slate-400 font-normal">Type Specific</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="input-project-code"
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder={`e.g. ${getProjectTypeMeta(projectType).prefix}-SBH-101`}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono font-bold text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setCode(generateProjectCode(projectType, region))}
                    title={`Regenerate ${projectType} specific code`}
                    className="px-2.5 py-2 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors font-bold text-[11px] shrink-0"
                  >
                    Gen
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Prefix: <span className="font-mono font-bold text-slate-700">{getProjectTypeMeta(projectType).prefix}</span> ({projectType})
                </p>
              </div>

              {/* District */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>Sabah District *</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">27 Districts</span>
                </label>
                <select
                  id="select-project-region"
                  value={region}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium"
                >
                  {SABAH_DISTRICTS_BY_DIVISION.map((group) => (
                    <optgroup key={group.division} label={group.division}>
                      {group.districts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Location: Sabah, Malaysia
                </p>
              </div>
            </div>

            {/* Row 2: Project Name (SPLIT OUT) */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                <span>Project Name *</span>
                <span className="text-[10px] text-slate-400 font-normal">Designation / Title</span>
              </label>
              <input
                id="input-project-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Likas 5G Macro Tower & Feeder Link"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>

            {/* Row 3: Project Description (SPLIT OUT) */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>Project Description</span>
                </span>
                <span className="text-[10px] text-slate-400 font-normal">Detailed scope of works</span>
              </label>
              <textarea
                id="textarea-project-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detailed scope of works, fiber span parameters, route details, and operational requirements..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden resize-none"
              />
            </div>

            {/* Row 4: Client Operator & Project Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Client / Network Operator
                </label>
                <input
                  id="input-client-operator"
                  type="text"
                  value={clientOperator}
                  onChange={(e) => setClientOperator(e.target.value)}
                  placeholder="e.g. TM Fiber, CelcomDigi, Maxis"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="select-project-status" className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-blue-600" />
                    <span>Project Status *</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">8 Lifecycle Stages</span>
                </label>
                <select
                  id="select-project-status"
                  value={projectStatus}
                  onChange={(e) => setProjectStatus(e.target.value as ProjectStatusChoice)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  {PROJECT_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {PROJECT_STATUS_METAS[projectStatus]?.description && (
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PROJECT_STATUS_METAS[projectStatus].dotClass}`} />
                    <span className="truncate">{PROJECT_STATUS_METAS[projectStatus].description}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Project Engineer (Contractor) */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Project Engineer (Contractor) *</span>
                </label>
                <input
                  id="input-lead-technician"
                  type="text"
                  required
                  value={leadTechnician}
                  onChange={(e) => setLeadTechnician(e.target.value)}
                  placeholder="e.g. Dave Vance, Marcus Rodriguez, Sarah Jenkins"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              {/* Contractor Organization Dropdown */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="select-contractor-company" className="font-semibold text-slate-700 flex items-center gap-1">
                    <Building className="w-3.5 h-3.5 text-slate-400" />
                    <span>Contractor Organization *</span>
                  </label>
                  <button
                    id="btn-modal-add-contractor"
                    type="button"
                    onClick={() => setShowAddContractor(!showAddContractor)}
                    className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>Add Contractor</span>
                  </button>
                </div>
                <select
                  id="select-contractor-company"
                  value={contractor}
                  onChange={(e) => setContractor(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  {contractors.map((choice) => (
                    <option key={choice} value={choice}>
                      {choice}
                    </option>
                  ))}
                </select>
                {showAddContractor && (
                  <div className="mt-2 p-2 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center gap-1.5">
                    <input
                      id="input-modal-new-contractor"
                      type="text"
                      value={newContractorName}
                      onChange={(e) => setNewContractorName(e.target.value)}
                      placeholder="Contractor name..."
                      className="flex-1 bg-white border border-indigo-200 rounded px-2 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={handleCreateModalContractor}
                      disabled={!newContractorName.trim()}
                      className="px-2 py-1 rounded bg-indigo-600 text-white text-[10px] font-bold disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button type="button" onClick={() => setShowAddContractor(false)} className="text-[10px] text-slate-500 px-1">
                      ×
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Finance Uploaded New PO Selector */}
            {(() => {
              const unlinked = financePos.filter((fp) => !fp.linkedProjectId);
              if (unlinked.length === 0) return null;
              return (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                  <label
                    htmlFor="select-modal-finance-po"
                    className="block font-bold text-emerald-900 text-[11px]"
                  >
                    Select Uploaded New PO from Finance (Auto-fills Project Name, Date PO, PO Value &amp; Link Name — fill RFS Date manually)
                  </label>
                  <select
                    id="select-modal-finance-po"
                    value={linkedFinancePoId}
                    onChange={(e) => {
                      const poId = e.target.value;
                      if (!poId) {
                        setLinkedFinancePoId('');
                        setPoVendor('');
                        setPoRemarks('');
                        return;
                      }
                      const chosen = unlinked.find((fp) => fp.id === poId);
                      if (!chosen) return;
                      setLinkedFinancePoId(chosen.id);
                      setPoNumber(chosen.poNumber);
                      setPoDate(chosen.poDate);
                      setPoValue(chosen.poTotalValue);
                      setPoRemarks(chosen.linkName || chosen.remarks || '');
                      setPoVendor(chosen.vendor);
                      if (chosen.siteName && chosen.siteName.trim()) {
                        setName(chosen.siteName.trim());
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
                    }}
                    className="w-full bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    <option value="">-- Select PO Number &amp; Site Name --</option>
                    {unlinked.map((fp) => (
                      <option key={fp.id} value={fp.id}>
                        {fp.siteName ? `${fp.poNumber} — ${fp.siteName}` : fp.poNumber}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })()}

            {/* Procurement & PO Information */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* PO Number */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5 text-slate-400" />
                  <span>PO Number (Optional)</span>
                </label>
                <input
                  id="input-po-number"
                  type="text"
                  value={poNumber}
                  onChange={(e) => {
                    setPoNumber(e.target.value);
                    if (linkedFinancePoId) setLinkedFinancePoId('');
                  }}
                  placeholder="Optional (e.g. PO-2026-8812)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-mono"
                />
              </div>

              {/* PO Value */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                  <span>PO Value (Optional)</span>
                </label>
                <input
                  id="input-po-value"
                  type="text"
                  value={poValue}
                  onChange={(e) => setPoValue(e.target.value)}
                  placeholder="Optional (e.g. RM 185,000)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              {/* Date PO */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>Date PO</span>
                </label>
                <input
                  id="input-modal-po-date"
                  type="date"
                  value={poDate}
                  onChange={(e) => setPoDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              {/* SOF Date */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-500" />
                  <span>SOF Date</span>
                </label>
                <input
                  id="input-modal-sof-date"
                  type="date"
                  value={sofDate}
                  onChange={(e) => setSofDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Link Name */}
            <div>
              <label htmlFor="input-modal-po-remarks" className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Receipt className="w-3.5 h-3.5 text-slate-400" />
                <span>Link Name</span>
              </label>
              <input
                id="input-modal-po-remarks"
                type="text"
                value={poRemarks}
                onChange={(e) => setPoRemarks(e.target.value)}
                maxLength={1000}
                placeholder="Auto-filled Link Name from PO (e.g. Site A - Site B)..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>

            {/* PO Progress Dropdown */}
            <div>
              <label htmlFor="select-modal-po-progress" className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Receipt className="w-3.5 h-3.5 text-amber-600" />
                <span>PO Progress</span>
              </label>
              <select
                id="select-modal-po-progress"
                value={poProgress}
                onChange={(e) => setPoProgress(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              >
                <option value="">-- Select PO Progress --</option>
                {PO_PROGRESS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {/* +VO PO (Additional PO) & Total PO Issuance */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider block">
                    Additional PO (+VO PO)
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Summed into Total PO Issuance
                  </span>
                </div>
                <button
                  id="btn-modal-add-vo-po"
                  type="button"
                  onClick={handleAddModalVoPo}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>+VO PO</span>
                </button>
              </div>

              {voPos.length > 0 && (
                <div className="space-y-2">
                  {voPos.map((vo, idx) => (
                    <div key={vo.id} className="bg-white border border-indigo-200 rounded-lg p-2 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={vo.voPoNumber}
                        onChange={(e) => handleUpdateModalVoPo(vo.id, 'voPoNumber', e.target.value)}
                        placeholder={`VO PO #${idx + 1} No.`}
                        className="sm:col-span-3 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[11px] font-mono text-slate-900"
                      />
                      <input
                        type="text"
                        value={vo.voPoValue}
                        onChange={(e) => handleUpdateModalVoPo(vo.id, 'voPoValue', e.target.value)}
                        placeholder="Value (e.g. RM 25,000)"
                        className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[11px] font-bold text-indigo-900"
                      />
                      <input
                        type="date"
                        value={vo.issuedDate || ''}
                        onChange={(e) => handleUpdateModalVoPo(vo.id, 'issuedDate', e.target.value)}
                        title="VO Date"
                        className="sm:col-span-3 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[11px] text-slate-900"
                      />
                      <input
                        type="text"
                        value={vo.description || ''}
                        onChange={(e) => handleUpdateModalVoPo(vo.id, 'description', e.target.value)}
                        placeholder="VO Reason (optional)"
                        className="sm:col-span-3 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[11px] text-slate-700"
                      />
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveModalVoPo(vo.id)}
                          className="p-1 rounded text-rose-600 hover:bg-rose-50"
                          title="Remove +VO PO"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <select
                        value={vo.voProgress || ''}
                        onChange={(e) => handleUpdateModalVoPo(vo.id, 'voProgress', e.target.value)}
                        aria-label={`VO #${idx + 1} PO Progress`}
                        className="sm:col-span-12 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold text-slate-800"
                      >
                        <option value="">-- Select VO #{idx + 1} PO Progress --</option>
                        {PO_PROGRESS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between text-[11px]">
                <span className="text-slate-500">
                  Base: <strong className="text-slate-800">{poSummary.formattedBase}</strong>
                  {' + '}VO ({poSummary.voCount}): <strong className="text-indigo-700">{poSummary.formattedVoTotal}</strong>
                </span>
                <span className="font-black text-emerald-700">
                  Total PO Issuance: {poSummary.formattedTotal}
                </span>
              </div>
            </div>

            {/* Geographic Location & Field GPS: KML File Upload synced with Sabah Route Map Preview */}
            <div className="space-y-3 pt-1">
              <input
                ref={modalKmlInputRef}
                type="file"
                accept=".kml,.xml,application/vnd.google-earth.kml+xml"
                onChange={handleModalKmlUpload}
                className="hidden"
              />
              <div className="p-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileCode2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800 block text-xs truncate">
                      {kmlFileName ? kmlFileName : 'Upload KML Route File (.kml)'}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {kmlRoutes.length > 0 || kmlPlacemarks.length > 0
                        ? `Synced: ${kmlRoutes.length} route(s)${
                            kmlTotalDistanceKm ? ` · ${formatDistanceSpan(kmlTotalDistanceKm)}` : ''
                          }`
                        : 'Syncs fiber route & waypoints with the Sabah Route Map Preview'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => modalKmlInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{kmlFileName ? 'Replace KML' : 'Upload KML'}</span>
                  </button>
                  {kmlFileName && (
                    <button
                      type="button"
                      onClick={handleClearModalKml}
                      className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200 bg-white"
                      title="Remove KML file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {kmlError && (
                <p className="text-[11px] font-semibold text-rose-700">{kmlError}</p>
              )}
              <SabahMap
                mode="route"
                startPoint={routeStart}
                endPoint={routeEnd}
                kmlRoutes={kmlRoutes}
                kmlPlacemarks={kmlPlacemarks}
                kmlFileName={kmlFileName || undefined}
                kmlTotalDistanceKm={kmlTotalDistanceKm}
                routeFocusTrigger={routeFocusTrigger}
                heightClass="h-[240px]"
                title="Sabah Route Map Preview (KML Sync)"
              />
            </div>
          </div>

          {/* Section 2: Milestone Stage Targets & Deadlines */}
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <Layers className="w-4 h-4 text-blue-600" />
                <span>Milestone Deadlines &amp; Civil Quantities ({activeCoreStages.length + customMilestones.length} Stages)</span>
              </div>
              <button
                id="btn-modal-add-milestone-stage"
                type="button"
                onClick={() =>
                  setCustomMilestones((prev) => [
                    ...prev,
                    {
                      id: `modal-stage-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      stage: '',
                      targetQuantity: 10,
                      unit: 'units',
                      targetDeadline: splicingDeadline || getFutureDateStr(45)
                    }
                  ])
                }
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Add Milestone Stage</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Project Start Date */}
              <div>
                <label htmlFor="input-start-date" className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>Project Start Date</span>
                </label>
                <input
                  id="input-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              {/* iii. CTS RFS Date */}
              <div>
                <label htmlFor="input-cts-rfs-date" className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-blue-500" />
                  <span>CTS RFS Date</span>
                </label>
                <input
                  id="input-cts-rfs-date"
                  type="date"
                  value={ctsRfsDate}
                  onChange={(e) => setCtsRfsDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              {/* iv. Actual Completion Date */}
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label htmlFor="input-actual-completion-date" className="font-semibold text-slate-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Actual Completion Date</span>
                  </label>
                  {actualCompletionDate && actualCompletionDate !== '-' && (
                    <button
                      id="btn-modal-completion-not-complete"
                      type="button"
                      onClick={() => setActualCompletionDate('-')}
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200 transition-colors"
                    >
                      Clear (-)
                    </button>
                  )}
                </div>
                <input
                  id="input-actual-completion-date"
                  type="date"
                  value={actualCompletionDate === '-' ? '' : actualCompletionDate}
                  onChange={(e) => setActualCompletionDate(e.target.value || '-')}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Stage 1: Digging Hole */}
              {enabledCoreStages['Digging Hole'] && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">1. Digging Hole</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">Foundation Pits</span>
                      <button
                        type="button"
                        onClick={() => setEnabledCoreStages((prev) => ({ ...prev, 'Digging Hole': false }))}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200 bg-white cursor-pointer"
                        title="Remove Stage 1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Target (Holes)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={holeTarget}
                        onChange={(e) => setHoleTarget(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Stage Deadline
                      </label>
                      <input
                        type="date"
                        value={holeDeadline}
                        onChange={(e) => setHoleDeadline(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Stage 2: Pole Erected */}
              {enabledCoreStages['Pole Erected'] && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">2. Pole Erected</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">Masts / Poles</span>
                      <button
                        type="button"
                        onClick={() => setEnabledCoreStages((prev) => ({ ...prev, 'Pole Erected': false }))}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200 bg-white cursor-pointer"
                        title="Remove Stage 2"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Target (Poles)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={poleTarget}
                        onChange={(e) => setPoleTarget(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Stage Deadline
                      </label>
                      <input
                        type="date"
                        value={poleDeadline}
                        onChange={(e) => setPoleDeadline(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Stage 3: Pole Accessories Installation */}
              {enabledCoreStages['Pole Accessories Installation'] && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">3. Pole Accessories Installation</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">Brackets &amp; Clamps</span>
                      <button
                        type="button"
                        onClick={() => setEnabledCoreStages((prev) => ({ ...prev, 'Pole Accessories Installation': false }))}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200 bg-white cursor-pointer"
                        title="Remove Stage 3"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Target (Sets)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={poleAccessoriesTarget}
                        onChange={(e) => setPoleAccessoriesTarget(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Stage Deadline
                      </label>
                      <input
                        type="date"
                        value={poleAccessoriesDeadline}
                        onChange={(e) => setPoleAccessoriesDeadline(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Stage 4: Cable Laying */}
              {enabledCoreStages['Cable Laying'] && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">4. Cable Laying</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">Fiber Span</span>
                      <button
                        type="button"
                        onClick={() => setEnabledCoreStages((prev) => ({ ...prev, 'Cable Laying': false }))}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200 bg-white cursor-pointer"
                        title="Remove Stage 4"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Target (Meters)
                      </label>
                      <input
                        type="number"
                        min="10"
                        step="50"
                        value={cableTarget}
                        onChange={(e) => setCableTarget(Math.max(10, parseInt(e.target.value) || 10))}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Stage Deadline
                      </label>
                      <input
                        type="date"
                        value={cableDeadline}
                        onChange={(e) => setCableDeadline(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Stage 5: Splicing & Testing Commissioning */}
              {enabledCoreStages['Splicing & Testing Commissioning'] && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">5. Splicing &amp; Testing</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">Closures &amp; Joints</span>
                      <button
                        type="button"
                        onClick={() => setEnabledCoreStages((prev) => ({ ...prev, 'Splicing & Testing Commissioning': false }))}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200 bg-white cursor-pointer"
                        title="Remove Stage 5"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Target (Points)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={splicingTarget}
                        onChange={(e) => setSplicingTarget(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Stage Deadline
                      </label>
                      <input
                        type="date"
                        value={splicingDeadline}
                        onChange={(e) => setSplicingDeadline(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {customMilestones.map((cm, idx) => (
                <div key={cm.id} className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-950">{activeCoreStages.length + 1 + idx}. Additional Task</span>
                    <button
                      type="button"
                      onClick={() => setCustomMilestones((prev) => prev.filter((item) => item.id !== cm.id))}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-rose-600 hover:bg-rose-100 border border-rose-200 bg-white cursor-pointer"
                      title="Remove milestone stage"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                      Stage Name *
                    </label>
                    <input
                      type="text"
                      value={cm.stage}
                      onChange={(e) =>
                        setCustomMilestones((prev) =>
                          prev.map((item) => (item.id === cm.id ? { ...item, stage: e.target.value } : item))
                        )
                      }
                      placeholder="e.g., Manhole Construction"
                      className="w-full bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Target Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={cm.targetQuantity}
                        onChange={(e) =>
                          setCustomMilestones((prev) =>
                            prev.map((item) =>
                              item.id === cm.id
                                ? { ...item, targetQuantity: Math.max(1, parseInt(e.target.value) || 1) }
                                : item
                            )
                          )
                        }
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Unit
                      </label>
                      <input
                        type="text"
                        value={cm.unit}
                        onChange={(e) =>
                          setCustomMilestones((prev) =>
                            prev.map((item) => (item.id === cm.id ? { ...item, unit: e.target.value } : item))
                          )
                        }
                        placeholder="units"
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Deadline
                      </label>
                      <input
                        type="date"
                        value={cm.targetDeadline}
                        onChange={(e) =>
                          setCustomMilestones((prev) =>
                            prev.map((item) =>
                              item.id === cm.id ? { ...item, targetDeadline: e.target.value } : item
                            )
                          )
                        }
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              ))}

            </div>

            {removedCoreStages.length > 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 py-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">
                  Removed stages (click to restore):
                </span>
                {removedCoreStages.map((stg) => {
                  const stageNum = MILESTONE_STAGES.indexOf(stg) + 1;
                  return (
                    <button
                      key={stg}
                      type="button"
                      onClick={() => setEnabledCoreStages((prev) => ({ ...prev, [stg]: true }))}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] font-semibold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-blue-600" />
                      <span>{stageNum}. {stg}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Modal Actions Footer */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              id="btn-submit-new-project"
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-md hover:shadow-lg transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Create & Start Monitoring</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
};
