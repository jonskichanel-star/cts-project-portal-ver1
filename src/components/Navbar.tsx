import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Crown,
  FileCheck2,
  HardHat,
  History,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Plus,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCog,
  WifiOff,
  X
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { QueuedOfflineAction, WorkStageAlert } from '../types';
import type { AuthSession } from '../utils/auth';
import { getContractorTheme } from '../data/contractors';

export type DashboardRole =
  | 'cts-admin'
  | 'cts-network-admin'
  | 'wayleave-admin'
  | 'finance-admin'
  | 'management-admin'
  | `contractor-org:${string}`;

export function getContractorFromRole(role: DashboardRole): string | null {
  return role.startsWith('contractor-org:') ? role.slice('contractor-org:'.length) : null;
}

export function makeContractorOrgRole(contractorName: string): DashboardRole {
  return `contractor-org:${contractorName}`;
}

export function isAnyContractorRole(role: DashboardRole): boolean {
  return role.startsWith('contractor-org:');
}

export function isCtsOperationsRole(role: DashboardRole): boolean {
  return role === 'cts-admin' || role === 'cts-network-admin';
}

interface NavbarProps {
  dashboardRole: DashboardRole;
  onChangeDashboardRole: (role: DashboardRole) => void;
  contractors?: string[];
  contractorSiteCounts?: Record<string, number>;
  currentView?: 'dashboard' | 'add-project' | 'access-list';
  onNavigateView?: (view: 'dashboard' | 'add-project' | 'access-list') => void;
  isOnline: boolean;
  isSimulatingOffline: boolean;
  onToggleSimulateOffline: () => void;
  offlineQueue: QueuedOfflineAction[];
  onManualSync: () => void;
  isSyncing: boolean;
  alerts: WorkStageAlert[];
  isAlertsPulsing?: boolean;
  onOpenAlerts: () => void;
  onOpenOfflineQueue: () => void;
  onOpenNewUpdate: () => void;
  onOpenAddProject: () => void;
  onResetData: () => void;
  projectsCount?: number;
  ctsProjectCount?: number;
  ctsNetworkCount?: number;
  authSession?: AuthSession | null;
  onLogout?: () => void;
  firebaseUser?: User | null;
  isCloudSyncing?: boolean;
  historyLogsCount?: number;
  onOpenFirebaseHistory?: () => void;
  accessListCount?: number;
  onOpenAccessList?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  dashboardRole,
  onChangeDashboardRole,
  contractors = [],
  contractorSiteCounts = {},
  currentView = 'dashboard',
  onNavigateView,
  isOnline,
  isSimulatingOffline,
  onToggleSimulateOffline,
  offlineQueue,
  onManualSync,
  isSyncing,
  alerts,
  isAlertsPulsing = true,
  onOpenAlerts,
  onOpenOfflineQueue,
  onOpenNewUpdate,
  onOpenAddProject,
  onResetData,
  projectsCount = 0,
  ctsProjectCount,
  ctsNetworkCount,
  authSession = null,
  onLogout,
  firebaseUser = null,
  isCloudSyncing = false,
  historyLogsCount = 0,
  onOpenFirebaseHistory,
  accessListCount = 0,
  onOpenAccessList
}) => {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isContractorMenuOpen, setIsContractorMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const userMenuRef = useRef<HTMLDivElement>(null);
  const contractorMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setIsUserMenuOpen(false);
      }
      if (contractorMenuRef.current && !contractorMenuRef.current.contains(target)) {
        setIsContractorMenuOpen(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(target)) {
        setIsMobileMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false);
        setIsContractorMenuOpen(false);
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const isMasterAdmin = authSession?.role === 'cts-admin';
  const canSwitchDashboards = Boolean(isMasterAdmin && authSession?.canSwitchDashboards);
  const criticalAlertsCount = alerts.filter((a) => a.severity === 'critical').length;
  const majorAlertsCount = alerts.filter((a) => a.severity === 'warning').length;
  const activeContractorOrg = getContractorFromRole(dashboardRole);
  const activeContractorTheme = activeContractorOrg ? getContractorTheme(activeContractorOrg) : null;
  const isCtsAdmin = dashboardRole === 'cts-admin';
  const isCtsNetworkAdmin = dashboardRole === 'cts-network-admin';
  const isContractorOrgPortal = Boolean(activeContractorOrg);
  const isWayleaveAdmin = dashboardRole === 'wayleave-admin';
  const isFinanceAdmin = dashboardRole === 'finance-admin';
  const isManagementAdmin = dashboardRole === 'management-admin';

  const activeDashboardTitle = isCtsAdmin
    ? 'CTS Project Dashboard'
    : isCtsNetworkAdmin
    ? 'CTS Project Dashboard (Rollout)'
    : isWayleaveAdmin
    ? 'Wayleave Monitor'
    : isFinanceAdmin
    ? 'Finance Dept Monitor'
    : isManagementAdmin
    ? 'Management Executive'
    : isContractorOrgPortal
    ? `${activeContractorOrg} Portal`
    : 'CTS Project Dashboard';

  const canAddProject = isMasterAdmin || isCtsAdmin || isCtsNetworkAdmin;
  const canLogUpdate =
    !isCtsNetworkAdmin && (isMasterAdmin || isCtsAdmin || isContractorOrgPortal);

  const userInitials = (authSession?.displayName || authSession?.username || 'CT')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const userRoleLabel = isMasterAdmin
    ? 'Master Admin'
    : activeContractorOrg
    ? `${activeContractorOrg} Contractor`
    : 'Authorised User';

  const coreTabs: Array<{
    id: string;
    role: DashboardRole;
    label: string;
    count?: number;
    icon: React.ReactNode;
    isActive: boolean;
  }> = [
    {
      id: 'btn-role-cts-admin',
      role: 'cts-admin',
      label: 'CTS Project',
      count: ctsProjectCount,
      icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
      isActive: isCtsAdmin && currentView === 'dashboard'
    },
    {
      id: 'btn-role-cts-network-admin',
      role: 'cts-network-admin',
      label: 'CTS Project (Rollout)',
      count: ctsNetworkCount,
      icon: <Network className="w-4 h-4 shrink-0" />,
      isActive: isCtsNetworkAdmin && currentView === 'dashboard'
    },
    {
      id: 'btn-role-wayleave-admin',
      role: 'wayleave-admin',
      label: 'Wayleave',
      icon: <FileCheck2 className="w-4 h-4 shrink-0" />,
      isActive: isWayleaveAdmin && currentView === 'dashboard'
    },
    {
      id: 'btn-role-finance-admin',
      role: 'finance-admin',
      label: 'Finance Dept',
      icon: <Landmark className="w-4 h-4 shrink-0" />,
      isActive: isFinanceAdmin && currentView === 'dashboard'
    },
    {
      id: 'btn-role-management-admin',
      role: 'management-admin',
      label: 'Management',
      icon: <Briefcase className="w-4 h-4 shrink-0" />,
      isActive: isManagementAdmin && currentView === 'dashboard'
    }
  ];

  return (
    <header className="glass-bar sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Row 1: Tidy Executive Glass Top Bar */}
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: Logo + Dashboard Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigateView && onNavigateView('dashboard')}
              className="flex items-center gap-3 group shrink-0 min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] rounded-xl"
              title={`Return to ${activeDashboardTitle}`}
            >
              <div className="w-9 h-9 rounded-xl bg-white/95 p-1 shadow-sm border border-white/40 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.03]">
                <img
                  src="/cts-logo.png"
                  alt="CTS Company Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex items-center gap-2">
                {activeContractorTheme && (
                  <span
                    aria-hidden="true"
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/30 ${activeContractorTheme.dotClass}`}
                  />
                )}
                <h1 className="text-[15px] sm:text-[17px] font-semibold text-white tracking-tight truncate">
                  {activeDashboardTitle}
                </h1>
              </div>
            </button>

            {(currentView === 'add-project' || currentView === 'access-list') && onNavigateView && (
              <button
                id="nav-tab-dashboard"
                type="button"
                onClick={() => onNavigateView('dashboard')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-medium text-white transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-[#14B8A6]" />
                <span>Back to Dashboard</span>
                {projectsCount > 0 && (
                  <span className="text-[11px] text-white/70 tabular-nums">({projectsCount})</span>
                )}
              </button>
            )}
          </div>

          {/* Right: Desktop Actions + Online Dot + Alerts Bell + User Menu */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Grouped Action Buttons (Desktop) */}
            {(canAddProject || canLogUpdate) && (
              <div className="hidden lg:flex items-center gap-2 pr-3 border-r border-white/15">
                {canAddProject && (
                  <button
                    id="btn-add-new-project-nav"
                    type="button"
                    onClick={onOpenAddProject}
                    className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      currentView === 'add-project'
                        ? 'bg-[#0D9488] text-white ring-2 ring-[#14B8A6]/60'
                        : 'bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 shadow-sm'
                    }`}
                  >
                    <PlusCircle className="w-4 h-4 shrink-0" />
                    <span>Add Project</span>
                  </button>
                )}

                {canLogUpdate && (
                  <button
                    id="btn-log-daily-update"
                    type="button"
                    onClick={onOpenNewUpdate}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-white/25 bg-white/5 hover:bg-white/12 text-white text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 shrink-0 text-[#14B8A6]" />
                    <span>{isContractorOrgPortal ? 'Update Progress' : 'Log Field Update'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Online Status Dot (clickable to inspect Offline Queue) */}
            <button
              id="btn-network-status"
              type="button"
              onClick={offlineQueue.length > 0 && isOnline ? onManualSync : onOpenOfflineQueue}
              title={
                isOnline
                  ? offlineQueue.length > 0
                    ? `Online · ${offlineQueue.length} queued — click to sync`
                    : 'Connected · Online'
                  : 'Offline Mode — click to inspect offline queue'
              }
              className="hidden sm:inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 text-xs font-medium text-white/85 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isOnline
                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
                    : 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                }`}
              />
              <span>{isOnline ? 'Online' : 'Offline'}</span>
              {offlineQueue.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 tabular-nums">
                  {isSyncing && <RefreshCw className="w-3 h-3 animate-spin" />}
                  <span>({offlineQueue.length})</span>
                </span>
              )}
            </button>

            {/* Firebase Cloud Connected Indicator (visible at a glance when connected) */}
            {firebaseUser && onOpenFirebaseHistory && (
              <button
                id="btn-navbar-firebase-status"
                type="button"
                onClick={onOpenFirebaseHistory}
                title={`Firebase Connected (${firebaseUser.email || 'Cloud Sync Active'}) — click to view sync & history`}
                className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-emerald-500/14 hover:bg-emerald-500/22 border border-emerald-400/35 text-xs font-medium text-emerald-200 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isCloudSyncing ? (
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-300 animate-spin shrink-0" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                )}
                <span>{isCloudSyncing ? 'Syncing' : 'Firebase'}</span>
              </button>
            )}

            {/* Alerts Button with Attention Glow, Severity Pulse & All Clear State */}
            {(() => {
              const hasAlerts = alerts.length > 0;
              const isCritical = criticalAlertsCount > 0;
              const isMajorOnly = !isCritical && majorAlertsCount > 0;
              const shouldPulse = hasAlerts && isAlertsPulsing;

              const buttonToneClass = !hasAlerts
                ? 'bg-white/6 hover:bg-white/14 border-white/12 text-white/90 hover:text-white'
                : isCritical
                ? `bg-red-500/18 hover:bg-red-500/26 border-red-500/90 text-red-100 ${
                    shouldPulse ? 'attention-pulse-critical' : 'attention-glow-steady-critical'
                  }`
                : isMajorOnly
                ? `bg-orange-500/16 hover:bg-orange-500/24 border-orange-500/85 text-orange-100 ${
                    shouldPulse ? 'attention-pulse-major' : 'attention-glow-steady-major'
                  }`
                : `bg-red-500/16 hover:bg-red-500/24 border-red-500/85 text-red-100 ${
                    shouldPulse ? 'attention-pulse-red' : 'attention-glow-steady-red'
                  }`;

              const dotClass = isCritical
                ? `bg-red-500 ${shouldPulse ? 'attention-dot-blink-critical' : ''}`
                : isMajorOnly
                ? `bg-orange-400 ${shouldPulse ? 'attention-dot-blink-major' : ''}`
                : `bg-red-500 ${shouldPulse ? 'attention-dot-blink' : ''}`;

              const badgeClass = isCritical
                ? `bg-red-500 ${shouldPulse ? 'attention-badge-pulse-critical' : ''}`
                : isMajorOnly
                ? `bg-orange-500 ${shouldPulse ? 'attention-badge-pulse-major' : ''}`
                : `bg-red-500 ${shouldPulse ? 'attention-badge-pulse-red' : ''}`;

              return (
                <button
                  id="btn-open-alerts"
                  type="button"
                  onClick={onOpenAlerts}
                  title={
                    hasAlerts
                      ? `CTS RFS Target Alerts — Critical: ${criticalAlertsCount} · Major: ${majorAlertsCount}`
                      : 'CTS RFS Target Alerts — All Clear (0 active alerts)'
                  }
                  aria-label={
                    hasAlerts
                      ? `Open alerts (${alerts.length} active)`
                      : 'Alerts: All Clear'
                  }
                  className={`relative inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-xl border transition-colors duration-150 shrink-0 cursor-pointer ${buttonToneClass}`}
                >
                  {hasAlerts ? (
                    <>
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`}
                      />
                      <Bell
                        className={`w-4 h-4 shrink-0 ${
                          isMajorOnly ? 'text-orange-300' : 'text-red-300'
                        }`}
                      />
                      <span className="hidden md:inline text-xs font-semibold">
                        Alerts
                      </span>
                      <span
                        className={`min-w-[20px] h-[20px] px-1.5 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center tabular-nums shadow-sm ${badgeClass}`}
                      >
                        {alerts.length}
                      </span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="hidden md:inline">All Clear</span>
                      </span>
                    </>
                  )}
                </button>
              );
            })()}

            {/* User & Settings Glass Dropdown Menu (Desktop) */}
            <div ref={userMenuRef} className="relative hidden sm:block">
              <button
                id="btn-user-menu"
                type="button"
                onClick={() => {
                  setIsUserMenuOpen((prev) => !prev);
                  setIsContractorMenuOpen(false);
                }}
                aria-expanded={isUserMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2.5 h-9 pl-1.5 pr-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-white transition-colors duration-150 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-lg bg-[#14B8A6]/25 border border-[#14B8A6]/50 text-[#5EEAD4] text-[11px] font-semibold flex items-center justify-center shrink-0">
                  {userInitials}
                </span>
                <span className="hidden md:inline text-xs font-medium text-white max-w-[130px] truncate">
                  {authSession?.displayName || 'Account'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-white/70 transition-transform duration-150 ${
                    isUserMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isUserMenuOpen && (
                <div
                  role="menu"
                  className="glass-dropdown absolute right-0 mt-2 w-72 py-2 z-50 text-white"
                >
                  {/* User Identity Header */}
                  <div className="px-4 py-3 border-b border-white/12">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[#14B8A6]/20 border border-[#14B8A6]/45 text-[#5EEAD4] font-semibold text-xs flex items-center justify-center shrink-0">
                        {userInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {authSession?.displayName || 'CTS User'}
                        </p>
                        <p className="text-[11px] text-white/60 truncate">
                          {authSession?.username || firebaseUser?.email || ''}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                      {isMasterAdmin ? (
                        <Crown className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <HardHat className="w-3.5 h-3.5 text-[#14B8A6]" />
                      )}
                      <span className="text-white/80">{userRoleLabel}</span>
                    </div>
                  </div>

                  {/* Menu Items */}
                  <div className="py-1.5 px-2 space-y-0.5">
                    {isMasterAdmin && onOpenAccessList && (
                      <button
                        id="btn-open-access-list"
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenAccessList();
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors duration-150 cursor-pointer ${
                          currentView === 'access-list'
                            ? 'bg-[#14B8A6]/20 text-white border border-[#14B8A6]/40'
                            : 'text-white/85 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <UserCog className="w-4 h-4 text-[#14B8A6]" />
                          <span>Access List</span>
                        </span>
                        {accessListCount > 0 && (
                          <span className="text-[11px] font-semibold text-white/70 tabular-nums">
                            {accessListCount}
                          </span>
                        )}
                      </button>
                    )}

                    {onOpenFirebaseHistory && (
                      <button
                        id="btn-open-firebase-history"
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenFirebaseHistory();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors duration-150 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          {firebaseUser ? (
                            isCloudSyncing ? (
                              <RefreshCw className="w-4 h-4 text-[#14B8A6] animate-spin" />
                            ) : (
                              <Cloud className="w-4 h-4 text-emerald-400" />
                            )
                          ) : (
                            <CloudOff className="w-4 h-4 text-white/60" />
                          )}
                          <span>Firebase Sync &amp; History</span>
                        </span>
                        {firebaseUser && historyLogsCount > 0 && (
                          <span className="text-[11px] font-semibold text-emerald-300 tabular-nums">
                            {historyLogsCount}
                          </span>
                        )}
                      </button>
                    )}

                    <button
                      id="btn-toggle-simulate-offline"
                      type="button"
                      onClick={() => {
                        onToggleSimulateOffline();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors duration-150 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <WifiOff className="w-4 h-4 text-amber-400" />
                        <span>Test Offline</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          isSimulatingOffline
                            ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                            : 'bg-white/10 text-white/60'
                        }`}
                      >
                        {isSimulatingOffline ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    {offlineQueue.length > 0 && (
                      <button
                        id="btn-sync-queue"
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenOfflineQueue();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors duration-150 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <History className="w-4 h-4 text-amber-300" />
                          <span>Offline Sync Queue</span>
                        </span>
                        <span className="text-[11px] font-semibold text-amber-300 tabular-nums">
                          {offlineQueue.length}
                        </span>
                      </button>
                    )}

                    {isMasterAdmin && (isCtsAdmin || isCtsNetworkAdmin) && (
                      <button
                        id="btn-reset-demo-data"
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onResetData();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors duration-150 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Clear Workspace Data</span>
                      </button>
                    )}
                  </div>

                  {onLogout && (
                    <div className="pt-1.5 mt-1 border-t border-white/12 px-2">
                      <button
                        id="btn-logout"
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-white/90 hover:bg-white/10 hover:text-white transition-colors duration-150 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-white/70" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mobile Menu Button (collapses header actions cleanly on < lg) */}
            <div ref={mobileMenuRef} className="relative lg:hidden">
              <button
                id="btn-mobile-menu"
                type="button"
                onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                aria-expanded={isMobileMenuOpen}
                aria-label="Open menu"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-white transition-colors duration-150 cursor-pointer"
              >
                {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>

              {isMobileMenuOpen && (
                <div className="glass-dropdown absolute right-0 mt-2 w-72 p-3 z-50 text-white space-y-2.5">
                  <div className="pb-2.5 border-b border-white/12">
                    <p className="text-xs font-semibold text-white truncate">
                      {authSession?.displayName || 'CTS User'}
                    </p>
                    <p className="text-[11px] text-white/60 truncate">{userRoleLabel}</p>
                  </div>

                  {/* Mobile Actions */}
                  <div className="space-y-1.5">
                    {canAddProject && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          onOpenAddProject();
                        }}
                        className="w-full flex items-center justify-center gap-2 h-10 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 text-xs font-semibold transition-colors"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>Add Project</span>
                      </button>
                    )}

                    {canLogUpdate && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          onOpenNewUpdate();
                        }}
                        className="w-full flex items-center justify-center gap-2 h-10 rounded-xl border border-white/25 bg-white/5 hover:bg-white/12 text-white text-xs font-medium transition-colors"
                      >
                        <Plus className="w-4 h-4 text-[#14B8A6]" />
                        <span>{isContractorOrgPortal ? 'Update Progress' : 'Log Field Update'}</span>
                      </button>
                    )}
                  </div>

                  {/* Mobile Settings / Links */}
                  <div className="pt-2 border-t border-white/12 space-y-1">
                    {(currentView === 'add-project' || currentView === 'access-list') &&
                      onNavigateView && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMobileMenuOpen(false);
                            onNavigateView('dashboard');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-white/90 hover:bg-white/10"
                        >
                          <LayoutDashboard className="w-4 h-4 text-[#14B8A6]" />
                          <span>Back to Dashboard</span>
                        </button>
                      )}

                    {isMasterAdmin && onOpenAccessList && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          onOpenAccessList();
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-white/90 hover:bg-white/10"
                      >
                        <span className="flex items-center gap-2.5">
                          <UserCog className="w-4 h-4 text-[#14B8A6]" />
                          <span>Access List</span>
                        </span>
                        <span className="text-[11px] text-white/65 tabular-nums">
                          {accessListCount}
                        </span>
                      </button>
                    )}

                    {onOpenFirebaseHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          onOpenFirebaseHistory();
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-white/90 hover:bg-white/10"
                      >
                        <span className="flex items-center gap-2.5">
                          <Cloud className="w-4 h-4 text-emerald-400" />
                          <span>Firebase Sync &amp; History</span>
                        </span>
                        <span className="text-[11px] text-emerald-300 tabular-nums">
                          {historyLogsCount}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onToggleSimulateOffline}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-white/90 hover:bg-white/10"
                    >
                      <span className="flex items-center gap-2.5">
                        <WifiOff className="w-4 h-4 text-amber-400" />
                        <span>Test Offline</span>
                      </span>
                      <span className="text-[11px] text-amber-300 font-semibold">
                        {isSimulatingOffline ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        onOpenOfflineQueue();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-white/90 hover:bg-white/10"
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isOnline ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        <span>Status: {isOnline ? 'Online' : 'Offline'}</span>
                      </span>
                      {offlineQueue.length > 0 && (
                        <span className="text-[11px] text-amber-300 tabular-nums">
                          {offlineQueue.length} queued
                        </span>
                      )}
                    </button>

                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Segmented Tab Bar (Teal Underline) + Single Contractor Portals Glass Dropdown */}
        {canSwitchDashboards && (
          <div className="border-t border-white/10 flex items-center justify-between gap-4 min-h-12">
            {/* Core Dashboards Tab Bar */}
            <nav
              aria-label="Dashboards"
              className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar -mb-px"
            >
              {coreTabs.map((tab) => (
                <button
                  key={tab.role}
                  id={tab.id}
                  type="button"
                  onClick={() => onChangeDashboardRole(tab.role)}
                  className={`relative inline-flex items-center gap-2 px-3 py-3 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    tab.isActive
                      ? 'text-white border-[#14B8A6]'
                      : 'text-white/65 border-transparent hover:text-white hover:border-white/25'
                  }`}
                >
                  <span className={tab.isActive ? 'text-[#14B8A6]' : 'text-white/55'}>
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        tab.isActive ? 'text-[#5EEAD4] font-semibold' : 'text-white/45'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            {/* Single Contractor Portals Glass Dropdown */}
            {contractors.length > 0 && (
              <div ref={contractorMenuRef} className="relative shrink-0 py-1.5">
                <button
                  id="btn-contractor-portals-dropdown"
                  type="button"
                  onClick={() => {
                    setIsContractorMenuOpen((prev) => !prev);
                    setIsUserMenuOpen(false);
                  }}
                  aria-expanded={isContractorMenuOpen}
                  aria-haspopup="menu"
                  className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl border text-xs font-medium transition-all duration-150 whitespace-nowrap cursor-pointer ${
                    activeContractorTheme
                      ? activeContractorTheme.navActiveClass
                      : 'bg-white/6 hover:bg-white/12 border-white/15 text-white/85 hover:text-white'
                  }`}
                >
                  {activeContractorTheme ? (
                    <span
                      aria-hidden="true"
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${activeContractorTheme.dotClass}`}
                    />
                  ) : (
                    <Building2 className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                  )}
                  <span className="max-w-[140px] truncate">
                    {activeContractorOrg ? activeContractorOrg : 'Contractor Portals'}
                  </span>
                  <span className="text-[11px] text-white/60 tabular-nums">
                    ({contractors.length})
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-white/65 transition-transform duration-150 ${
                      isContractorMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isContractorMenuOpen && (
                  <div
                    role="menu"
                    className="glass-dropdown absolute right-0 mt-2 w-72 py-2 z-50 text-white"
                  >
                    <div className="px-4 py-2 border-b border-white/12 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/65">
                        Contractor Portals
                      </span>
                      <span className="text-[11px] text-white/50 tabular-nums">
                        {contractors.length} orgs
                      </span>
                    </div>
                    <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
                      {contractors.map((org) => {
                        const isOrgActive = activeContractorOrg === org;
                        const orgTheme = getContractorTheme(org);
                        const siteCount = contractorSiteCounts[org] ?? 0;
                        const slug = org.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                        return (
                          <button
                            key={org}
                            id={`btn-role-contractor-portal-${slug}`}
                            type="button"
                            onClick={() => {
                              setIsContractorMenuOpen(false);
                              onChangeDashboardRole(makeContractorOrgRole(org));
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors duration-150 cursor-pointer ${
                              isOrgActive
                                ? `${orgTheme.navActiveClass} font-semibold border`
                                : 'text-white/85 hover:bg-white/10 hover:text-white border border-transparent'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                aria-hidden="true"
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${orgTheme.dotClass}`}
                              />
                              <span className="truncate">{org}</span>
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              <span className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-medium text-white/80 tabular-nums">
                                {siteCount} {siteCount === 1 ? 'site' : 'sites'}
                              </span>
                              {isOrgActive && <Check className={`w-3.5 h-3.5 ${orgTheme.loginAccentTextClass}`} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
