import React, { useRef, useState } from 'react';
import { 
  Search, 
  MapPin, 
  Filter, 
  Layers, 
  X, 
  AlertTriangle, 
  RotateCcw, 
  Plus, 
  Tag,
  Activity,
  Building2,
  Check
} from 'lucide-react';
import { FilterState, GroupByOption, ProjectStatusChoice } from '../types';
import { PROJECT_TYPES_LIST, addCustomProjectType, derivePrefixFromTypeName } from '../data/projectTypes';
import { CONTRACTOR_CHOICES, addCustomContractor, getContractorBadgeClass, getContractorTheme } from '../data/contractors';
import { PROJECT_STATUS_OPTIONS } from '../data/projectStatus';

interface ProjectFiltersProps {
  filters: FilterState;
  onFilterChange: (newFilters: FilterState) => void;
  regions: string[];
  technicians?: string[];
  projectTypes?: string[];
  contractors?: string[];
  onAddProjectType?: (input: { name: string; prefix?: string; description?: string }) => { meta: { type: string } };
  onAddContractor?: (name: string) => { contractorName: string };
  totalResultsCount: number;
  totalAlertsCount: number;
  onOpenAddProject?: () => void;
}

export const ProjectFilters: React.FC<ProjectFiltersProps> = ({
  filters,
  onFilterChange,
  regions,
  projectTypes = PROJECT_TYPES_LIST as unknown as string[],
  contractors = CONTRACTOR_CHOICES as unknown as string[],
  onAddProjectType,
  onAddContractor,
  totalResultsCount,
  totalAlertsCount,
  onOpenAddProject
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [quickAddMode, setQuickAddMode] = useState<'none' | 'type' | 'contractor'>('none');
  const [newTypeName, setNewTypeName] = useState<string>('');
  const [newTypePrefix, setNewTypePrefix] = useState<string>('');
  const [newContractorName, setNewContractorName] = useState<string>('');

  const handleSaveNewType = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTypeName.trim();
    if (!trimmed) return;
    const res = onAddProjectType
      ? onAddProjectType({ name: trimmed, prefix: newTypePrefix.trim() || undefined })
      : addCustomProjectType({ name: trimmed, prefix: newTypePrefix.trim() || undefined });
    setNewTypeName('');
    setNewTypePrefix('');
    setQuickAddMode('none');
    if (res?.meta?.type) {
      onFilterChange({ ...filters, projectType: res.meta.type });
    }
  };

  const handleSaveNewContractor = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newContractorName.trim();
    if (!trimmed) return;
    const res = onAddContractor
      ? onAddContractor(trimmed)
      : addCustomContractor(trimmed);
    setNewContractorName('');
    setQuickAddMode('none');
    if (res?.contractorName) {
      onFilterChange({ ...filters, contractor: res.contractorName });
    }
  };

  const handleTextSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFilterChange({ ...filters, search: e.target.value });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = filters.search.trim();
    if (!trimmed) {
      searchInputRef.current?.focus();
      return;
    }
    if (trimmed !== filters.search) {
      onFilterChange({ ...filters, search: trimmed });
    }
    const listEl = document.getElementById('cts-project-list') || document.getElementById('cts-projects-grid');
    if (listEl) {
      listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleRegionSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFilterChange({ ...filters, region: e.target.value });
  };

  const handleProjectTypeSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFilterChange({ ...filters, projectType: e.target.value });
  };

  const handleContractorSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFilterChange({ ...filters, contractor: e.target.value });
  };

  const handleStatusSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFilterChange({ ...filters, status: e.target.value });
  };

  const handleProjectStatusSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFilterChange({ ...filters, projectStatus: e.target.value as ProjectStatusChoice | '' });
  };

  const handleGroupByChange = (groupBy: GroupByOption) => {
    onFilterChange({ ...filters, groupBy });
  };

  const toggleAlertsOnly = () => {
    onFilterChange({ ...filters, hasAlertsOnly: !filters.hasAlertsOnly });
  };

  const handleResetFilters = () => {
    onFilterChange({
      search: '',
      region: '',
      contractor: '',
      technician: '',
      projectType: '',
      projectStatus: '',
      date: '',
      status: '',
      hasAlertsOnly: false,
      groupBy: 'none'
    });
  };

  const hasActiveFilters = 
    filters.search !== '' || 
    filters.region !== '' || 
    Boolean(filters.contractor) ||
    Boolean(filters.projectType) ||
    Boolean(filters.projectStatus) ||
    filters.status !== '' ||
    filters.hasAlertsOnly;

  return (
    <div className="solid-surface text-slate-900 p-5 mb-6 space-y-4">
      {/* Top Row: Search Bar + Search Button (40px high) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2.5 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              id="input-filter-search"
              type="text"
              placeholder="Search by project code, site name, type, contractor, or address..."
              value={filters.search}
              onChange={handleTextSearch}
              className="w-full h-10 pl-10 pr-9 bg-[#F7F9FC] border border-slate-200 rounded-xl text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, search: '' })}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors duration-150"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            id="btn-cts-admin-search"
            type="submit"
            className="h-10 px-5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold shadow-xs transition-colors duration-150 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>
        </form>

        {onOpenAddProject && (
          <button
            id="btn-add-project-filterbar"
            onClick={onOpenAddProject}
            className="h-10 px-4 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold shadow-xs transition-colors duration-150 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Project</span>
          </button>
        )}
      </div>

      {/* Filter Dropdowns Row: 5 Uniform 40px Dropdowns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* District Filter */}
        <div className="min-w-0">
          <label
            htmlFor="filter-region-select"
            className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5"
          >
            <MapPin className="w-3 h-3 text-slate-400" />
            <span>District (Sabah)</span>
          </label>
          <select
            id="filter-region-select"
            value={filters.region}
            onChange={handleRegionSelect}
            className="w-full h-10 bg-[#F7F9FC] border border-slate-200 rounded-xl px-3 text-[13px] text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
          >
            <option value="">All Districts ({regions.length})</option>
            {regions.map((reg) => (
              <option key={reg} value={reg}>
                {reg}
              </option>
            ))}
          </select>
        </div>

        {/* Project Type Filter */}
        <div className="min-w-0">
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="filter-type-select"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1"
            >
              <Tag className="w-3 h-3 text-[#0D9488]" />
              <span>Project Type</span>
            </label>
            <button
              id="btn-filter-add-project-type"
              type="button"
              onClick={() => setQuickAddMode(quickAddMode === 'type' ? 'none' : 'type')}
              className="text-[11px] font-semibold text-[#0F766E] hover:text-teal-900 hover:bg-teal-50 px-1.5 py-0.5 rounded-md flex items-center gap-0.5 transition-colors duration-150 cursor-pointer"
              title="Add new Project Type"
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          </div>
          <select
            id="filter-type-select"
            value={filters.projectType || ''}
            onChange={handleProjectTypeSelect}
            className="w-full h-10 bg-[#F7F9FC] border border-slate-200 rounded-xl px-3 text-[13px] text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
          >
            <option value="">All Types ({projectTypes.length})</option>
            {projectTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {/* Contractor Organization Filter */}
        <div className="min-w-0">
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="filter-contractor-select"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1"
            >
              <Building2 className="w-3 h-3 text-slate-500" />
              <span>Contractor Org</span>
            </label>
            <button
              id="btn-filter-add-contractor"
              type="button"
              onClick={() => setQuickAddMode(quickAddMode === 'contractor' ? 'none' : 'contractor')}
              className="text-[11px] font-semibold text-[#0F766E] hover:text-teal-900 hover:bg-teal-50 px-1.5 py-0.5 rounded-md flex items-center gap-0.5 transition-colors duration-150 cursor-pointer"
              title="Add new Contractor Organization"
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          </div>
          <select
            id="filter-contractor-select"
            value={filters.contractor || ''}
            onChange={handleContractorSelect}
            className="w-full h-10 bg-[#F7F9FC] border border-slate-200 rounded-xl px-3 text-[13px] text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
          >
            <option value="">All Contractors ({contractors.length})</option>
            {contractors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Project Status Filter */}
        <div className="min-w-0">
          <label
            htmlFor="filter-project-status-select"
            className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5"
          >
            <Activity className="w-3 h-3 text-slate-400" />
            <span>Project Status</span>
          </label>
          <select
            id="filter-project-status-select"
            value={filters.projectStatus || ''}
            onChange={handleProjectStatusSelect}
            className="w-full h-10 bg-[#F7F9FC] border border-slate-200 rounded-xl px-3 text-[13px] text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
          >
            <option value="">All Project Statuses (8)</option>
            {PROJECT_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {/* Site Status Filter */}
        <div className="min-w-0">
          <label
            htmlFor="filter-status-select"
            className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5"
          >
            <Filter className="w-3 h-3 text-slate-400" />
            <span>Site Status</span>
          </label>
          <select
            id="filter-status-select"
            value={filters.status}
            onChange={handleStatusSelect}
            className="w-full h-10 bg-[#F7F9FC] border border-slate-200 rounded-xl px-3 text-[13px] text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
          >
            <option value="">All Statuses</option>
            <option value="Critical Overdue">Critical Overdue</option>
            <option value="Delayed">Delayed / At Risk</option>
            <option value="On Track">On Track</option>
            <option value="Completed">Completed</option>
          </select>
        </div>
      </div>

      {/* Inline Quick-Add Strip for Project Type / Contractor */}
      {quickAddMode === 'type' && (
        <form
          onSubmit={handleSaveNewType}
          className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#F7F9FC] border border-slate-200"
        >
          <span className="text-xs font-semibold text-slate-700 mr-1">New Project Type:</span>
          <input
            type="text"
            value={newTypeName}
            onChange={(e) => setNewTypeName(e.target.value)}
            placeholder="e.g. Backhaul Metro Ring"
            className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 flex-1 min-w-[180px] focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6]"
            required
          />
          <input
            type="text"
            value={newTypePrefix}
            onChange={(e) => setNewTypePrefix(e.target.value)}
            placeholder={`Code prefix (auto: ${derivePrefixFromTypeName(newTypeName || 'PRJ')})`}
            className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 w-44 focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6]"
          />
          <button
            type="submit"
            className="h-9 px-3.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold inline-flex items-center gap-1 transition-colors duration-150"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Save Type</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickAddMode('none')}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium"
          >
            Cancel
          </button>
        </form>
      )}

      {quickAddMode === 'contractor' && (
        <form
          onSubmit={handleSaveNewContractor}
          className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#F7F9FC] border border-slate-200"
        >
          <span className="text-xs font-semibold text-slate-700 mr-1">New Contractor Org:</span>
          <input
            type="text"
            value={newContractorName}
            onChange={(e) => setNewContractorName(e.target.value)}
            placeholder="e.g. Sabah Fiber Engineering Sdn Bhd"
            className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 flex-1 min-w-[220px] focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6]"
            required
          />
          <button
            type="submit"
            className="h-9 px-3.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold inline-flex items-center gap-1 transition-colors duration-150"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Save Contractor</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickAddMode('none')}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Controls Bar: Segmented Pill "Group By" + Toggle Chip "CTS RFS Alerts Only" */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
        {/* Group By Segmented Pill Control */}
        <div className="flex items-center gap-2 max-w-full overflow-x-auto">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1 shrink-0">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span>Group By</span>
          </span>
          <div className="inline-flex items-center rounded-full bg-[#F7F9FC] border border-slate-200 p-1 gap-0.5">
            {(['none', 'region', 'projectType', 'contractor', 'projectStatus', 'status'] as GroupByOption[]).map((option) => (
              <button
                key={option}
                id={`btn-group-by-${option}`}
                type="button"
                onClick={() => handleGroupByChange(option)}
                className={`px-3 py-1 rounded-full text-xs transition-all duration-150 whitespace-nowrap cursor-pointer ${
                  filters.groupBy === option
                    ? 'bg-[#14B8A6] text-slate-950 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                {option === 'none'
                  ? 'Default'
                  : option === 'region'
                  ? 'District'
                  : option === 'projectType'
                  ? 'Project Type'
                  : option === 'contractor'
                  ? 'Contractor'
                  : option === 'projectStatus'
                  ? 'Project Status'
                  : 'Site Status'}
              </button>
            ))}
          </div>
        </div>

        {/* CTS RFS Alerts Only Toggle Chip with Count */}
        <button
          id="btn-filter-alerts-only"
          type="button"
          onClick={toggleAlertsOnly}
          aria-pressed={filters.hasAlertsOnly}
          className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-full text-xs font-semibold border transition-all duration-150 shrink-0 cursor-pointer ${
            filters.hasAlertsOnly
              ? 'bg-rose-50 text-rose-800 border-rose-300 ring-2 ring-rose-100'
              : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:bg-rose-50/60 hover:border-rose-200 hover:text-rose-700'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              filters.hasAlertsOnly || totalAlertsCount > 0
                ? 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.75)]'
                : 'bg-slate-300'
            }`}
          />
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
          <span>CTS RFS Alerts Only</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
              filters.hasAlertsOnly
                ? 'bg-rose-600 text-white'
                : totalAlertsCount > 0
                ? 'bg-rose-100 text-rose-700'
                : 'bg-slate-200/70 text-slate-600'
            }`}
          >
            {totalAlertsCount}
          </span>
        </button>
      </div>

      {/* Quick Filter Chips for Project Type */}
      <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-100">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
          <Tag className="w-3 h-3 text-[#0D9488]" />
          <span>Project Type:</span>
        </span>
        <button
          id="btn-filter-project-type-all"
          type="button"
          onClick={() => onFilterChange({ ...filters, projectType: '' })}
          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors duration-150 border cursor-pointer ${
            !filters.projectType
              ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
              : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#14B8A6] hover:text-[#0F766E]'
          }`}
        >
          All Types
        </button>
        {projectTypes.map((typeName) => {
          const isSelected = filters.projectType === typeName;
          const slug = typeName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          return (
            <button
              key={typeName}
              id={`btn-filter-project-type-${slug}`}
              type="button"
              onClick={() =>
                onFilterChange({
                  ...filters,
                  projectType: isSelected ? '' : typeName
                })
              }
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors duration-150 border cursor-pointer ${
                isSelected
                  ? 'bg-[#14B8A6] text-slate-950 border-[#14B8A6] font-semibold'
                  : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#14B8A6] hover:text-[#0F766E]'
              }`}
            >
              {typeName}
            </button>
          );
        })}
      </div>

      {/* Filter Status Summary & Active Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular-nums">
            Showing <strong className="text-slate-900">{totalResultsCount}</strong> site{totalResultsCount !== 1 ? 's' : ''}
          </span>
          {hasActiveFilters && (
            <span className="text-[#0F766E] font-medium bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
              Filters active
            </span>
          )}

          {filters.projectType && (
            <span className="inline-flex items-center gap-1 bg-teal-50 text-[#0F766E] px-2.5 py-0.5 rounded-full border border-teal-200 font-medium text-[11px]">
              <Tag className="w-3 h-3" />
              <span>Type: {filters.projectType}</span>
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, projectType: '' })}
                className="hover:text-teal-950 ml-0.5 font-bold cursor-pointer"
                title="Remove Project Type filter"
              >
                ×
              </button>
            </span>
          )}

          {filters.contractor && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-semibold text-[11px] ${getContractorBadgeClass(
                filters.contractor
              )}`}
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${getContractorTheme(filters.contractor).dotClass}`}
              />
              <span>Contractor: {filters.contractor}</span>
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, contractor: '' })}
                className="hover:opacity-75 ml-0.5 font-bold cursor-pointer"
                title="Remove Contractor filter"
              >
                ×
              </button>
            </span>
          )}

          {filters.region && (
            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full border border-slate-200 font-medium text-[11px]">
              <MapPin className="w-3 h-3" />
              <span>{filters.region}</span>
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, region: '' })}
                className="hover:text-slate-950 ml-0.5 font-bold cursor-pointer"
                title="Remove District filter"
              >
                ×
              </button>
            </span>
          )}

          {filters.projectStatus && (
            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full border border-slate-200 font-medium text-[11px]">
              <Activity className="w-3 h-3" />
              <span>Status: {filters.projectStatus}</span>
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, projectStatus: '' })}
                className="hover:text-slate-950 ml-0.5 font-bold cursor-pointer"
                title="Remove Project Status filter"
              >
                ×
              </button>
            </span>
          )}
        </div>

        {hasActiveFilters && (
          <button
            id="btn-reset-filters"
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900 font-medium transition-colors duration-150 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset filters</span>
          </button>
        )}
      </div>
    </div>
  );
};
