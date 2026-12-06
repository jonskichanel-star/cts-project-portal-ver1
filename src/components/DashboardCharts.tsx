import React, { useState, useMemo } from 'react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  LabelList,
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  CartesianGrid,
  ReferenceLine,
  PieChart, 
  Pie, 
  Cell
} from 'recharts';
import { TelecomProject, MilestoneStage, StandardMilestoneStage, ProjectType, ProjectStatusChoice } from '../types';
import { MILESTONE_STAGES, evaluateRfsAlertForProject } from '../utils/alertEngine';
import { ALL_PROJECT_TYPES, getProjectTypeMeta } from '../data/projectTypes';
import { PROJECT_STATUS_OPTIONS, PROJECT_STATUS_METAS, getProjectStatusMeta } from '../data/projectStatus';
import { CONTRACTOR_CHOICES, getContractorBadgeClass, getContractorTheme } from '../data/contractors';
import { 
  BarChart3, 
  PieChart as PieChartIcon, 
  TrendingUp, 
  AlertCircle, 
  Camera, 
  Layers,
  Filter,
  RotateCcw,
  Calendar,
  Layers2,
  ExternalLink,
  SlidersHorizontal,
  ChevronRight,
  FileText,
  Clock,
  Activity,
  Radio,
  Scissors,
  CheckCircle2,
  ShieldCheck,
  Award,
  Building2,
  Tag,
  PauseCircle,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

interface DashboardChartsProps {
  projects: TelecomProject[];
  projectTypes?: string[];
  contractors?: string[];
  selectedProject?: TelecomProject | null;
  onSelectProjectStage?: (stage: MilestoneStage) => void;
  onOpenProjectDetails?: (project: TelecomProject) => void;
  sections?: 'all' | 'progress-status-only' | 'charts-only';
}

interface ProgressStatusDisplayConfig {
  key: ProjectStatusChoice;
  step: number;
  label: string;
  badgeClass: string;
  iconBgClass: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

const PROGRESS_STATUS_CONFIG: ProgressStatusDisplayConfig[] = [
  {
    key: '1_Wayleave Application',
    step: 1,
    label: '1_Wayleave Application',
    badgeClass: 'bg-amber-100 text-amber-900 border border-amber-300',
    iconBgClass: 'bg-amber-50 text-amber-700',
    icon: FileText,
    description: 'Permits & Wayleave'
  },
  {
    key: '2_Pending Start Work',
    step: 2,
    label: '2_Pending Start Work',
    badgeClass: 'bg-orange-100 text-orange-900 border border-orange-300',
    iconBgClass: 'bg-orange-50 text-orange-700',
    icon: Clock,
    description: 'Pre-construction'
  },
  {
    key: '3_Work In Progress',
    step: 3,
    label: '3_Work In Progress',
    badgeClass: 'bg-blue-100 text-blue-900 border border-blue-300',
    iconBgClass: 'bg-blue-50 text-blue-700',
    icon: Activity,
    description: 'Civil & Fiber Works'
  },
  {
    key: '4_Last Pole',
    step: 4,
    label: '4_Last Pole',
    badgeClass: 'bg-cyan-100 text-cyan-900 border border-cyan-300',
    iconBgClass: 'bg-cyan-50 text-cyan-700',
    icon: Radio,
    description: 'Final Pole Erected'
  },
  {
    key: '5_Completed Splicing',
    step: 5,
    label: '5_Completed Splicing',
    badgeClass: 'bg-purple-100 text-purple-900 border border-purple-300',
    iconBgClass: 'bg-purple-50 text-purple-700',
    icon: Scissors,
    description: 'Optical Splicing'
  },
  {
    key: '6_Integrated',
    step: 6,
    label: '6_Integrated',
    badgeClass: 'bg-teal-100 text-teal-900 border border-teal-300',
    iconBgClass: 'bg-teal-50 text-teal-700',
    icon: CheckCircle2,
    description: 'Active Transmission'
  },
  {
    key: '7_Handover to Operation',
    step: 7,
    label: '7_Handover to Operation',
    badgeClass: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
    iconBgClass: 'bg-emerald-50 text-emerald-700',
    icon: ShieldCheck,
    description: 'Ops & NOC Handover'
  },
  {
    key: '8_Project Closed',
    step: 8,
    label: '8_Project Closed',
    badgeClass: 'bg-slate-200 text-slate-900 border border-slate-300',
    iconBgClass: 'bg-slate-100 text-slate-700',
    icon: Award,
    description: 'FAC Sign-Off Closed'
  },
  {
    key: '10_On Hold / KIV',
    step: 10,
    label: '10_On Hold / KIV',
    badgeClass: 'bg-rose-100 text-rose-900 border border-rose-300',
    iconBgClass: 'bg-rose-50 text-rose-700',
    icon: PauseCircle,
    description: 'Paused / Kept In View'
  }
];

const STAGE_COLORS: Record<StandardMilestoneStage, string> = {
  'Digging Hole': '#d97706', // amber-600
  'Pole Erected': '#2563eb', // blue-600
  'Pole Accessories Installation': '#0284c7', // sky-600
  'Cable Laying': '#059669', // emerald-600
  'Splicing & Testing Commissioning': '#7c3aed' // purple-600
};

const STATUS_COLORS: Record<string, string> = {
  'Completed': '#10b981',
  'On Track': '#3b82f6',
  'Delayed': '#f59e0b',
  'Critical Overdue': '#ef4444'
};

const PROJECT_TYPE_COLORS: Record<string, string> = {
  'Jendela': '#059669',        // emerald-600
  'POP Island': '#06b6d4',     // cyan-500
  'POP2': '#2563eb',           // blue-600
  'KKOM Protection': '#dc2626',// red-600
  'Relocation': '#d97706',     // amber-600
  'BAU': '#64748b',            // slate-500
  'FTTx': '#7c3aed',           // purple-600
  'UM5G': '#ec4899'            // pink-500
};

const STATUS_CHOICE_COLORS: Record<string, string> = {
  '1_Wayleave Application': '#f59e0b', // amber
  '2_Pending Start Work': '#ea580c',   // orange
  '3_Work In Progress': '#2563eb',     // blue
  '4_Last Pole': '#6366f1',            // indigo
  '5_Completed Splicing': '#9333ea',   // purple
  '6_Integrated': '#0d9488',           // teal
  '7_Handover to Operation': '#059669',// emerald
  '8_Project Closed': '#64748b',       // slate
  '10_On Hold / KIV': '#e11d48'        // rose
};

// Helper to extract YYYY-MM from project CTS RFS date
function getProjectCtsRfsMonth(p: TelecomProject): string {
  const rawDate = p.ctsRfsDate || '';
  if (rawDate && rawDate.length >= 7) {
    return rawDate.slice(0, 7);
  }
  return '';
}

// Helper to extract YYYY-MM from project completion date (actual completion or target end date)
function getProjectCompletionMonth(p: TelecomProject): string {
  const rawDate = p.actualCompletionDate || p.targetEndDate || '';
  if (rawDate && rawDate !== '-' && /^\d{4}-\d{2}/.test(rawDate)) {
    return rawDate.slice(0, 7);
  }
  return '';
}

// Helper to format YYYY-MM into "MMM YYYY" (e.g., "Sep 2026")
function formatMonthDisplay(monthKey: string): string {
  if (!monthKey || !monthKey.includes('-')) return monthKey;
  const [yearStr, monthStr] = monthKey.split('-');
  const monthNum = parseInt(monthStr, 10);
  const year = yearStr;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (monthNum >= 1 && monthNum <= 12) {
    return `${monthNames[monthNum - 1]} ${year}`;
  }
  return monthKey;
}

// Helper to format YYYY-MM-DD into "DD MMM YYYY" (e.g., "15 Dec 2026")
function formatCtsDateDisplay(rawDate: string): string {
  if (!rawDate || rawDate === 'Unscheduled') return 'Unscheduled';
  const parts = rawDate.split('-');
  if (parts.length !== 3) return rawDate;
  const [year, monthStr, dayStr] = parts;
  const monthNum = parseInt(monthStr, 10);
  const dayNum = parseInt(dayStr, 10);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (monthNum >= 1 && monthNum <= 12 && !Number.isNaN(dayNum)) {
    return `${dayNum} ${monthNames[monthNum - 1]} ${year}`;
  }
  return rawDate;
}

// Generate continuous sequence of months between min and max
function generateContinuousMonthRange(minMonth: string, maxMonth: string): string[] {
  const result: string[] = [];
  let [minY, minM] = minMonth.split('-').map(Number);
  let [maxY, maxM] = maxMonth.split('-').map(Number);

  // Buffer by 1 month before min and 1 month after max for smooth trajectory curves
  minM -= 1;
  if (minM < 1) {
    minM = 12;
    minY -= 1;
  }
  maxM += 1;
  if (maxM > 12) {
    maxM = 1;
    maxY += 1;
  }

  let curY = minY;
  let curM = minM;

  while (curY < maxY || (curY === maxY && curM <= maxM)) {
    const mStr = curM < 10 ? `0${curM}` : `${curM}`;
    result.push(`${curY}-${mStr}`);
    curM++;
    if (curM > 12) {
      curM = 1;
      curY++;
    }
  }
  return result;
}

// Helper to map progress percentage (0-100) to inferred project status lifecycle stage
function getStatusFromPercentage(pct: number): ProjectStatusChoice {
  if (pct >= 99) return '8_Project Closed';
  if (pct >= 90) return '7_Handover to Operation';
  if (pct >= 75) return '6_Integrated';
  if (pct >= 60) return '5_Completed Splicing';
  if (pct >= 45) return '4_Last Pole';
  if (pct >= 25) return '3_Work In Progress';
  if (pct >= 10) return '2_Pending Start Work';
  return '1_Wayleave Application';
}

// Formatter for Y-Axis showing both Project Status & Completion Percentage
function formatYAxisStatusAndPercent(val: number): string {
  if (val >= 98) return '100% (8_Closed)';
  if (val >= 88) return '90% (7_Handover)';
  if (val >= 73) return '75% (6_Integrated)';
  if (val >= 58) return '60% (5_Splicing)';
  if (val >= 43) return '45% (4_Last Pole)';
  if (val >= 23) return '25% (3_WIP)';
  if (val >= 8) return '10% (2_Pending)';
  return '0% (1_Wayleave)';
}

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  projects,
  projectTypes = ALL_PROJECT_TYPES as unknown as string[],
  contractors = CONTRACTOR_CHOICES as unknown as string[],
  selectedProject,
  onOpenProjectDetails,
  sections = 'all'
}) => {
  // Chart Tabs
  const [activeTab, setActiveTab] = useState<'cts-rfs' | 'milestones' | 'distribution' | 'velocity'>('cts-rfs');

  // In-Chart Filter State for Progress Status Breakdown & CTS RFS Chart
  const [progressStatusProjectType, setProgressStatusProjectType] = useState<string>('ALL');
  const [chartProjectType, setChartProjectType] = useState<string>('ALL');
  const [chartContractor, setChartContractor] = useState<string>('ALL');
  const [seriesGrouping, setSeriesGrouping] = useState<'rfs-vs-status' | 'counts' | 'contractor' | 'type' | 'sites' | 'fleet'>('rfs-vs-status');
  const [rfsDateGrouping, setRfsDateGrouping] = useState<'date' | 'month'>('date');
  const [activeMonthHover, setActiveMonthHover] = useState<string | null>(null);
  const [selectedStatusDetails, setSelectedStatusDetails] = useState<ProjectStatusChoice | null>(null);
  const [isChartCollapsed, setIsChartCollapsed] = useState<boolean>(false);

  // Filtered projects for "Total Projects by Progress Status" by Project Type
  const progressStatusProjects = useMemo(() => {
    if (progressStatusProjectType === 'ALL') return projects;
    return projects.filter((p) => p.projectType === progressStatusProjectType);
  }, [projects, progressStatusProjectType]);

  // Group projects by the 8 progress statuses requested (scoped to selected Project Type)
  const projectsByProgressStatus = useMemo(() => {
    const map: Record<ProjectStatusChoice, TelecomProject[]> = {
      '1_Wayleave Application': [],
      '2_Pending Start Work': [],
      '3_Work In Progress': [],
      '4_Last Pole': [],
      '5_Completed Splicing': [],
      '6_Integrated': [],
      '7_Handover to Operation': [],
      '8_Project Closed': [],
      '10_On Hold / KIV': []
    };

    progressStatusProjects.forEach((proj) => {
      const s = proj.projectStatus as ProjectStatusChoice;
      if (s && map[s]) {
        map[s].push(proj);
      }
    });

    return map;
  }, [progressStatusProjects]);

  const progressStatusStats = useMemo(() => {
    const count = progressStatusProjects.length;
    let rfsAlertsCount = 0;
    let sumPct = 0;
    progressStatusProjects.forEach((proj) => {
      sumPct += proj.overallProgress;
      if (evaluateRfsAlertForProject(proj)) {
        rfsAlertsCount += 1;
      }
    });
    return {
      totalCount: count,
      rfsAlertsCount,
      avgProgress: count > 0 ? Math.round(sumPct / count) : 0
    };
  }, [progressStatusProjects]);

  const handleProgressStatusTypeChange = (nextType: string) => {
    setProgressStatusProjectType(nextType);
    if (selectedStatusDetails) {
      const nextList = nextType === 'ALL' ? projects : projects.filter((p) => p.projectType === nextType);
      const stillHasSites = nextList.some((p) => p.projectStatus === selectedStatusDetails);
      if (!stillHasSites) {
        setSelectedStatusDetails(null);
      }
    }
  };

  // Compute aggregate statistics
  const totalProjects = projects.length;
  let totalPhotos = 0;
  let totalOverdueStages = 0;
  let totalCompletedStages = 0;

  const stageAverages: Record<StandardMilestoneStage, { totalPercent: number; count: number; overdueCount: number }> = {
    'Digging Hole': { totalPercent: 0, count: 0, overdueCount: 0 },
    'Pole Erected': { totalPercent: 0, count: 0, overdueCount: 0 },
    'Pole Accessories Installation': { totalPercent: 0, count: 0, overdueCount: 0 },
    'Cable Laying': { totalPercent: 0, count: 0, overdueCount: 0 },
    'Splicing & Testing Commissioning': { totalPercent: 0, count: 0, overdueCount: 0 }
  };

  const statusCountMap: Record<string, number> = {
    'Completed': 0,
    'On Track': 0,
    'Delayed': 0,
    'Critical Overdue': 0
  };

  let sumOverallProgress = 0;

  projects.forEach((proj) => {
    sumOverallProgress += proj.overallProgress;
    totalPhotos += (proj.photos?.length || 0);
    statusCountMap[proj.status] = (statusCountMap[proj.status] || 0) + 1;

    MILESTONE_STAGES.forEach((stage) => {
      const m = proj.milestones[stage];
      if (m) {
        stageAverages[stage].totalPercent += m.percentage;
        stageAverages[stage].count += 1;
        if (m.status === 'overdue') {
          stageAverages[stage].overdueCount += 1;
          totalOverdueStages += 1;
        }
        if (m.percentage >= 100) {
          totalCompletedStages += 1;
        }
      }
    });
  });

  const avgOverallProgress = totalProjects > 0 ? Math.round(sumOverallProgress / totalProjects) : 0;

  // --------------------------------------------------------------------------
  // CTS RFS Month & Project Completion Line Chart Data Preparation
  // --------------------------------------------------------------------------
  const allMonths = useMemo(() => {
    const monthsSet = new Set<string>();
    projects.forEach(p => {
      const mRfs = getProjectCtsRfsMonth(p);
      if (mRfs) monthsSet.add(mRfs);
      const mComp = getProjectCompletionMonth(p);
      if (mComp) monthsSet.add(mComp);
    });
    const sorted = Array.from(monthsSet).sort();
    if (sorted.length === 0) return ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    return generateContinuousMonthRange(sorted[0], sorted[sorted.length - 1]);
  }, [projects]);

  // Filtered projects strictly for the in-chart Project Type & Contractor filters
  const chartFilteredProjects = useMemo(() => {
    return projects.filter(p => {
      if (chartProjectType !== 'ALL' && p.projectType !== chartProjectType) {
        return false;
      }
      if (chartContractor !== 'ALL' && p.contractor !== chartContractor) {
        return false;
      }
      return true;
    });
  }, [projects, chartProjectType, chartContractor]);

  // Total project completions and CTS RFS targets in filtered fleet
  const totalCompletionsInFleet = useMemo(() => {
    return chartFilteredProjects.filter(p => !!getProjectCompletionMonth(p)).length;
  }, [chartFilteredProjects]);

  const totalCtsRfsInFleet = useMemo(() => {
    return chartFilteredProjects.filter(p => !!getProjectCtsRfsMonth(p)).length;
  }, [chartFilteredProjects]);

  // Determine active project types in filtered view
  const activeProjectTypesInFleet = useMemo(() => {
    const set = new Set<string>();
    chartFilteredProjects.forEach(p => {
      if (p.projectType) set.add(p.projectType);
    });
    if (set.size === 0) {
      projects.forEach(p => { if (p.projectType) set.add(p.projectType); });
    }
    return projectTypes.filter(t => set.has(t));
  }, [chartFilteredProjects, projects, projectTypes]);

  // Determine active contractors in filtered view & active single-contractor theme
  const activeContractorsInFleet = useMemo(() => {
    const set = new Set<string>();
    chartFilteredProjects.forEach((p) => {
      if (p.contractor) set.add(p.contractor);
    });
    if (set.size === 0) {
      projects.forEach((p) => {
        if (p.contractor) set.add(p.contractor);
      });
    }
    const ordered = contractors.filter((c) => set.has(c));
    set.forEach((c) => {
      if (!ordered.includes(c)) ordered.push(c);
    });
    return ordered;
  }, [chartFilteredProjects, projects, contractors]);

  const activeContractorTheme = useMemo(() => {
    if (chartContractor !== 'ALL') {
      return getContractorTheme(chartContractor);
    }
    if (activeContractorsInFleet.length === 1) {
      return getContractorTheme(activeContractorsInFleet[0]);
    }
    return null;
  }, [chartContractor, activeContractorsInFleet]);

  // Generate CTS RFS Month Line Chart Data points with Counts, Status and Percentage
  const ctsRfsLineData = useMemo(() => {
    return allMonths.map(monthKey => {
      const monthLabel = formatMonthDisplay(monthKey);
      
      // 1. Count of project completion for this month
      const completionProjects = chartFilteredProjects.filter(
        p => getProjectCompletionMonth(p) === monthKey
      );
      const completionCount = completionProjects.length;

      // 2. Count of project with CTS RFS month
      const ctsRfsProjects = chartFilteredProjects.filter(
        p => getProjectCtsRfsMonth(p) === monthKey
      );
      const ctsRfsCount = ctsRfsProjects.length;

      // Combined projects active in this month
      const monthProjectsMap = new Map<string, TelecomProject>();
      completionProjects.forEach(p => monthProjectsMap.set(p.id, p));
      ctsRfsProjects.forEach(p => monthProjectsMap.set(p.id, p));
      const projectsInMonth = Array.from(monthProjectsMap.values());

      const point: any = {
        monthKey,
        monthLabel,
        completionCount,
        ctsRfsCount,
        completionProjects,
        ctsRfsProjects,
        totalSites: projectsInMonth.length,
        projects: projectsInMonth,
        targetRfs: 100
      };

      // 1. By Project Type: compute average percentage and dominant status for this month
      projectTypes.forEach(tp => {
        const typeProjects = projectsInMonth.filter(p => p.projectType === tp);
        if (typeProjects.length > 0) {
          const avgPct = Math.round(
            typeProjects.reduce((sum, p) => sum + p.overallProgress, 0) / typeProjects.length
          );
          point[tp] = avgPct;
          point[`${tp}_status`] = typeProjects[0].projectStatus || getStatusFromPercentage(avgPct);
          point[`${tp}_count`] = typeProjects.length;
          point[`${tp}_sites`] = typeProjects;
        } else {
          point[tp] = null;
        }
      });

      // 1b. By Contractor: compute average percentage per contractor for this month
      activeContractorsInFleet.forEach((contractorName) => {
        const cProjects = projectsInMonth.filter((p) => p.contractor === contractorName);
        if (cProjects.length > 0) {
          const avgPct = Math.round(
            cProjects.reduce((sum, p) => sum + p.overallProgress, 0) / cProjects.length
          );
          point[`contractor_${contractorName}`] = avgPct;
        } else {
          point[`contractor_${contractorName}`] = null;
        }
      });

      // 2. Fleet Average progress % and status in this month
      if (projectsInMonth.length > 0) {
        const fleetAvgPct = Math.round(
          projectsInMonth.reduce((sum, p) => sum + p.overallProgress, 0) / projectsInMonth.length
        );
        point['fleetAverage'] = fleetAvgPct;
        point['fleetStatus'] = getStatusFromPercentage(fleetAvgPct);
      } else {
        point['fleetAverage'] = null;
        point['fleetStatus'] = null;
      }

      // 3. Individual Site lines (when viewing by sites)
      chartFilteredProjects.forEach(p => {
        if (getProjectCompletionMonth(p) === monthKey || getProjectCtsRfsMonth(p) === monthKey) {
          point[p.code] = p.overallProgress;
          point[`${p.code}_status`] = p.projectStatus;
          point[`${p.code}_project`] = p;
        } else {
          point[p.code] = null;
        }
      });

      return point;
    });
  }, [allMonths, chartFilteredProjects, projectTypes, activeContractorsInFleet]);

  // Peak activity statistics
  const peakMonthStat = useMemo(() => {
    let maxComp = 0;
    let maxCompLabel = '';
    let maxRfs = 0;
    let maxRfsLabel = '';
    ctsRfsLineData.forEach(d => {
      if (d.completionCount > maxComp) {
        maxComp = d.completionCount;
        maxCompLabel = d.monthLabel;
      }
      if (d.ctsRfsCount > maxRfs) {
        maxRfs = d.ctsRfsCount;
        maxRfsLabel = d.monthLabel;
      }
    });
    return { 
      maxComp, 
      maxCompLabel: maxCompLabel || 'None',
      maxRfs,
      maxRfsLabel: maxRfsLabel || 'None'
    };
  }, [ctsRfsLineData]);

  // --------------------------------------------------------------------------
  // CTS RFS Date vs. Progress Status Stacked Bar Chart Data
  // --------------------------------------------------------------------------
  const rfsVsStatusData = useMemo(() => {
    const bucketMap = new Map<string, TelecomProject[]>();

    chartFilteredProjects.forEach((proj) => {
      const rawDate = proj.ctsRfsDate || (proj.targetEndDate && proj.targetEndDate !== '-' ? proj.targetEndDate : '');
      let key = 'Unscheduled';
      if (rawDate && rawDate !== '-') {
        key = rfsDateGrouping === 'month' && rawDate.length >= 7 ? rawDate.slice(0, 7) : rawDate;
      }
      const list = bucketMap.get(key) || [];
      list.push(proj);
      bucketMap.set(key, list);
    });

    const sortedKeys = Array.from(bucketMap.keys()).sort((a, b) => {
      if (a === 'Unscheduled') return 1;
      if (b === 'Unscheduled') return -1;
      return a.localeCompare(b);
    });

    return sortedKeys.map((dateKey) => {
      const bucketProjects = bucketMap.get(dateKey) || [];
      const dateLabel =
        dateKey === 'Unscheduled'
          ? 'Unscheduled'
          : rfsDateGrouping === 'month'
          ? formatMonthDisplay(dateKey)
          : formatCtsDateDisplay(dateKey);

      const avgProgress =
        bucketProjects.length > 0
          ? Math.round(bucketProjects.reduce((sum, p) => sum + p.overallProgress, 0) / bucketProjects.length)
          : 0;

      const statusCounts: Record<ProjectStatusChoice, number> = {
        '1_Wayleave Application': 0,
        '2_Pending Start Work': 0,
        '3_Work In Progress': 0,
        '4_Last Pole': 0,
        '5_Completed Splicing': 0,
        '6_Integrated': 0,
        '7_Handover to Operation': 0,
        '8_Project Closed': 0,
        '10_On Hold / KIV': 0
      };

      bucketProjects.forEach((p) => {
        const st = p.projectStatus as ProjectStatusChoice;
        if (st && statusCounts[st] !== undefined) {
          statusCounts[st] += 1;
        }
      });

      const point: Record<string, any> = {
        dateKey,
        dateLabel,
        totalSites: bucketProjects.length,
        avgProgress,
        projects: bucketProjects,
        statusCounts
      };

      PROJECT_STATUS_OPTIONS.forEach((st) => {
        point[st] = statusCounts[st];
      });

      return point;
    });
  }, [chartFilteredProjects, rfsDateGrouping]);

  const activeProgressStatuses = useMemo(() => {
    const present = PROJECT_STATUS_OPTIONS.filter((st) =>
      rfsVsStatusData.some((d) => Number(d[st] || 0) > 0)
    );
    return present.length > 0 ? present : [...PROJECT_STATUS_OPTIONS];
  }, [rfsVsStatusData]);

  const rfsVsStatusSummary = useMemo(() => {
    let peakDateLabel = '-';
    let peakSiteCount = 0;
    let closedOrHandoverCount = 0;

    rfsVsStatusData.forEach((d) => {
      if (d.totalSites > peakSiteCount) {
        peakSiteCount = d.totalSites;
        peakDateLabel = d.dateLabel;
      }
    });

    chartFilteredProjects.forEach((p) => {
      if (p.projectStatus === '7_Handover to Operation' || p.projectStatus === '8_Project Closed') {
        closedOrHandoverCount += 1;
      }
    });

    return {
      distinctDates: rfsVsStatusData.filter((d) => d.dateKey !== 'Unscheduled').length,
      peakDateLabel,
      peakSiteCount,
      closedOrHandoverCount
    };
  }, [rfsVsStatusData, chartFilteredProjects]);

  // Milestone Stages Line Chart Data (converted from former bar chart)
  const milestoneLineData = useMemo(() => {
    return MILESTONE_STAGES.map((stage) => {
      const avg = stageAverages[stage].count > 0 
        ? Math.round(stageAverages[stage].totalPercent / stageAverages[stage].count) 
        : 0;
      
      const selectedProjValue = selectedProject?.milestones[stage]?.percentage ?? null;

      return {
        stageName: stage,
        shortName:
          stage === 'Splicing & Testing Commissioning'
            ? 'Splicing/Test'
            : stage === 'Pole Accessories Installation'
            ? 'Pole Access.'
            : stage,
        fleetAverage: avg,
        target: 100,
        selectedProject: selectedProjValue,
        overdueCount: stageAverages[stage].overdueCount,
        color: STAGE_COLORS[stage]
      };
    });
  }, [stageAverages, selectedProject]);

  // Status Donut Chart Data
  const statusChartData = useMemo(() => {
    return Object.entries(statusCountMap)
      .filter(([_, count]) => count > 0)
      .map(([status, count]) => ({
        name: status,
        value: count,
        color: STATUS_COLORS[status] || '#94a3b8'
      }));
  }, [statusCountMap]);

  // Project Velocity Trend Data
  const trendChartData = useMemo(() => {
    if (projects.length === 0) return [];
    const dailyUpdatesAggregated: Record<string, number> = {};
    projects.forEach(p => {
      p.recentUpdates?.forEach(u => {
        const date = u.date || 'Recent';
        dailyUpdatesAggregated[date] = (dailyUpdatesAggregated[date] || 0) + 1;
      });
    });

    const data = Object.entries(dailyUpdatesAggregated)
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([date, count]) => ({
        date: date.length > 5 ? date.slice(5) : date,
        updates: count
      }));

    if (data.length === 1) {
      data.unshift({ date: 'Prev', updates: 0 });
    }
    return data;
  }, [projects]);

  const hasActiveInChartFilters = chartProjectType !== 'ALL' || chartContractor !== 'ALL';

  // Custom X-Axis tick rendering Month label, Total Actual Completion Count, and CTS Target RFS Count
  const renderMonthXAxisTick = (props: any) => {
    const { x, y, payload } = props;
    const monthData = ctsRfsLineData.find(
      (d) => d.monthLabel === payload.value || d.monthKey === payload.value
    );
    const compCount = monthData?.completionCount ?? 0;
    const rfsCount = monthData?.ctsRfsCount ?? 0;

    return (
      <g transform={`translate(${x},${y})`}>
        {/* Month Label */}
        <text
          x={0}
          y={0}
          dy={13}
          textAnchor="middle"
          fill="#1e293b"
          fontSize={11}
          fontWeight={700}
        >
          {payload.value}
        </text>

        {/* Pill Badge Container */}
        <rect
          x={-60}
          y={17}
          width={120}
          height={18}
          rx={9}
          fill="#f8fafc"
          stroke="#cbd5e1"
          strokeWidth={1}
        />

        {/* Dual Counts: Total Actual Completion vs CTS Target RFS */}
        <text
          x={0}
          y={30}
          textAnchor="middle"
          fontSize={9.5}
          fontWeight={700}
        >
          <tspan fill="#059669">{compCount} Comp</tspan>
          <tspan fill="#94a3b8"> | </tspan>
          <tspan fill="#2563eb">{rfsCount} RFS</tspan>
        </text>
      </g>
    );
  };

  // Custom X-Axis tick rendering CTS RFS Date + Site Count & Avg Progress
  const renderRfsDateXAxisTick = (props: any) => {
    const { x, y, payload } = props;
    const bucket = rfsVsStatusData.find(
      (d) => d.dateLabel === payload.value || d.dateKey === payload.value
    );
    const totalSites = bucket?.totalSites ?? 0;
    const avgPct = bucket?.avgProgress ?? 0;

    return (
      <g transform={`translate(${x},${y})`}>
        <text
          x={0}
          y={0}
          dy={13}
          textAnchor="middle"
          fill="#1e293b"
          fontSize={11}
          fontWeight={700}
        >
          {payload.value}
        </text>
        <rect
          x={-54}
          y={17}
          width={108}
          height={18}
          rx={9}
          fill="#f8fafc"
          stroke="#cbd5e1"
          strokeWidth={1}
        />
        <text
          x={0}
          y={30}
          textAnchor="middle"
          fontSize={9.5}
          fontWeight={700}
        >
          <tspan fill="#2563eb">{totalSites} site{totalSites !== 1 ? 's' : ''}</tspan>
          <tspan fill="#94a3b8"> | </tspan>
          <tspan fill="#059669">{avgPct}%</tspan>
        </text>
      </g>
    );
  };

  const showProgressStatus = sections === 'all' || sections === 'progress-status-only';
  const showCharts = sections === 'all' || sections === 'charts-only';

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      
      {/* Top Section: Total Projects by Progress Status Breakdown */}
      {showProgressStatus && (
      <div className={`${showCharts ? 'border-b border-slate-200' : ''} bg-white`}>
        
        {/* Header Bar */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900">
                  Total Projects by Progress Status
                </h3>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-black bg-blue-100 text-blue-800 border border-blue-200">
                  {progressStatusStats.totalCount}{' '}
                  {progressStatusProjectType === 'ALL' ? 'Total' : progressStatusProjectType}{' '}
                  {progressStatusStats.totalCount === 1 ? 'Project' : 'Projects'}
                  {progressStatusProjectType !== 'ALL' ? ` (of ${totalProjects})` : ''}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribution across delivery progress stages: 1_Wayleave Application to 8_Project Closed &amp; 10_On Hold / KIV
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Project Type Filter for Total Projects by Progress Status */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <label
                htmlFor="progress-status-filter-type"
                className="font-semibold text-slate-600 flex items-center gap-1 whitespace-nowrap"
              >
                <Tag className="w-3.5 h-3.5 text-blue-600" />
                <span>Project Type:</span>
              </label>
              <select
                id="progress-status-filter-type"
                value={progressStatusProjectType}
                onChange={(e) => handleProgressStatusTypeChange(e.target.value)}
                className="bg-white border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden shadow-2xs"
              >
                <option value="ALL">All Types ({projects.length})</option>
                {projectTypes.map((type) => {
                  const count = projects.filter((p) => p.projectType === type).length;
                  return (
                    <option key={type} value={type}>
                      {type} ({count})
                    </option>
                  );
                })}
              </select>
              {progressStatusProjectType !== 'ALL' && (
                <button
                  id="btn-reset-progress-status-type"
                  type="button"
                  onClick={() => handleProgressStatusTypeChange('ALL')}
                  className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold transition-colors"
                  title="Reset Project Type filter"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {progressStatusStats.rfsAlertsCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold animate-pulse">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{progressStatusStats.rfsAlertsCount} RFS Alert{progressStatusStats.rfsAlertsCount !== 1 ? 's' : ''}</span>
              </span>
            )}
            <div className="text-right hidden sm:block">
              <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                {progressStatusProjectType === 'ALL' ? 'Fleet Overall Progress' : `${progressStatusProjectType} Progress`}
              </span>
              <span className="text-xs font-extrabold text-emerald-700">
                {progressStatusStats.avgProgress}% average
              </span>
            </div>
          </div>
        </div>

        {/* 8 Progress Status Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 divide-x divide-y lg:divide-y-0 divide-slate-200">
          {PROGRESS_STATUS_CONFIG.map((cfg) => {
            const statusProjects = projectsByProgressStatus[cfg.key] || [];
            const count = statusProjects.length;
            const pct = progressStatusStats.totalCount > 0 ? Math.round((count / progressStatusStats.totalCount) * 100) : 0;
            const isSelected = selectedStatusDetails === cfg.key;
            const Icon = cfg.icon;

            return (
              <div
                key={cfg.key}
                onClick={() => {
                  if (count > 0) {
                    setSelectedStatusDetails(isSelected ? null : cfg.key);
                  }
                }}
                className={`p-3.5 flex flex-col justify-between transition-all ${
                  count > 0 ? 'cursor-pointer hover:bg-slate-50' : 'opacity-60 bg-slate-50/50'
                } ${isSelected ? 'ring-2 ring-blue-500 bg-blue-50/40 z-10' : ''}`}
              >
                {/* Step badge & Icon */}
                <div className="flex items-center justify-between mb-2">
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${cfg.badgeClass}`}>
                    {cfg.step}
                  </span>
                  <div className={`w-6 h-6 rounded-md flex items-center justify-center ${cfg.iconBgClass}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Big Count */}
                <div className="my-1">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-black text-slate-900 tracking-tight">
                      {count}
                    </span>
                    <span className="text-[10px] text-slate-400 font-bold">
                      ({pct}%)
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-medium">
                    {count === 1 ? 'project' : 'projects'}
                  </span>
                </div>

                {/* Status Name */}
                <div className="mt-1">
                  <p className="text-[11px] font-bold text-slate-800 leading-snug break-words">
                    {cfg.key}
                  </p>
                  <p className="text-[9.5px] text-slate-500 truncate mt-0.5" title={cfg.description}>
                    {cfg.description}
                  </p>
                </div>

                {/* Bottom interactive hint */}
                {count > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] font-bold text-blue-600">
                    <span>{isSelected ? 'Hide sites ▲' : 'View sites ▼'}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Expandable Project List Drawer when a status card is clicked */}
        {selectedStatusDetails && (
          <div className="p-4 bg-slate-50 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-900">
                  Projects in Progress Status:
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-blue-100 text-blue-800 border border-blue-200">
                  {selectedStatusDetails} ({projectsByProgressStatus[selectedStatusDetails].length})
                </span>
                {progressStatusProjectType !== 'ALL' && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 flex items-center gap-1">
                    <Tag className="w-3 h-3 text-indigo-600" />
                    <span>Type: {progressStatusProjectType}</span>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedStatusDetails(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded hover:bg-slate-200/60"
              >
                Close ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {projectsByProgressStatus[selectedStatusDetails].map((p) => (
                <div
                  key={p.id}
                  onClick={() => onOpenProjectDetails && onOpenProjectDetails(p)}
                  className="p-3 bg-white rounded-lg border border-slate-200 hover:border-blue-400 hover:shadow-xs cursor-pointer transition-all flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-slate-900 group-hover:text-blue-600 truncate">
                        {p.code}
                      </span>
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-700 rounded border border-slate-200">
                        {p.projectType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium line-clamp-1 mb-2">
                      {p.name}
                    </p>
                    <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                      <div>Region: <strong className="text-slate-700">{p.region}</strong></div>
                      <div>Contractor: <strong className="text-slate-700">{p.contractor}</strong></div>
                      <div>CTS RFS: <strong className="text-blue-700">{p.ctsRfsDate || '-'}</strong></div>
                      <div>Progress: <strong className="text-emerald-700">{p.overallProgress}%</strong></div>
                    </div>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-blue-600 font-bold">
                    <span>Open Site Details</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
      )}

      {/* Chart Section Header & Navigation Tabs */}
      {showCharts && (
      <>
      <div
        className={`px-5 py-3.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 ${
          !isChartCollapsed ? 'border-b border-slate-200' : ''
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>
                {activeTab === 'cts-rfs' && seriesGrouping === 'rfs-vs-status'
                  ? 'CTS RFS Date vs. Progress Status'
                  : 'Per Month: Actual Completion vs. CTS RFS'}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                {activeTab === 'cts-rfs' && seriesGrouping === 'rfs-vs-status' ? 'Stacked Bar Chart' : 'Bar Chart'}
              </span>
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeTab === 'cts-rfs' && seriesGrouping === 'rfs-vs-status'
              ? 'Projects grouped by CTS RFS Date and stacked across all delivery Progress Status stages'
              : 'Monthly bar comparison of Actual Completion sites against CTS RFS dates'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* View Tabs */}
          {!isChartCollapsed && (
            <div className="flex items-center bg-slate-200/70 p-1 rounded-lg text-xs font-medium">
              <button
                id="tab-cts-rfs-line"
                onClick={() => setActiveTab('cts-rfs')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all ${
                  activeTab === 'cts-rfs'
                    ? 'bg-white text-blue-700 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>CTS RFS vs Progress Status</span>
              </button>

              <button
                id="tab-milestone-averages"
                onClick={() => setActiveTab('milestones')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all ${
                  activeTab === 'milestones'
                    ? 'bg-white text-slate-900 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Milestone Stages</span>
              </button>
              
              <button
                id="tab-status-distribution"
                onClick={() => setActiveTab('distribution')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all ${
                  activeTab === 'distribution'
                    ? 'bg-white text-slate-900 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PieChartIcon className="w-3.5 h-3.5" />
                <span>Site Status</span>
              </button>

              <button
                id="tab-velocity-trend"
                onClick={() => setActiveTab('velocity')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all ${
                  activeTab === 'velocity'
                    ? 'bg-white text-slate-900 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Daily Logs Trend</span>
              </button>
            </div>
          )}

          <button
            id="btn-toggle-rfs-chart"
            type="button"
            onClick={() => setIsChartCollapsed((prev) => !prev)}
            aria-expanded={!isChartCollapsed}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer shrink-0"
          >
            <span>{isChartCollapsed ? 'Show Chart' : 'Hide'}</span>
            {isChartCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Chart Canvas Area */}
      {!isChartCollapsed && (
      <div className="p-5">
        
        {/* TAB 1: CTS RFS Month Line Chart with In-Chart Filters */}
        {activeTab === 'cts-rfs' && (
          <div className="space-y-4">
            
            {/* In-Chart Filter Bar: Project Type & Series Dimension */}
            <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              
              <div className="flex flex-wrap items-center gap-3">
                
                {/* Filter Label */}
                <div className="flex items-center gap-1.5 text-slate-700 font-bold">
                  <Filter className="w-3.5 h-3.5 text-blue-600" />
                  <span>In-Chart Filter:</span>
                </div>

                {/* Filter: Project Type */}
                <div className="flex items-center gap-1.5">
                  <label htmlFor="chart-filter-type" className="font-semibold text-slate-600 flex items-center gap-1">
                    <Tag className="w-3 h-3 text-blue-600" />
                    <span>Project Type:</span>
                  </label>
                  <select
                    id="chart-filter-type"
                    value={chartProjectType}
                    onChange={(e) => setChartProjectType(e.target.value)}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden shadow-2xs"
                  >
                    <option value="ALL">All Types ({projects.length})</option>
                    {projectTypes.map((type) => {
                      const count = projects.filter(p => p.projectType === type).length;
                      return (
                        <option key={type} value={type}>
                          {type} ({count})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Filter: Contractor Organization */}
                <div className="flex items-center gap-1.5">
                  <label htmlFor="chart-filter-contractor" className="font-semibold text-slate-600 flex items-center gap-1">
                    {chartContractor !== 'ALL' ? (
                      <span
                        aria-hidden="true"
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${getContractorTheme(chartContractor).dotClass}`}
                      />
                    ) : (
                      <Building2 className="w-3 h-3 text-indigo-600" />
                    )}
                    <span>Contractor:</span>
                  </label>
                  <select
                    id="chart-filter-contractor"
                    value={chartContractor}
                    onChange={(e) => setChartContractor(e.target.value)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden shadow-2xs border ${
                      chartContractor !== 'ALL'
                        ? getContractorBadgeClass(chartContractor)
                        : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <option value="ALL">All Contractors ({contractors.length})</option>
                    {contractors.map((c) => {
                      const count = projects.filter(p => p.contractor === c).length;
                      return (
                        <option key={c} value={c}>
                          {c} ({count})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Reset Filter button if in-chart filters active */}
                {hasActiveInChartFilters && (
                  <button
                    id="btn-reset-chart-filters"
                    type="button"
                    onClick={() => {
                      setChartProjectType('ALL');
                      setChartContractor('ALL');
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold transition-colors shadow-2xs"
                    title="Reset in-chart filters"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Series Dimension View Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                {seriesGrouping === 'rfs-vs-status' && (
                  <div className="flex items-center bg-blue-100/70 p-0.5 rounded-lg text-xs border border-blue-200">
                    <button
                      id="btn-rfs-group-date"
                      type="button"
                      onClick={() => setRfsDateGrouping('date')}
                      className={`px-2 py-1 rounded-md transition-all font-semibold ${
                        rfsDateGrouping === 'date'
                          ? 'bg-white text-blue-800 shadow-xs'
                          : 'text-blue-700 hover:text-blue-900'
                      }`}
                    >
                      Exact CTS Date
                    </button>
                    <button
                      id="btn-rfs-group-month"
                      type="button"
                      onClick={() => setRfsDateGrouping('month')}
                      className={`px-2 py-1 rounded-md transition-all font-semibold ${
                        rfsDateGrouping === 'month'
                          ? 'bg-white text-blue-800 shadow-xs'
                          : 'text-blue-700 hover:text-blue-900'
                      }`}
                    >
                      By Month
                    </button>
                  </div>
                )}

                <span className="text-slate-500 font-medium hidden sm:inline">View Mode:</span>
                <div className="flex flex-wrap items-center bg-slate-200/80 p-0.5 rounded-lg text-xs">
                  <button
                    id="btn-view-rfs-vs-status"
                    type="button"
                    onClick={() => setSeriesGrouping('rfs-vs-status')}
                    className={`px-2.5 py-1 rounded-md transition-all font-semibold flex items-center gap-1.5 ${
                      seriesGrouping === 'rfs-vs-status'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    <span>CTS RFS vs Status</span>
                  </button>
                  <button
                    id="btn-view-counts"
                    type="button"
                    onClick={() => setSeriesGrouping('counts')}
                    className={`px-2.5 py-1 rounded-md transition-all font-semibold flex items-center gap-1.5 ${
                      seriesGrouping === 'counts'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                    </span>
                    <span>Completion vs RFS</span>
                  </button>
                  <button
                    id="btn-view-contractor"
                    type="button"
                    onClick={() => setSeriesGrouping('contractor')}
                    className={`px-2.5 py-1 rounded-md transition-all font-semibold flex items-center gap-1.5 ${
                      seriesGrouping === 'contractor'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-600" />
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    </span>
                    <span>By Contractor (%)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeriesGrouping('type')}
                    className={`px-2.5 py-1 rounded-md transition-all font-semibold ${
                      seriesGrouping === 'type'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Project Types (%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeriesGrouping('sites')}
                    className={`px-2.5 py-1 rounded-md transition-all font-semibold ${
                      seriesGrouping === 'sites'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Individual Sites (%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeriesGrouping('fleet')}
                    className={`px-2.5 py-1 rounded-md transition-all font-semibold ${
                      seriesGrouping === 'fleet'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Fleet Average (%)
                  </button>
                </div>
              </div>

            </div>

            {/* Summary KPI Strip */}
            {seriesGrouping === 'rfs-vs-status' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                      CTS RFS {rfsDateGrouping === 'date' ? 'Dates' : 'Months'} Scheduled
                    </span>
                    <span className="text-xl font-black text-blue-900 tabular-nums">
                      {rfsVsStatusSummary.distinctDates} <span className="text-xs font-semibold text-blue-700">{rfsDateGrouping === 'date' ? 'date' : 'month'}{rfsVsStatusSummary.distinctDates === 1 ? '' : 's'}</span>
                    </span>
                  </div>
                  <div className="text-right text-[11px]">
                    <span className="text-blue-600 block">Peak CTS RFS</span>
                    <strong className="text-blue-950">{rfsVsStatusSummary.peakSiteCount > 0 ? `${rfsVsStatusSummary.peakDateLabel} (${rfsVsStatusSummary.peakSiteCount})` : '-'}</strong>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                      Handover / Project Closed
                    </span>
                    <span className="text-xl font-black text-emerald-900 tabular-nums">
                      {rfsVsStatusSummary.closedOrHandoverCount} <span className="text-xs font-semibold text-emerald-700">project{rfsVsStatusSummary.closedOrHandoverCount === 1 ? '' : 's'}</span>
                    </span>
                  </div>
                  <div className="text-right text-[11px]">
                    <span className="text-emerald-600 block">Actual Completions</span>
                    <strong className="text-emerald-950 tabular-nums">{totalCompletionsInFleet}</strong>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Filtered Projects Shown
                    </span>
                    <span className="text-xl font-black text-slate-900 tabular-nums">
                      {chartFilteredProjects.length} <span className="text-xs font-semibold text-slate-500">of {projects.length}</span>
                    </span>
                  </div>
                  <div className="text-right text-[11px]">
                    <span className="text-slate-500 block">Avg Progress</span>
                    <strong className="text-slate-900 tabular-nums">
                      {chartFilteredProjects.length > 0
                        ? `${Math.round(chartFilteredProjects.reduce((s, p) => s + p.overallProgress, 0) / chartFilteredProjects.length)}%`
                        : '0%'}
                    </strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                      Actual Completion
                    </span>
                    <span className="text-xl font-black text-emerald-900 tabular-nums">
                      {totalCompletionsInFleet} <span className="text-xs font-semibold text-emerald-700">project{totalCompletionsInFleet === 1 ? '' : 's'}</span>
                    </span>
                  </div>
                  <div className="text-right text-[11px]">
                    <span className="text-emerald-600 block">Peak Month</span>
                    <strong className="text-emerald-950">{peakMonthStat.maxComp > 0 ? `${peakMonthStat.maxCompLabel} (${peakMonthStat.maxComp})` : '-'}</strong>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                      CTS RFS Date
                    </span>
                    <span className="text-xl font-black text-blue-900 tabular-nums">
                      {totalCtsRfsInFleet} <span className="text-xs font-semibold text-blue-700">project{totalCtsRfsInFleet === 1 ? '' : 's'}</span>
                    </span>
                  </div>
                  <div className="text-right text-[11px]">
                    <span className="text-blue-600 block">Peak Month</span>
                    <strong className="text-blue-950">{peakMonthStat.maxRfs > 0 ? `${peakMonthStat.maxRfsLabel} (${peakMonthStat.maxRfs})` : '-'}</strong>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Filtered Projects Shown
                    </span>
                    <span className="text-xl font-black text-slate-900 tabular-nums">
                      {chartFilteredProjects.length} <span className="text-xs font-semibold text-slate-500">of {projects.length}</span>
                    </span>
                  </div>
                  <div className="text-right text-[11px]">
                    <span className="text-slate-500 block">Avg Completion</span>
                    <strong className="text-slate-900 tabular-nums">
                      {chartFilteredProjects.length > 0
                        ? `${Math.round(chartFilteredProjects.reduce((s, p) => s + p.overallProgress, 0) / chartFilteredProjects.length)}%`
                        : '0%'}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Filter Indicator Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
              <div className="flex items-center gap-2 flex-wrap">
                {seriesGrouping === 'rfs-vs-status' ? (
                  <span className="inline-flex items-center gap-1.5 text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    <Calendar className="w-3 h-3 text-blue-600" />
                    <span>Grouped by CTS RFS {rfsDateGrouping === 'date' ? 'Date' : 'Month'} · Stacked by Progress Status</span>
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span>Actual Completion: {totalCompletionsInFleet}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      <span className="w-2 h-2 rounded-full bg-blue-600" />
                      <span>CTS RFS Date: {totalCtsRfsInFleet}</span>
                    </span>
                  </>
                )}
                {chartProjectType !== 'ALL' && (
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-medium flex items-center gap-1">
                    <Tag className="w-3 h-3 text-blue-600" />
                    <span>Type: {chartProjectType}</span>
                    <button
                      type="button"
                      onClick={() => setChartProjectType('ALL')}
                      className="hover:text-blue-950 font-bold ml-1"
                      title="Clear type filter"
                    >
                      ×
                    </button>
                  </span>
                )}
                {chartContractor !== 'ALL' && (
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 font-medium flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-indigo-600" />
                    <span>Contractor: {chartContractor}</span>
                    <button
                      type="button"
                      onClick={() => setChartContractor('ALL')}
                      className="hover:text-indigo-950 font-bold ml-1"
                      title="Clear contractor filter"
                    >
                      ×
                    </button>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 text-slate-500">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>
                    X:{' '}
                    <strong>
                      {seriesGrouping === 'rfs-vs-status'
                        ? `CTS RFS ${rfsDateGrouping === 'date' ? 'Date' : 'Month'}`
                        : 'Month (Actual Completion vs CTS RFS)'}
                    </strong>
                  </span>
                </span>
                <span>|</span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-blue-600" />
                  <span>
                    Y:{' '}
                    <strong>
                      {seriesGrouping === 'rfs-vs-status'
                        ? 'Projects by Progress Status (Stacked)'
                        : seriesGrouping === 'counts'
                        ? 'Total Projects (Count)'
                        : 'Project Status & Percentage (%)'}
                    </strong>
                  </span>
                </span>
              </div>
            </div>

            {/* Responsive Bar Chart Canvas */}
            {seriesGrouping === 'rfs-vs-status' ? (
              rfsVsStatusData.length === 0 ? (
                <div className="h-72 w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/70 flex flex-col items-center justify-center text-center p-6">
                  <Calendar className="w-8 h-8 text-slate-400 mb-2" />
                  <p className="text-sm font-bold text-slate-700">
                    No CTS RFS Dates to plot yet
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-md">
                    {hasActiveInChartFilters
                      ? 'No projects match the active Project Type / Contractor filter. Reset filters or add a new project with a CTS RFS Date.'
                      : 'Add a project with a CTS RFS Date and Progress Status to visualize CTS RFS Date vs. Progress Status.'}
                  </p>
                  {hasActiveInChartFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setChartProjectType('ALL');
                        setChartContractor('ALL');
                      }}
                      className="mt-3 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      Reset In-Chart Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="h-80 sm:h-96 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={rfsVsStatusData}
                      margin={{ top: 20, right: 24, left: 10, bottom: 25 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="dateLabel"
                        height={56}
                        tick={renderRfsDateXAxisTick}
                        tickLine={false}
                        axisLine={{ stroke: '#cbd5e1' }}
                      />
                      <YAxis
                        domain={[0, (dataMax: number) => Math.max(dataMax + 1, 3)]}
                        allowDecimals={false}
                        tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={{ stroke: '#cbd5e1' }}
                        width={52}
                        label={{
                          value: 'Total Projects (Sites)',
                          angle: -90,
                          position: 'insideLeft',
                          fill: '#475569',
                          fontSize: 11,
                          fontWeight: 700,
                          offset: 14
                        }}
                      />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const bucket = payload[0]?.payload;
                          const bucketProjects: TelecomProject[] = bucket?.projects || [];
                          const totalSites: number = bucket?.totalSites || 0;
                          const avgProgress: number = bucket?.avgProgress || 0;
                          const nonZeroStatuses = payload.filter((entry: any) => Number(entry.value) > 0);

                          return (
                            <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xl text-xs max-w-sm sm:max-w-md">
                              <div className="border-b border-slate-100 pb-2 mb-2.5 flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                                  <Calendar className="w-4 h-4 text-blue-600" />
                                  <span>CTS RFS Date: {label}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                    {totalSites} project{totalSites !== 1 ? 's' : ''}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    {avgProgress}% Avg
                                  </span>
                                </div>
                              </div>

                              <div className="space-y-1 mb-2.5">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Progress Status Breakdown:
                                </p>
                                {nonZeroStatuses.map((entry: any, idx: number) => (
                                  <div
                                    key={`st-${idx}`}
                                    className="px-2 py-1 rounded-md bg-slate-50 border border-slate-100 flex items-center justify-between gap-2"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                        style={{ backgroundColor: entry.color }}
                                      />
                                      <span className="text-slate-800 font-semibold truncate">{entry.name}</span>
                                    </div>
                                    <span className="font-extrabold text-slate-900 shrink-0 tabular-nums">
                                      {entry.value} site{Number(entry.value) !== 1 ? 's' : ''}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              {bucketProjects.length > 0 && (
                                <div className="pt-2 border-t border-slate-100 space-y-1">
                                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                                    <span>Projects ({bucketProjects.length}):</span>
                                    <span className="text-[9px] font-normal text-slate-400">Click to view</span>
                                  </p>
                                  <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                                    {bucketProjects.map((p) => (
                                      <div
                                        key={p.id}
                                        onClick={() => onOpenProjectDetails && onOpenProjectDetails(p)}
                                        className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-blue-50/70 hover:border-blue-300 cursor-pointer flex items-center justify-between gap-2 transition-colors group"
                                      >
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-bold text-slate-900 group-hover:text-blue-700 text-[11px] truncate">
                                              {p.code}
                                            </span>
                                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-white text-slate-600 border border-slate-200 shrink-0">
                                              {p.projectType}
                                            </span>
                                          </div>
                                          <p className="text-[10px] text-slate-600 truncate mt-0.5">
                                            Status: <strong className="text-slate-800">{p.projectStatus}</strong> · Actual Comp: <strong className="text-emerald-700">{p.actualCompletionDate || p.targetEndDate || '-'}</strong>
                                          </p>
                                        </div>
                                        <span className="text-[11px] font-extrabold text-blue-700 shrink-0 tabular-nums">
                                          {p.overallProgress}%
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        }}
                      />
                      <Legend
                        verticalAlign="top"
                        align="right"
                        wrapperStyle={{ fontSize: '11px', paddingBottom: '12px' }}
                      />
                      {activeProgressStatuses.map((status, idx) => (
                        <Bar
                          key={status}
                          dataKey={status}
                          name={status}
                          stackId="progressStatus"
                          fill={STATUS_CHOICE_COLORS[status] || '#64748b'}
                          radius={idx === activeProgressStatuses.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                          maxBarSize={46}
                        >
                          <LabelList
                            dataKey={status}
                            position="center"
                            formatter={(val: any) => (Number(val) > 0 ? String(val) : '')}
                            style={{ fill: '#ffffff', fontSize: 10, fontWeight: 800 }}
                          />
                        </Bar>
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )
            ) : (
            <div className="h-80 sm:h-96 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ctsRfsLineData}
                  margin={{ top: 20, right: 30, left: 10, bottom: 25 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  
                  {/* Reference Lines for Key Milestone Stages (in percentage modes) */}
                  {seriesGrouping !== 'counts' && (
                    <>
                      <ReferenceLine 
                        y={100} 
                        stroke="#10b981" 
                        strokeDasharray="4 4" 
                        label={{ 
                          value: '100% Target RFS (8_Closed)', 
                          fill: '#059669', 
                          fontSize: 10, 
                          fontWeight: 600,
                          position: 'insideTopRight' 
                        }} 
                      />
                      <ReferenceLine 
                        y={50} 
                        stroke="#cbd5e1" 
                        strokeDasharray="3 3" 
                        label={{ 
                          value: '50% (4_Last Pole)', 
                          fill: '#94a3b8', 
                          fontSize: 10, 
                          position: 'insideBottomRight' 
                        }} 
                      />
                    </>
                  )}

                  {/* X-Axis: Month with Custom Tick showing Completion Count and CTS RFS Month Count */}
                  <XAxis 
                    dataKey="monthLabel" 
                    height={56}
                    tick={renderMonthXAxisTick}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  
                  {/* Y-Axis: Either Project Counts or Project Status & Percentage */}
                  {seriesGrouping === 'counts' ? (
                    <YAxis 
                      domain={[0, (dataMax: number) => Math.max(dataMax + 1, 4)]}
                      allowDecimals={false}
                      tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                      width={48}
                      label={{ 
                        value: 'Project Count (Sites)', 
                        angle: -90, 
                        position: 'insideLeft', 
                        fill: '#475569', 
                        fontSize: 11,
                        fontWeight: 700,
                        offset: 14
                      }}
                    />
                  ) : (
                    <YAxis 
                      domain={[0, 100]}
                      ticks={[0, 10, 25, 45, 60, 75, 90, 100]}
                      tickFormatter={formatYAxisStatusAndPercent}
                      tick={{ fill: '#334155', fontSize: 10, fontWeight: 500 }}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                      width={135}
                      label={{ 
                        value: 'Project Status & Completion Percentage (%)', 
                        angle: -90, 
                        position: 'insideLeft', 
                        fill: '#475569', 
                        fontSize: 11,
                        fontWeight: 700,
                        offset: 12
                      }}
                    />
                  )}

                  {/* Custom Tooltip showing Project Completion Count, CTS RFS Count, and Status & Percentage */}
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const monthData = payload[0]?.payload;
                      const compProjects: TelecomProject[] = monthData?.completionProjects || [];
                      const rfsProjects: TelecomProject[] = monthData?.ctsRfsProjects || [];
                      const compCount = monthData?.completionCount || 0;
                      const rfsCount = monthData?.ctsRfsCount || 0;

                      // Filter active items with non-null values
                      const validPayload = payload.filter((p: any) => p.value !== null && p.value !== undefined);

                      return (
                        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xl text-xs max-w-sm sm:max-w-md">
                          <div className="border-b border-slate-100 pb-2 mb-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                                <Calendar className="w-4 h-4 text-blue-600" />
                                <span>Month: {label}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  {compCount} Actual Comp.
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                  {rfsCount} CTS Target RFS
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Line Values in this month: Counts or Status & Percentage */}
                          <div className="space-y-1.5 mb-3">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {seriesGrouping === 'counts' ? 'Monthly Counts Plotted:' : 'Status & Percentage Plotted:'}
                            </p>
                            {validPayload.map((entry: any, i: number) => {
                              const rawKey = entry.dataKey;
                              const statusLabel = monthData?.[`${rawKey}_status`] || (rawKey === 'fleetAverage' ? monthData?.fleetStatus : '');

                              return (
                                <div key={`item-${i}`} className="p-1.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span 
                                      className="w-2.5 h-2.5 rounded-full shrink-0" 
                                      style={{ backgroundColor: entry.color }}
                                    />
                                    <div className="truncate">
                                      <span className="text-slate-800 font-semibold">{entry.name}</span>
                                      {statusLabel && (
                                        <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded bg-slate-200/80 text-slate-700 font-medium">
                                          {statusLabel}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <span className="font-extrabold text-blue-700 shrink-0 text-[11px]">
                                    {seriesGrouping === 'counts' ? `${entry.value} site${entry.value !== 1 ? 's' : ''}` : `${entry.value}%`}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          {/* Projects with Actual Completion in this month */}
                          {compProjects.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 space-y-1.5">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center justify-between">
                                <span>Actual Completion in {label} ({compCount}):</span>
                                <span className="text-[9px] font-normal text-slate-400">Click to view</span>
                              </p>
                              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                                {compProjects.map((p) => (
                                  <div 
                                    key={p.id}
                                    onClick={() => onOpenProjectDetails && onOpenProjectDetails(p)}
                                    className="p-1.5 rounded-lg bg-emerald-50/60 border border-emerald-200 hover:bg-emerald-100/70 cursor-pointer flex items-center justify-between gap-2 transition-colors group"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-bold text-slate-900 group-hover:text-emerald-700 text-[11px] truncate">
                                          {p.code}
                                        </span>
                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-white text-slate-600 border border-slate-200 shrink-0">
                                          {p.projectType}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-slate-600 truncate mt-0.5">
                                        Actual Completion: <strong className="text-emerald-800">{p.actualCompletionDate || p.targetEndDate || '-'}</strong>
                                      </p>
                                    </div>
                                    <span className="text-[11px] font-extrabold text-emerald-700 shrink-0">
                                      {p.overallProgress}%
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Projects with Target RFS in this month */}
                          {rfsProjects.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 space-y-1.5">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 flex items-center justify-between">
                                <span>Target RFS (CTS RFS) in {label} ({rfsCount}):</span>
                                <span className="text-[9px] font-normal text-slate-400">Click to view</span>
                              </p>
                              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                                {rfsProjects.map((p) => (
                                  <div 
                                    key={p.id}
                                    onClick={() => onOpenProjectDetails && onOpenProjectDetails(p)}
                                    className="p-1.5 rounded-lg bg-blue-50/50 border border-blue-100 hover:bg-blue-100/70 cursor-pointer flex items-center justify-between gap-2 transition-colors group"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-bold text-slate-900 group-hover:text-blue-700 text-[11px] truncate">
                                          {p.code}
                                        </span>
                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-white text-slate-600 border border-slate-200 shrink-0">
                                          {p.projectType}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-slate-600 truncate mt-0.5">
                                        Status: <strong className="text-slate-800">{p.projectStatus}</strong> | Target RFS: <strong className="text-blue-700">{p.ctsRfsDate || '-'}</strong>
                                      </p>
                                    </div>
                                    <span className="text-[11px] font-extrabold text-blue-700 shrink-0">
                                      {p.overallProgress}%
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />

                  <Legend 
                    verticalAlign="top" 
                    align="right"
                    wrapperStyle={{ fontSize: '11px', paddingBottom: '12px' }}
                  />

                  {/* Mode 0: Counts - Per Month Total Actual Completion vs CTS Target RFS */}
                  {seriesGrouping === 'counts' && (
                    <>
                      <Bar
                        dataKey="completionCount"
                        name="Total Actual Completion"
                        fill={activeContractorTheme ? activeContractorTheme.hex : '#059669'}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={38}
                      >
                        <LabelList
                          dataKey="completionCount"
                          position="top"
                          formatter={(val: any) => (Number(val) > 0 ? String(val) : '')}
                          style={{
                            fill: activeContractorTheme ? activeContractorTheme.hexDark : '#047857',
                            fontSize: 11,
                            fontWeight: 800
                          }}
                        />
                      </Bar>
                      <Bar
                        dataKey="ctsRfsCount"
                        name="CTS Target RFS"
                        fill={activeContractorTheme ? activeContractorTheme.hexLight : '#2563eb'}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={38}
                      >
                        <LabelList
                          dataKey="ctsRfsCount"
                          position="top"
                          formatter={(val: any) => (Number(val) > 0 ? String(val) : '')}
                          style={{
                            fill: activeContractorTheme ? activeContractorTheme.hex : '#1d4ed8',
                            fontSize: 11,
                            fontWeight: 800
                          }}
                        />
                      </Bar>
                    </>
                  )}

                  {/* Mode 0b: Group by Contractor (themed per contractor color) */}
                  {seriesGrouping === 'contractor' && (
                    <>
                      {activeContractorsInFleet.map((contractorName) => {
                        const cTheme = getContractorTheme(contractorName);
                        return (
                          <Bar
                            key={contractorName}
                            dataKey={`contractor_${contractorName}`}
                            name={`${contractorName} (Avg %)`}
                            fill={cTheme.hex}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                          />
                        );
                      })}
                    </>
                  )}

                  {/* Mode 1: Group by Project Types */}
                  {seriesGrouping === 'type' && (
                    <>
                      {activeProjectTypesInFleet.map((projectType) => {
                        const color = PROJECT_TYPE_COLORS[projectType] || getProjectTypeMeta(projectType).hexColor || '#2563eb';
                        return (
                          <Bar
                            key={projectType}
                            dataKey={projectType}
                            name={`${projectType} (Avg %)`}
                            fill={color}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={24}
                          />
                        );
                      })}
                      <Bar
                        dataKey="fleetAverage"
                        name="Fleet Average %"
                        fill={activeContractorTheme ? activeContractorTheme.hexDark : '#0f172a'}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                      />
                    </>
                  )}

                  {/* Mode 2: Plot Individual Sites (colored by contractor theme) */}
                  {seriesGrouping === 'sites' && (
                    <>
                      {chartFilteredProjects.map((proj) => {
                        const contractorColor = getContractorTheme(proj.contractor).hex;
                        return (
                          <Bar
                            key={proj.id}
                            dataKey={proj.code}
                            name={`${proj.code} (${proj.contractor || proj.projectStatus || 'Active'})`}
                            fill={contractorColor}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={22}
                          />
                        );
                      })}
                    </>
                  )}

                  {/* Mode 3: Fleet Average & Target Trajectory */}
                  {seriesGrouping === 'fleet' && (
                    <Bar
                      dataKey="fleetAverage"
                      name="Fleet Average Status & %"
                      fill={activeContractorTheme ? activeContractorTheme.hex : '#2563eb'}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                    />
                  )}

                </BarChart>
              </ResponsiveContainer>
            </div>
            )}

            {/* Schedule Breakdown Strip */}
            {seriesGrouping === 'rfs-vs-status' ? (
              rfsVsStatusData.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-bold text-slate-700 mb-2 flex items-center justify-between">
                    <span>CTS RFS {rfsDateGrouping === 'date' ? 'Date' : 'Month'} vs. Progress Status Breakdown:</span>
                    <span className="text-slate-400 font-normal">Click any site to view milestone details</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                    {rfsVsStatusData.map((bucket) => (
                      <div
                        key={bucket.dateKey}
                        className="p-2.5 rounded-lg border border-blue-200 bg-white shadow-2xs hover:border-blue-400 transition-all"
                      >
                        <div className="flex items-center justify-between mb-1.5 pb-1.5 border-b border-slate-100">
                          <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-blue-600" />
                            <span>{bucket.dateLabel}</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold tabular-nums">
                            {bucket.totalSites} site{bucket.totalSites !== 1 ? 's' : ''} · {bucket.avgProgress}%
                          </span>
                        </div>

                        {/* Status counts present in this CTS RFS Date */}
                        <div className="flex flex-wrap gap-1 mb-2">
                          {PROJECT_STATUS_OPTIONS.filter((st) => Number(bucket[st] || 0) > 0).map((st) => (
                            <span
                              key={st}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-slate-50 border border-slate-200 text-slate-700"
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: STATUS_CHOICE_COLORS[st] || '#64748b' }}
                              />
                              <span className="truncate max-w-[120px]">{st}</span>
                              <strong className="text-slate-900 tabular-nums">({bucket[st]})</strong>
                            </span>
                          ))}
                        </div>

                        {/* Clickable projects list */}
                        <div className="space-y-1">
                          {(bucket.projects as TelecomProject[]).slice(0, 3).map((p) => (
                            <div
                              key={p.id}
                              onClick={() => onOpenProjectDetails && onOpenProjectDetails(p)}
                              className="text-[10px] text-slate-600 hover:text-blue-700 cursor-pointer flex items-center justify-between gap-1 px-1 py-0.5 rounded hover:bg-slate-50"
                              title={`${p.code} - ${p.name} (${p.projectStatus}: ${p.overallProgress}%)`}
                            >
                              <span className="truncate font-medium">{p.code}</span>
                              <span className="font-bold text-slate-900 shrink-0 tabular-nums">{p.overallProgress}%</span>
                            </div>
                          ))}
                          {bucket.projects.length > 3 && (
                            <span className="text-[9px] text-slate-400 font-medium block px-1">
                              +{bucket.projects.length - 3} more
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            ) : (
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-700 mb-2 flex items-center justify-between">
                <span>Per Month Actual Completion vs. CTS RFS Breakdown:</span>
                <span className="text-slate-400 font-normal">Click any site to view milestone details</span>
              </p>
              
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2">
                {ctsRfsLineData.map((m) => {
                  const compCount = m.completionCount;
                  const rfsCount = m.ctsRfsCount;
                  const hasAny = compCount > 0 || rfsCount > 0;
                  const avgPct = m.fleetAverage !== null ? `${m.fleetAverage}%` : '-';
                  const statusLabel = m.fleetStatus || (m.projects[0]?.projectStatus) || 'No sites';

                  return (
                    <div
                      key={m.monthKey}
                      onMouseEnter={() => setActiveMonthHover(m.monthKey)}
                      onMouseLeave={() => setActiveMonthHover(null)}
                      className={`p-2.5 rounded-lg border transition-all ${
                        hasAny 
                          ? 'bg-white border-blue-200 shadow-2xs hover:border-blue-400' 
                          : 'bg-slate-50/60 border-slate-200/60 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-semibold text-slate-800 text-[11px] truncate">
                          {m.monthLabel}
                        </span>
                      </div>

                      {/* Actual Completion & CTS RFS Badges */}
                      <div className="grid grid-cols-2 gap-1 mb-1.5">
                        <div className="bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 text-center">
                          <span className="text-[9px] font-semibold text-emerald-700 block">Actual Comp.</span>
                          <span className="text-[11px] font-extrabold text-emerald-800">{compCount}</span>
                        </div>
                        <div className="bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 text-center">
                          <span className="text-[9px] font-semibold text-blue-700 block">CTS RFS</span>
                          <span className="text-[11px] font-extrabold text-blue-800">{rfsCount}</span>
                        </div>
                      </div>
                      
                      {hasAny ? (
                        <div className="space-y-1 mt-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-slate-500 font-medium">Avg Progress:</span>
                            <span className="font-bold text-blue-700">{avgPct}</span>
                          </div>
                          <div className="text-[10px] truncate text-slate-700 font-medium bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100" title={statusLabel}>
                            {statusLabel}
                          </div>
                          <div className="space-y-0.5 pt-0.5">
                            {m.projects.slice(0, 2).map((p: TelecomProject) => (
                              <div 
                                key={p.id}
                                onClick={() => onOpenProjectDetails && onOpenProjectDetails(p)}
                                className="text-[10px] truncate text-slate-600 hover:text-blue-700 cursor-pointer flex items-center justify-between gap-1"
                                title={`${p.code} - ${p.name} (${p.projectStatus}: ${p.overallProgress}%)`}
                              >
                                <span className="truncate">{p.code}</span>
                                <span className="font-semibold text-slate-900">{p.overallProgress}%</span>
                              </div>
                            ))}
                            {m.projects.length > 2 && (
                              <span className="text-[9px] text-slate-400 font-medium block">
                                +{m.projects.length - 2} more
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic block mt-1">No sites active</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            )}

          </div>
        )}

        {/* TAB 2: Milestone Stage Progression (Bar Chart) */}
        {activeTab === 'milestones' && (
          <div>
            <div className="h-64 sm:h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={milestoneLineData}
                  margin={{ top: 10, right: 20, left: -10, bottom: 25 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <ReferenceLine
                    y={100}
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    label={{ value: 'Target 100%', fill: '#64748b', fontSize: 10, position: 'insideTopRight' }}
                  />
                  <XAxis 
                    dataKey="shortName" 
                    tick={{ fill: '#475569', fontSize: 12, fontWeight: 600 }}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <YAxis 
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <Tooltip
                    formatter={(value: any, name: any) => [
                      `${value}%`,
                      name === 'fleetAverage' ? 'Fleet Average Completion' : name === 'selectedProject' ? 'Selected Project' : name
                    ]}
                    labelFormatter={(label) => `Milestone Stage: ${label}`}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px',
                      boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                    }}
                  />
                  <Legend 
                    verticalAlign="top" 
                    align="right"
                    wrapperStyle={{ fontSize: '12px', paddingBottom: '12px' }}
                  />
                  
                  {/* Fleet Average Bar */}
                  <Bar 
                    dataKey="fleetAverage" 
                    name="Fleet Average %" 
                    fill={activeContractorTheme ? activeContractorTheme.hex : '#2563eb'} 
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                  />

                  {/* Selected Project Bar if active */}
                  {selectedProject && (
                    <Bar 
                      dataKey="selectedProject" 
                      name={`${selectedProject.code} Progress`}
                      fill={getContractorTheme(selectedProject.contractor).hex} 
                      radius={[4, 4, 0, 0]}
                      maxBarSize={44}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Stage Legend & Overdue Indicators */}
            <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-xs">
              {milestoneLineData.map((m) => (
                <div key={m.stageName} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span 
                      className="w-2.5 h-2.5 rounded-full shrink-0" 
                      style={{ backgroundColor: m.color }}
                    />
                    <span className="font-medium text-slate-700 truncate">{m.shortName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-bold text-slate-900">{m.fleetAverage}%</span>
                    {m.overdueCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                        {m.overdueCount} alert{m.overdueCount > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: Site Status Donut Distribution */}
        {activeTab === 'distribution' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-7 h-64 sm:h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {statusChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: any, name: any) => [`${value} Sites`, name]}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px'
                    }}
                  />
                  <Legend 
                    verticalAlign="bottom"
                    align="center"
                    wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="md:col-span-5 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Site Oversight Breakdown
              </h3>
              {Object.entries(statusCountMap).map(([status, count]) => (
                <div 
                  key={status} 
                  className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-white"
                >
                  <div className="flex items-center gap-2">
                    <span 
                      className="w-3 h-3 rounded-full" 
                      style={{ backgroundColor: STATUS_COLORS[status] || '#94a3b8' }}
                    />
                    <span className="text-xs font-medium text-slate-700">{status}</span>
                  </div>
                  <span className="text-xs font-bold text-slate-900">
                    {count} site{count !== 1 ? 's' : ''} ({totalProjects > 0 ? Math.round((count / totalProjects) * 100) : 0}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: Daily Field Logs Trend (Bar Chart) */}
        {activeTab === 'velocity' && (
          <div>
            <div className="h-64 sm:h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={trendChartData}
                  margin={{ top: 10, right: 20, left: -10, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis 
                    dataKey="date" 
                    tick={{ fill: '#475569', fontSize: 12 }} 
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <YAxis 
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <Tooltip
                    formatter={(value: any) => [`${value} Updates`, 'Daily Logs Submitted']}
                    labelFormatter={(label) => `Date: ${label}`}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px'
                    }}
                  />
                  <Bar 
                    dataKey="updates" 
                    name="Daily Updates Submitted"
                    fill={activeContractorTheme ? activeContractorTheme.hex : '#2563eb'} 
                    radius={[4, 4, 0, 0]}
                    maxBarSize={40}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-slate-500 text-center mt-2">
              Contractor daily field log volume logged across telecom deployment corridors
            </p>
          </div>
        )}

      </div>
      )}
      </>
      )}

    </div>
  );
};
