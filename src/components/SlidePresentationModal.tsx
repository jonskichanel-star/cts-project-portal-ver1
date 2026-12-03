import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Presentation,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Tag,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Building2,
  Layers,
  Calendar,
  MapPin,
  RotateCcw,
  Table2,
  Eye
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList
} from 'recharts';
import { TelecomProject } from '../types';
import {
  buildPresentationReportData,
  exportCtsPresentationPptx,
  COVER_SUMMARY_PROJECT_STATUSES,
  COVER_SUMMARY_STAGE_META
} from '../utils/presentationGenerator';
import { MILESTONE_STAGES } from '../utils/alertEngine';
import { STAGE_SHORT_LABELS, STAGE_HEX_COLORS } from '../utils/stageAccumulation';
import { getProjectTypeMeta } from '../data/projectTypes';
import { getContractorBadgeClass, getContractorTheme } from '../data/contractors';

interface SlidePresentationModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: TelecomProject[];
  projectTypes: string[];
  contractors: string[];
  districts?: string[];
  initialProjectType?: string;
  initialContractor?: string;
  initialDistrict?: string;
  defaultTitle?: string;
  dashboardLabel?: string;
}

export const SlidePresentationModal: React.FC<SlidePresentationModalProps> = ({
  isOpen,
  onClose,
  projects,
  projectTypes,
  contractors,
  districts = [],
  initialProjectType = '',
  initialContractor = '',
  initialDistrict = '',
  defaultTitle = 'CTS Project Progress Presentation',
  dashboardLabel = 'CTS Project Dashboard'
}) => {
  const [selectedProjectType, setSelectedProjectType] = useState<string>(
    initialProjectType || 'ALL'
  );
  const [selectedContractor, setSelectedContractor] = useState<string>(
    initialContractor || 'ALL'
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>(
    initialDistrict || 'ALL'
  );
  const [presentationTitle, setPresentationTitle] = useState<string>(defaultTitle);
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportFeedback, setExportFeedback] = useState<string>('');
  const [expandedRfsMonths, setExpandedRfsMonths] = useState<Record<string, boolean>>({});
  const [expandedSiteId, setExpandedSiteId] = useState<string | null>(null);
  const [focusedSummaryStage, setFocusedSummaryStage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedProjectType(initialProjectType || 'ALL');
      setSelectedContractor(initialContractor || 'ALL');
      setSelectedDistrict(initialDistrict || 'ALL');
      setPresentationTitle(defaultTitle);
      setCurrentSlideIndex(0);
      setExportFeedback('');
      setExpandedRfsMonths({});
      setExpandedSiteId(null);
    }
  }, [isOpen, initialProjectType, initialContractor, initialDistrict, defaultTitle]);

  const availableDistricts = useMemo(() => {
    return Array.from(
      new Set([...districts, ...projects.map((p) => p.region).filter(Boolean)])
    ).sort();
  }, [districts, projects]);

  const availableContractors = useMemo(() => {
    return Array.from(
      new Set([...contractors, ...projects.map((p) => p.contractor).filter(Boolean)])
    ).sort();
  }, [contractors, projects]);

  const reportData = useMemo(() => {
    return buildPresentationReportData(
      projects,
      {
        projectType: selectedProjectType,
        contractor: selectedContractor,
        district: selectedDistrict
      },
      availableContractors
    );
  }, [projects, selectedProjectType, selectedContractor, selectedDistrict, availableContractors]);

  const slideSpecs = useMemo(() => {
    const base = [
      { id: 'cover', title: '1. Executive Cover & Project Summary' },
      { id: 'health', title: '2. Health & Wayleave' },
      { id: 'milestones', title: '3. Milestones, Contractors & Districts' },
      { id: 'rfs', title: '4. Monthly RFS & Site Details' }
    ];
    const detailSlides = reportData.siteChunks.map((_, idx) => ({
      id: `sites-${idx}`,
      title: `${5 + idx}. Site Schedule${
        reportData.siteChunks.length > 1 ? ` (${idx + 1}/${reportData.siteChunks.length})` : ''
      }`
    }));
    return [...base, ...detailSlides];
  }, [reportData.siteChunks]);

  useEffect(() => {
    if (currentSlideIndex >= slideSpecs.length) {
      setCurrentSlideIndex(0);
    }
  }, [slideSpecs.length, currentSlideIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'ArrowRight') {
        setCurrentSlideIndex((idx) => Math.min(slideSpecs.length - 1, idx + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentSlideIndex((idx) => Math.max(0, idx - 1));
      } else if (e.key === 'Escape') {
        if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, slideSpecs.length, isFullscreen, onClose]);

  if (!isOpen) return null;

  const filterLabel = reportData.scopeSummaryLabel;
  const activeSlide = slideSpecs[currentSlideIndex] || slideSpecs[0];
  const hasActiveFilter =
    selectedProjectType !== 'ALL' ||
    selectedContractor !== 'ALL' ||
    selectedDistrict !== 'ALL';

  const handleSelectProjectType = (typeKey: string) => {
    setSelectedProjectType(typeKey);
    setCurrentSlideIndex(0);
    setExportFeedback('');
    setExpandedRfsMonths({});
    setExpandedSiteId(null);
  };

  const handleSelectContractor = (contractorKey: string) => {
    setSelectedContractor(contractorKey);
    setCurrentSlideIndex(0);
    setExportFeedback('');
    setExpandedRfsMonths({});
    setExpandedSiteId(null);
  };

  const handleSelectDistrict = (districtKey: string) => {
    setSelectedDistrict(districtKey);
    setCurrentSlideIndex(0);
    setExportFeedback('');
    setExpandedRfsMonths({});
    setExpandedSiteId(null);
  };

  const handleResetAllFilters = () => {
    setSelectedProjectType('ALL');
    setSelectedContractor('ALL');
    setSelectedDistrict('ALL');
    setCurrentSlideIndex(0);
    setExportFeedback('');
    setExpandedRfsMonths({});
    setExpandedSiteId(null);
  };

  const toggleRfsMonth = (monthKey: string) => {
    setExpandedRfsMonths((prev) => {
      const nextOpen = !prev[monthKey];
      if (!nextOpen && expandedSiteId) {
        const group = reportData.rfsMonthSiteGroups.find((g) => g.monthKey === monthKey);
        if (group?.sites.some((s) => s.project.id === expandedSiteId)) {
          setExpandedSiteId(null);
        }
      }
      return { ...prev, [monthKey]: nextOpen };
    });
  };

  const handleExpandAllRfsMonths = () => {
    const allOpen: Record<string, boolean> = {};
    reportData.rfsMonthSiteGroups.forEach((g) => {
      allOpen[g.monthKey] = true;
    });
    setExpandedRfsMonths(allOpen);
  };

  const handleCollapseAllRfsMonths = () => {
    setExpandedRfsMonths({});
    setExpandedSiteId(null);
  };

  const handleToggleSiteDetail = (projectId: string) => {
    setExpandedSiteId((prev) => (prev === projectId ? null : projectId));
  };

  const handleDownloadPptx = async () => {
    setIsExporting(true);
    setExportFeedback('');
    try {
      const fileName = await exportCtsPresentationPptx(reportData, {
        presentationTitle
      });
      setExportFeedback(`Downloaded ${fileName}`);
    } catch {
      setExportFeedback('Unable to export .pptx in this browser.');
    } finally {
      setIsExporting(false);
    }
  };

  const renderSlideBody = () => {
    // SLIDE 1: Executive Cover & Project Summary (RFS Month vs Project Status 1_Wayleave Application .. 6_Integrated)
    if (currentSlideIndex === 0) {
      return (
        <div className="h-full bg-slate-950 text-white p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden gap-3">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-blue-600" />

          {/* Top Executive Cover Header */}
          <div className="flex items-start justify-between gap-3 pt-1 shrink-0">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white p-1.5 shadow-lg flex items-center justify-center shrink-0">
                <img
                  src="/cts-logo.png"
                  alt="CTS Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[10px] font-extrabold tracking-widest uppercase text-blue-400">
                  {dashboardLabel} • Executive Cover &amp; Project Summary
                </p>
                <h2 className="text-lg sm:text-2xl font-black tracking-tight truncate">
                  {presentationTitle || defaultTitle}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                  Scope: <strong className="text-white">{filterLabel}</strong> • Report Date:{' '}
                  <strong className="text-white">{reportData.generatedDate}</strong> •{' '}
                  <strong className="text-white">{reportData.totalSites}</strong> Scoped Site
                  {reportData.totalSites !== 1 ? 's' : ''}
                </p>
              </div>
            </div>

            <span className="px-2.5 py-1 rounded-lg bg-blue-900/60 border border-blue-500/50 text-blue-100 text-[11px] font-bold shrink-0 max-w-xs truncate hidden sm:inline-block">
              {filterLabel}
            </span>
          </div>

          {/* Compact Executive KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
            <div className="bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-2 border-t-2 border-t-blue-500 flex items-center justify-between gap-2">
              <div>
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                  Total Scoped Sites
                </span>
                <span className="text-lg sm:text-xl font-black text-white tabular-nums">
                  {reportData.totalSites}
                </span>
              </div>
              <span className="text-[10px] text-slate-300 text-right leading-tight">
                {reportData.completedSites} Done
                <br />
                {reportData.onTrackSites} On Track
              </span>
            </div>

            <div className="bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-2 border-t-2 border-t-emerald-500 flex items-center justify-between gap-2">
              <div>
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                  Avg Milestone
                </span>
                <span className="text-lg sm:text-xl font-black text-emerald-400 tabular-nums">
                  {reportData.avgMilestonePct}%
                </span>
              </div>
              <span className="text-[10px] text-slate-300 text-right leading-tight">
                {reportData.completedSites}/{reportData.totalSites}
                <br />
                Completed
              </span>
            </div>

            <div className="bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-2 border-t-2 border-t-teal-500 flex items-center justify-between gap-2">
              <div>
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                  Wayleave Clearance
                </span>
                <span className="text-lg sm:text-xl font-black text-teal-300 tabular-nums">
                  {reportData.avgWayleavePct}%
                </span>
              </div>
              <span className="text-[10px] text-slate-300 text-right leading-tight">
                {reportData.wayleaveApprovedCount}/{reportData.totalSites}
                <br />
                Cleared
              </span>
            </div>

            <div className="bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-2 border-t-2 border-t-rose-500 flex items-center justify-between gap-2">
              <div>
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                  CTS RFS &amp; Alerts
                </span>
                <span className="text-lg sm:text-xl font-black text-rose-400 tabular-nums">
                  {reportData.criticalAlertsCount + reportData.majorAlertsCount}
                </span>
              </div>
              <span className="text-[10px] text-slate-300 text-right leading-tight">
                {reportData.criticalAlertsCount} Critical
                <br />
                {reportData.majorAlertsCount} Major
              </span>
            </div>
          </div>

          {/* Project Summary Matrix: RFS Month vs Project Status (1_Wayleave Application .. 6_Integrated Only) */}
          {(() => {
            const summaryGrandTotal = reportData.rfsStatusSummaryGrandTotal;
            const summaryIntegratedTotal =
              reportData.rfsStatusSummaryTotals['6_Integrated'] || 0;
            const summaryIntegratedPct =
              summaryGrandTotal > 0
                ? Math.round((summaryIntegratedTotal / summaryGrandTotal) * 100)
                : 0;
            const maxRowTotal = reportData.rfsStatusSummaryRows.reduce(
              (max, r) => Math.max(max, r.rowTotal),
              0
            );
            const peakScheduledRow = reportData.rfsStatusSummaryRows
              .filter((r) => r.monthKey !== 'UNSCHEDULED')
              .reduce<(typeof reportData.rfsStatusSummaryRows)[number] | null>(
                (best, row) => (!best || row.rowTotal > best.rowTotal ? row : best),
                null
              );
            const leadingBacklogStage = COVER_SUMMARY_PROJECT_STATUSES.slice(0, 5).reduce<{
              status: string;
              count: number;
            } | null>((best, st) => {
              const count = reportData.rfsStatusSummaryTotals[st] || 0;
              if (count <= 0) return best;
              return !best || count > best.count ? { status: st, count } : best;
            }, null);

            return (
              <div className="flex-1 min-h-0 bg-white text-slate-900 rounded-xl border border-slate-200/90 shadow-lg flex flex-col overflow-hidden">
                {/* Clean Executive Table Header Strip (Zero-Pill Typography) */}
                <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Table2 className="w-4 h-4 text-slate-700 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 tracking-tight truncate">
                        Project Summary — RFS Month vs. Project Status
                      </h3>
                      <p className="text-[10.5px] text-slate-500 truncate">
                        Stages 01–06 Active Rollout Pipeline (Wayleave Application through Integrated)
                      </p>
                    </div>
                  </div>

                  {/* Smart Computed Pipeline Insights */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600 tabular-nums shrink-0">
                    <span>
                      Pipeline:{' '}
                      <strong className="text-slate-950 font-semibold">
                        {summaryGrandTotal}
                      </strong>{' '}
                      site{summaryGrandTotal !== 1 ? 's' : ''}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      Integrated:{' '}
                      <strong className="text-emerald-700 font-semibold">
                        {summaryIntegratedTotal} ({summaryIntegratedPct}%)
                      </strong>
                    </span>
                    {peakScheduledRow && (
                      <>
                        <span className="text-slate-300 hidden md:inline" aria-hidden="true">
                          ·
                        </span>
                        <span className="hidden md:inline">
                          Peak:{' '}
                          <strong className="text-slate-900 font-semibold">
                            {peakScheduledRow.monthLabel} ({peakScheduledRow.rowTotal})
                          </strong>
                        </span>
                      </>
                    )}
                    {leadingBacklogStage && (
                      <>
                        <span className="text-slate-300 hidden xl:inline" aria-hidden="true">
                          ·
                        </span>
                        <span className="hidden xl:inline">
                          Top Active Stage:{' '}
                          <strong className="text-blue-700 font-semibold">
                            {COVER_SUMMARY_STAGE_META[leadingBacklogStage.status]?.label ||
                              leadingBacklogStage.status}{' '}
                            ({leadingBacklogStage.count})
                          </strong>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Executive Matrix Grid */}
                <div className="flex-1 overflow-auto">
                  <table className="w-full text-left border-collapse text-[11.5px]">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-slate-900 text-white">
                        <th className="py-2.5 px-3.5 font-semibold text-[11px] tracking-tight whitespace-nowrap border-t-2 border-t-slate-900">
                          RFS Month
                        </th>
                        {COVER_SUMMARY_PROJECT_STATUSES.map((st) => {
                          const meta = COVER_SUMMARY_STAGE_META[st];
                          const isFocused = focusedSummaryStage === st;
                          const isDimmed = Boolean(focusedSummaryStage && !isFocused);
                          return (
                            <th
                              key={st}
                              title={`${st} — Click to highlight stage column`}
                              onClick={() =>
                                setFocusedSummaryStage((prev) => (prev === st ? null : st))
                              }
                              className={`py-2 px-2 text-center border-l border-slate-800 border-t-2 cursor-pointer select-none transition-opacity duration-150 ${
                                meta?.topAccentClass || 'border-t-blue-500'
                              } ${
                                st === '6_Integrated' ? 'bg-emerald-950/75' : 'bg-slate-900'
                              } ${
                                isFocused
                                  ? 'ring-1 ring-inset ring-white/40'
                                  : isDimmed
                                  ? 'opacity-45 hover:opacity-85'
                                  : 'hover:bg-slate-800/90'
                              }`}
                            >
                              <span className="block text-[9px] font-mono text-slate-400 leading-none">
                                {meta?.code || ''}
                              </span>
                              <span className="block text-[10.5px] font-semibold text-white leading-tight mt-0.5 whitespace-nowrap">
                                {meta?.label || st}
                              </span>
                            </th>
                          );
                        })}
                        <th className="py-2.5 px-3.5 text-right border-l border-slate-700/80 border-t-2 border-t-slate-700 font-semibold text-[11px] whitespace-nowrap bg-slate-950">
                          Total
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {reportData.rfsStatusSummaryRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 px-6 text-center">
                            <p className="text-xs font-semibold text-slate-700">
                              No projects in Stages 01–06 for {filterLabel}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              Sites positioned between Wayleave Application and Integrated will
                              automatically populate by RFS month here.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        reportData.rfsStatusSummaryRows.map((row, idx) => {
                          const volumeBarWidth =
                            maxRowTotal > 0 ? Math.round((row.rowTotal / maxRowTotal) * 100) : 0;
                          const isUnscheduled = row.monthKey === 'UNSCHEDULED';
                          return (
                            <tr
                              key={row.monthKey}
                              className={`transition-colors duration-150 ${
                                idx % 2 === 0
                                  ? 'bg-white hover:bg-slate-50/90'
                                  : 'bg-slate-50/45 hover:bg-slate-100/60'
                              }`}
                            >
                              {/* RFS Month Label */}
                              <td className="py-2 px-3.5 whitespace-nowrap">
                                <span
                                  className={`font-semibold text-[11.5px] ${
                                    isUnscheduled ? 'text-slate-500 italic' : 'text-slate-900'
                                  }`}
                                >
                                  {row.monthLabel}
                                </span>
                              </td>

                              {/* Stages 01–06 Tonal Data Cells */}
                              {COVER_SUMMARY_PROJECT_STATUSES.map((st) => {
                                const count = row.statusCounts[st] || 0;
                                const meta = COVER_SUMMARY_STAGE_META[st];
                                const isFocused = focusedSummaryStage === st;
                                const isDimmed = Boolean(focusedSummaryStage && !isFocused);
                                return (
                                  <td
                                    key={st}
                                    className={`py-2 px-2 text-center border-l border-slate-100 font-mono tabular-nums transition-opacity duration-150 ${
                                      count > 0
                                        ? `${meta?.activeCellClass || 'bg-blue-50/80 text-blue-900'} font-bold`
                                        : 'text-slate-300 font-normal'
                                    } ${
                                      isFocused
                                        ? 'ring-1 ring-inset ring-blue-500/35'
                                        : isDimmed
                                        ? 'opacity-35'
                                        : ''
                                    }`}
                                  >
                                    {count > 0 ? count : '—'}
                                  </td>
                                );
                              })}

                              {/* Row Total + Slim Relative Volume Bar */}
                              <td className="py-2 px-3.5 border-l border-slate-200/80 bg-slate-50/80 whitespace-nowrap">
                                <div className="flex items-center justify-end gap-2">
                                  <div className="w-12 h-1.5 rounded-full bg-slate-200/90 overflow-hidden hidden sm:block">
                                    <div
                                      className="h-full rounded-full bg-slate-700"
                                      style={{ width: `${volumeBarWidth}%` }}
                                    />
                                  </div>
                                  <span className="font-mono font-bold text-slate-950 tabular-nums min-w-[20px] text-right">
                                    {row.rowTotal}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>

                    {reportData.rfsStatusSummaryRows.length > 0 && (
                      <tfoot className="sticky bottom-0 z-10">
                        {/* Primary Grand Total Row */}
                        <tr className="bg-slate-900 text-white font-bold text-[11.5px] border-t-2 border-slate-700">
                          <td className="py-2 px-3.5 whitespace-nowrap">Grand Total</td>
                          {COVER_SUMMARY_PROJECT_STATUSES.map((st) => {
                            const colTotal = reportData.rfsStatusSummaryTotals[st] || 0;
                            const isDimmed = Boolean(
                              focusedSummaryStage && focusedSummaryStage !== st
                            );
                            return (
                              <td
                                key={st}
                                className={`py-2 px-2 text-center border-l border-slate-800 font-mono tabular-nums transition-opacity duration-150 ${
                                  st === '6_Integrated'
                                    ? 'bg-emerald-950/80 text-emerald-300'
                                    : colTotal > 0
                                    ? 'text-white'
                                    : 'text-slate-500'
                                } ${isDimmed ? 'opacity-40' : ''}`}
                              >
                                {colTotal}
                              </td>
                            );
                          })}
                          <td className="py-2 px-3.5 text-right border-l border-slate-700 font-mono font-extrabold text-white bg-slate-950 tabular-nums">
                            {summaryGrandTotal}
                          </td>
                        </tr>

                        {/* Secondary Stage Share (%) Distribution Row */}
                        <tr className="bg-slate-800/95 text-slate-300 text-[10px] border-t border-slate-700/70">
                          <td className="py-1.5 px-3.5 font-medium text-slate-400 whitespace-nowrap">
                            Stage Share
                          </td>
                          {COVER_SUMMARY_PROJECT_STATUSES.map((st) => {
                            const colTotal = reportData.rfsStatusSummaryTotals[st] || 0;
                            const pct =
                              summaryGrandTotal > 0
                                ? Math.round((colTotal / summaryGrandTotal) * 100)
                                : 0;
                            const isDimmed = Boolean(
                              focusedSummaryStage && focusedSummaryStage !== st
                            );
                            return (
                              <td
                                key={st}
                                className={`py-1.5 px-2 text-center border-l border-slate-700/70 font-mono tabular-nums transition-opacity duration-150 ${
                                  st === '6_Integrated' ? 'text-emerald-300/90' : 'text-slate-300'
                                } ${isDimmed ? 'opacity-40' : ''}`}
                              >
                                {pct}%
                              </td>
                            );
                          })}
                          <td className="py-1.5 px-3.5 text-right border-l border-slate-700 font-mono font-semibold text-slate-200 tabular-nums">
                            100%
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            );
          })()}

          <div className="flex items-center justify-between text-[10.5px] text-slate-400 border-t border-slate-800 pt-2 shrink-0">
            <span className="truncate">
              Live CTS Project Dashboard • Cover &amp; Project Summary (Stages 1–6), Health &amp;
              Wayleave, Milestones/Contractors/Districts, Monthly RFS &amp; Site Schedule
            </span>
            <span className="font-bold text-slate-200 shrink-0 ml-2">
              Slide 1 of {slideSpecs.length}
            </span>
          </div>
        </div>
      );
    }

    // Standard Slide Shell (Slides 2+)
    const slideHeaders: Record<number, { title: string; subtitle: string }> = {
      1: {
        title: 'Portfolio Delivery Health & Wayleave Status',
        subtitle: `Delivery health breakdown and authority permit clearance (${filterLabel})`
      },
      2: {
        title: 'Milestone Completion, Contractor Scorecard & Sites per District',
        subtitle: `Civil & fiber milestones, contractor delivery metrics, and total sites per district (${filterLabel})`
      },
      3: {
        title: 'Monthly Actual Completion vs. CTS Target RFS & Site Details per RFS Month',
        subtitle: `Monthly delivery comparison, urgent alerts, and expandable site details grouped by CTS RFS month (${filterLabel})`
      }
    };

    const chunkIndex = currentSlideIndex - 4;
    const headerMeta = slideHeaders[currentSlideIndex] || {
      title: `Site-by-Site Project Progress Schedule${
        reportData.siteChunks.length > 1
          ? ` (Part ${chunkIndex + 1}/${reportData.siteChunks.length})`
          : ''
      }`,
      subtitle: `Detailed site table with Contractor, Status, Wayleave, PO/SOF Dates, CTS RFS & Milestone % (${filterLabel})`
    };

    return (
      <div className="h-full bg-slate-50 flex flex-col justify-between">
        {/* Slide Header */}
        <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
              <img
                src="/cts-logo.png"
                alt="CTS Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">{headerMeta.title}</h3>
              <p className="text-[11px] text-slate-300 truncate">{headerMeta.subtitle}</p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-blue-900/70 border border-blue-500/50 text-blue-100 text-[11px] font-bold shrink-0">
            {filterLabel}
          </span>
        </div>

        {/* Slide Body */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto">
          {currentSlideIndex === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 h-full">
              <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 mb-4">
                    Delivery Health Breakdown
                  </h4>
                  <div className="space-y-4 text-xs">
                    {[
                      {
                        label: 'Completed',
                        count: reportData.completedSites,
                        bar: 'bg-emerald-600',
                        text: 'text-emerald-700'
                      },
                      {
                        label: 'On Track',
                        count: reportData.onTrackSites,
                        bar: 'bg-blue-600',
                        text: 'text-blue-700'
                      },
                      {
                        label: 'Delayed / At Risk',
                        count: reportData.delayedSites,
                        bar: 'bg-amber-500',
                        text: 'text-amber-700'
                      },
                      {
                        label: 'Critical Overdue',
                        count: reportData.criticalSites,
                        bar: 'bg-rose-600',
                        text: 'text-rose-700'
                      }
                    ].map((row) => {
                      const pct =
                        reportData.totalSites > 0
                          ? Math.round((row.count / reportData.totalSites) * 100)
                          : 0;
                      return (
                        <div key={row.label} className="space-y-1.5">
                          <div className="flex items-center justify-between font-bold">
                            <span className={row.text}>{row.label}</span>
                            <span className="text-slate-700 tabular-nums">
                              {row.count} site{row.count !== 1 ? 's' : ''} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${row.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span>Total Scoped Sites</span>
                  <span className="font-black text-slate-900 text-sm">{reportData.totalSites}</span>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-teal-900">
                      Wayleave Clearance Stages
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-xs font-black text-teal-700">
                      Avg: {reportData.avgWayleavePct}%
                    </span>
                  </div>
                  <div className="space-y-3 text-xs">
                    {reportData.wayleaveBreakdown.map((w) => (
                      <div key={w.stage} className="space-y-1">
                        <div className="flex items-center justify-between font-semibold">
                          <span className="text-slate-800">{w.stage}</span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {w.count} site{w.count !== 1 ? 's' : ''} ({w.pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-600"
                            style={{ width: `${w.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span>Permit Cleared / Exempted</span>
                  <span className="font-black text-teal-700 text-sm">
                    {reportData.wayleaveApprovedCount} / {reportData.totalSites}
                  </span>
                </div>
              </div>
            </div>
          )}

          {currentSlideIndex === 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 h-full">
              {/* Left: Core Work Milestone Averages */}
              <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    Core Work Milestone Averages
                  </h4>
                  {reportData.stageAverages.map((stg) => (
                    <div key={stg.stage} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="text-slate-800 truncate">{stg.shortLabel}</span>
                        <span className="text-slate-700 tabular-nums shrink-0 text-[11px]">
                          {stg.avgPct}% ({stg.completedSites}/{reportData.totalSites})
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${stg.avgPct}%`, backgroundColor: stg.hexColor }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                  <span>Overall Milestone Avg</span>
                  <span className="font-black text-blue-700 text-xs tabular-nums">
                    {reportData.avgMilestonePct}%
                  </span>
                </div>
              </div>

              {/* Middle: Contractor Organization Scorecard */}
              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 overflow-x-auto flex flex-col">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-1.5 shrink-0">
                  <Building2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>Contractor Organization Scorecard</span>
                </h4>
                <div className="flex-1 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white text-[9.5px] uppercase tracking-wider">
                        <th className="py-2 px-2">Contractor</th>
                        <th className="py-2 px-1.5 text-center">Sites</th>
                        <th className="py-2 px-1.5 text-center">Avg %</th>
                        <th className="py-2 px-1.5 text-center">Done</th>
                        <th className="py-2 px-1.5 text-center">At Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {reportData.contractorBreakdown.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            No contractor data for {filterLabel}.
                          </td>
                        </tr>
                      ) : (
                        reportData.contractorBreakdown.map((c) => (
                          <tr key={c.contractor} className="hover:bg-slate-50">
                            <td className="py-2 px-2">
                              <span
                                className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10.5px] font-bold border ${getContractorBadgeClass(
                                  c.contractor
                                )}`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`w-2 h-2 rounded-full shrink-0 ${getContractorTheme(c.contractor).dotClass}`}
                                />
                                <span>{c.contractor}</span>
                              </span>
                            </td>
                            <td className="py-2 px-1.5 text-center font-bold tabular-nums">
                              {c.siteCount}
                            </td>
                            <td className="py-2 px-1.5 text-center font-black text-blue-700 tabular-nums">
                              {c.avgMilestonePct}%
                            </td>
                            <td className="py-2 px-1.5 text-center font-bold text-emerald-700 tabular-nums">
                              {c.completedCount}
                            </td>
                            <td
                              className={`py-2 px-1.5 text-center font-bold tabular-nums ${
                                c.delayedOrCriticalCount > 0 ? 'text-rose-700' : 'text-slate-400'
                              }`}
                            >
                              {c.delayedOrCriticalCount}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right: Total Sites per District */}
              <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between min-h-0">
                <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-teal-900 flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="truncate">Sites per District</span>
                  </h4>
                  <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-[10px] font-black text-teal-700 shrink-0 tabular-nums">
                    {reportData.districtBreakdown.length}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                  {reportData.districtBreakdown.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      No district data for {filterLabel}.
                    </div>
                  ) : (
                    reportData.districtBreakdown.map((d) => (
                      <div key={d.district} className="space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-bold text-slate-800 truncate" title={d.district}>
                            {d.district}
                          </span>
                          <span className="font-black text-teal-700 tabular-nums shrink-0">
                            {d.siteCount}{' '}
                            <span className="text-[10px] font-semibold text-slate-400">
                              ({d.sharePct}%)
                            </span>
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-600"
                            style={{ width: `${Math.max(4, d.sharePct)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 shrink-0">
                  <span className="font-semibold">Total Sites</span>
                  <span className="font-black text-slate-900 text-xs tabular-nums">
                    {reportData.totalSites}
                  </span>
                </div>
              </div>
            </div>
          )}

          {currentSlideIndex === 3 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
              {/* Left Column: Chart + Compact Alerts */}
              <div className="lg:col-span-5 flex flex-col gap-3 min-h-0">
                <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-col flex-1 min-h-[190px]">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
                      Monthly Actual Completion vs. CTS Target RFS
                    </h4>
                    <span className="text-[9.5px] font-semibold text-slate-400 hidden sm:inline">
                      Click bar to open month
                    </span>
                  </div>
                  <div className="flex-1 min-h-[160px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={reportData.monthlyRfsData}
                        margin={{ top: 16, right: 12, left: -16, bottom: 2 }}
                        onClick={(state: any) => {
                          const clickedMonthKey = state?.activePayload?.[0]?.payload?.monthKey;
                          if (
                            clickedMonthKey &&
                            reportData.rfsMonthSiteGroups.some((g) => g.monthKey === clickedMonthKey)
                          ) {
                            setExpandedRfsMonths((prev) => ({
                              ...prev,
                              [clickedMonthKey]: true
                            }));
                          }
                        }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="monthLabel"
                          tick={{ fill: '#334155', fontSize: 10, fontWeight: 700 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          domain={[0, (max: number) => Math.max(max + 1, 3)]}
                          tick={{ fill: '#475569', fontSize: 10 }}
                        />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        {(() => {
                          const slideContractorTheme =
                            selectedContractor !== 'ALL'
                              ? getContractorTheme(selectedContractor)
                              : null;
                          return (
                            <>
                              <Bar
                                dataKey="actualCompletionCount"
                                name="Actual Completion"
                                fill={slideContractorTheme ? slideContractorTheme.hex : '#059669'}
                                radius={[4, 4, 0, 0]}
                                maxBarSize={28}
                                className="cursor-pointer"
                              >
                                <LabelList
                                  dataKey="actualCompletionCount"
                                  position="top"
                                  formatter={(val: any) => (Number(val) > 0 ? String(val) : '')}
                                  style={{
                                    fill: slideContractorTheme ? slideContractorTheme.hexDark : '#047857',
                                    fontSize: 10,
                                    fontWeight: 800
                                  }}
                                />
                              </Bar>
                              <Bar
                                dataKey="ctsTargetRfsCount"
                                name="CTS Target RFS"
                                fill={slideContractorTheme ? slideContractorTheme.hexLight : '#2563EB'}
                                radius={[4, 4, 0, 0]}
                                maxBarSize={28}
                                className="cursor-pointer"
                              >
                                <LabelList
                                  dataKey="ctsTargetRfsCount"
                                  position="top"
                                  formatter={(val: any) => (Number(val) > 0 ? String(val) : '')}
                                  style={{
                                    fill: slideContractorTheme ? slideContractorTheme.hex : '#1D4ED8',
                                    fontSize: 10,
                                    fontWeight: 800
                                  }}
                                />
                              </Bar>
                            </>
                          );
                        })()}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3.5 max-h-[180px] overflow-y-auto shrink-0">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-rose-800 mb-2 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                    <span>
                      Priority Alerts ({reportData.criticalAlertsCount} Crit •{' '}
                      {reportData.majorAlertsCount} Maj)
                    </span>
                  </h4>
                  {reportData.urgentAlerts.length === 0 ? (
                    <div className="p-3 text-center text-[11px] text-emerald-700 font-semibold bg-emerald-50 rounded-lg border border-emerald-200">
                      All scoped sites are on track — no active Critical or Major alerts.
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-[11px]">
                      {reportData.urgentAlerts.slice(0, 4).map((a) => (
                        <div
                          key={a.id}
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
                            a.severity === 'critical'
                              ? 'bg-rose-50/70 border-rose-200'
                              : 'bg-amber-50/70 border-amber-200'
                          }`}
                        >
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black text-white shrink-0 ${
                                a.severity === 'critical' ? 'bg-rose-600' : 'bg-amber-600'
                              }`}
                            >
                              {a.alertLabel}
                            </span>
                            <span className="font-mono font-bold text-slate-900 shrink-0">
                              {a.projectCode}
                            </span>
                            <span className="text-slate-600 truncate">• {a.stage}</span>
                          </div>
                          <span
                            className={`font-bold shrink-0 ${
                              a.severity === 'critical' ? 'text-rose-700' : 'text-amber-700'
                            }`}
                          >
                            {a.daysLateOrRemaining < 0
                              ? `${Math.abs(a.daysLateOrRemaining)}d late`
                              : `${a.daysLateOrRemaining}d left`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Interactive Expandable & Collapsible Site Details per RFS Month */}
              <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-3.5 overflow-hidden flex flex-col min-h-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 shrink-0 pb-2 border-b border-slate-100">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-blue-600" />
                      <span>Site Details per CTS RFS Month</span>
                    </h4>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Click any RFS month or site row to show full details • Click Collapse/Close to hide
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] font-bold text-slate-500 mr-1 tabular-nums">
                      {reportData.rfsMonthSiteGroups.length} Mo • {reportData.totalSites} Sites
                    </span>
                    {reportData.rfsMonthSiteGroups.length > 0 && (
                      <>
                        <button
                          id="btn-rfs-expand-all"
                          type="button"
                          onClick={handleExpandAllRfsMonths}
                          className="px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-bold transition-colors"
                        >
                          Expand All
                        </button>
                        <button
                          id="btn-rfs-collapse-all"
                          type="button"
                          onClick={handleCollapseAllRfsMonths}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[10px] font-bold transition-colors"
                        >
                          Collapse All
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {reportData.rfsMonthSiteGroups.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No sites available for {filterLabel}.
                  </div>
                ) : (
                  <div className="space-y-2 overflow-y-auto pr-1 flex-1 min-h-0">
                    {reportData.rfsMonthSiteGroups.map((group) => {
                      const isMonthOpen = Boolean(expandedRfsMonths[group.monthKey]);
                      return (
                        <div
                          key={group.monthKey}
                          className={`border rounded-lg overflow-hidden transition-colors ${
                            isMonthOpen
                              ? 'border-blue-300 shadow-2xs'
                              : 'border-slate-200 hover:border-blue-300'
                          }`}
                        >
                          {/* Clickable RFS Month Row Header */}
                          <button
                            id={`btn-rfs-month-toggle-${group.monthKey}`}
                            type="button"
                            onClick={() => toggleRfsMonth(group.monthKey)}
                            className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[11px] transition-colors ${
                              isMonthOpen
                                ? 'bg-blue-950 text-white'
                                : 'bg-slate-50 hover:bg-blue-50/70 text-slate-900'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {isMonthOpen ? (
                                <ChevronDown className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              )}
                              <span className="font-extrabold tracking-wide truncate">
                                {group.monthLabel}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold tabular-nums shrink-0 ${
                                  isMonthOpen
                                    ? 'bg-blue-800 text-blue-100'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {group.siteCount} Site{group.siteCount !== 1 ? 's' : ''}
                              </span>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <span
                                className={`text-[10.5px] font-semibold tabular-nums hidden sm:inline ${
                                  isMonthOpen ? 'text-blue-200' : 'text-slate-600'
                                }`}
                              >
                                Avg{' '}
                                <strong className={isMonthOpen ? 'text-white' : 'text-slate-900'}>
                                  {group.avgMilestonePct}%
                                </strong>{' '}
                                • {group.completedCount} Done
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 ${
                                  isMonthOpen
                                    ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                                    : 'bg-white text-blue-700 border border-blue-200'
                                }`}
                              >
                                {isMonthOpen ? (
                                  <>
                                    <X className="w-3 h-3" />
                                    <span>Close</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>Show Detail</span>
                                  </>
                                )}
                              </span>
                            </div>
                          </button>

                          {/* Expandable Site List & Per-Site Detail Drawer */}
                          {isMonthOpen && (
                            <div className="bg-white">
                              <table className="w-full text-left border-collapse text-[11px]">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-600 text-[9.5px] uppercase">
                                    <th className="py-1.5 px-2.5">Code &amp; Site</th>
                                    <th className="py-1.5 px-2">Contractor &amp; District</th>
                                    <th className="py-1.5 px-2 text-center">RFS / Actual</th>
                                    <th className="py-1.5 px-2 text-center">Progress</th>
                                    <th className="py-1.5 px-2 text-right">Detail</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {group.sites.map((site) => {
                                    const isSiteExpanded = expandedSiteId === site.project.id;
                                    return (
                                      <React.Fragment key={site.project.id}>
                                        <tr
                                          onClick={() => handleToggleSiteDetail(site.project.id)}
                                          className={`cursor-pointer transition-colors ${
                                            isSiteExpanded
                                              ? 'bg-blue-50/80'
                                              : 'hover:bg-slate-50'
                                          }`}
                                        >
                                          <td className="py-1.5 px-2.5">
                                            <span className="font-mono font-bold text-slate-900">
                                              {site.code}
                                            </span>
                                            <div className="text-[10.5px] text-slate-600 line-clamp-1">
                                              {site.name}
                                            </div>
                                          </td>
                                          <td className="py-1.5 px-2 whitespace-nowrap">
                                            <div className="font-bold text-slate-800">
                                              {site.contractor}
                                            </div>
                                            <div className="text-[10px] text-slate-500">
                                              {site.district}
                                            </div>
                                          </td>
                                          <td className="py-1.5 px-2 text-center whitespace-nowrap font-mono text-[10px]">
                                            <div className="font-bold text-blue-700">
                                              {site.ctsRfsDate}
                                            </div>
                                            <div className="text-slate-500">
                                              Act: {site.actualCompletionDate}
                                            </div>
                                          </td>
                                          <td className="py-1.5 px-2 text-center whitespace-nowrap">
                                            <span
                                              className={`font-black tabular-nums ${
                                                site.milestonePct >= 100
                                                  ? 'text-emerald-700'
                                                  : site.deliveryHealth === 'Critical Overdue'
                                                  ? 'text-rose-700'
                                                  : 'text-blue-700'
                                              }`}
                                            >
                                              {site.milestonePct}%
                                            </span>
                                            <div className="text-[9.5px] text-slate-500">
                                              {site.deliveryHealth}
                                            </div>
                                          </td>
                                          <td className="py-1.5 px-2 text-right whitespace-nowrap">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleToggleSiteDetail(site.project.id);
                                              }}
                                              className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-0.5 border transition-colors ${
                                                isSiteExpanded
                                                  ? 'bg-slate-800 text-white border-slate-800'
                                                  : 'bg-white hover:bg-blue-50 text-blue-700 border-blue-200'
                                              }`}
                                            >
                                              {isSiteExpanded ? (
                                                <>
                                                  <ChevronUp className="w-3 h-3" />
                                                  <span>Hide</span>
                                                </>
                                              ) : (
                                                <>
                                                  <ChevronDown className="w-3 h-3" />
                                                  <span>Detail</span>
                                                </>
                                              )}
                                            </button>
                                          </td>
                                        </tr>

                                        {/* Inline Expanded Site Detail Card */}
                                        {isSiteExpanded && (
                                          <tr className="bg-slate-50/95">
                                            <td colSpan={5} className="p-2.5 border-t border-blue-200">
                                              <div className="rounded-lg bg-white border border-blue-200 p-3 space-y-2.5 shadow-2xs">
                                                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                                                  <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                      <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                                                        {site.code}
                                                      </span>
                                                      <span className="font-extrabold text-slate-900 text-xs">
                                                        {site.name}
                                                      </span>
                                                      <span
                                                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                                                          getProjectTypeMeta(site.projectType).badgeClass
                                                        }`}
                                                      >
                                                        {site.projectType}
                                                      </span>
                                                    </div>
                                                    <p className="text-[10px] text-slate-500 mt-0.5">
                                                      District: <strong className="text-slate-700">{site.district}</strong> •
                                                      Contractor: <strong className="text-slate-700">{site.contractor}</strong> •
                                                      Lead Tech: <strong className="text-slate-700">{site.project.leadTechnician || '-'}</strong>
                                                    </p>
                                                  </div>
                                                  <button
                                                    type="button"
                                                    onClick={() => setExpandedSiteId(null)}
                                                    className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
                                                    title="Close site detail"
                                                  >
                                                    <X className="w-3 h-3" />
                                                    <span>Close Detail</span>
                                                  </button>
                                                </div>

                                                {/* Key Status & Schedule Grid */}
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                                                  <div className="p-2 rounded bg-slate-50 border border-slate-200/80">
                                                    <span className="text-slate-400 uppercase font-bold block text-[9px]">
                                                      Project Status
                                                    </span>
                                                    <span className="font-bold text-slate-800 block mt-0.5">
                                                      {site.projectStatus}
                                                    </span>
                                                  </div>
                                                  <div className="p-2 rounded bg-teal-50/60 border border-teal-200/80">
                                                    <span className="text-teal-700 uppercase font-bold block text-[9px]">
                                                      Wayleave ({site.wayleavePct}%)
                                                    </span>
                                                    <span className="font-bold text-teal-900 block mt-0.5 truncate" title={site.wayleaveStatus}>
                                                      {site.wayleaveStatus}
                                                    </span>
                                                  </div>
                                                  <div className="p-2 rounded bg-blue-50/60 border border-blue-200/80">
                                                    <span className="text-blue-700 uppercase font-bold block text-[9px]">
                                                      CTS RFS / Actual
                                                    </span>
                                                    <span className="font-mono font-bold text-blue-900 block mt-0.5">
                                                      {site.ctsRfsDate} / {site.actualCompletionDate}
                                                    </span>
                                                  </div>
                                                  <div className="p-2 rounded bg-slate-50 border border-slate-200/80">
                                                    <span className="text-slate-400 uppercase font-bold block text-[9px]">
                                                      PO / SOF / Alert
                                                    </span>
                                                    <span className="font-mono font-bold text-slate-800 block mt-0.5 truncate" title={`PO: ${site.poDate} • SOF: ${site.sofDate} • ${site.rfsAlertLabel}`}>
                                                      PO: {site.poDate} • {site.rfsAlertLabel}
                                                    </span>
                                                  </div>
                                                </div>

                                                {/* 5 Core Milestone Breakdown */}
                                                <div className="space-y-1.5 pt-1">
                                                  <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-500 block">
                                                    Core Work Milestone Breakdown
                                                  </span>
                                                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                                                    {MILESTONE_STAGES.map((stg) => {
                                                      const pct = site.project.milestones[stg]?.percentage ?? 0;
                                                      return (
                                                        <div
                                                          key={stg}
                                                          className="p-1.5 rounded border border-slate-100 bg-slate-50/70"
                                                        >
                                                          <div className="flex items-center justify-between text-[9.5px] font-bold text-slate-700 mb-1">
                                                            <span className="truncate" title={STAGE_SHORT_LABELS[stg]}>
                                                              {STAGE_SHORT_LABELS[stg].split(' ')[0]}
                                                            </span>
                                                            <span className="tabular-nums">{pct}%</span>
                                                          </div>
                                                          <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                                            <div
                                                              className="h-full rounded-full"
                                                              style={{
                                                                width: `${pct}%`,
                                                                backgroundColor: STAGE_HEX_COLORS[stg]
                                                              }}
                                                            />
                                                          </div>
                                                        </div>
                                                      );
                                                    })}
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

                              {/* Bottom Collapse Bar for Convenience */}
                              <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
                                <button
                                  type="button"
                                  onClick={() => toggleRfsMonth(group.monthKey)}
                                  className="px-2.5 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                                >
                                  <ChevronUp className="w-3 h-3" />
                                  <span>Collapse {group.monthLabel}</span>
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
            </div>
          )}

          {currentSlideIndex >= 4 && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                    <th className="py-2.5 px-3">Code &amp; Site Name</th>
                    <th className="py-2.5 px-2.5">Type &amp; District</th>
                    <th className="py-2.5 px-2.5">Contractor</th>
                    <th className="py-2.5 px-2.5">Status &amp; Wayleave</th>
                    <th className="py-2.5 px-2.5">PO &amp; SOF Dates</th>
                    <th className="py-2.5 px-2.5 text-center">CTS RFS</th>
                    <th className="py-2.5 px-3 text-center">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(reportData.siteChunks[chunkIndex] || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        No projects match active scope: <strong>{filterLabel}</strong>.
                      </td>
                    </tr>
                  ) : (
                    (reportData.siteChunks[chunkIndex] || []).map((row) => (
                      <tr key={row.project.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3">
                          <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                            {row.code}
                          </span>
                          <div className="font-bold text-slate-900 mt-0.5 line-clamp-1">
                            {row.name}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              getProjectTypeMeta(row.projectType).badgeClass
                            }`}
                          >
                            {row.projectType}
                          </span>
                          <div className="text-[11px] text-slate-600 mt-0.5">{row.district}</div>
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getContractorBadgeClass(
                              row.contractor
                            )}`}
                          >
                            {row.contractor}
                          </span>
                        </td>
                        <td className="py-2 px-2.5">
                          <div className="font-semibold text-slate-800 text-[11px]">
                            {row.projectStatus}
                          </div>
                          <div className="text-[10px] text-teal-700 font-semibold">
                            WL: {row.wayleavePct}% ({row.wayleaveStatus})
                          </div>
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <div className="font-mono text-[11px] font-semibold text-slate-800">
                            PO: {row.poDate}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            SOF: {row.sofDate}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          <div className="font-bold text-blue-700">{row.ctsRfsDate}</div>
                          <div className="text-[10px] text-slate-500">{row.rfsAlertLabel}</div>
                        </td>
                        <td className="py-2 px-3 text-center whitespace-nowrap">
                          <span
                            className={`font-black text-sm tabular-nums ${
                              row.milestonePct >= 100
                                ? 'text-emerald-700'
                                : row.deliveryHealth === 'Critical Overdue'
                                ? 'text-rose-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {row.milestonePct}%
                          </span>
                          <div className="text-[10px] text-slate-500">{row.deliveryHealth}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Slide Footer */}
        <div className="px-5 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <span>
            CTS Project Dashboard Presentation • {filterLabel}
          </span>
          <span className="font-bold text-slate-700">
            Slide {currentSlideIndex + 1} of {slideSpecs.length}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#0B1424]/75 backdrop-blur-md flex items-center justify-center ${
        isFullscreen ? 'p-0' : 'p-3 sm:p-5'
      }`}
    >
      <div
        className={`bg-white text-slate-900 flex flex-col shadow-2xl overflow-hidden border border-white/20 ${
          isFullscreen ? 'w-full h-full rounded-none' : 'w-full max-w-6xl max-h-[94vh] rounded-2xl'
        }`}
      >
        {/* Top Modal Controls */}
        <div className="px-5 py-3.5 bg-[#0F1B2D]/95 border-b border-white/15 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#14B8A6]/18 border border-[#14B8A6]/35 flex items-center justify-center shrink-0">
              <Presentation className="w-4 h-4 text-[#2DD4BF]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[15px] font-semibold tracking-tight">
                  {dashboardLabel} Slide Generator
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#14B8A6]/20 text-[#5EEAD4] border border-[#14B8A6]/35">
                  {slideSpecs.length} Slides
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <input
                  id="input-presentation-title"
                  type="text"
                  value={presentationTitle}
                  onChange={(e) => setPresentationTitle(e.target.value)}
                  placeholder="Presentation title..."
                  className="bg-white/10 border border-white/20 rounded-lg px-2.5 py-0.5 text-xs text-white focus:outline-hidden focus:ring-1 focus:ring-[#14B8A6] w-56 sm:w-72"
                />
                <span className="text-[11px] text-white/60 hidden sm:inline items-center gap-1">
                  <Calendar className="w-3 h-3 inline mr-1" />
                  {reportData.generatedDate}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {exportFeedback && (
              <span className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1 bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-1 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{exportFeedback}</span>
              </span>
            )}

            <button
              id="btn-download-pptx"
              type="button"
              onClick={handleDownloadPptx}
              disabled={isExporting}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{isExporting ? 'Generating .pptx...' : 'Download PowerPoint (.pptx)'}</span>
            </button>

            <button
              id="btn-toggle-presentation-fullscreen"
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 border border-slate-700"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Present Mode'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Present'}</span>
            </button>

            <button
              id="btn-close-slide-presentation"
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
              title="Close presentation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Slide Presentation Filters: Project Type, Contractor Organization & District */}
        <div className="px-5 py-2.5 bg-slate-100 border-b border-slate-200 space-y-2 shrink-0">
          {/* Row 1: Project Type Quick Filter Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1 mr-1">
              <Tag className="w-3.5 h-3.5 text-blue-600" />
              <span>Project Type:</span>
            </span>

            <button
              id="btn-slide-filter-type-all"
              type="button"
              onClick={() => handleSelectProjectType('ALL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all border ${
                selectedProjectType === 'ALL'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50 hover:text-blue-800'
              }`}
            >
              All Types ({projects.filter((p) => {
                if (selectedContractor !== 'ALL' && (p.contractor || '') !== selectedContractor) return false;
                if (selectedDistrict !== 'ALL' && (p.region || '') !== selectedDistrict) return false;
                return true;
              }).length})
            </button>

            {projectTypes.map((typeName) => {
              const count = projects.filter((p) => {
                if ((p.projectType || '') !== typeName) return false;
                if (selectedContractor !== 'ALL' && (p.contractor || '') !== selectedContractor) return false;
                if (selectedDistrict !== 'ALL' && (p.region || '') !== selectedDistrict) return false;
                return true;
              }).length;
              const isSelected = selectedProjectType === typeName;
              const slug = typeName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
              return (
                <button
                  key={typeName}
                  id={`btn-slide-filter-type-${slug}`}
                  type="button"
                  onClick={() => handleSelectProjectType(typeName)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all border inline-flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50 hover:text-blue-800'
                  }`}
                >
                  <span>{typeName}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold tabular-nums ${
                      isSelected
                        ? 'bg-blue-800/70 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Row 2: Contractor Organization & District Filters */}
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-200/80">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="select-slide-filter-contractor"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1 whitespace-nowrap"
              >
                <Building2 className="w-3.5 h-3.5 text-amber-600" />
                <span>Contractor Org:</span>
              </label>
              <select
                id="select-slide-filter-contractor"
                value={selectedContractor}
                onChange={(e) => handleSelectContractor(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">
                  All Contractors ({projects.filter((p) => {
                    if (selectedProjectType !== 'ALL' && (p.projectType || '') !== selectedProjectType) return false;
                    if (selectedDistrict !== 'ALL' && (p.region || '') !== selectedDistrict) return false;
                    return true;
                  }).length})
                </option>
                {availableContractors.map((cName) => {
                  const cnt = projects.filter((p) => {
                    if ((p.contractor || '') !== cName) return false;
                    if (selectedProjectType !== 'ALL' && (p.projectType || '') !== selectedProjectType) return false;
                    if (selectedDistrict !== 'ALL' && (p.region || '') !== selectedDistrict) return false;
                    return true;
                  }).length;
                  return (
                    <option key={cName} value={cName}>
                      {cName} ({cnt})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label
                htmlFor="select-slide-filter-district"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1 whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5 text-teal-600" />
                <span>District:</span>
              </label>
              <select
                id="select-slide-filter-district"
                value={selectedDistrict}
                onChange={(e) => handleSelectDistrict(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">
                  All Districts ({projects.filter((p) => {
                    if (selectedProjectType !== 'ALL' && (p.projectType || '') !== selectedProjectType) return false;
                    if (selectedContractor !== 'ALL' && (p.contractor || '') !== selectedContractor) return false;
                    return true;
                  }).length})
                </option>
                {availableDistricts.map((dist) => {
                  const cnt = projects.filter((p) => {
                    if ((p.region || '') !== dist) return false;
                    if (selectedProjectType !== 'ALL' && (p.projectType || '') !== selectedProjectType) return false;
                    if (selectedContractor !== 'ALL' && (p.contractor || '') !== selectedContractor) return false;
                    return true;
                  }).length;
                  return (
                    <option key={dist} value={dist}>
                      {dist} ({cnt})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-md bg-white border border-slate-300 text-[11px] font-bold text-slate-700 tabular-nums">
                Scoped Sites: <strong className="text-blue-700">{reportData.totalSites}</strong> / {projects.length}
              </span>

              {hasActiveFilter && (
                <button
                  id="btn-slide-reset-filters"
                  type="button"
                  onClick={handleResetAllFilters}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Main Presentation Workspace */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-slate-200/70">
          {/* Slide Thumbnails Navigation */}
          <div className="lg:w-60 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-3 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto shrink-0">
            <div className="hidden lg:flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-1 pb-1">
              <Layers className="w-3 h-3" />
              <span>Slides ({slideSpecs.length})</span>
            </div>
            {slideSpecs.map((spec, idx) => {
              const isCurrent = currentSlideIndex === idx;
              return (
                <button
                  key={spec.id}
                  id={`btn-slide-nav-${idx + 1}`}
                  type="button"
                  onClick={() => setCurrentSlideIndex(idx)}
                  className={`text-left px-3 py-2 rounded-lg border text-xs font-semibold transition-all shrink-0 lg:shrink ${
                    isCurrent
                      ? 'bg-blue-50 border-blue-500 text-blue-900 font-bold ring-1 ring-blue-300'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="truncate">{spec.title}</div>
                </button>
              );
            })}
          </div>

          {/* 16:9 Slide Stage */}
          <div className="flex-1 p-3 sm:p-5 flex flex-col items-center justify-center overflow-y-auto min-h-0">
            <div className="w-full max-w-5xl rounded-2xl overflow-hidden shadow-xl border border-slate-300 bg-white lg:aspect-video flex flex-col">
              {renderSlideBody()}
            </div>

            {/* Bottom Prev / Next Bar */}
            <div className="w-full max-w-5xl mt-3 flex items-center justify-between gap-3">
              <button
                id="btn-slide-prev"
                type="button"
                disabled={currentSlideIndex === 0}
                onClick={() => setCurrentSlideIndex((idx) => Math.max(0, idx - 1))}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1 shadow-2xs"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <span className="text-xs font-bold text-slate-700">
                {activeSlide?.title} ({currentSlideIndex + 1} / {slideSpecs.length})
              </span>

              <button
                id="btn-slide-next"
                type="button"
                disabled={currentSlideIndex >= slideSpecs.length - 1}
                onClick={() =>
                  setCurrentSlideIndex((idx) => Math.min(slideSpecs.length - 1, idx + 1))
                }
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1 shadow-2xs"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
