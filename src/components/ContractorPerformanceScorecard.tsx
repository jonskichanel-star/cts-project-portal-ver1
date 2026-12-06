import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FolderKanban,
  PlusCircle,
  RotateCcw,
  Search,
  Tag,
  TrendingUp,
  X
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { TelecomProject } from '../types';
import { getContractorBadgeClass, getContractorTheme } from '../data/contractors';
import { getProjectTypeMeta } from '../data/projectTypes';
import { evaluateRfsAlertForProject, MILESTONE_STAGES } from '../utils/alertEngine';
import { computeFleetPoIssuanceSummary, computeProjectPoSummary, formatRmCurrency } from '../utils/poUtils';
import { computeProjectEotImpact, ProjectEotImpact } from '../utils/eotUtils';

interface ContractorPerformanceScorecardProps {
  projects: TelecomProject[];
  contractors: string[];
  projectTypes: string[];
  onOpenProjectDetails: (project: TelecomProject) => void;
  onOpenAddProject?: () => void;
}

type ScorecardViewMode = 'per-month' | 'per-month-project';
type ScorecardSortKey =
  | 'month-desc'
  | 'score-desc'
  | 'progress-desc'
  | 'gain-desc'
  | 'alerts-desc'
  | 'eot-desc'
  | 'contractor-asc';

interface MonthlyProjectPerformanceRow {
  rowKey: string;
  monthKey: string;
  monthLabel: string;
  contractor: string;
  project: TelecomProject;
  logsInMonth: number;
  photosInMonth: number;
  monthlyProgressGain: number;
  stagesTouched: string[];
  isStartMonth: boolean;
  isCompletionMonth: boolean;
  isRfsTargetMonth: boolean;
  overdueStagesCount: number;
  rfsAlertLabel: 'CRITICAL' | 'MAJOR' | null;
  eotImpact: ProjectEotImpact;
  score: number;
  grade: string;
  gradeLabel: string;
  poTotalAmount: number;
  poTotalFormatted: string;
}

interface MonthlyContractorSummaryRow {
  rowKey: string;
  monthKey: string;
  monthLabel: string;
  contractor: string;
  projectCount: number;
  completedCount: number;
  onTrackCount: number;
  delayedOrCriticalCount: number;
  rfsTargetsDueInMonth: number;
  completionsDueInMonth: number;
  avgProgress: number;
  totalMonthlyGain: number;
  totalLogsInMonth: number;
  totalPhotosInMonth: number;
  criticalAlerts: number;
  majorAlerts: number;
  overdueStages: number;
  totalEotCount: number;
  approvedEotCount: number;
  pendingEotCount: number;
  rejectedEotCount: number;
  approvedExtensionDays: number;
  avgEotImpact: number;
  avgScore: number;
  grade: string;
  gradeLabel: string;
  totalPoAmount: number;
}

// Contractor bar chart colors are sourced directly from getContractorTheme(contractorName).hex

function extractMonthKey(dateStr?: string): string {
  if (!dateStr || dateStr.length < 7) return '';
  const candidate = dateStr.slice(0, 7);
  return /^\d{4}-\d{2}$/.test(candidate) ? candidate : '';
}

function formatMonthLabel(monthKey: string): string {
  if (!monthKey || !monthKey.includes('-')) return monthKey || '-';
  const [year, monthStr] = monthKey.split('-');
  const monthIdx = parseInt(monthStr, 10) - 1;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return monthIdx >= 0 && monthIdx < 12 ? `${names[monthIdx]} ${year}` : monthKey;
}

