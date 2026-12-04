import React from 'react';
import { 
  TelecomProject, 
  MilestoneStage,
  StandardMilestoneStage
} from '../types';
import { 
  Camera, 
  User, 
  MapPin, 
  Calendar, 
  PlusCircle,
  ChevronRight,
  Building,
  Receipt,
  Edit2
} from 'lucide-react';
import { getProjectTypeMeta } from '../data/projectTypes';
import { getContractorBadgeClass } from '../data/contractors';
import { PROJECT_STATUS_METAS } from '../data/projectStatus';
import { getProjectStartEnd } from './SabahMap';
import { calculateDistanceKm, formatDistanceSpan } from '../utils/geo';
import { computeWorkMilestoneTotals } from '../utils/stageAccumulation';
import { evaluateRfsAlertForProject, getProjectMilestoneStages } from '../utils/alertEngine';
import { computeProjectPoSummary, getPoStatusBadgeClass, getPoProgressBadgeClass } from '../utils/poUtils';

interface ProjectCardProps {
  project: TelecomProject;
  onOpenDetails: (project: TelecomProject) => void;
  onOpenDailyUpdate: (project: TelecomProject) => void;
  onEditProject?: (project: TelecomProject) => void;
  onSelectStagePhoto?: (project: TelecomProject, stage: MilestoneStage) => void;
}

const STAGE_CONFIG: Record<StandardMilestoneStage, { iconColor: string; barColor: string; shortLabel: string }> = {
  'Digging Hole': {
    iconColor: 'text-amber-700',
    barColor: 'bg-amber-600',
    shortLabel: 'Digging Hole'
  },
  'Pole Erected': {
    iconColor: 'text-blue-700',
    barColor: 'bg-blue-600',
    shortLabel: 'Pole Erected'
  },
  'Pole Accessories Installation': {
    iconColor: 'text-sky-700',
    barColor: 'bg-sky-600',
    shortLabel: 'Pole Accessories'
  },
  'Cable Laying': {
    iconColor: 'text-emerald-700',
    barColor: 'bg-emerald-600',
    shortLabel: 'Cable Laying'
  },
  'Splicing & Testing Commissioning': {
    iconColor: 'text-purple-700',
    barColor: 'bg-purple-600',
    shortLabel: 'Splicing & Test'
  }
};

