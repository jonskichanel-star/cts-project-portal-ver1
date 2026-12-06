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
  embedded?: boolean;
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
  onOpenAddProject,
  embedded = false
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
    <div
      className={
        embedded
          ? 'bg-white text-slate-900 px-5 py-4 border-b border-slate-200 space-y-3.5'
          : 'solid-surface text-slate-900 p-5 mb-6 space-y-4'
      }
    >
      {/* Row 1: Search Bar + Quick Alerts Toggle + Group By */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              id="input-filter-search"
              type="text"
              placeholder="Search code, site name, type, contractor, or address..."
              value={filters.search}
              onChange={handleTextSearch}
              className="w-full h-9 pl-9 pr-8 bg-[#F7F9FC] border border-slate-200 rounded-lg text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, search: '' })}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors duration-150 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            id="btn-cts-admin-search"
            type="submit"
            className="h-9 px-4 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold shadow-2xs transition-colors duration-150 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Group By Compact Selector */}
          <div className="inline-flex items-center gap-1.5 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 h-9">
            <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <label htmlFor="select-group-by" className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              Group:
            </label>
            <select
              id="select-group-by"
              value={filters.groupBy}
              onChange={(e) => handleGroupByChange(e.target.value as GroupByOption)}
              className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-hidden cursor-pointer pr-1"
            >
              <option value="none">Default</option>
              <option value="region">District</option>
              <option value="projectType">Project Type</option>
              <option value="contractor">Contractor</option>
              <option value="projectStatus">Project Status</option>
              <option value="status">Site Status</option>
            </select>
          </div>

          {/* CTS RFS Alerts Only Toggle */}
          <button
            id="btn-filter-alerts-only"
            type="button"
            onClick={toggleAlertsOnly}
            aria-pressed={filters.hasAlertsOnly}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold border transition-all duration-150 shrink-0 cursor-pointer ${
              filters.hasAlertsOnly
                ? 'bg-rose-50 text-rose-800 border-rose-300 ring-2 ring-rose-100'
                : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:bg-rose-50/60 hover:border-rose-200 hover:text-rose-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            <span>RFS Alerts</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums ${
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

          {onOpenAddProject && (
            <button
              id="btn-add-project-filterbar"
              onClick={onOpenAddProject}
              className="h-9 px-3.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold shadow-2xs transition-colors duration-150 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: 5 Tidy Aligned Dropdown Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {/* District Filter */}
        <div className="min-w-0">
          <label
            htmlFor="filter-region-select"
            className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
          >
            <MapPin className="w-3 h-3 text-slate-400" />
            <span>District</span>
          </label>
          <select
            id="filter-region-select"
            value={filters.region}
            onChange={handleRegionSelect}
            className="w-full h-9 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 text-xs text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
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
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="filter-type-select"
              className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1"
            >
              <Tag className="w-3 h-3 text-[#0D9488]" />
              <span>Project Type</span>
            </label>
            <button
              id="btn-filter-add-project-type"
              type="button"
              onClick={() => setQuickAddMode(quickAddMode === 'type' ? 'none' : 'type')}
              className="text-[10.5px] font-semibold text-[#0F766E] hover:text-teal-900 hover:bg-teal-50 px-1 rounded flex items-center gap-0.5 transition-colors duration-150 cursor-pointer"
              title="Add new Project Type"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Add</span>
            </button>
          </div>
          <select
            id="filter-type-select"
            value={filters.projectType || ''}
            onChange={handleProjectTypeSelect}
            className="w-full h-9 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 text-xs text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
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
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="filter-contractor-select"
              className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1"
            >
              <Building2 className="w-3 h-3 text-slate-500" />
              <span>Contractor</span>
            </label>
            <button
              id="btn-filter-add-contractor"
              type="button"
              onClick={() => setQuickAddMode(quickAddMode === 'contractor' ? 'none' : 'contractor')}
              className="text-[10.5px] font-semibold text-[#0F766E] hover:text-teal-900 hover:bg-teal-50 px-1 rounded flex items-center gap-0.5 transition-colors duration-150 cursor-pointer"
              title="Add new Contractor Organization"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Add</span>
            </button>
          </div>
          <select
            id="filter-contractor-select"
            value={filters.contractor || ''}
            onChange={handleContractorSelect}
            className="w-full h-9 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 text-xs text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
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
            className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
          >
            <Activity className="w-3 h-3 text-slate-400" />
            <span>Lifecycle Status</span>
          </label>
          <select
            id="filter-project-status-select"
            value={filters.projectStatus || ''}
            onChange={handleProjectStatusSelect}
            className="w-full h-9 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 text-xs text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
          >
            <option value="">All Statuses ({PROJECT_STATUS_OPTIONS.length})</option>
            {PROJECT_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {/* Site Status Filter */}
        <div className="min-w-0 col-span-2 sm:col-span-1">
          <label
            htmlFor="filter-status-select"
            className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
          >
            <Filter className="w-3 h-3 text-slate-400" />
            <span>Health</span>
          </label>
          <select
            id="filter-status-select"
            value={filters.status}
            onChange={handleStatusSelect}
            className="w-full h-9 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 text-xs text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white transition-all duration-150 cursor-pointer"
          >
            <option value="">All Health</option>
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

      {/* Active Filter Chips Row (only shown when filters are active or standalone) */}
      {(hasActiveFilters || !embedded) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {!embedded && (
              <span className="tabular-nums mr-1">
                Showing <strong className="text-slate-900">{totalResultsCount}</strong> site{totalResultsCount !== 1 ? 's' : ''}
              </span>
            )}
            {filters.projectType && (
              <span className="inline-flex items-center gap-1 bg-teal-50 text-[#0F766E] px-2.5 py-0.5 rounded-full border border-teal-200 font-medium text-[11px]">
                <Tag className="w-3 h-3" />
                <span>{filters.projectType}</span>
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
                <span>{filters.contractor}</span>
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
                <span>{filters.projectStatus}</span>
                <button
                  type="button"
                  onClick={() => onFilterChange({ ...filters, projectStatus: '' })}
                  className="hover:text-slate-950 ml-0.5 font-bold cursor-pointer"
                  title="Remove Lifecycle Status filter"
                >
                  ×
                </button>
              </span>
            )}

            {filters.status && (
              <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full border border-slate-200 font-medium text-[11px]">
                <Filter className="w-3 h-3" />
                <span>{filters.status}</span>
                <button
                  type="button"
                  onClick={() => onFilterChange({ ...filters, status: '' })}
                  className="hover:text-slate-950 ml-0.5 font-bold cursor-pointer"
                  title="Remove Health filter"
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
              className="inline-flex items-center gap-1 text-[#0F766E] hover:text-teal-950 font-semibold transition-colors duration-150 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
