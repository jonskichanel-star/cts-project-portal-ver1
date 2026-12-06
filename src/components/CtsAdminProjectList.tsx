import React, { useState } from 'react';
import { FinanceUploadedPo, TelecomProject } from '../types';
import { evaluateRfsAlertForProject, getProjectMilestoneStages } from '../utils/alertEngine';
import { computeWorkMilestoneTotals } from '../utils/stageAccumulation';
import {
  computeProjectPoSummary,
  getPoStatusBadgeClass
} from '../utils/poUtils';
import { getProjectStatusMeta } from '../data/projectStatus';
import { getContractorBadgeClass, getContractorTheme } from '../data/contractors';
import { formatWayleaveAuthorities, getEffectiveWayleave, getWayleaveStatusMeta } from '../utils/wayleaveUtils';
import { getLatestEotApplication, getLatestApprovedEot } from '../utils/eotUtils';
import {
  Layers,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Pencil,
  ClipboardCheck,
  AlertTriangle,
  RotateCcw,
  Download,
  Presentation,
  Trash2,
  X
} from 'lucide-react';

interface CtsAdminProjectListProps {
  projects: TelecomProject[];
  totalCount: number;
  groupedProjects: Record<string, TelecomProject[]> | null;
  financePos?: FinanceUploadedPo[];
  dashboardTitle?: string;
  showDivisionBadge?: boolean;
  onLinkFinancePo?: (projectId: string, financePoId: string) => void;
  onOpenDetails: (project: TelecomProject) => void;
  onEditProject: (project: TelecomProject) => void;
  onDeleteProject?: (project: TelecomProject) => void;
  onOpenDailyUpdate: (project: TelecomProject) => void;
  onOpenAddProject?: () => void;
  onOpenSlidePresentation?: () => void;
  onResetFilters: () => void;
  filterBar?: React.ReactNode;
}