export const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  onOpenDetails,
  onOpenDailyUpdate,
  onEditProject
}) => {
  // Active milestone stages for this project
  const stagesList: MilestoneStage[] = getProjectMilestoneStages(project);

  const milestoneTotals = computeWorkMilestoneTotals(project);
  const rfsAlert = evaluateRfsAlertForProject(project);
  const isCriticalCard = rfsAlert?.label === 'CRITICAL';
  const isMajorCard = !isCriticalCard && rfsAlert?.label === 'MAJOR';

  return (
    <div className={`bg-white rounded-xl border transition-all duration-200 flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md ${
      isCriticalCard
        ? 'border-rose-300 ring-1 ring-rose-200' 
        : isMajorCard
        ? 'border-amber-300 ring-1 ring-amber-100'
        : 'border-slate-200 hover:border-slate-300'
    }`}>
      
      {/* Card Header */}
      <div className="p-5 border-b border-slate-100">
        
        {/* RFS Target 30d MAJOR / 14d CRITICAL Alert Banner */}
        {rfsAlert && (
          <div className={`mb-2.5 px-3 py-1.5 rounded-md border text-xs flex items-center justify-between gap-2 ${
            rfsAlert.label === 'CRITICAL'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}>
            <div className="flex items-center gap-2 min-w-0">
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-black tracking-wider shrink-0 text-white ${
                rfsAlert.label === 'CRITICAL' ? 'bg-rose-600' : 'bg-amber-600'
              }`}>
                {rfsAlert.label}
              </span>
              <span className="font-semibold truncate">
                {rfsAlert.daysRemaining < 0
                  ? `RFS ${Math.abs(rfsAlert.daysRemaining)}d overdue (${rfsAlert.rfsDate})`
                  : rfsAlert.daysRemaining === 0
                  ? `RFS Date is TODAY (${rfsAlert.rfsDate})`
                  : `${rfsAlert.daysRemaining}d before RFS Target (${rfsAlert.rfsDate})`}
              </span>
            </div>
          </div>
        )}

        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-900 text-white font-mono tracking-wider">
                {project.code}
              </span>
              {project.projectType && (
                <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                  getProjectTypeMeta(project.projectType).badgeClass
                }`}>
                  {project.projectType}
                </span>
              )}
              {project.clientOperator && (
                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                  {project.clientOperator}
                </span>
              )}
              {project.projectStatus && (
                <span className={`px-2 py-0.5 rounded text-[11px] font-bold border flex items-center gap-1 ${
                  PROJECT_STATUS_METAS[project.projectStatus]?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PROJECT_STATUS_METAS[project.projectStatus]?.dotClass || 'bg-slate-500'}`} />
                  <span>{project.projectStatus}</span>
                </span>
              )}
            </div>
            <h3 
              onClick={() => onOpenDetails(project)}
              className="text-base font-bold text-slate-900 cursor-pointer hover:text-blue-600 transition-colors line-clamp-1"
            >
              {project.name}
            </h3>
            {project.description && (
              <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed font-normal">
                {project.description}
              </p>
            )}
          </div>

          {/* Status Badge */}
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${
            project.status === 'Critical Overdue'
              ? 'bg-rose-100 text-rose-800 border border-rose-200 animate-pulse'
              : project.status === 'Delayed'
              ? 'bg-amber-100 text-amber-800 border border-amber-200'
              : project.status === 'Completed'
              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              : 'bg-blue-100 text-blue-800 border border-blue-200'
          }`}>
            {project.status}
          </span>
        </div>

        {/* Location & Contractor Lead */}
        <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 mt-2.5">
          <div className="flex items-center gap-1.5 truncate">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{project.region}</span>
          </div>
          <div className="flex items-center gap-1.5 truncate">
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate font-medium">{project.leadTechnician}</span>
          </div>
        </div>

        {/* Contractor & PO Details */}
        <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border truncate ${
              getContractorBadgeClass(project.contractor)
            }`}>
              {project.contractor}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0 font-mono text-[11px] text-slate-700">
            <Receipt className="w-3 h-3 text-slate-400" />
            <span className="font-semibold">{project.poNumber || 'N/A'}</span>
          </div>
        </div>

        {/* PO Value (Total PO Issuance incl. +VO PO, Status & Date PO) & Dates */}
        {(() => {
          const poSummary = computeProjectPoSummary(project);
          return (
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
              <div>
                <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                  <span className="text-slate-400 text-[10px] uppercase font-semibold">
                    {poSummary.voCount > 0 ? 'PO Issuance' : 'PO Value'}
                  </span>
                  <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${getPoStatusBadgeClass(poSummary.poStatus)}`}>
                    {poSummary.poStatus}
                  </span>
                </div>
                <span className={`font-bold ${poSummary.isCancelled ? 'text-rose-700' : 'text-slate-800'}`}>
                  {poSummary.formattedTotal}
                </span>
                {project.poDate && (
                  <span className="block text-[9.5px] text-slate-500 font-mono">
                    PO Date: {project.poDate}
                  </span>
                )}
                {project.sofDate && (
                  <span className="block text-[9.5px] text-blue-700 font-mono font-semibold">
                    SOF Date: {project.sofDate}
                  </span>
                )}
                {poSummary.voCount > 0 && !poSummary.isCancelled && (
                  <span className="block text-[9.5px] font-semibold text-indigo-700">
                    +{poSummary.activeVoCount} VO PO ({poSummary.formattedVoTotal})
                  </span>
                )}
              </div>
              <div className="text-right">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                  {project.ctsRfsDate ? 'CTS RFS Date' : 'Actual Comp.'}
                </span>
                <span className={`font-semibold ${project.ctsRfsDate ? 'text-blue-700 font-bold' : 'text-slate-800'}`}>
                  {project.ctsRfsDate || project.actualCompletionDate || project.targetEndDate}
                </span>
              </div>
              {project.poProgress && (
                <div className="col-span-2 pt-1 border-t border-slate-200/70">
                  <span
                    className={`inline-block w-full truncate px-1.5 py-0.5 rounded text-[9.5px] font-semibold border ${getPoProgressBadgeClass(
                      project.poProgress
                    )}`}
                    title={project.poProgress}
                  >
                    PO Progress: {project.poProgress}
                  </span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Start & End GPS Coordinates Strip */}
        {(() => {
          const { start, end, hasDistinctEnd } = getProjectStartEnd(project);
          const distKm = calculateDistanceKm(start, end);
          return (
            <div className="mt-2 bg-slate-50/80 border border-slate-100 rounded-lg px-2.5 py-1.5 text-[10px] font-mono space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-emerald-700 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block" />
                  START:
                </span>
                <span className="text-slate-700 truncate">{start.lat.toFixed(4)}, {start.lng.toFixed(4)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-rose-700 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 inline-block" />
                  END:
                </span>
                <span className="text-slate-700 truncate">
                  {end.lat.toFixed(4)}, {end.lng.toFixed(4)}
                  {hasDistinctEnd && <span className="text-blue-600 font-sans font-semibold ml-1">({formatDistanceSpan(distKm)})</span>}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Overall Progress Bar */}
        <div className="mt-3.5">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-semibold text-slate-700">Total Project Completion</span>
            <span className="font-bold text-slate-900">{project.overallProgress}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div 
              className={`h-full rounded-full transition-all duration-500 ${
                project.overallProgress === 100
                  ? 'bg-emerald-500'
                  : rfsAlert?.label === 'CRITICAL'
                  ? 'bg-rose-500'
                  : rfsAlert?.label === 'MAJOR'
                  ? 'bg-amber-500'
                  : 'bg-blue-600'
              }`}
              style={{ width: `${project.overallProgress}%` }}
            />
          </div>
        </div>

      </div>

      {/* 5 Detail Work Stages Progress Breakdown */}
      <div className="p-5 space-y-3 bg-slate-50/50">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Work Stages Milestone Progress
          </p>
          <span
            className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200"
            title={`Sum of all ${stagesList.length} work milestone stages: ${milestoneTotals.sumPercentages}% / ${milestoneTotals.maxPossibleSum}%`}
          >
            Total: {milestoneTotals.totalCompletionPercentage}% ({milestoneTotals.sumPercentages}/{milestoneTotals.maxPossibleSum}%)
          </span>
        </div>

        {stagesList.map((stageName) => {
          const m = project.milestones[stageName];
          if (!m) return null;

          const isDone = m.percentage >= 100;
          const config = STAGE_CONFIG[stageName as StandardMilestoneStage] || {
            iconColor: 'text-cyan-700',
            barColor: 'bg-cyan-600',
            shortLabel: stageName
          };

          return (
            <div key={stageName} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={`w-2 h-2 rounded-full ${isDone ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  <span className="font-medium text-slate-800 truncate">{config.shortLabel}</span>
                  <span className="text-slate-400 text-[11px]">
                    ({m.completedQuantity}/{m.targetQuantity} {m.unit})
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`font-semibold ${isDone ? 'text-emerald-600' : 'text-slate-900'}`}>
                    {m.percentage}%
                  </span>
                </div>
              </div>

              {/* Individual Stage Bar */}
              <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all duration-300 ${
                    isDone ? 'bg-emerald-500' : config.barColor
                  }`}
                  style={{ width: `${m.percentage}%` }}
                />
              </div>

              {/* Deadline Subtext */}
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Due: {m.targetDeadline}</span>
                {m.actualCompletionDate && (
                  <span className="text-emerald-600 font-medium">Completed {m.actualCompletionDate}</span>
                )}
              </div>
            </div>
          );
        })}

        {/* Photo Uploads Preview Row */}
        {project.photos && project.photos.length > 0 && (
          <div className="pt-2 border-t border-slate-200/70">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span className="flex items-center gap-1 font-medium">
                <Camera className="w-3.5 h-3.5 text-slate-400" />
                <span>Site Photos ({project.photos.length})</span>
              </span>
              <button
                onClick={() => onOpenDetails(project)}
                className="text-blue-600 hover:text-blue-700 font-medium text-[11px]"
              >
                View all
              </button>
            </div>
            
            <div className="flex gap-2 overflow-x-auto pb-1">
              {project.photos.slice(0, 3).map((photo) => (
                <div 
                  key={photo.id}
                  onClick={() => onOpenDetails(project)}
                  className="relative w-14 h-14 rounded-lg overflow-hidden border border-slate-200 shrink-0 cursor-pointer group"
                >
                  <img 
                    src={photo.url} 
                    alt={photo.caption} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    referrerPolicy="no-referrer"
                  />
                  {photo.offlineQueued && (
                    <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-500" title="Queued offline" />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Card Action Footer */}
      <div className="p-3.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2">
        <button
          id={`btn-details-${project.id}`}
          onClick={() => onOpenDetails(project)}
          className="flex-1 py-1.5 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors flex items-center justify-center gap-1.5"
        >
          <span>Oversight Details</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        {onEditProject && (
          <button
            id={`btn-edit-project-${project.id}`}
            type="button"
            onClick={() => onEditProject(project)}
            title="Edit project details"
            className="py-1.5 px-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 hover:border-amber-300 transition-colors flex items-center gap-1 shrink-0"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        )}

        <button
          id={`btn-quick-update-${project.id}`}
          onClick={() => onOpenDailyUpdate(project)}
          className="py-1.5 px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors flex items-center gap-1.5 shrink-0 shadow-xs"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Update</span>
        </button>
      </div>

    </div>
  );
};