function enumerateSpanMonths(startMonth: string, endMonth: string, maxMonths: number = 18): string[] {
  if (!startMonth || !endMonth || startMonth > endMonth) return [];
  const [sy, sm] = startMonth.split('-').map(Number);
  const [ey, em] = endMonth.split('-').map(Number);
  if ([sy, sm, ey, em].some(isNaN)) return [];

  const result: string[] = [];
  let y = sy;
  let m = sm;
  let guard = 0;

  while ((y < ey || (y === ey && m <= em)) && guard < maxMonths) {
    result.push(`${y}-${m < 10 ? `0${m}` : m}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return result;
}

function computeProjectScore(project: TelecomProject): {
  score: number;
  grade: string;
  gradeLabel: string;
  overdueStagesCount: number;
  rfsAlertLabel: 'CRITICAL' | 'MAJOR' | null;
  eotImpact: ProjectEotImpact;
} {
  let overdueStagesCount = 0;
  let atRiskStagesCount = 0;

  MILESTONE_STAGES.forEach((stage) => {
    const st = project.milestones[stage]?.status;
    if (st === 'overdue') overdueStagesCount += 1;
    else if (st === 'at_risk') atRiskStagesCount += 1;
  });

  const rfsAlert = evaluateRfsAlertForProject(project);
  const rfsAlertLabel = rfsAlert ? rfsAlert.label : null;
  const eotImpact = computeProjectEotImpact(project);

  if (project.overallProgress >= 100 || project.status === 'Completed') {
    const completedScore = Math.max(0, Math.min(100, Math.round(100 + eotImpact.eotScoreImpact)));
    const completedGrade =
      eotImpact.eotScoreImpact === 0
        ? { grade: 'A+', gradeLabel: 'Completed' }
        : scoreToGrade(completedScore);
    return {
      score: completedScore,
      grade: completedGrade.grade,
      gradeLabel: eotImpact.eotScoreImpact === 0 ? 'Completed' : `${completedGrade.gradeLabel} · EOT`,
      overdueStagesCount: 0,
      rfsAlertLabel: null,
      eotImpact
    };
  }

  // Transparent weighted formula:
  // 50% Delivery Progress + 30% Stage Health + 20% RFS Target Adherence + EOT Schedule Impact (up to -20 pts)
  const progressPts = project.overallProgress * 0.5;
  const stagePenalty = overdueStagesCount * 7.5 + atRiskStagesCount * 3.5;
  const stagePts = Math.max(0, 30 - stagePenalty);
  const rfsPts = rfsAlertLabel === 'CRITICAL' ? 4 : rfsAlertLabel === 'MAJOR' ? 12 : 20;

  const score = Math.max(
    0,
    Math.min(100, Math.round(progressPts + stagePts + rfsPts + eotImpact.eotScoreImpact))
  );
  const { grade, gradeLabel } = scoreToGrade(score);

  return { score, grade, gradeLabel, overdueStagesCount, rfsAlertLabel, eotImpact };
}

function scoreToGrade(score: number): { grade: string; gradeLabel: string } {
  if (score >= 90) return { grade: 'A+', gradeLabel: 'Excellent' };
  if (score >= 80) return { grade: 'A', gradeLabel: 'Strong' };
  if (score >= 65) return { grade: 'B', gradeLabel: 'On Track' };
  if (score >= 50) return { grade: 'C', gradeLabel: 'Watch' };
  return { grade: 'D', gradeLabel: 'Critical' };
}

function getScoreBadgeClasses(score: number): string {
  if (score >= 80) return 'text-emerald-800 bg-emerald-50 border-emerald-200';
  if (score >= 65) return 'text-blue-800 bg-blue-50 border-blue-200';
  if (score >= 50) return 'text-amber-800 bg-amber-50 border-amber-200';
  return 'text-rose-800 bg-rose-50 border-rose-200';
}

export const ContractorPerformanceScorecard: React.FC<ContractorPerformanceScorecardProps> = ({
  projects,
  contractors,
  projectTypes,
  onOpenProjectDetails,
  onOpenAddProject
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<ScorecardViewMode>('per-month');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [selectedContractor, setSelectedContractor] = useState<string>('ALL');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<ScorecardSortKey>('month-desc');

  const handleTriggerSearch = () => {
    setAppliedSearch(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
  };

  // Build all Month x Project rows
  const allMonthProjectRows = useMemo<MonthlyProjectPerformanceRow[]>(() => {
    const rows: MonthlyProjectPerformanceRow[] = [];

    projects.forEach((proj) => {
      const startMonth = extractMonthKey(proj.startDate);
      const compMonth = extractMonthKey(proj.actualCompletionDate || proj.targetEndDate);
      const effectiveRfsDate = proj.approvedEotRfsDate || proj.ctsRfsDate;
      const rfsMonth = extractMonthKey(effectiveRfsDate);
      const originalRfsMonth = extractMonthKey(proj.originalCtsRfsDate);

      const monthSet = new Set<string>();
      if (startMonth) monthSet.add(startMonth);
      if (compMonth) monthSet.add(compMonth);
      if (rfsMonth) monthSet.add(rfsMonth);
      if (originalRfsMonth) monthSet.add(originalRfsMonth);

      MILESTONE_STAGES.forEach((stage) => {
        const mKey = extractMonthKey(proj.milestones[stage]?.targetDeadline);
        if (mKey) monthSet.add(mKey);
      });

      (proj.recentUpdates || []).forEach((u) => {
        const uMonth = extractMonthKey(u.date);
        if (uMonth) monthSet.add(uMonth);
      });

      // Also include active execution span between startMonth and latest target month
      const endAnchor = [compMonth, rfsMonth, originalRfsMonth].filter(Boolean).sort().pop() || '';
      if (startMonth && endAnchor && startMonth <= endAnchor) {
        enumerateSpanMonths(startMonth, endAnchor).forEach((m) => monthSet.add(m));
      }

      if (monthSet.size === 0) {
        monthSet.add(new Date().toISOString().slice(0, 7));
      }

      const { score, grade, gradeLabel, overdueStagesCount, rfsAlertLabel, eotImpact } =
        computeProjectScore(proj);
      const poSummary = computeProjectPoSummary(proj);
      const contractorName = proj.contractor || 'Unassigned';

      Array.from(monthSet)
        .sort()
        .forEach((monthKey) => {
          const monthLogs = (proj.recentUpdates || []).filter(
            (u) => extractMonthKey(u.date) === monthKey
          );
          const monthlyProgressGain = monthLogs.reduce(
            (sum, u) => sum + (Number(u.progressIncrement) || 0),
            0
          );
          const photosInMonth = monthLogs.reduce(
            (sum, u) => sum + (u.photos?.length || 0),
            0
          );
          const stagesTouched: string[] = Array.from(
            new Set<string>(monthLogs.map((u) => u.stageUpdated).filter(Boolean))
          );

          rows.push({
            rowKey: `${monthKey}__${proj.id}`,
            monthKey,
            monthLabel: formatMonthLabel(monthKey),
            contractor: contractorName,
            project: proj,
            logsInMonth: monthLogs.length,
            photosInMonth,
            monthlyProgressGain,
            stagesTouched,
            isStartMonth: startMonth === monthKey,
            isCompletionMonth: compMonth === monthKey,
            isRfsTargetMonth: rfsMonth === monthKey,
            overdueStagesCount,
            rfsAlertLabel,
            eotImpact,
            score,
            grade,
            gradeLabel,
            poTotalAmount: poSummary.totalAmount,
            poTotalFormatted: poSummary.formattedTotal
          });
        });
    });

    return rows;
  }, [projects]);

  // Distinct available months
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    allMonthProjectRows.forEach((r) => set.add(r.monthKey));
    return Array.from(set).sort();
  }, [allMonthProjectRows]);

  // Active contractor list across catalog + projects
  const activeContractors = useMemo(() => {
    return Array.from(
      new Set([...contractors, ...projects.map((p) => p.contractor).filter(Boolean)])
    );
  }, [contractors, projects]);

  // Filter Month x Project rows
  const filteredMonthProjectRows = useMemo(() => {
    const q = (appliedSearch || searchInput).trim().toLowerCase();

    const filtered = allMonthProjectRows.filter((row) => {
      if (selectedMonth !== 'ALL' && row.monthKey !== selectedMonth) return false;
      if (selectedContractor !== 'ALL' && row.contractor !== selectedContractor) return false;
      if (selectedType !== 'ALL' && row.project.projectType !== selectedType) return false;

      if (q) {
        const hit =
          row.project.code.toLowerCase().includes(q) ||
          row.project.name.toLowerCase().includes(q) ||
          row.contractor.toLowerCase().includes(q) ||
          row.project.region.toLowerCase().includes(q) ||
          (row.project.projectType || '').toLowerCase().includes(q) ||
          row.monthLabel.toLowerCase().includes(q) ||
          row.monthKey.toLowerCase().includes(q);
        if (!hit) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'score-desc') {
        return b.score - a.score || b.project.overallProgress - a.project.overallProgress;
      }
      if (sortBy === 'progress-desc') {
        return b.project.overallProgress - a.project.overallProgress || b.score - a.score;
      }
      if (sortBy === 'gain-desc') {
        return b.monthlyProgressGain - a.monthlyProgressGain || b.logsInMonth - a.logsInMonth;
      }
      if (sortBy === 'alerts-desc') {
        const aAlerts = (a.rfsAlertLabel === 'CRITICAL' ? 10 : a.rfsAlertLabel === 'MAJOR' ? 5 : 0) + a.overdueStagesCount;
        const bAlerts = (b.rfsAlertLabel === 'CRITICAL' ? 10 : b.rfsAlertLabel === 'MAJOR' ? 5 : 0) + b.overdueStagesCount;
        return bAlerts - aAlerts || a.score - b.score;
      }
      if (sortBy === 'eot-desc') {
        return (
          Math.abs(b.eotImpact.eotScoreImpact) - Math.abs(a.eotImpact.eotScoreImpact) ||
          b.eotImpact.totalEotCount - a.eotImpact.totalEotCount ||
          a.score - b.score
        );
      }
      if (sortBy === 'contractor-asc') {
        return a.contractor.localeCompare(b.contractor) || b.monthKey.localeCompare(a.monthKey);
      }
      // default: month-desc, then score-desc
      return b.monthKey.localeCompare(a.monthKey) || b.score - a.score;
    });
  }, [allMonthProjectRows, selectedMonth, selectedContractor, selectedType, appliedSearch, searchInput, sortBy]);

  // Aggregate into Per-Month Contractor Scorecard Rows (Month x Contractor)
  const monthlyContractorRows = useMemo<MonthlyContractorSummaryRow[]>(() => {
    const groupMap = new Map<string, MonthlyProjectPerformanceRow[]>();

    filteredMonthProjectRows.forEach((row) => {
      const key = `${row.monthKey}__${row.contractor}`;
      const list = groupMap.get(key) || [];
      list.push(row);
      groupMap.set(key, list);
    });

    const summaries: MonthlyContractorSummaryRow[] = [];

    groupMap.forEach((items, key) => {
      const first = items[0];
      const count = items.length;
      const completedCount = items.filter(
        (i) => i.project.status === 'Completed' || i.project.overallProgress >= 100
      ).length;
      const onTrackCount = items.filter((i) => i.project.status === 'On Track').length;
      const delayedOrCriticalCount = items.filter(
        (i) => i.project.status === 'Delayed' || i.project.status === 'Critical Overdue'
      ).length;
      const rfsTargetsDueInMonth = items.filter((i) => i.isRfsTargetMonth).length;
      const completionsDueInMonth = items.filter((i) => i.isCompletionMonth).length;

      const avgProgress = Math.round(
        items.reduce((s, i) => s + i.project.overallProgress, 0) / count
      );
      const totalMonthlyGain = items.reduce((s, i) => s + i.monthlyProgressGain, 0);
      const totalLogsInMonth = items.reduce((s, i) => s + i.logsInMonth, 0);
      const totalPhotosInMonth = items.reduce((s, i) => s + i.photosInMonth, 0);
      const criticalAlerts = items.filter((i) => i.rfsAlertLabel === 'CRITICAL').length;
      const majorAlerts = items.filter((i) => i.rfsAlertLabel === 'MAJOR').length;
      const overdueStages = items.reduce((s, i) => s + i.overdueStagesCount, 0);
      const totalEotCount = items.reduce((s, i) => s + i.eotImpact.totalEotCount, 0);
      const approvedEotCount = items.reduce((s, i) => s + i.eotImpact.approvedEotCount, 0);
      const pendingEotCount = items.reduce((s, i) => s + i.eotImpact.pendingEotCount, 0);
      const rejectedEotCount = items.reduce((s, i) => s + i.eotImpact.rejectedEotCount, 0);
      const approvedExtensionDays = items.reduce((s, i) => s + i.eotImpact.approvedExtensionDays, 0);
      const avgEotImpact = Math.round(
        items.reduce((s, i) => s + i.eotImpact.eotScoreImpact, 0) / count
      );
      const avgScore = Math.round(items.reduce((s, i) => s + i.score, 0) / count);
      const { grade, gradeLabel } = scoreToGrade(avgScore);
      const totalPoAmount = computeFleetPoIssuanceSummary(items.map((i) => i.project)).totalIssuanceAmount;

      summaries.push({
        rowKey: key,
        monthKey: first.monthKey,
        monthLabel: first.monthLabel,
        contractor: first.contractor,
        projectCount: count,
        completedCount,
        onTrackCount,
        delayedOrCriticalCount,
        rfsTargetsDueInMonth,
        completionsDueInMonth,
        avgProgress,
        totalMonthlyGain,
        totalLogsInMonth,
        totalPhotosInMonth,
        criticalAlerts,
        majorAlerts,
        overdueStages,
        totalEotCount,
        approvedEotCount,
        pendingEotCount,
        rejectedEotCount,
        approvedExtensionDays,
        avgEotImpact,
        avgScore,
        grade,
        gradeLabel,
        totalPoAmount
      });
    });

    return summaries.sort((a, b) => {
      if (sortBy === 'score-desc') return b.avgScore - a.avgScore || b.avgProgress - a.avgProgress;
      if (sortBy === 'progress-desc') return b.avgProgress - a.avgProgress || b.avgScore - a.avgScore;
      if (sortBy === 'gain-desc') return b.totalMonthlyGain - a.totalMonthlyGain || b.totalLogsInMonth - a.totalLogsInMonth;
      if (sortBy === 'alerts-desc') {
        const aErr = a.criticalAlerts * 10 + a.majorAlerts * 5 + a.overdueStages;
        const bErr = b.criticalAlerts * 10 + b.majorAlerts * 5 + b.overdueStages;
        return bErr - aErr || a.avgScore - b.avgScore;
      }
      if (sortBy === 'eot-desc') {
        return (
          Math.abs(b.avgEotImpact) - Math.abs(a.avgEotImpact) ||
          b.totalEotCount - a.totalEotCount ||
          a.avgScore - b.avgScore
        );
      }
      if (sortBy === 'contractor-asc') return a.contractor.localeCompare(b.contractor) || b.monthKey.localeCompare(a.monthKey);
      return b.monthKey.localeCompare(a.monthKey) || b.avgScore - a.avgScore;
    });
  }, [filteredMonthProjectRows, sortBy]);

  // Chart Data: Monthly Contractor Average Performance Score comparison
  const monthlyChartData = useMemo(() => {
    const monthsInScope: string[] = Array.from(
      new Set<string>(monthlyContractorRows.map((r) => r.monthKey))
    ).sort();
    const contractorsInScope: string[] = Array.from(
      new Set<string>(monthlyContractorRows.map((r) => r.contractor))
    );

    const data = monthsInScope.map((mKey) => {
      const point: Record<string, string | number> = {
        monthKey: mKey,
        monthLabel: formatMonthLabel(mKey)
      };
      contractorsInScope.forEach((c) => {
        const match = monthlyContractorRows.find((r) => r.monthKey === mKey && r.contractor === c);
        if (match) {
          point[c] = match.avgScore;
        }
      });
      return point;
    });

    return { data, contractorsInScope };
  }, [monthlyContractorRows]);

  // Scorecard Summary KPIs (unique projects matched + avg score + top contractor)
  const kpiSummary = useMemo(() => {
    const uniqueProjectMap = new Map<string, TelecomProject>();
    filteredMonthProjectRows.forEach((r) => uniqueProjectMap.set(r.project.id, r.project));
    const uniqueProjects = Array.from(uniqueProjectMap.values());

    const avgScore =
      filteredMonthProjectRows.length > 0
        ? Math.round(
            filteredMonthProjectRows.reduce((s, r) => s + r.score, 0) / filteredMonthProjectRows.length
          )
        : 0;

    const totalLogs = filteredMonthProjectRows.reduce((s, r) => s + r.logsInMonth, 0);
    const totalGain = filteredMonthProjectRows.reduce((s, r) => s + r.monthlyProgressGain, 0);

    // Top contractor by average score across scoped rows
    const contractorTotals = new Map<string, { sum: number; count: number }>();
    monthlyContractorRows.forEach((r) => {
      const prev = contractorTotals.get(r.contractor) || { sum: 0, count: 0 };
      contractorTotals.set(r.contractor, { sum: prev.sum + r.avgScore, count: prev.count + 1 });
    });

    let topContractor = '-';
    let topScore = 0;
    contractorTotals.forEach((val, name) => {
      const avg = Math.round(val.sum / val.count);
      if (avg > topScore) {
        topScore = avg;
        topContractor = name;
      }
    });

    let totalEotCount = 0;
    let approvedEotCount = 0;
    let pendingEotCount = 0;
    let rejectedEotCount = 0;
    let approvedExtensionDays = 0;
    let totalEotScoreImpact = 0;
    let sitesWithEot = 0;

    uniqueProjects.forEach((p) => {
      const imp = computeProjectEotImpact(p);
      if (imp.totalEotCount > 0) sitesWithEot += 1;
      totalEotCount += imp.totalEotCount;
      approvedEotCount += imp.approvedEotCount;
      pendingEotCount += imp.pendingEotCount;
      rejectedEotCount += imp.rejectedEotCount;
      approvedExtensionDays += imp.approvedExtensionDays;
      totalEotScoreImpact += imp.eotScoreImpact;
    });

    const avgEotImpact =
      uniqueProjects.length > 0 ? Math.round(totalEotScoreImpact / uniqueProjects.length) : 0;

    return {
      uniqueProjectsCount: uniqueProjects.length,
      monthsCovered: availableMonths.length,
      avgScore,
      totalLogs,
      totalGain,
      topContractor,
      topScore,
      totalEotCount,
      approvedEotCount,
      pendingEotCount,
      rejectedEotCount,
      approvedExtensionDays,
      avgEotImpact,
      sitesWithEot
    };
  }, [filteredMonthProjectRows, monthlyContractorRows, availableMonths.length]);

  const hasActiveFilters =
    selectedMonth !== 'ALL' ||
    selectedContractor !== 'ALL' ||
    selectedType !== 'ALL' ||
    Boolean(appliedSearch || searchInput);

  const handleResetFilters = () => {
    setSelectedMonth('ALL');
    setSelectedContractor('ALL');
    setSelectedType('ALL');
    handleClearSearch();
    setSortBy('month-desc');
  };

  // CSV Export respecting active view (Per Month vs Per Month · Per Project)
  const handleExportCsv = () => {
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };

    let headers: string[] = [];
    let rows: string[] = [];

    if (viewMode === 'per-month') {
      headers = [
        'Month',
        'Contractor',
        'Active Sites',
        'Completed Sites',
        'On Track Sites',
        'Delayed/Critical Sites',
        'RFS Targets Due',
        'Avg Progress (%)',
        'Monthly Progress Gain (%)',
        'Field Logs',
        'Site Photos',
        'Overdue Stages',
        'Critical RFS Alerts',
        'Major RFS Alerts',
        'EOT Approved',
        'EOT Pending',
        'EOT Rejected',
        'EOT Extension Days',
        'Avg EOT Score Impact',
        'PO + VO Value (RM)',
        'Performance Score',
        'Grade'
      ];
      rows = monthlyContractorRows.map((r) =>
        [
          r.monthLabel,
          r.contractor,
          r.projectCount,
          r.completedCount,
          r.onTrackCount,
          r.delayedOrCriticalCount,
          r.rfsTargetsDueInMonth,
          `${r.avgProgress}%`,
          `+${r.totalMonthlyGain}%`,
          r.totalLogsInMonth,
          r.totalPhotosInMonth,
          r.overdueStages,
          r.criticalAlerts,
          r.majorAlerts,
          r.approvedEotCount,
          r.pendingEotCount,
          r.rejectedEotCount,
          r.approvedExtensionDays,
          r.avgEotImpact,
          r.totalPoAmount,
          r.avgScore,
          `${r.grade} (${r.gradeLabel})`
        ]
          .map(escapeCsv)
          .join(',')
      );
    } else {
      headers = [
        'Month',
        'Contractor',
        'Project Code',
        'Project Name',
        'Project Type',
        'District',
        'Month Milestones',
        'Overall Progress (%)',
        'Monthly Gain (%)',
        'Field Logs in Month',
        'Photos in Month',
        'Overdue Stages',
        'RFS Alert',
        'Effective RFS Date',
        'EOT Approved',
        'EOT Pending',
        'EOT Rejected',
        'EOT Extension Days',
        'EOT Score Impact',
        'PO + VO Value (RM)',
        'Project Score',
        'Grade'
      ];
      rows = filteredMonthProjectRows.map((r) => {
        const flags = [
          r.isStartMonth ? 'Start' : '',
          r.isCompletionMonth ? 'Completion Due' : '',
          r.isRfsTargetMonth ? 'CTS RFS Target' : '',
          r.logsInMonth > 0 ? 'Field Activity' : ''
        ]
          .filter(Boolean)
          .join(' / ');
        return [
          r.monthLabel,
          r.contractor,
          r.project.code,
          r.project.name,
          r.project.projectType || '',
          r.project.region,
          flags || 'Active WIP',
          `${r.project.overallProgress}%`,
          `+${r.monthlyProgressGain}%`,
          r.logsInMonth,
          r.photosInMonth,
          r.overdueStagesCount,
          r.rfsAlertLabel || 'CLEAR',
          r.eotImpact.effectiveRfsDate || r.project.ctsRfsDate || '-',
          r.eotImpact.approvedEotCount,
          r.eotImpact.pendingEotCount,
          r.eotImpact.rejectedEotCount,
          r.eotImpact.approvedExtensionDays,
          r.eotImpact.eotScoreImpact,
          r.poTotalAmount,
          r.score,
          `${r.grade} (${r.gradeLabel})`
        ]
          .map(escapeCsv)
          .join(',');
      });
    }

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `cts-contractor-scorecard-${viewMode}-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="cts-contractor-performance-scorecard"
      className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden"
    >
      {/* Header Bar */}
      <div
        className={`px-5 py-4 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isExpanded ? 'border-b border-slate-200' : ''
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Contractor Performance Scorecard
              </h2>
              <span className="text-xs text-slate-500 font-medium">
                Per Month · Per Project &amp; Monthly Summary
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Scored 0–100 from live delivery progress (50%), milestone stage health (30%), CTS RFS target adherence (20%), and EOT schedule impact (up to -20 pts for Approved / Pending / Rejected EOTs).
            </p>
          </div>
        </div>

        {/* View Mode Switcher + Export + Collapse/Hide */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isExpanded && (
            <>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  id="btn-scorecard-mode-per-month"
                  type="button"
                  onClick={() => setViewMode('per-month')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    viewMode === 'per-month'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Per Month (Summary)</span>
                </button>
                <button
                  id="btn-scorecard-mode-per-project"
                  type="button"
                  onClick={() => setViewMode('per-month-project')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    viewMode === 'per-month-project'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FolderKanban className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Per Month · Per Project</span>
                </button>
              </div>

              <button
                id="btn-scorecard-export-csv"
                type="button"
                onClick={handleExportCsv}
                disabled={filteredMonthProjectRows.length === 0}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </>
          )}

          <button
            id="btn-scorecard-toggle-collapse"
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Show Scorecard</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Body */}
      {isExpanded && (projects.length === 0 ? (
        <div className="p-10 text-center">
          <BarChart3 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-800">No Contractor Scorecard Data Yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Register a project to track contractor performance per month and per project across Sabah deployment corridors.
          </p>
          {onOpenAddProject && (
            <button
              type="button"
              onClick={onOpenAddProject}
              className="mt-4 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Add First Project</span>
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 divide-x divide-y lg:divide-y-0 divide-slate-200 bg-slate-50/50">
            <div className="p-4">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Avg Scorecard Rating
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-slate-900 tabular-nums">
                  {kpiSummary.avgScore}
                </span>
                <span className="text-xs font-semibold text-slate-500">/ 100</span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Across {kpiSummary.uniqueProjectsCount} site{kpiSummary.uniqueProjectsCount !== 1 ? 's' : ''} · {kpiSummary.monthsCovered} month{kpiSummary.monthsCovered !== 1 ? 's' : ''}
              </span>
            </div>

            <div className="p-4">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Top Performing Contractor
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-base font-extrabold text-slate-900 truncate">
                  {kpiSummary.topContractor}
                </span>
                {kpiSummary.topScore > 0 && (
                  <span className="text-xs font-bold text-emerald-700 tabular-nums shrink-0">
                    ({kpiSummary.topScore}/100)
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Highest monthly average score
              </span>
            </div>

            <div className="p-4">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
                <span>EOT Scorecard Impact</span>
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span
                  className={`text-2xl font-black tabular-nums ${
                    kpiSummary.totalEotCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {kpiSummary.totalEotCount} EOT
                </span>
                {kpiSummary.avgEotImpact < 0 && (
                  <span className="text-xs font-bold text-rose-700 tabular-nums">
                    ({kpiSummary.avgEotImpact} pts avg)
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5 tabular-nums">
                {kpiSummary.totalEotCount > 0
                  ? `${kpiSummary.approvedEotCount} Appr (+${kpiSummary.approvedExtensionDays}d) · ${kpiSummary.pendingEotCount} Pend · ${kpiSummary.rejectedEotCount} Rej`
                  : 'No schedule extensions impacting scores'}
              </span>
            </div>

            <div className="p-4">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Monthly Field Output Logged
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-emerald-700 tabular-nums">
                  +{kpiSummary.totalGain}%
                </span>
                <span className="text-xs font-semibold text-slate-600 tabular-nums">
                  ({kpiSummary.totalLogs} log{kpiSummary.totalLogs !== 1 ? 's' : ''})
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Incremental progress recorded in scope
              </span>
            </div>

            <div className="p-4">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Active Scorecard Records
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-blue-700 tabular-nums">
                  {viewMode === 'per-month' ? monthlyContractorRows.length : filteredMonthProjectRows.length}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  {viewMode === 'per-month' ? 'Month × Contractor' : 'Month × Project'}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {selectedMonth === 'ALL' ? 'All active timeline months' : `Filtered to ${formatMonthLabel(selectedMonth)}`}
              </span>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="px-5 py-3 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Month Filter */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="scorecard-filter-month" className="font-semibold text-slate-600 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Month:</span>
                </label>
                <select
                  id="scorecard-filter-month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  <option value="ALL">All Months ({availableMonths.length})</option>
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Contractor Filter */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="scorecard-filter-contractor" className="font-semibold text-slate-600 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Contractor:</span>
                </label>
                <select
                  id="scorecard-filter-contractor"
                  value={selectedContractor}
                  onChange={(e) => setSelectedContractor(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  <option value="ALL">All Contractors</option>
                  {activeContractors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Project Type Filter */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="scorecard-filter-type" className="font-semibold text-slate-600 flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Type:</span>
                </label>
                <select
                  id="scorecard-filter-type"
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  <option value="ALL">All Types</option>
                  {projectTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="scorecard-sort-by" className="font-semibold text-slate-600">
                  Sort:
                </label>
                <select
                  id="scorecard-sort-by"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as ScorecardSortKey)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  <option value="month-desc">Month (Newest First)</option>
                  <option value="score-desc">Score (High → Low)</option>
                  <option value="progress-desc">Progress % (High → Low)</option>
                  <option value="gain-desc">Monthly Gain % (High → Low)</option>
                  <option value="alerts-desc">Alerts &amp; Overdue First</option>
                  <option value="eot-desc">EOT Impact (High → Low)</option>
                  <option value="contractor-asc">Contractor (A → Z)</option>
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  id="btn-reset-scorecard-filters"
                  type="button"
                  onClick={handleResetFilters}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold inline-flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {/* Search Input + Search Button */}
            <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[300px]">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="input-scorecard-search"
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setAppliedSearch(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleTriggerSearch();
                    }
                  }}
                  placeholder="Search contractor, project code, month..."
                  className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Clear scorecard search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                id="btn-scorecard-search"
                type="button"
                onClick={handleTriggerSearch}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors flex items-center gap-1 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>
            </div>
          </div>

          {/* Monthly Comparison Bar Chart (shown in Per Month mode when multiple data points exist) */}
          {viewMode === 'per-month' && monthlyChartData.data.length > 0 && monthlyChartData.contractorsInScope.length > 0 && (
            <div className="px-5 py-4 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                    <span>Monthly Contractor Performance Score Comparison (0–100)</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Side-by-side average monthly scorecard rating across active contractors
                  </p>
                </div>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChartData.data} margin={{ top: 8, right: 16, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="monthLabel"
                      tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [`${value}/100`, String(name)]}
                      contentStyle={{
                        backgroundColor: '#fff',
                        borderColor: '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px'
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {monthlyChartData.contractorsInScope.map((contractorName) => {
                      const cTheme = getContractorTheme(contractorName);
                      return (
                        <Bar
                          key={contractorName}
                          dataKey={contractorName}
                          name={contractorName}
                          fill={cTheme.hex}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={32}
                        />
                      );
                    })}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* VIEW 1: PER MONTH CONTRACTOR SUMMARY TABLE */}
          {viewMode === 'per-month' && (
            <div className="overflow-x-auto">
              {monthlyContractorRows.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  No monthly contractor scorecard records match your selected filters.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs min-w-[1080px]">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider">
                      <th className="py-3 px-4">Month</th>
                      <th className="py-3 px-3">Contractor</th>
                      <th className="py-3 px-3 text-center">Sites (Comp / Risk)</th>
                      <th className="py-3 px-3 text-center">RFS Due</th>
                      <th className="py-3 px-3">Avg Progress</th>
                      <th className="py-3 px-3 text-right">Monthly Gain &amp; Logs</th>
                      <th className="py-3 px-3 text-center">Alerts / Overdue</th>
                      <th className="py-3 px-3 text-center">EOT Impact</th>
                      <th className="py-3 px-3 text-right">PO + VO Value</th>
                      <th className="py-3 px-4 text-right">Scorecard Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {monthlyContractorRows.map((row) => {
                      const cTheme = getContractorTheme(row.contractor);
                      return (
                      <tr
                        key={row.rowKey}
                        onClick={() => {
                          setSelectedMonth(row.monthKey);
                          setSelectedContractor(row.contractor);
                          setViewMode('per-month-project');
                        }}
                        title="Click to inspect Per Month · Per Project breakdown for this contractor"
                        className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {row.monthLabel}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold border ${getContractorBadgeClass(row.contractor)}`}>
                            <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${cTheme.dotClass}`} />
                            <span>{row.contractor}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
                          <span className="font-bold text-slate-900">{row.projectCount}</span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-emerald-700 font-semibold">{row.completedCount} done</span>
                          {row.delayedOrCriticalCount > 0 && (
                            <>
                              <span className="text-slate-400 mx-1">/</span>
                              <span className="text-rose-700 font-semibold">{row.delayedOrCriticalCount} risk</span>
                            </>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center tabular-nums font-semibold text-blue-800">
                          {row.rfsTargetsDueInMonth > 0 ? `${row.rfsTargetsDueInMonth} site${row.rfsTargetsDueInMonth > 1 ? 's' : ''}` : '-'}
                        </td>
                        <td className="py-3 px-3 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${row.avgProgress}%`, backgroundColor: cTheme.hex }}
                              />
                            </div>
                            <span className="font-bold text-slate-900 tabular-nums w-9 text-right">
                              {row.avgProgress}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                          <span className={`font-bold ${row.totalMonthlyGain > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                            +{row.totalMonthlyGain}%
                          </span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-600">
                            {row.totalLogsInMonth} log{row.totalLogsInMonth !== 1 ? 's' : ''}
                            {row.totalPhotosInMonth > 0 ? ` / ${row.totalPhotosInMonth} pic` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
                          {row.criticalAlerts > 0 || row.majorAlerts > 0 || row.overdueStages > 0 ? (
                            <span className="text-[11px] font-bold text-rose-700">
                              {row.criticalAlerts > 0 ? `${row.criticalAlerts} CRIT` : ''}
                              {row.criticalAlerts > 0 && (row.majorAlerts > 0 || row.overdueStages > 0) ? ' · ' : ''}
                              {row.majorAlerts > 0 ? `${row.majorAlerts} MAJ` : ''}
                              {row.majorAlerts > 0 && row.overdueStages > 0 ? ' · ' : ''}
                              {row.overdueStages > 0 ? `${row.overdueStages} stg` : ''}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Clear</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
                          {row.totalEotCount > 0 ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[10.5px] font-bold">
                                <CalendarClock className="w-3 h-3 text-amber-600" />
                                <span>
                                  {row.approvedEotCount > 0 ? `${row.approvedEotCount} Appr` : ''}
                                  {row.approvedEotCount > 0 && (row.pendingEotCount > 0 || row.rejectedEotCount > 0) ? ' · ' : ''}
                                  {row.pendingEotCount > 0 ? `${row.pendingEotCount} Pend` : ''}
                                  {row.pendingEotCount > 0 && row.rejectedEotCount > 0 ? ' · ' : ''}
                                  {row.rejectedEotCount > 0 ? `${row.rejectedEotCount} Rej` : ''}
                                </span>
                              </span>
                              <div className="text-[10px] font-semibold text-rose-700">
                                {row.approvedExtensionDays > 0 ? `+${row.approvedExtensionDays}d · ` : ''}
                                {row.avgEotImpact < 0 ? `${row.avgEotImpact} pts` : '0 pts'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">
                              0 EOT
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatRmCurrency(row.totalPoAmount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold tabular-nums ${getScoreBadgeClasses(
                              row.avgScore
                            )}`}
                          >
                            <span>{row.avgScore}/100</span>
                            <span className="opacity-70">·</span>
                            <span>
                              {row.grade} ({row.gradeLabel})
                            </span>
                          </span>
                          {row.avgEotImpact < 0 && (
                            <span className="block text-[10px] font-semibold text-rose-600 mt-0.5 tabular-nums">
                              Incl. EOT {row.avgEotImpact} pts
                            </span>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* VIEW 2: PER MONTH · PER PROJECT CONTRACTOR SCORECARD TABLE */}
          {viewMode === 'per-month-project' && (
            <div className="overflow-x-auto">
              {filteredMonthProjectRows.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  No per-month, per-project scorecard rows match your selected filters.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs min-w-[1060px]">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[10.5px] font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3">Month</th>
                      <th className="py-2.5 px-2.5">Contractor</th>
                      <th className="py-2.5 px-2.5 whitespace-nowrap">Project Code</th>
                      <th className="py-2.5 px-3 min-w-[235px] max-w-[300px]">Project Name</th>
                      <th className="py-2.5 px-2.5">Month Milestone</th>
                      <th className="py-2.5 px-2.5">Live Progress</th>
                      <th className="py-2.5 px-2.5 text-right">Month Gain &amp; Logs</th>
                      <th className="py-2.5 px-2.5">RFS &amp; Stage Status</th>
                      <th className="py-2.5 px-2.5 text-center">EOT Impact</th>
                      <th className="py-2.5 px-2.5 text-right">Score</th>
                      <th className="py-2.5 px-3 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredMonthProjectRows.map((row) => {
                      const typeMeta = getProjectTypeMeta(row.project.projectType);
                      const effectiveRfs = row.eotImpact.effectiveRfsDate || row.project.ctsRfsDate;
                      const milestoneEvents = [
                        row.isStartMonth ? 'Start' : '',
                        row.isCompletionMonth ? 'Completion Due' : '',
                        row.isRfsTargetMonth ? (row.project.approvedEotRfsDate ? 'New RFS Due' : 'CTS RFS Due') : '',
                        row.logsInMonth > 0 ? 'Field Logs' : ''
                      ].filter(Boolean);

                      return (
                        <tr key={row.rowKey} className="hover:bg-slate-50/90 transition-colors">
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {row.monthLabel}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap font-semibold text-slate-800">
                            {row.contractor}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenProjectDetails(row.project)}
                              className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-blue-700 text-white font-mono text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              {row.project.code}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 min-w-[235px] max-w-[300px] whitespace-normal">
                            <button
                              type="button"
                              onClick={() => onOpenProjectDetails(row.project)}
                              className="text-left font-bold text-[12.5px] text-slate-900 hover:text-blue-700 transition-colors leading-snug break-words cursor-pointer"
                            >
                              {row.project.name}
                            </button>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1 flex-wrap mt-0.5">
                              <span className={`font-semibold ${typeMeta.hexColor ? '' : 'text-slate-600'}`}>
                                {row.project.projectType || 'Standard'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{row.project.region}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-700 whitespace-nowrap">
                            {milestoneEvents.length > 0 ? milestoneEvents.join(' · ') : 'Active WIP'}
                            {effectiveRfs && (
                              <span className="block text-[10px] font-mono text-slate-400">
                                {row.project.approvedEotRfsDate ? 'New RFS' : 'RFS'}: {effectiveRfs}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 min-w-[135px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    row.project.overallProgress >= 100
                                      ? 'bg-emerald-600'
                                      : row.project.status === 'Critical Overdue'
                                      ? 'bg-rose-600'
                                      : row.project.status === 'Delayed'
                                      ? 'bg-amber-500'
                                      : 'bg-blue-600'
                                  }`}
                                  style={{ width: `${row.project.overallProgress}%` }}
                                />
                              </div>
                              <span className="font-bold text-slate-900 tabular-nums w-9 text-right">
                                {row.project.overallProgress}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                            <span className={`font-bold ${row.monthlyProgressGain > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                              +{row.monthlyProgressGain}%
                            </span>
                            <span className="text-slate-400 mx-1">·</span>
                            <span className="text-slate-600">
                              {row.logsInMonth} log{row.logsInMonth !== 1 ? 's' : ''}
                            </span>
                            {row.stagesTouched.length > 0 && (
                              <span className="block text-[10px] text-slate-400 truncate max-w-[140px] ml-auto">
                                {row.stagesTouched.join(', ')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-bold ${
                                row.rfsAlertLabel === 'CRITICAL' || row.project.status === 'Critical Overdue'
                                  ? 'text-rose-700'
                                  : row.rfsAlertLabel === 'MAJOR' || row.project.status === 'Delayed'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {row.rfsAlertLabel
                                ? `${row.rfsAlertLabel} RFS`
                                : row.project.status}
                              {row.overdueStagesCount > 0 ? ` · ${row.overdueStagesCount} stage overdue` : ''}
                            </span>
                            <span className="block text-[10px] text-slate-500 tabular-nums">
                              PO: {row.poTotalFormatted}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums">
                            {row.eotImpact.totalEotCount > 0 ? (
                              <div className="space-y-0.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-bold ${
                                    row.eotImpact.rejectedEotCount > 0
                                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                                      : 'bg-amber-50 border-amber-200 text-amber-900'
                                  }`}
                                >
                                  <CalendarClock className="w-3 h-3 shrink-0" />
                                  <span>
                                    {row.eotImpact.approvedEotCount > 0
                                      ? `${row.eotImpact.approvedEotCount} Appr (+${row.eotImpact.approvedExtensionDays}d)`
                                      : row.eotImpact.pendingEotCount > 0
                                      ? `${row.eotImpact.pendingEotCount} Pending`
                                      : `${row.eotImpact.rejectedEotCount} Rejected`}
                                  </span>
                                </span>
                                <span className="block text-[10px] font-bold text-rose-700">
                                  {row.eotImpact.eotScoreImpact} pts
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">None</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold tabular-nums ${getScoreBadgeClasses(
                                row.score
                              )}`}
                            >
                              <span>{row.score}/100</span>
                              <span className="opacity-70">·</span>
                              <span>{row.grade}</span>
                            </span>
                            {row.eotImpact.eotScoreImpact < 0 && (
                              <span className="block text-[10px] font-semibold text-rose-600 mt-0.5 tabular-nums">
                                EOT {row.eotImpact.eotScoreImpact} pts
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenProjectDetails(row.project)}
                              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Site</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      ))}
    </section>
  );
};