export const CtsAdminProjectList: React.FC<CtsAdminProjectListProps> = ({
  projects,
  totalCount,
  groupedProjects,
  dashboardTitle = 'CTS Project List',
  showDivisionBadge = false,
  onOpenDetails,
  onEditProject,
  onDeleteProject,
  onOpenDailyUpdate,
  onOpenSlidePresentation,
  onResetFilters,
  filterBar
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [pendingDeleteProject, setPendingDeleteProject] = useState<TelecomProject | null>(null);

  const handleExportCsv = () => {
    if (projects.length === 0) return;

    const escapeCsv = (value: unknown): string => {
      const str = String(value ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Division',
      'Project Code',
      'Project Name',
      'Project Type',
      'Sabah District',
      'Site Address',
      'Description',
      'Client / Operator',
      'Contractor',
      'Lead Technician',
      'Project Status',
      'Delivery Health',
      'Overall Milestone Progress (%)',
      'Completed Stages',
      'Milestone Stage Breakdown',
      'Wayleave Stage',
      'Wayleave Progress (%)',
      'Wayleave Authority',
      'Wayleave Ref No.',
      'Wayleave Actual Approval Date',
      'PO Status',
      'PO Number',
      'PO Date',
      'SOF Date',
      'Base PO Value',
      'Active VO Count',
      'VO Total Value',
      'Total PO Issuance (PO + VO)',
      'PO Progress',
      'Start Date',
      'CTS RFS Date',
      'Actual Completion Date',
      'RFS Alert',
      'Start Coordinates (Lat, Lng)',
      'End Coordinates (Lat, Lng)',
      'Last Sync'
    ];

    const rows = projects.map((project) => {
      const poSummary = computeProjectPoSummary(project);
      const milestoneTotals = computeWorkMilestoneTotals(project);
      const rfsAlert = evaluateRfsAlertForProject(project);
      const wayleave = getEffectiveWayleave(project);
      const stages = getProjectMilestoneStages(project);
      const stageBreakdown = stages
        .map((stg) => {
          const m = project.milestones[stg];
          if (!m) return `${stg}: 0%`;
          return `${stg}: ${m.completedQuantity}/${m.targetQuantity} ${m.unit} (${m.percentage}%) [Due ${m.targetDeadline}]`;
        })
        .join(' | ');

      const startCoords = project.startCoordinates || project.coordinates;
      const endCoords = project.endCoordinates || project.coordinates;
      const rfsAlertText = rfsAlert
        ? `${rfsAlert.label} (${
            rfsAlert.daysRemaining < 0
              ? `${Math.abs(rfsAlert.daysRemaining)}d overdue`
              : rfsAlert.daysRemaining === 0
              ? 'Due today'
              : `${rfsAlert.daysRemaining}d left`
          })`
        : 'Normal';

      return [
        project.dashboardDivision === 'cts-network' ? 'CTS Project (Network)' : 'CTS Project',
        project.code,
        project.name,
        project.projectType || '',
        project.region,
        project.siteAddress || '',
        project.description || '',
        project.clientOperator || '',
        project.contractor,
        project.leadTechnician,
        project.projectStatus || '',
        project.status,
        milestoneTotals.totalCompletionPercentage,
        `${milestoneTotals.completedStagesCount}/${milestoneTotals.totalStagesCount}`,
        stageBreakdown,
        wayleave.wayleaveStatus,
        wayleave.progressPercentage,
        formatWayleaveAuthorities(wayleave),
        wayleave.referenceNo || '',
        wayleave.actualApprovalDate || '',
        poSummary.poStatus,
        project.poNumber || '',
        project.poDate || '',
        project.sofDate || '',
        poSummary.formattedBase,
        poSummary.activeVoCount,
        poSummary.formattedVoTotal,
        poSummary.formattedTotal,
        project.poProgress || '',
        project.startDate || '',
        project.ctsRfsDate || '',
        project.actualCompletionDate || '-',
        rfsAlertText,
        startCoords ? `${startCoords.lat}, ${startCoords.lng}` : '',
        endCoords ? `${endCoords.lat}, ${endCoords.lng}` : '',
        project.lastSyncAt || ''
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csvContent = `\uFEFF${[headers.map(escapeCsv).join(','), ...rows].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cts-project-list-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderProjectRow = (project: TelecomProject) => {
    const poSummary = computeProjectPoSummary(project);
    const milestoneTotals = computeWorkMilestoneTotals(project);
    const rfsAlert = evaluateRfsAlertForProject(project);
    const statusMeta = getProjectStatusMeta(project.projectStatus);
    const wayleave = getEffectiveWayleave(project);
    const wlMeta = getWayleaveStatusMeta(wayleave.wayleaveStatus);

    return (
      <tr
        key={project.id}
        className={`min-h-[48px] odd:bg-white even:bg-[#F7F9FC] hover:bg-teal-50/55 transition-colors duration-150 ${
          rfsAlert?.severity === 'critical'
            ? 'border-l-2 border-l-rose-500'
            : rfsAlert?.severity === 'warning'
            ? 'border-l-2 border-l-amber-400'
            : ''
        }`}
      >
        {/* Project Code */}
        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
          <button
            type="button"
            onClick={() => onOpenDetails(project)}
            className="text-left group cursor-pointer space-y-1"
          >
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-[#0F1B2D] group-hover:bg-[#0F766E] text-white font-mono text-[11px] font-semibold tracking-wide transition-colors">
                {project.code}
              </span>
            </div>
            {(showDivisionBadge || rfsAlert) && (
              <div className="flex items-center gap-1 flex-wrap">
                {showDivisionBadge && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                      project.dashboardDivision === 'cts-network'
                        ? 'bg-teal-50 text-teal-800 border-teal-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {project.dashboardDivision === 'cts-network' ? 'Network' : 'Master'}
                  </span>
                )}
                {rfsAlert && (
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                      rfsAlert.severity === 'critical'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        rfsAlert.severity === 'critical' ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                    />
                    <span>{rfsAlert.severity === 'critical' ? 'Critical' : 'Major'}</span>
                  </span>
                )}
              </div>
            )}
          </button>
        </td>

        {/* Project Name */}
        <td className="px-3 py-2.5 align-middle min-w-[240px] max-w-[310px] whitespace-normal">
          <button
            type="button"
            onClick={() => onOpenDetails(project)}
            className="text-left group cursor-pointer w-full"
          >
            <p className="text-[13px] font-semibold text-slate-900 group-hover:text-[#0F766E] leading-snug break-words transition-colors duration-150">
              {project.name}
            </p>
            {project.siteAddress && (
              <span className="text-[11px] text-slate-500 line-clamp-1 mt-0.5 block">
                {project.siteAddress}
              </span>
            )}
          </button>
        </td>

        {/* Project Type */}
        <td className="px-2.5 py-2.5 align-middle whitespace-nowrap">
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
            {project.projectType}
          </span>
        </td>

        {/* District */}
        <td className="px-2.5 py-2.5 align-middle whitespace-nowrap">
          <span className="text-[12.5px] font-medium text-slate-700">{project.region}</span>
        </td>

        {/* Contractor */}
        <td className="px-2.5 py-2.5 align-middle whitespace-nowrap">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11.5px] font-bold border ${getContractorBadgeClass(
              project.contractor
            )}`}
          >
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full shrink-0 ${getContractorTheme(project.contractor).dotClass}`}
            />
            <span>{project.contractor}</span>
          </span>
          {project.leadTechnician && (
            <div className="text-[11px] text-slate-500 mt-1">{project.leadTechnician}</div>
          )}
        </td>

        {/* Project Status & Wayleave */}
        <td className="px-2.5 py-2.5 align-middle whitespace-nowrap">
          {project.projectStatus ? (
            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${statusMeta.badgeClass}`}>
              {project.projectStatus}
            </span>
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
          <div className="mt-1 text-[11px] font-medium flex items-center gap-1 tabular-nums">
            <span className="text-slate-400">WL:</span>
            <span className={wlMeta.textClass}>{wlMeta.shortLabel}</span>
            <span className="text-slate-400">({wayleave.progressPercentage}%)</span>
          </div>
        </td>

        {/* PO Status & Total PO+VO Value */}
        <td className="px-2.5 py-2.5 align-middle">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border ${getPoStatusBadgeClass(poSummary.poStatus)}`}>
              {poSummary.poStatus}
            </span>
            {poSummary.activeVoCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                +{poSummary.activeVoCount} VO
              </span>
            )}
          </div>
          <div className="text-[12px] font-bold text-slate-900 mt-1 whitespace-nowrap tabular-nums">
            {poSummary.formattedTotal}
          </div>
          <div className="mt-1 space-y-0.5">
            <div className="text-[11px] font-mono font-semibold text-slate-700 whitespace-nowrap">
              PO: {project.poNumber || '-'}
            </div>
            {project.poDate && (
              <div className="text-[10.5px] font-mono text-slate-500 whitespace-nowrap">
                PO Date: {project.poDate}
              </div>
            )}
            {project.poVendor && (
              <div className="text-[10.5px] text-slate-500 whitespace-nowrap">
                Vendor: {project.poVendor}
              </div>
            )}
          </div>
          {project.sofDate && (
            <div className="text-[10.5px] font-mono font-medium text-[#0F766E] whitespace-nowrap">
              SOF: {project.sofDate}
            </div>
          )}
          {project.poProgress && (
            <div
              className="text-[10.5px] font-medium text-amber-800 max-w-[180px] truncate mt-0.5"
              title={`Main PO Progress: ${project.poProgress}`}
            >
              PO Prog: {project.poProgress}
            </div>
          )}
          {poSummary.voPos.some((v) => v.voProgress) && (
            <div
              className="text-[10.5px] font-medium text-slate-600 max-w-[180px] truncate mt-0.5"
              title={poSummary.voPos
                .filter((v) => v.voProgress)
                .map((v, i) => `VO #${i + 1} (${v.voPoNumber}): ${v.voProgress}`)
                .join(' | ')}
            >
              VO Prog: {poSummary.voPos.find((v) => v.voProgress)?.voProgress}
            </div>
          )}
        </td>

        {/* CTS RFS Date */}
        <td className="px-2.5 py-2.5 align-middle whitespace-nowrap">
          {(() => {
            const latestEot = getLatestEotApplication(project);
            const approvedEot = getLatestApprovedEot(project);
            const approvedNewRfs =
              project.approvedEotRfsDate || approvedEot?.approvedNewRfsDate || approvedEot?.requestedNewRfsDate;
            return (
              <>
                <div className={`text-[12.5px] font-semibold font-mono tabular-nums ${approvedNewRfs ? 'text-emerald-700' : 'text-slate-900'}`}>
                  {approvedNewRfs || project.ctsRfsDate || '-'}
                </div>
                {approvedNewRfs && (
                  <div className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded inline-block mt-0.5">
                    EOT Approved
                  </div>
                )}
                {latestEot && latestEot.status === 'Pending CTS Approval' && (
                  <div className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded inline-block mt-0.5">
                    EOT Pending
                  </div>
                )}
                {rfsAlert && (
                  <div className={`text-[11px] font-semibold mt-0.5 tabular-nums ${rfsAlert.severity === 'critical' ? 'text-rose-600' : 'text-amber-600'}`}>
                    {rfsAlert.daysRemaining < 0
                      ? `${Math.abs(rfsAlert.daysRemaining)}d overdue`
                      : rfsAlert.daysRemaining === 0
                      ? 'Due today'
                      : `${rfsAlert.daysRemaining}d left`}
                  </div>
                )}
              </>
            );
          })()}
        </td>

        {/* Milestone % */}
        <td className="px-2.5 py-2.5 align-middle whitespace-nowrap">
          <div className="flex items-center gap-2">
            <div className="w-14 h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  milestoneTotals.totalCompletionPercentage >= 100
                    ? 'bg-emerald-500'
                    : 'bg-[#14B8A6]'
                }`}
                style={{ width: `${milestoneTotals.totalCompletionPercentage}%` }}
              />
            </div>
            <span className="text-xs font-bold text-slate-800 tabular-nums">
              {milestoneTotals.totalCompletionPercentage}%
            </span>
          </div>
        </td>

        {/* Actions */}
        <td className="px-3 py-2.5 align-middle text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenDetails(project)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-[#14B8A6] text-slate-700 hover:text-[#0F766E] text-xs font-semibold inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer"
              title="Open Project Detail"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Detail</span>
            </button>
            <button
              type="button"
              onClick={() => onEditProject(project)}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 inline-flex items-center transition-colors duration-150 cursor-pointer"
              title="Edit Project Record"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenDailyUpdate(project)}
              className="p-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 inline-flex items-center transition-colors duration-150 cursor-pointer"
              title="Log Daily Work Update"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
            </button>
            {onDeleteProject && (
              <button
                id={`btn-delete-project-${project.id}`}
                type="button"
                onClick={() => setPendingDeleteProject(project)}
                className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white inline-flex items-center transition-colors duration-150 cursor-pointer"
                title="Delete Project"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div
      id="cts-project-list"
      className="solid-surface text-slate-900 overflow-hidden"
    >
      {/* Solid Header Bar */}
      <div className="px-5 py-4 bg-[#F7F9FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-9 h-9 rounded-xl bg-[#0F1B2D] text-[#14B8A6] flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[15px] font-semibold text-slate-900 tracking-tight">
                {dashboardTitle}
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-[#0F766E] border border-teal-200 tabular-nums">
                {projects.length} of {totalCount} project{totalCount !== 1 ? 's' : ''}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any project row or Detail button to inspect timelines, handover documents, and daily work logs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenSlidePresentation && (
            <button
              id="btn-cts-list-generate-presentation"
              type="button"
              onClick={onOpenSlidePresentation}
              className="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              title="Generate PowerPoint slide presentation with Project Type filter"
            >
              <Presentation className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Generate Slide Presentation</span>
            </button>
          )}

          <button
            id="btn-cts-export-csv"
            type="button"
            onClick={handleExportCsv}
            disabled={projects.length === 0}
            className="h-9 px-3.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            title="Download filtered site details as CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Collapse</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Expand</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Unified Search & Filters Bar (rendered inside the same card) */}
      {isExpanded && filterBar}

      {/* Solid Table Body with Sticky Header & Zebra Rows */}
      {isExpanded && (
        projects.length === 0 ? (
          <div className="p-12 text-center bg-white">
            <Layers className="w-9 h-9 text-slate-300 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-slate-800">
              {totalCount === 0
                ? 'No projects in CTS Project Live Dashboard'
                : 'No matching telecom projects found'}
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              {totalCount === 0
                ? 'Use the Add Project button in the top navigation bar to register your first telecom site corridor.'
                : 'Try adjusting your search keywords, Project Type, Contractor, or District filters.'}
            </p>
            {totalCount > 0 && (
              <div className="flex items-center justify-center gap-2.5 mt-4">
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="h-9 px-4 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[680px] overflow-y-auto bg-white">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#F7F9FC] shadow-[inset_0_-1px_0_#E2E8F0]">
                <tr className="text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-500">
                  <th className="px-3 py-2.5 whitespace-nowrap">Project Code</th>
                  <th className="px-3 py-2.5 min-w-[240px] max-w-[310px]">Project Name</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Project Type</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">District</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Contractor</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">PO &amp; Value</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">RFS Date</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Progress</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-[13px]">
                {groupedProjects
                  ? (Object.entries(groupedProjects) as [string, TelecomProject[]][]).map(
                      ([groupName, groupItems]) => (
                        <React.Fragment key={groupName}>
                          <tr className="bg-slate-100/90">
                            <td colSpan={10} className="px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-slate-900">{groupName}</span>
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-slate-700 border border-slate-200 tabular-nums">
                                  {groupItems.length} project{groupItems.length !== 1 ? 's' : ''}
                                </span>
                              </div>
                            </td>
                          </tr>
                          {groupItems.map((proj) => renderProjectRow(proj))}
                        </React.Fragment>
                      )
                    )
                  : projects.map((proj) => renderProjectRow(proj))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Delete Project Confirmation Modal */}
      {pendingDeleteProject && onDeleteProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1424]/70 backdrop-blur-sm p-4"
          onClick={() => setPendingDeleteProject(null)}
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
                    This action removes the site from all dashboards &amp; cloud sync.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteProject(null)}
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
                    {pendingDeleteProject.code}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {pendingDeleteProject.region} · {pendingDeleteProject.contractor}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900">{pendingDeleteProject.name}</p>
              </div>
              <p className="text-[11px] text-slate-500">
                Any linked Finance PO will automatically be unlinked so it can be reused.
              </p>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                id="btn-cancel-delete-project"
                type="button"
                onClick={() => setPendingDeleteProject(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-delete-project"
                type="button"
                onClick={() => {
                  const target = pendingDeleteProject;
                  setPendingDeleteProject(null);
                  onDeleteProject(target);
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
