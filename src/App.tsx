/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { 
  TelecomProject, 
  MilestoneStage, 
  MilestoneProgress,
  DailyUpdateLog,
  ContractorCheckInOutLog,
  SiteWorkerEntry,
  SiteSafetyDocument,
  WeatherOption,
  WorkStageAlert, 
  QueuedOfflineAction, 
  FilterState, 
  GroupByOption,
  ProjectStatusChoice,
  EotApplication,
  FinanceUploadedPo,
  GreenbookStatus,
  GreenbookSubmission
} from './types';
import { 
  loadProjects, 
  saveProjects, 
  loadFinancePos,
  saveFinancePos,
  clearFinancePos,
  getOfflineQueue, 
  addToOfflineQueue, 
  processOfflineSync, 
  resetDataToDefaults, 
  isCurrentlyOnline, 
  getSimulateOffline, 
  setSimulateOffline,
  PROJECTS_STORAGE_KEY,
  FINANCE_POS_STORAGE_KEY,
  OFFLINE_QUEUE_STORAGE_KEY,
  LIVE_SYNC_CHANNEL_NAME
} from './utils/storage';
import { 
  evaluateProjectAlerts, 
  evaluateRfsAlertForProject,
  recalculateProjectMetrics,
  MILESTONE_STAGES,
  getProjectMilestoneStages
} from './utils/alertEngine';
import { computeProjectPoSummary } from './utils/poUtils';
import { computeEotExtensionDays, generateNextEotRefNo } from './utils/eotUtils';
import { GreenbookSubmitPayload, generateNextGreenbookRefNo } from './utils/greenbookUtils';
import {
  CONTRACTOR_CHOICES,
  getAllContractors,
  addCustomContractor,
  loadCustomContractors,
  saveCustomContractors,
  isSameContractor
} from './data/contractors';
import {
  getAllProjectTypes,
  addCustomProjectType,
  loadCustomProjectTypes,
  saveCustomProjectTypes
} from './data/projectTypes';
import { Navbar, DashboardRole, getContractorFromRole, makeContractorOrgRole, isAnyContractorRole, isCtsOperationsRole } from './components/Navbar';
import { DashboardCharts } from './components/DashboardCharts';
import { CtsAdminKpiCards } from './components/CtsAdminKpiCards';
import { CtsAdminProjectList } from './components/CtsAdminProjectList';
import { ProjectFilters } from './components/ProjectFilters';
import { ProjectDetailModal, EotSubmitPayload } from './components/ProjectDetailModal';
import { DailyUpdateModal } from './components/DailyUpdateModal';
import { AddProjectModal } from './components/AddProjectModal';
import { AddProjectPage } from './components/AddProjectPage';
import { AccessListPage } from './components/AccessListPage';
import { ContractorUpdateDashboard } from './components/ContractorUpdateDashboard';
import { FinanceMonitorDashboard } from './components/FinanceMonitorDashboard';
import { ManagementDashboard } from './components/ManagementDashboard';
import { WayleaveDashboard, WayleaveSavePayload } from './components/WayleaveDashboard';
import { ContractorPerformanceScorecard } from './components/ContractorPerformanceScorecard';
import { AlertsDrawer } from './components/AlertsDrawer';
import { OfflineSyncDrawer } from './components/OfflineSyncDrawer';
import { FirebaseHistoryDrawer } from './components/FirebaseHistoryDrawer';
import { SabahMap } from './components/SabahMap';
import { SlidePresentationModal } from './components/SlidePresentationModal';
import { LoginPage } from './components/LoginPage';
import { MasterDashboardSelectorButton } from './components/MasterDashboardSelectorButton';
import {
  AuthSession,
  clearAuthSession,
  logoutPortalUserViaServer
} from './utils/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  signInWithGoogleFirebase,
  signInPortalWithFirebaseBridge,
  signOutGoogleFirebase,
  sendCompanyEmailLoginLink,
  checkIsEmailLinkUrl,
  completeCompanyEmailSignIn,
  getSavedEmailForSignIn,
  getSavedRememberDevice
} from './firebase';
import {
  type DashboardHistoryLog,
  type HistoryLogInput,
  type AccessListEntry,
  type AccessRole,
  type AccessStatus,
  type PortalUserEntry,
  DEFAULT_MAX_USERS_PER_CONTRACTOR,
  UNAUTHORIZED_ACCESS_MESSAGE,
  checkUserAccessInFirestore,
  subscribeToAccessList,
  subscribeToAccessSettings,
  subscribeToPortalUsers,
  activateAllPortalAccountsInFirebase,
  upsertAccessListEntry,
  updateAccessListEntryStatus,
  deleteAccessListEntry,
  saveAccessSettings,
  ensureUserProfile,
  subscribeToFirebaseWorkspace,
  saveProjectToFirebase,
  deleteProjectFromFirebase,
  saveFinancePoToFirebase,
  deleteFinancePoFromFirebase,
  clearAllCloudProjectsAndPos,
  recordHistoryLogToFirebase,
  saveCatalogToFirebase,
  syncLocalWorkspaceToFirebase,
  mergeLocalMediaIntoProjects,
  mergeLocalMediaIntoFinancePos
} from './services/firebaseSyncService';
import { 
  AlertTriangle, 
  WifiOff, 
  CheckCircle2, 
  Plus, 
  ShieldCheck,
  Network,
  Crown,
  ArrowLeft,
  Info,
  Presentation,
  Cloud,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

const ROLE_STORAGE_KEY = 'cts_dashboard_role_v1';

function getDashboardRoleLabel(role: DashboardRole): string {
  if (role === 'cts-admin') return 'CTS Project Dashboard';
  if (role === 'cts-network-admin') return 'CTS Project Dashboard (Rollout)';
  if (role === 'wayleave-admin') return 'Wayleave Monitor';
  if (role === 'finance-admin') return 'Finance Dept Monitor';
  if (role === 'management-admin') return 'Management Executive';
  const org = getContractorFromRole(role);
  return org ? `${org} Contractor Portal` : 'CTS Project Dashboard';
}

export default function App() {
  // Authentication Session State (server-verified portal login or Firebase Google Access List)
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const authSessionRef = useRef<AuthSession | null>(null);
  const [verifiedAccess, setVerifiedAccess] = useState<AccessListEntry | null>(null);

  useEffect(() => {
    authSessionRef.current = authSession;
  }, [authSession]);

  // Dashboard Role: CTS Project (Master), CTS Project (Rollout), Per-Contractor Org, Wayleave, Finance Dept, Management
  const [dashboardRole, setDashboardRole] = useState<DashboardRole>('cts-admin');
  const isMasterAdmin =
    authSession?.role === 'cts-admin' && Boolean(authSession.canSwitchDashboards);
  const isCtsProjectDashboard = dashboardRole === 'cts-admin';
  const isCtsNetworkDashboard = dashboardRole === 'cts-network-admin';
  const isCtsOperationsDashboard = isCtsOperationsRole(dashboardRole);
  const activeContractorOrg = getContractorFromRole(dashboardRole);
  const isContractorScope = isAnyContractorRole(dashboardRole);

  // Primary State
  const [projects, setProjects] = useState<TelecomProject[]>(() => loadProjects());
  const [financePos, setFinancePos] = useState<FinanceUploadedPo[]>(() => loadFinancePos());
  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineAction[]>(() => getOfflineQueue());
  const [isSimulatingOffline, setIsSimulatingOfflineState] = useState<boolean>(() => getSimulateOffline());
  const [isOnline, setIsOnline] = useState<boolean>(() => isCurrentlyOnline());
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'alert' | 'info' } | null>(null);

  // Selected Project for Inspection & Updates
  const [currentView, setCurrentView] = useState<'dashboard' | 'add-project' | 'access-list'>('dashboard');
  const [editingProject, setEditingProject] = useState<TelecomProject | null>(null);
  const [preselectedFinancePoIdForAdd, setPreselectedFinancePoIdForAdd] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<TelecomProject | null>(null);
  const [detailModalProject, setDetailModalProject] = useState<TelecomProject | null>(null);
  const [dailyUpdateModalProject, setDailyUpdateModalProject] = useState<TelecomProject | null>(null);
  const [dailyUpdateModalDefaultStage, setDailyUpdateModalDefaultStage] = useState<MilestoneStage | null>(null);
  const [isDailyUpdateModalOpen, setIsDailyUpdateModalOpen] = useState<boolean>(false);
  const [isAddProjectModalOpen, setIsAddProjectModalOpen] = useState<boolean>(false);

  // Drawers
  const [isAlertsDrawerOpen, setIsAlertsDrawerOpen] = useState<boolean>(false);
  const [isOfflineDrawerOpen, setIsOfflineDrawerOpen] = useState<boolean>(false);
  const [isFirebaseHistoryOpen, setIsFirebaseHistoryOpen] = useState<boolean>(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState<boolean>(false);
  const [isSlidePresentationOpen, setIsSlidePresentationOpen] = useState<boolean>(false);
  const [isSection03Collapsed, setIsSection03Collapsed] = useState<boolean>(false);
  const [isSection04Collapsed, setIsSection04Collapsed] = useState<boolean>(false);

  // Session-only Attention Glow Acknowledgment State (stops pulse until a NEW alert/overdue/PO arrives)
  const [acknowledgedAlertIds, setAcknowledgedAlertIds] = useState<Set<string>>(() => new Set());
  const [acknowledgedOverdueKeys, setAcknowledgedOverdueKeys] = useState<Set<string>>(() => new Set());
  const [acknowledgedFinancePoIds, setAcknowledgedFinancePoIds] = useState<Set<string>>(() => new Set());
  const [acknowledgedGreenbookIds, setAcknowledgedGreenbookIds] = useState<Set<string>>(() => new Set());

  const handleAcknowledgeFinancePos = useCallback((poIds: string[]) => {
    if (poIds.length === 0) return;
    setAcknowledgedFinancePoIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      poIds.forEach((id) => {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  const handleAcknowledgeGreenbooks = useCallback((greenbookIds: string[]) => {
    if (greenbookIds.length === 0) return;
    setAcknowledgedGreenbookIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      greenbookIds.forEach((id) => {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  const handleAcknowledgeAlerts = useCallback((alertIds: string[]) => {
    if (alertIds.length === 0) return;
    setAcknowledgedAlertIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      alertIds.forEach((id) => {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  const handleAcknowledgeOverdue = useCallback((keys: string[]) => {
    if (keys.length === 0) return;
    setAcknowledgedOverdueKeys((prev) => {
      let changed = false;
      const next = new Set(prev);
      keys.forEach((key) => {
        if (!next.has(key)) {
          next.add(key);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  // Firebase Auth, Passwordless Login & Cloud Firestore Sync State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isFirebaseAuthReady, setIsFirebaseAuthReady] = useState<boolean>(false);
  const [isCheckingAccess, setIsCheckingAccess] = useState<boolean>(true);
  const [isFirebaseAuthLoading, setIsFirebaseAuthLoading] = useState<boolean>(false);
  const [isSendingEmailLink, setIsSendingEmailLink] = useState<boolean>(false);
  const [isCompletingEmailLink, setIsCompletingEmailLink] = useState<boolean>(false);
  const [needsEmailLinkConfirmation, setNeedsEmailLinkConfirmation] = useState<boolean>(false);
  const [loginAuthError, setLoginAuthError] = useState<string | null>(null);
  const [firebaseConnectError, setFirebaseConnectError] = useState<string | null>(null);
  const [firebaseUnauthorizedHost, setFirebaseUnauthorizedHost] = useState<string | null>(null);
  const [copiedDomainNotice, setCopiedDomainNotice] = useState<boolean>(false);
  const pendingConnectToastRef = useRef<boolean>(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [historyLogs, setHistoryLogs] = useState<DashboardHistoryLog[]>([]);
  const [accessListEntries, setAccessListEntries] = useState<AccessListEntry[]>([]);
  const [portalUsersEntries, setPortalUsersEntries] = useState<PortalUserEntry[]>([]);
  const [isActivatingPortals, setIsActivatingPortals] = useState<boolean>(false);
  const [portalActivationProgress, setPortalActivationProgress] = useState<string | null>(null);
  const [portalActivationError, setPortalActivationError] = useState<string | null>(null);
  const [maxUsersPerContractor, setMaxUsersPerContractor] = useState<number>(DEFAULT_MAX_USERS_PER_CONTRACTOR);
  const migratedUidsRef = useRef<Set<string>>(new Set());

  // Filter and Search State
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    region: '',
    technician: '',
    projectType: '',
    contractor: '',
    projectStatus: '',
    date: '',
    status: '',
    hasAlertsOnly: false,
    groupBy: 'none'
  });

  // Active dataset for CTS Project Dashboard & CTS Project Dashboard (Rollout) — 100% live synced
  const activeCtsProjects = projects;

  // Calculate Automated Alerts dynamically
  const alerts = useMemo(() => {
    return evaluateProjectAlerts(projects);
  }, [projects]);

  const activeCtsAlerts = useMemo(() => {
    return evaluateProjectAlerts(activeCtsProjects);
  }, [activeCtsProjects]);

  // Distinct Filter Options
  const regions = useMemo(() => {
    const source = isCtsOperationsDashboard ? activeCtsProjects : projects;
    return Array.from(new Set(source.map((p) => p.region).filter(Boolean))).sort();
  }, [isCtsOperationsDashboard, activeCtsProjects, projects]);

  const technicians = useMemo(() => {
    const source = isCtsOperationsDashboard ? activeCtsProjects : projects;
    return Array.from(new Set(source.map((p) => p.leadTechnician).filter(Boolean))).sort();
  }, [isCtsOperationsDashboard, activeCtsProjects, projects]);

  const [catalogVersion, setCatalogVersion] = useState<number>(0);

  const projectTypes = useMemo(() => {
    void catalogVersion;
    return getAllProjectTypes(projects.map(p => p.projectType));
  }, [projects, catalogVersion]);

  const contractors = useMemo(() => {
    void catalogVersion;
    return getAllContractors(projects.map(p => p.contractor));
  }, [projects, catalogVersion]);

  const contractorSiteCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    contractors.forEach((c) => {
      counts[c] = 0;
    });
    projects.forEach((p) => {
      if (p.contractor) {
        const matchedCanonical = contractors.find((c) => isSameContractor(c, p.contractor)) || p.contractor;
        counts[matchedCanonical] = (counts[matchedCanonical] || 0) + 1;
      }
    });
    return counts;
  }, [contractors, projects]);

  const contractorScopedProjects = useMemo(() => {
    if (activeContractorOrg) {
      return projects.filter((p) => isSameContractor(p.contractor, activeContractorOrg));
    }
    if (isCtsOperationsDashboard) {
      return activeCtsProjects;
    }
    return projects;
  }, [projects, activeContractorOrg, isCtsOperationsDashboard, activeCtsProjects]);

  const scopedAlerts = useMemo(() => {
    if (activeContractorOrg) {
      const allowedIds = new Set(contractorScopedProjects.map((p) => p.id));
      return alerts.filter((a) => allowedIds.has(a.projectId));
    }
    if (isCtsOperationsDashboard) {
      return activeCtsAlerts;
    }
    return alerts;
  }, [alerts, activeCtsAlerts, activeContractorOrg, contractorScopedProjects, isCtsOperationsDashboard]);

  const hasUnacknowledgedScopedAlerts = useMemo(
    () => scopedAlerts.length > 0 && scopedAlerts.some((a) => !acknowledgedAlertIds.has(a.id)),
    [scopedAlerts, acknowledgedAlertIds]
  );

  const handleOpenAlertsWithAcknowledge = useCallback(() => {
    if (scopedAlerts.length > 0) {
      handleAcknowledgeAlerts(scopedAlerts.map((a) => a.id));
    }
    setIsAlertsDrawerOpen(true);
  }, [scopedAlerts, handleAcknowledgeAlerts]);

  const scopedOfflineQueue = useMemo(() => {
    if (activeContractorOrg) {
      const allowedIds = new Set(contractorScopedProjects.map((p) => p.id));
      return offlineQueue.filter((q) => allowedIds.has(q.projectId));
    }
    if (isCtsOperationsDashboard) {
      const allowedIds = new Set(activeCtsProjects.map((p) => p.id));
      return offlineQueue.filter((q) => allowedIds.has(q.projectId));
    }
    return offlineQueue;
  }, [offlineQueue, activeContractorOrg, contractorScopedProjects, isCtsOperationsDashboard, activeCtsProjects]);

  // Toast Helper
  const showToast = useCallback((text: string, type: 'success' | 'alert' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  }, []);

  // Firebase Write Helper (persists to Firestore + logs history when Google or Portal Firebase user is connected)
  const runFirebaseTask = useCallback(
    async (task: (user: User) => Promise<void>) => {
      if (!firebaseUser || !verifiedAccess || !isOnline) return;
      setIsCloudSyncing(true);
      try {
        await task(firebaseUser);
        setLastCloudSyncAt(new Date().toISOString());
      } catch (error) {
        console.error('Firebase sync write error:', error);
        showToast(
          'Saved locally, but Firebase Cloud sync encountered an error. Check Firebase History drawer.',
          'alert'
        );
      } finally {
        setIsCloudSyncing(false);
      }
    },
    [firebaseUser, verifiedAccess, isOnline, showToast]
  );

  const actorDisplayName = useMemo(() => {
    return (
      authSession?.displayName ||
      firebaseUser?.displayName ||
      firebaseUser?.email ||
      'CTS User'
    );
  }, [authSession, firebaseUser]);

  const activeDashboardLabel = useMemo(
    () => getDashboardRoleLabel(dashboardRole),
    [dashboardRole]
  );

  const logHistoryToCloud = useCallback(
    (
      user: User,
      entry: Omit<HistoryLogInput, 'dashboardRole' | 'dashboardLabel' | 'actorName'>
    ) => {
      return recordHistoryLogToFirebase(user, {
        ...entry,
        dashboardRole,
        dashboardLabel: activeDashboardLabel,
        actorName: actorDisplayName
      });
    },
    [dashboardRole, activeDashboardLabel, actorDisplayName]
  );

  // Complete Firebase Email Link sign-in automatically when user clicks link in inbox
  useEffect(() => {
    if (!checkIsEmailLinkUrl()) return;

    const savedEmail = getSavedEmailForSignIn();
    const rememberDevice = getSavedRememberDevice();

    if (!savedEmail) {
      setNeedsEmailLinkConfirmation(true);
      setIsCompletingEmailLink(false);
      setIsCheckingAccess(false);
      return;
    }

    setIsCompletingEmailLink(true);
    setLoginAuthError(null);
    void completeCompanyEmailSignIn(savedEmail, rememberDevice)
      .then(() => {
        setNeedsEmailLinkConfirmation(false);
      })
      .catch((error: unknown) => {
        console.error('Email link completion failed:', error);
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: string }).code)
            : '';
        if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
          setLoginAuthError('This login link has expired or was already used. Please request a new login link.');
        } else {
          setLoginAuthError('Could not complete email link sign-in. Please request a new login link.');
        }
      })
      .finally(() => {
        setIsCompletingEmailLink(false);
      });
  }, []);

  // Firebase Auth listener + Mandatory Firestore Access List Check on every login & session restore
  useEffect(() => {
    let activeCheckToken = 0;

    const unsub = onAuthStateChanged(auth, (user) => {
      const checkToken = ++activeCheckToken;
      setFirebaseUser(user);
      setIsFirebaseAuthReady(true);

      if (!user) {
        setVerifiedAccess(null);
        setAccessListEntries([]);
        setHistoryLogs([]);
        if (authSessionRef.current?.authMethod !== 'portal-password') {
          clearAuthSession();
          setAuthSession(null);
        }
        setIsCheckingAccess(false);
        return;
      }

      setIsCheckingAccess(true);
      void checkUserAccessInFirestore(user).then(async (result) => {
        if (checkToken !== activeCheckToken) return;

        if (result.authorized === false) {
          setVerifiedAccess(null);
          if (authSessionRef.current?.authMethod !== 'portal-password') {
            clearAuthSession();
            setAuthSession(null);
          }
          setAccessListEntries([]);
          setHistoryLogs([]);
          const signedInEmail = user.email || 'this Google account';
          const detailedError =
            authSessionRef.current?.authMethod === 'portal-password'
              ? `Google account "${signedInEmail}" is not in the Firebase Access List. Please sign in with ${BOOTSTRAPPED_ADMIN_EMAIL} (Master Admin) or authorize "${signedInEmail}" in Access List first.`
              : result.message || UNAUTHORIZED_ACCESS_MESSAGE;
          setLoginAuthError(detailedError);
          setFirebaseConnectError(detailedError);
          setFirebaseUnauthorizedHost(null);
          pendingConnectToastRef.current = false;
          try {
            await signOutGoogleFirebase();
          } catch (signOutErr) {
            console.error('Forced sign-out error:', signOutErr);
          } finally {
            if (checkToken === activeCheckToken) {
              setIsCheckingAccess(false);
            }
          }
          return;
        }

        const entry = result.entry;
        setLoginAuthError(null);
        setFirebaseConnectError(null);
        setFirebaseUnauthorizedHost(null);
        setVerifiedAccess(entry);

        if (pendingConnectToastRef.current) {
          pendingConnectToastRef.current = false;
          showToast(
            `Connected to Firebase Cloud (${entry.email}) — syncing all data live to Firestore.`,
            'success'
          );
        }

        // If user is already signed in via portal username/password, keep their active portal session
        if (authSessionRef.current?.authMethod === 'portal-password') {
          setIsCheckingAccess(false);
          return;
        }

        // Restoring a persisted Firebase Email/Password portal session (on refresh / return visit)
        if (result.isPortalAccount && result.portalUser) {
          const pu = result.portalUser;
          const restoredRole = (pu.portalRole || 'cts-admin') as DashboardRole;
          const isMasterPortal = restoredRole === 'cts-admin';
          const restoredSession: AuthSession = {
            accountId: user.uid,
            role: restoredRole,
            username: pu.username,
            displayName: pu.displayName || pu.username,
            portalName: getDashboardRoleLabel(restoredRole),
            canSwitchDashboards: isMasterPortal,
            contractorName: pu.contractor || undefined,
            authMethod: 'portal-password',
            loggedInAt: new Date().toISOString()
          };
          setAuthSession(restoredSession);
          setDashboardRole(restoredRole);
          if (pu.role === 'contractor' && pu.contractor) {
            setCurrentView('dashboard');
            setProjects((prev) => prev.filter((p) => isSameContractor(p.contractor, pu.contractor)));
            setFinancePos([]);
          }
          setIsCheckingAccess(false);
          return;
        }

        if (entry.role === 'master_admin') {
          const masterSession: AuthSession = {
            accountId: user.uid,
            role: 'cts-admin',
            username: entry.email,
            displayName: user.displayName || entry.email,
            portalName: 'CTS Project Dashboard (Master)',
            canSwitchDashboards: true,
            authMethod: 'firebase-google',
            loggedInAt: new Date().toISOString()
          };
          setAuthSession(masterSession);
          try {
            const savedRole = localStorage.getItem(ROLE_STORAGE_KEY);
            if (
              savedRole &&
              (savedRole === 'wayleave-admin' ||
                savedRole === 'finance-admin' ||
                savedRole === 'management-admin' ||
                savedRole === 'cts-admin' ||
                savedRole === 'cts-network-admin' ||
                savedRole.startsWith('contractor-org:'))
            ) {
              setDashboardRole(savedRole as DashboardRole);
            } else {
              setDashboardRole('cts-admin');
            }
          } catch {
            setDashboardRole('cts-admin');
          }
        } else {
          const orgName = entry.contractor.trim();
          const contractorRole = makeContractorOrgRole(orgName);
          const contractorSession: AuthSession = {
            accountId: user.uid,
            role: contractorRole,
            username: entry.email,
            displayName: user.displayName || entry.email,
            portalName: `${orgName} Contractor Portal`,
            canSwitchDashboards: false,
            contractorName: orgName,
            authMethod: 'firebase-google',
            loggedInAt: new Date().toISOString()
          };
          setAuthSession(contractorSession);
          setDashboardRole(contractorRole);
          setCurrentView('dashboard');
          // Immediately scope in-memory state to this contractor only while Firestore sync attaches
          setProjects((prev) => prev.filter((p) => isSameContractor(p.contractor, orgName)));
          setFinancePos([]);
        }

        setIsCheckingAccess(false);
      });
    });

    return () => {
      activeCheckToken++;
      unsub();
    };
  }, []);

  // Firebase Real-Time Workspace Subscriptions (strictly scoped by verifiedAccess role)
  useEffect(() => {
    if (!isFirebaseAuthReady || !firebaseUser || !verifiedAccess) {
      setHistoryLogs([]);
      return;
    }

    let cancelled = false;
    const isMaster = verifiedAccess.role === 'master_admin';
    const isVerifiedGoogleMaster = isMaster && Boolean(firebaseUser.emailVerified);

    // Capture local projects & POs BEFORE onSnapshot attaches so a cached Firestore snapshot
    // can never overwrite unsynced local-only sites before initial server reconciliation runs.
    const initialLocalProjects = isMaster ? loadProjects() : [];
    const initialLocalPos = isMaster ? loadFinancePos() : [];
    const pendingUploadMap = new Map<string, TelecomProject>();
    let hasReconciledInitialProjects = migratedUidsRef.current.has(firebaseUser.uid);

    if (isMaster && initialLocalProjects.length > 0) {
      try {
        localStorage.setItem(
          'cts_local_pre_sync_backup_v1',
          JSON.stringify({
            savedAt: new Date().toISOString(),
            projects: initialLocalProjects
          })
        );
      } catch {
        // ignore storage quota errors on backup snapshot
      }
    }

    if (firebaseUser.emailVerified) {
      void ensureUserProfile(firebaseUser).catch((err) => {
        console.error('Profile sync error:', err);
      });
    }

    const unsubscribeWorkspace = subscribeToFirebaseWorkspace(
      firebaseUser,
      {
        role: verifiedAccess.role,
        contractor: verifiedAccess.contractor
      },
      {
        onProjectsChange: (cloudProjects, fromServerCount, isFromServer) => {
          if (cancelled) return;

          const cloudIdSet = new Set(cloudProjects.map((p) => p.id));

          // Remove any pending uploads that are now confirmed in cloudProjects
          cloudIdSet.forEach((id) => pendingUploadMap.delete(id));

          // First-time migration/reconciliation runs ONLY for master_admin on the first confirmed server snapshot.
          // Uploads any local sites or Finance POs not yet in Firestore so no offline/pre-login work is ever lost.
          if (
            isFromServer &&
            isMaster &&
            !hasReconciledInitialProjects
          ) {
            hasReconciledInitialProjects = true;
            migratedUidsRef.current.add(firebaseUser.uid);
            const localContractors = loadCustomContractors();
            const localTypes = loadCustomProjectTypes();
            const unsyncedLocalProjects = initialLocalProjects.filter((p) => !cloudIdSet.has(p.id));
            const shouldUploadPos = fromServerCount === 0 && initialLocalPos.length > 0;

            if (unsyncedLocalProjects.length > 0 || shouldUploadPos) {
              unsyncedLocalProjects.forEach((p) => pendingUploadMap.set(p.id, p));
              setIsCloudSyncing(true);
              void syncLocalWorkspaceToFirebase({
                user: firebaseUser,
                projects: unsyncedLocalProjects,
                financePos: shouldUploadPos ? initialLocalPos : [],
                customContractors: localContractors,
                customProjectTypes: localTypes,
                actorName: actorDisplayName,
                dashboardRole,
                dashboardLabel: activeDashboardLabel,
                reason: `Firebase cloud backup: synced ${unsyncedLocalProjects.length} local site(s)${
                  shouldUploadPos ? ` and ${initialLocalPos.length} Finance PO(s)` : ''
                } to Firebase.`
              })
                .then(() => {
                  if (!cancelled) {
                    setLastCloudSyncAt(new Date().toISOString());
                    if (unsyncedLocalProjects.length > 0) {
                      showToast(
                        `Backed up ${unsyncedLocalProjects.length} local site(s) to Firebase Cloud!`,
                        'success'
                      );
                    }
                  }
                })
                .catch((err) => {
                  console.error('Initial Firebase migration failed:', err);
                  if (!cancelled) {
                    showToast(
                      'Could not upload some local sites to Firebase Cloud. They are kept safely on this device.',
                      'alert'
                    );
                  }
                })
                .finally(() => {
                  if (!cancelled) setIsCloudSyncing(false);
                });
            }
          }

          if (!isMaster) {
            // Strict contractor isolation: render ONLY their Firestore projects (do not leak other contractors' localStorage data)
            const contractorOnly = cloudProjects.filter(
              (p) => isSameContractor(p.contractor, verifiedAccess.contractor)
            );
            setProjects(contractorOnly);
            setLastCloudSyncAt(new Date().toISOString());
            setDetailModalProject((prev) =>
              prev ? contractorOnly.find((p) => p.id === prev.id) || null : null
            );
            setSelectedProject((prev) =>
              prev ? contractorOnly.find((p) => p.id === prev.id) || null : null
            );
            setDailyUpdateModalProject((prev) =>
              prev ? contractorOnly.find((p) => p.id === prev.id) || null : null
            );
            return;
          }

          // Preserve unsynced local sites while waiting for the first server snapshot or while uploading
          const preservedLocalProjects: TelecomProject[] = !hasReconciledInitialProjects
            ? initialLocalProjects.filter((p) => !cloudIdSet.has(p.id))
            : Array.from(pendingUploadMap.values()).filter((p) => !cloudIdSet.has(p.id));

          if (fromServerCount > 0 || preservedLocalProjects.length > 0) {
            const mergedCloud = mergeLocalMediaIntoProjects(
              cloudProjects,
              initialLocalProjects.length > 0 ? initialLocalProjects : loadProjects()
            );
            const combined = [...preservedLocalProjects, ...mergedCloud];
            setProjects(combined);
            saveProjects(combined);
            if (isFromServer) {
              setLastCloudSyncAt(new Date().toISOString());
            }

            setDetailModalProject((prev) =>
              prev ? combined.find((p) => p.id === prev.id) || prev : null
            );
            setSelectedProject((prev) =>
              prev ? combined.find((p) => p.id === prev.id) || null : null
            );
            setDailyUpdateModalProject((prev) =>
              prev ? combined.find((p) => p.id === prev.id) || null : null
            );
          }
        },
        onFinancePosChange: (cloudPos) => {
          if (cancelled || !isMaster) return;
          if (cloudPos.length > 0) {
            const merged = mergeLocalMediaIntoFinancePos(cloudPos, loadFinancePos());
            setFinancePos(merged);
            saveFinancePos(merged);
            setLastCloudSyncAt(new Date().toISOString());
          }
        },
        onHistoryLogsChange: (logs) => {
          if (cancelled) return;
          setHistoryLogs(logs);
        },
        onCatalogChange: (cloudContractors, cloudTypes) => {
          if (cancelled || !isMaster) return;
          if (cloudContractors.length > 0) {
            const mergedContractors = Array.from(
              new Set([...loadCustomContractors(), ...cloudContractors])
            );
            saveCustomContractors(mergedContractors);
          }
          if (cloudTypes.length > 0) {
            const existingTypes = loadCustomProjectTypes();
            const seen = new Set(existingTypes.map((t) => t.type.toLowerCase()));
            const mergedTypes = [...existingTypes];
            cloudTypes.forEach((ct) => {
              if (!seen.has(ct.type.toLowerCase())) {
                seen.add(ct.type.toLowerCase());
                mergedTypes.push(ct);
              }
            });
            saveCustomProjectTypes(mergedTypes);
          }
          setCatalogVersion((v) => v + 1);
        }
      }
    );

    let unsubAccessList = () => {};
    let unsubAccessSettings = () => {};
    let unsubPortalUsers = () => {};
    if (isVerifiedGoogleMaster) {
      unsubAccessList = subscribeToAccessList((entries) => {
        if (!cancelled) setAccessListEntries(entries);
      });
      unsubAccessSettings = subscribeToAccessSettings((settings) => {
        if (!cancelled) setMaxUsersPerContractor(settings.maxUsersPerContractor);
      });
      unsubPortalUsers = subscribeToPortalUsers((entries) => {
        if (!cancelled) setPortalUsersEntries(entries);
      });
    } else {
      setPortalUsersEntries([]);
    }

    return () => {
      cancelled = true;
      unsubscribeWorkspace();
      unsubAccessList();
      unsubAccessSettings();
      unsubPortalUsers();
    };
  }, [
    isFirebaseAuthReady,
    firebaseUser,
    verifiedAccess,
    actorDisplayName,
    dashboardRole,
    activeDashboardLabel,
    showToast
  ]);

  const handleSignInGoogleFirebase = useCallback(
    async (rememberDevice = true) => {
      setIsFirebaseAuthLoading(true);
      setLoginAuthError(null);
      setFirebaseConnectError(null);
      setFirebaseUnauthorizedHost(null);
      pendingConnectToastRef.current = Boolean(authSessionRef.current);
      try {
        await signInWithGoogleFirebase(rememberDevice);
      } catch (error: unknown) {
        pendingConnectToastRef.current = false;
        console.error('Google Sign-In error:', error);
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: string }).code)
            : '';
        if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          let message = 'Google Sign-In failed. Please try again.';
          if (code === 'auth/unauthorized-domain') {
            const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
            setFirebaseUnauthorizedHost(host);
            message = `Firebase blocked Google Sign-In on "${host}". Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, then click Connect Firebase Cloud again.`;
          } else if (code === 'auth/popup-blocked') {
            message =
              'Your browser blocked the Google Sign-In popup. Allow popups for this site and click Connect Firebase Cloud again.';
          } else if (code === 'auth/network-request-failed') {
            message = 'Network error reaching Firebase Authentication. Check your internet connection and retry.';
          } else if (code === 'auth/operation-not-allowed') {
            message =
              'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method.';
          } else if (code) {
            message = `Firebase Sign-In error (${code}). Please retry or check Firebase Console settings.`;
          }
          setLoginAuthError(message);
          setFirebaseConnectError(message);
          if (authSessionRef.current) {
            showToast(message, 'alert');
          }
        }
      } finally {
        setIsFirebaseAuthLoading(false);
      }
    },
    [showToast]
  );

  const handleSendCompanyEmailLink = useCallback(
    async (email: string, rememberDevice: boolean): Promise<boolean> => {
      setIsSendingEmailLink(true);
      setLoginAuthError(null);
      try {
        await sendCompanyEmailLoginLink(email, rememberDevice);
        return true;
      } catch (error: unknown) {
        console.error('Email link send error:', error);
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: string }).code)
            : '';
        if (code === 'auth/operation-not-allowed') {
          setLoginAuthError(
            'Email Link sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password → Email link).'
          );
        } else if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
          setLoginAuthError(
            'This app domain must be added to Authorized domains in Firebase Console → Authentication → Settings.'
          );
        } else if (code === 'auth/invalid-email') {
          setLoginAuthError('Please enter a valid company email address.');
        } else {
          setLoginAuthError('Could not send login link. Please try again or contact CTS admin.');
        }
        return false;
      } finally {
        setIsSendingEmailLink(false);
      }
    },
    []
  );

  const handleCompleteEmailLinkSignIn = useCallback(
    async (email: string, rememberDevice: boolean) => {
      setIsCompletingEmailLink(true);
      setLoginAuthError(null);
      try {
        await completeCompanyEmailSignIn(email, rememberDevice);
        setNeedsEmailLinkConfirmation(false);
      } catch (error: unknown) {
        console.error('Complete email link error:', error);
        setLoginAuthError(
          'Could not verify that email with this login link. Please check the address or request a new login link.'
        );
      } finally {
        setIsCompletingEmailLink(false);
      }
    },
    []
  );

  const handleManualCloudBackup = useCallback(async () => {
    if (!firebaseUser) {
      await handleSignInGoogleFirebase(true);
      return;
    }
    setIsCloudSyncing(true);
    try {
      const isMaster = verifiedAccess?.role === 'master_admin';
      const scopedProjects = isMaster ? projects : contractorScopedProjects;
      const res = await syncLocalWorkspaceToFirebase({
        user: firebaseUser,
        projects: scopedProjects,
        financePos: isMaster ? financePos : [],
        customContractors: isMaster ? loadCustomContractors() : [],
        customProjectTypes: isMaster ? loadCustomProjectTypes() : [],
        actorName: actorDisplayName,
        dashboardRole,
        dashboardLabel: activeDashboardLabel,
        contractor: isMaster ? undefined : verifiedAccess?.contractor,
        contractorRestricted: !isMaster,
        reason: `Manual cloud backup: synced ${scopedProjects.length} site(s)${
          isMaster ? ` and ${financePos.length} Finance PO(s)` : ''
        } to Firebase.`
      });
      setLastCloudSyncAt(new Date().toISOString());
      showToast(
        `Firebase sync complete: ${res.syncedProjects} site(s)${
          isMaster ? ` & ${res.syncedPos} Finance PO(s)` : ''
        } saved.`,
        'success'
      );
    } catch (error) {
      console.error('Manual Firebase backup failed:', error);
      showToast('Failed to sync local workspace to Firebase. Please retry.', 'alert');
    } finally {
      setIsCloudSyncing(false);
    }
  }, [
    firebaseUser,
    verifiedAccess,
    handleSignInGoogleFirebase,
    projects,
    contractorScopedProjects,
    financePos,
    actorDisplayName,
    dashboardRole,
    activeDashboardLabel,
    showToast
  ]);

  // Master Admin Access List CRUD Handlers
  const handleAddAccessUser = useCallback(
    async (payload: { email: string; role: AccessRole; contractor: string }) => {
      if (!firebaseUser || verifiedAccess?.role !== 'master_admin') return;
      await upsertAccessListEntry(firebaseUser, {
        ...payload,
        status: 'active'
      });
      void logHistoryToCloud(firebaseUser, {
        actionType: 'ACCESS_LIST_UPDATED',
        contractor: payload.role === 'contractor' ? payload.contractor : undefined,
        summary: `Authorised ${payload.email} as ${payload.role}${
          payload.role === 'contractor' ? ` (${payload.contractor})` : ''
        }.`
      });
      showToast(`Authorised ${payload.email} in Access List.`, 'success');
    },
    [firebaseUser, verifiedAccess, logHistoryToCloud, showToast]
  );

  const handleToggleAccessUserStatus = useCallback(
    async (email: string, nextStatus: AccessStatus) => {
      if (!firebaseUser || verifiedAccess?.role !== 'master_admin') return;
      await updateAccessListEntryStatus(firebaseUser, email, nextStatus);
      void logHistoryToCloud(firebaseUser, {
        actionType: 'ACCESS_LIST_UPDATED',
        summary: `${nextStatus === 'active' ? 'Enabled' : 'Disabled'} access for ${email}.`
      });
      showToast(
        `${email} has been ${nextStatus === 'active' ? 're-enabled' : 'disabled'}.`,
        'info'
      );
    },
    [firebaseUser, verifiedAccess, logHistoryToCloud, showToast]
  );

  const handleRemoveAccessUser = useCallback(
    async (email: string) => {
      if (!firebaseUser || verifiedAccess?.role !== 'master_admin') return;
      await deleteAccessListEntry(email);
      void logHistoryToCloud(firebaseUser, {
        actionType: 'ACCESS_LIST_UPDATED',
        summary: `Removed ${email} from the authorised Access List.`
      });
      showToast(`Removed ${email} from Access List.`, 'info');
    },
    [firebaseUser, verifiedAccess, logHistoryToCloud, showToast]
  );

  const handleUpdateMaxUsersPerContractor = useCallback(
    async (nextMax: number) => {
      if (!firebaseUser || verifiedAccess?.role !== 'master_admin') return;
      await saveAccessSettings(firebaseUser, nextMax);
      void logHistoryToCloud(firebaseUser, {
        actionType: 'ACCESS_LIST_UPDATED',
        summary: `Updated max active users per contractor to ${nextMax}.`
      });
      showToast(`Max users per contractor set to ${nextMax}.`, 'success');
    },
    [firebaseUser, verifiedAccess, logHistoryToCloud, showToast]
  );

  const handleAddProjectType = useCallback((input: { name: string; prefix?: string; description?: string }) => {
    const res = addCustomProjectType(input);
    setCatalogVersion((v) => v + 1);
    if (res.added) {
      showToast(`Added Project Type "${res.meta.type}" (${res.meta.prefix}).`, 'success');
      void runFirebaseTask(async (user) => {
        await saveCatalogToFirebase(user, loadCustomContractors(), loadCustomProjectTypes());
        await logHistoryToCloud(user, {
          actionType: 'CATALOG_UPDATED',
          summary: `Added custom Project Type "${res.meta.type}" (${res.meta.prefix}).`
        });
      });
    } else {
      showToast(`Project Type "${res.meta.type}" is already available.`, 'info');
    }
    return res;
  }, [showToast, runFirebaseTask, logHistoryToCloud]);

  const handleAddContractor = useCallback((name: string) => {
    const res = addCustomContractor(name);
    setCatalogVersion((v) => v + 1);
    if (res.added) {
      showToast(`Added Contractor "${res.contractorName}".`, 'success');
      void runFirebaseTask(async (user) => {
        await saveCatalogToFirebase(user, loadCustomContractors(), loadCustomProjectTypes());
        await logHistoryToCloud(user, {
          actionType: 'CATALOG_UPDATED',
          contractor: res.contractorName,
          summary: `Added custom Contractor "${res.contractorName}".`
        });
      });
    } else {
      showToast(`Contractor "${res.contractorName}" is already available.`, 'info');
    }
    return res;
  }, [showToast, runFirebaseTask, logHistoryToCloud]);

  // Synchronize Offline Queue
  const runAutoSync = useCallback((targetProjects?: TelecomProject[]) => {
    const activeProjects = targetProjects || projects;
    setIsSyncing(true);

    setTimeout(() => {
      const { updatedProjects, syncedCount } = processOfflineSync(activeProjects, (count) => {
        showToast(`Auto-sync completed: ${count} field update(s) reconciled with central server.`, 'success');
      });

      setProjects(updatedProjects);
      setOfflineQueue(getOfflineQueue());
      setIsSyncing(false);

      if (syncedCount > 0) {
        void runFirebaseTask(async (user) => {
          for (const proj of updatedProjects) {
            await saveProjectToFirebase(user, proj, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
          }
          await logHistoryToCloud(user, {
            actionType: 'WORKSPACE_SYNCED',
            summary: `Reconciled ${syncedCount} offline field update(s) to Firebase Cloud.`
          });
        });
      }

      if (detailModalProject) {
        const refreshed = updatedProjects.find(p => p.id === detailModalProject.id);
        if (refreshed) setDetailModalProject(refreshed);
      }
    }, 600);
  }, [projects, detailModalProject, showToast, runFirebaseTask, actorDisplayName, dashboardRole, logHistoryToCloud]);

  // Online / Offline Real-time Listeners
  useEffect(() => {
    const handleOnlineStatusChange = () => {
      const online = isCurrentlyOnline();
      setIsOnline(online);

      if (online) {
        showToast('Network connection restored! Triggering auto-sync...', 'success');
        runAutoSync();
      } else {
        showToast('Network disconnected. Operating in remote site offline mode.', 'info');
      }
    };

    window.addEventListener('online', handleOnlineStatusChange);
    window.addEventListener('offline', handleOnlineStatusChange);

    return () => {
      window.removeEventListener('online', handleOnlineStatusChange);
      window.removeEventListener('offline', handleOnlineStatusChange);
    };
  }, [runAutoSync, showToast]);

  // Real-time Cross-Tab & Multi-Dashboard Live Sync (CTS Project Admin, CTS Network, Wayleave, Finance, Management & Contractor Portals)
  useEffect(() => {
    const syncAllFromStorage = () => {
      const latestProjects = loadProjects();
      const latestFinancePos = loadFinancePos();
      const latestQueue = getOfflineQueue();

      setProjects(latestProjects);
      setFinancePos(latestFinancePos);
      setOfflineQueue(latestQueue);
      setCatalogVersion((v) => v + 1);

      setDetailModalProject((prev) =>
        prev ? latestProjects.find((p) => p.id === prev.id) || prev : null
      );
      setSelectedProject((prev) =>
        prev ? latestProjects.find((p) => p.id === prev.id) || null : null
      );
      setDailyUpdateModalProject((prev) =>
        prev ? latestProjects.find((p) => p.id === prev.id) || null : null
      );
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === PROJECTS_STORAGE_KEY ||
        e.key === FINANCE_POS_STORAGE_KEY ||
        e.key === OFFLINE_QUEUE_STORAGE_KEY ||
        e.key.includes('contractor') ||
        e.key.includes('project_type')
      ) {
        syncAllFromStorage();
      }
    };

    window.addEventListener('storage', handleStorageEvent);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(LIVE_SYNC_CHANNEL_NAME);
        channel.onmessage = () => {
          syncAllFromStorage();
        };
      }
    } catch {
      channel = null;
    }

    return () => {
      window.removeEventListener('storage', handleStorageEvent);
      if (channel) {
        channel.close();
      }
    };
  }, []);

  // Toggle Offline Simulator
  const handleToggleSimulateOffline = () => {
    const nextState = !isSimulatingOffline;
    setIsSimulatingOfflineState(nextState);
    setSimulateOffline(nextState);

    const online = !nextState && navigator.onLine;
    setIsOnline(online);

    if (online) {
      showToast('Offline simulation ended. Network re-established, running auto-sync.', 'success');
      runAutoSync();
    } else {
      showToast('Simulating remote offline field environment. Updates will queue locally.', 'info');
    }
  };

  // Submit Daily Update Handler (Online or Offline)
  const handleSubmitDailyUpdate = (
    projectId: string,
    stage: MilestoneStage,
    newPercentage: number,
    newQuantity: number,
    updateLog: DailyUpdateLog,
    updatedProjectStatus?: ProjectStatusChoice
  ) => {
    const projectIndex = projects.findIndex(p => p.id === projectId);
    if (projectIndex === -1) return;
    if (activeContractorOrg && !isSameContractor(projects[projectIndex].contractor, activeContractorOrg)) return;

    const projectToUpdate = { ...projects[projectIndex] };
    if (updatedProjectStatus) {
      projectToUpdate.projectStatus = updatedProjectStatus;
    }

    if (!isOnline) {
      // OFFLINE PATH: Queue action
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'DAILY_UPDATE',
        projectId,
        timestamp: new Date().toISOString(),
        payload: {
          updateLog,
          stage,
          newPercentage,
          newCompletedQuantity: newQuantity,
          updatedProjectStatus
        },
        retryCount: 0
      };

      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());

      // Also optimistically update local project with "Queued offline" status
      const milestone = { ...projectToUpdate.milestones[stage] };
      milestone.percentage = newPercentage;
      milestone.completedQuantity = newQuantity;
      milestone.status = newPercentage >= 100 ? 'completed' : milestone.status;

      projectToUpdate.milestones = {
        ...projectToUpdate.milestones,
        [stage]: milestone
      };

      // Add to recent updates optimistically
      projectToUpdate.recentUpdates = [updateLog, ...(projectToUpdate.recentUpdates || [])];
      if (updateLog.photos.length > 0) {
        projectToUpdate.photos = [...updateLog.photos, ...(projectToUpdate.photos || [])];
      }

      const recalculated = recalculateProjectMetrics(projectToUpdate);
      const updatedList = [...projects];
      updatedList[projectIndex] = recalculated;

      setProjects(updatedList);
      saveProjects(updatedList);

      showToast(
        `Saved offline! "${stage}" set to ${newPercentage}%. Queued for auto-sync when online.`, 
        'info'
      );
    } else {
      // ONLINE PATH: Apply immediately
      const milestone = { ...projectToUpdate.milestones[stage] };
      milestone.percentage = newPercentage;
      milestone.completedQuantity = newQuantity;
      if (newPercentage >= 100) {
        milestone.actualCompletionDate = new Date().toISOString().split('T')[0];
        milestone.status = 'completed';
      }

      projectToUpdate.milestones = {
        ...projectToUpdate.milestones,
        [stage]: milestone
      };

      projectToUpdate.recentUpdates = [updateLog, ...(projectToUpdate.recentUpdates || [])];
      if (updateLog.photos.length > 0) {
        projectToUpdate.photos = [...updateLog.photos, ...(projectToUpdate.photos || [])];
      }

      projectToUpdate.lastSyncAt = new Date().toISOString();
      const recalculated = recalculateProjectMetrics(projectToUpdate);
      const updatedList = [...projects];
      updatedList[projectIndex] = recalculated;

      setProjects(updatedList);
      saveProjects(updatedList);

      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        await logHistoryToCloud(user, {
          actionType: 'DAILY_UPDATE',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `Daily field update on "${stage}": ${newPercentage}% (${newQuantity} ${milestone.unit || ''})${updatedProjectStatus ? ` · Status: ${updatedProjectStatus}` : ''}.`,
          details: updateLog.notes || undefined,
          snapshot: {
            stage: String(stage),
            stagePercentage: newPercentage,
            overallProgress: recalculated.overallProgress,
            projectStatus: recalculated.projectStatus || ''
          }
        });
      });

      // Check if this update resolved or triggered CTS RFS Target alerts
      const newAlerts = evaluateProjectAlerts(updatedList);
      const wasRfsCritical = alerts.some(a => a.projectId === projectId && a.severity === 'critical');
      const isStillRfsCritical = newAlerts.some(a => a.projectId === projectId && a.severity === 'critical');

      if (wasRfsCritical && !isStillRfsCritical) {
        showToast(`Success! Progress updated to ${newPercentage}%. CTS RFS Target alert cleared!`, 'success');
      } else {
        showToast(`Live update published for ${projectToUpdate.code} (${stage}: ${newPercentage}%${updatedProjectStatus ? ` • ${updatedProjectStatus}` : ''}).`, 'success');
      }
    }

    if (detailModalProject && detailModalProject.id === projectId) {
      setDetailModalProject(recalculateProjectMetrics(projectToUpdate));
    }
  };

  // Stage Deadline Adjustment (CTS Project Master Admin, Rollout Admin, and Contractor Portals for own sites)
  const handleUpdateStageDeadline = (projectId: string, stage: MilestoneStage, newDeadline: string) => {
    const targetProject = projects.find((p) => p.id === projectId);
    if (!targetProject) return;
    if (!isMasterAdmin && !isCtsOperationsDashboard && !isContractorScope) return;
    if (activeContractorOrg && !isSameContractor(targetProject.contractor, activeContractorOrg)) return;

    const updated = projects.map((p) => {
      if (p.id !== projectId) return p;
      const m = { ...p.milestones[stage] };
      m.targetDeadline = newDeadline;
      const updatedProj = {
        ...p,
        milestones: {
          ...p.milestones,
          [stage]: m
        },
        lastSyncAt: new Date().toISOString()
      };
      return recalculateProjectMetrics(updatedProj);
    });

    setProjects(updated);
    saveProjects(updated);

    const refreshed = updated.find(p => p.id === projectId) || null;
    if (refreshed) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, refreshed, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        await logHistoryToCloud(user, {
          actionType: 'STAGE_DEADLINE_UPDATED',
          projectId: refreshed.id,
          projectCode: refreshed.code,
          projectName: refreshed.name,
          contractor: refreshed.contractor,
          summary: `Updated "${stage}" target deadline to ${newDeadline}.`
        });
      });
    }

    if (detailModalProject && detailModalProject.id === projectId) {
      setDetailModalProject(refreshed);
    }
    if (dailyUpdateModalProject && dailyUpdateModalProject.id === projectId) {
      setDailyUpdateModalProject(refreshed);
    }

    showToast(`Updated deadline for ${stage} to ${newDeadline}. Evaluated alerts.`, 'info');
  };

  // Delete Project (CTS Project Dashboard Master Admin)
  const handleDeleteProject = (projectToDelete: TelecomProject) => {
    if (!isMasterAdmin || !isCtsProjectDashboard) return;

    const updatedProjects = projects.filter((p) => p.id !== projectToDelete.id);
    setProjects(updatedProjects);
    saveProjects(updatedProjects);

    if (selectedProject?.id === projectToDelete.id) {
      setSelectedProject(updatedProjects[0] || null);
    }
    if (detailModalProject?.id === projectToDelete.id) {
      setDetailModalProject(null);
    }
    if (dailyUpdateModalProject?.id === projectToDelete.id) {
      setDailyUpdateModalProject(null);
      setIsDailyUpdateModalOpen(false);
    }
    if (editingProject?.id === projectToDelete.id) {
      setEditingProject(null);
      setCurrentView('dashboard');
    }

    // Unlink any Finance PO linked to the deleted project so it can be reused
    const unlinkedPosToSave: FinanceUploadedPo[] = [];
    const updatedFinancePos = financePos.map((fp) => {
      if (fp.linkedProjectId === projectToDelete.id) {
        const cleanedPo: FinanceUploadedPo = {
          ...fp,
          linkedProjectId: undefined,
          linkedProjectCode: undefined,
          linkedProjectName: undefined,
          linkedAt: undefined
        };
        unlinkedPosToSave.push(cleanedPo);
        return cleanedPo;
      }
      return fp;
    });

    if (unlinkedPosToSave.length > 0) {
      setFinancePos(updatedFinancePos);
      saveFinancePos(updatedFinancePos);
    }

    void runFirebaseTask(async (user) => {
      await deleteProjectFromFirebase(projectToDelete.id);
      for (const unlinkedPo of unlinkedPosToSave) {
        await saveFinancePoToFirebase(user, unlinkedPo);
      }
      await logHistoryToCloud(user, {
        actionType: 'PROJECT_DELETED',
        projectId: projectToDelete.id,
        projectCode: projectToDelete.code,
        projectName: projectToDelete.name,
        contractor: projectToDelete.contractor,
        summary: `Deleted project [${projectToDelete.code}] ${projectToDelete.name} from CTS Project Dashboard.`
      });
    });

    showToast(`Deleted project ${projectToDelete.code} — ${projectToDelete.name}.`, 'alert');
  };

  // Contractor Site Check-In & Check-Out Logging (all contractor portals)
  const handleLogCheckInOut = (
    projectId: string,
    entry: {
      action: 'check_in' | 'check_out';
      date: string;
      technician: string;
      weatherCondition: WeatherOption;
      remarks: string;
      ptwDocumentName?: string;
      ptwDocumentSizeBytes?: number;
      ptwDocumentType?: string;
      ptwDocumentDataUrl?: string;
      hirarcDocumentName?: string;
      workersOnSite?: SiteWorkerEntry[];
    }
  ) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    if (activeContractorOrg && !isSameContractor(target.contractor, activeContractorOrg)) return;

    const cleanedWorkers = Array.isArray(entry.workersOnSite)
      ? entry.workersOnSite
          .map((w, idx) => ({
            id: w.id || `wrk-${Date.now()}-${idx + 1}`,
            name: (w.name || '').trim(),
            cidb: (w.cidb || '').trim(),
            wahSerialNumber: (w.wahSerialNumber || '').trim(),
            sespNtsp: (w.sespNtsp || '').trim()
          }))
          .filter((w) => w.name || w.cidb || w.wahSerialNumber || w.sespNtsp)
      : [];

    const newLog: ContractorCheckInOutLog = {
      id: `cio-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: target.id,
      action: entry.action,
      date: entry.date,
      timestamp: new Date().toISOString(),
      contractor: target.contractor,
      technician: entry.technician.trim() || target.leadTechnician || actorDisplayName,
      weatherCondition: entry.weatherCondition,
      remarks: entry.remarks.trim(),
      isSynced: isOnline,
      ptwDocumentName: entry.ptwDocumentName?.trim() || undefined,
      ptwDocumentSizeBytes: entry.ptwDocumentSizeBytes,
      ptwDocumentType: entry.ptwDocumentType?.trim() || undefined,
      ptwDocumentDataUrl: entry.ptwDocumentDataUrl || undefined,
      hirarcDocumentName: entry.hirarcDocumentName?.trim() || undefined,
      workersOnSite: cleanedWorkers.length > 0 ? cleanedWorkers : undefined
    };

    const updated = projects.map((p) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        checkInOutLogs: [newLog, ...(p.checkInOutLogs || [])],
        lastSyncAt: new Date().toISOString()
      };
    });

    setProjects(updated);
    saveProjects(updated);

    const refreshed = updated.find((p) => p.id === projectId) || null;
    if (refreshed) {
      if (detailModalProject && detailModalProject.id === projectId) {
        setDetailModalProject(refreshed);
      }
      if (selectedProject && selectedProject.id === projectId) {
        setSelectedProject(refreshed);
      }
      const detailParts: string[] = [];
      if (entry.remarks.trim()) detailParts.push(entry.remarks.trim());
      if (newLog.ptwDocumentName) detailParts.push(`PTW: ${newLog.ptwDocumentName}`);
      if (newLog.hirarcDocumentName) detailParts.push(`HIRARC: ${newLog.hirarcDocumentName}`);
      if (cleanedWorkers.length > 0) {
        detailParts.push(
          `Workers on site (${cleanedWorkers.length}): ${cleanedWorkers
            .map((w) => w.name || w.cidb || 'Worker')
            .join(', ')}`
        );
      }
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(
          user,
          refreshed,
          actorDisplayName,
          dashboardRole,
          verifiedAccess?.role === 'contractor'
        );
        await logHistoryToCloud(user, {
          actionType: 'CHECK_IN_OUT_LOGGED',
          projectId: refreshed.id,
          projectCode: refreshed.code,
          projectName: refreshed.name,
          contractor: refreshed.contractor,
          summary: `${entry.action === 'check_in' ? 'Checked In' : 'Checked Out'} at ${refreshed.code} (${entry.weatherCondition}) — ${newLog.technician}.`,
          details: detailParts.length > 0 ? detailParts.join(' | ') : undefined
        });
      });
    }

    showToast(
      `${entry.action === 'check_in' ? 'Checked In' : 'Checked Out'} logged for ${target.code} (${entry.weatherCondition}${cleanedWorkers.length > 0 ? `, ${cleanedWorkers.length} worker${cleanedWorkers.length === 1 ? '' : 's'}` : ''}${newLog.ptwDocumentName ? ', Active PTW' : ''}).`,
      'success'
    );
  };

  // One-Time Project PTW & HIRARC Document Upload / Renewal (re-upload only when expired)
  const handleUpdateSiteSafetyDocs = (
    projectId: string,
    updates: { ptw?: SiteSafetyDocument; hirarc?: SiteSafetyDocument }
  ) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    if (activeContractorOrg && !isSameContractor(target.contractor, activeContractorOrg)) return;

    const normalizedHirarc = updates.hirarc
      ? { ...updates.hirarc, expiryDate: undefined }
      : undefined;

    const nextSafetyDocs = {
      ...(target.safetyDocuments || {}),
      ...(updates.ptw ? { ptw: updates.ptw } : {}),
      ...(normalizedHirarc ? { hirarc: normalizedHirarc } : {})
    };

    const updated = projects.map((p) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        safetyDocuments: nextSafetyDocs,
        lastSyncAt: new Date().toISOString()
      };
    });

    setProjects(updated);
    saveProjects(updated);

    const refreshed = updated.find((p) => p.id === projectId) || null;
    const uploadedLabels: string[] = [];
    if (updates.ptw) {
      uploadedLabels.push(
        `PTW (${updates.ptw.fileName}${updates.ptw.expiryDate ? `, valid until ${updates.ptw.expiryDate}` : ''})`
      );
    }
    if (normalizedHirarc) {
      uploadedLabels.push(`HIRARC (${normalizedHirarc.fileName}, no expiry)`);
    }

    if (refreshed) {
      if (detailModalProject && detailModalProject.id === projectId) {
        setDetailModalProject(refreshed);
      }
      if (selectedProject && selectedProject.id === projectId) {
        setSelectedProject(refreshed);
      }
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(
          user,
          refreshed,
          actorDisplayName,
          dashboardRole,
          verifiedAccess?.role === 'contractor'
        );
        await logHistoryToCloud(user, {
          actionType: 'CHECK_IN_OUT_LOGGED',
          projectId: refreshed.id,
          projectCode: refreshed.code,
          projectName: refreshed.name,
          contractor: refreshed.contractor,
          summary: `Uploaded site safety document for ${refreshed.code}: ${uploadedLabels.join(' & ')}.`
        });
      });
    }

    showToast(
      `Saved ${uploadedLabels.join(' & ')} for ${target.code}.`,
      'success'
    );
  };

  // Actual Completion Date Adjustment (allowed for both Contractor Admin & CTS Admin)
  const handleUpdateActualCompletionDate = (projectId: string, newActualCompletionDate: string) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    if (activeContractorOrg && !isSameContractor(target.contractor, activeContractorOrg)) return;

    const normalizedDate = newActualCompletionDate.trim() || '-';
    const updated = projects.map((p) => {
      if (p.id !== projectId) return p;
      const updatedProj: TelecomProject = {
        ...p,
        actualCompletionDate: normalizedDate,
        targetEndDate: normalizedDate,
        lastSyncAt: new Date().toISOString()
      };
      return recalculateProjectMetrics(updatedProj);
    });

    setProjects(updated);
    saveProjects(updated);

    const refreshed = updated.find((p) => p.id === projectId) || null;
    if (refreshed) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, refreshed, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        await logHistoryToCloud(user, {
          actionType: 'COMPLETION_DATE_UPDATED',
          projectId: refreshed.id,
          projectCode: refreshed.code,
          projectName: refreshed.name,
          contractor: refreshed.contractor,
          summary:
            normalizedDate === '-'
              ? `Cleared Actual Completion Date for ${refreshed.code}.`
              : `Updated Actual Completion Date to ${normalizedDate}.`
        });
      });
    }
    if (detailModalProject && detailModalProject.id === projectId) {
      setDetailModalProject(refreshed);
    }
    if (selectedProject && selectedProject.id === projectId) {
      setSelectedProject(refreshed);
    }

    showToast(
      normalizedDate === '-'
        ? 'Actual Completion Date cleared ("-" Not Complete).'
        : `Updated Actual Completion Date to ${normalizedDate}.`,
      'success'
    );
  };

  // Clear All Projects / Reset Workspace
  const handleResetData = () => {
    setIsResetConfirmOpen(true);
  };

  const handleConfirmResetData = () => {
    const fresh = resetDataToDefaults();
    saveCustomContractors([]);
    saveCustomProjectTypes([]);
    setCatalogVersion((v) => v + 1);
    setProjects(fresh);
    setFinancePos([]);
    setEditingProject(null);
    setSelectedProject(null);
    setDetailModalProject(null);
    setDailyUpdateModalProject(null);
    setOfflineQueue([]);
    setIsSimulatingOfflineState(false);
    setSimulateOffline(false);
    setIsOnline(navigator.onLine);
    setIsResetConfirmOpen(false);
    showToast('All projects and Finance POs cleared from CTS Project Live Dashboard.', 'info');

    void runFirebaseTask(async (user) => {
      const { deletedProjects, deletedPos } = await clearAllCloudProjectsAndPos();
      await saveCatalogToFirebase(user, [], []);
      await logHistoryToCloud(user, {
        actionType: 'WORKSPACE_RESET',
        summary: `Cleared ${deletedProjects} project(s) and ${deletedPos} Finance PO(s) from workspace.`
      });
    });
  };

  // Handle successful server-verified Username & Password login + automatic Firebase Cloud sync
  const handlePortalLoginSuccess = useCallback(
    (
      session: AuthSession,
      firebaseBridge?: { email: string; password: string },
      keepSignedIn = true
    ) => {
      setLoginAuthError(null);
      setFirebaseConnectError(null);
      setFirebaseUnauthorizedHost(null);
      setAuthSession(session);
      setDashboardRole(session.role);
      setCurrentView('dashboard');
      try {
        localStorage.setItem(ROLE_STORAGE_KEY, session.role);
      } catch {
        // ignore storage errors
      }

      if (firebaseBridge?.email && firebaseBridge?.password) {
        pendingConnectToastRef.current = true;
        void signInPortalWithFirebaseBridge(
          firebaseBridge.email,
          firebaseBridge.password,
          keepSignedIn
        ).catch((err: unknown) => {
          pendingConnectToastRef.current = false;
          const code =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code?: string }).code)
              : '';
          if (
            code === 'auth/operation-not-allowed' ||
            code === 'auth/user-not-found' ||
            code === 'auth/invalid-credential'
          ) {
            setFirebaseConnectError(
              `Username & password Firebase Cloud Sync is not activated yet. Master Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) needs to enable Email/Password in Firebase Console and click "Activate All 34 Portal Accounts" once.`
            );
          } else if (code === 'auth/network-request-failed') {
            setFirebaseConnectError(
              'Network error while connecting to Firebase Cloud. Working locally until connection resumes.'
            );
          }
        });
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  // Verified Master Admin: One-click activation of all 34 username & password portal accounts in Firebase
  const handleActivatePortalAccounts = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.emailVerified || verifiedAccess?.role !== 'master_admin') {
      setPortalActivationError(
        `Please sign in with your verified Master Admin Google account (${BOOTSTRAPPED_ADMIN_EMAIL}) first.`
      );
      return;
    }

    setIsActivatingPortals(true);
    setPortalActivationError(null);
    setPortalActivationProgress('Loading 34 portal accounts...');
    try {
      const result = await activateAllPortalAccountsInFirebase(
        firebaseUser,
        (done, total, username) => {
          setPortalActivationProgress(`Activating ${done}/${total} (${username})...`);
        }
      );
      showToast(
        `Activated all ${result.activated}/${result.total} username & password accounts in Firebase Cloud!`,
        'success'
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not activate portal accounts in Firebase Cloud.';
      setPortalActivationError(message);
      showToast(message, 'alert');
    } finally {
      setIsActivatingPortals(false);
      setPortalActivationProgress(null);
    }
  }, [firebaseUser, verifiedAccess, showToast]);

  // Sign out from Portal Session and Firebase Auth, then return to Login Page
  const handleLogout = () => {
    clearAuthSession();
    void logoutPortalUserViaServer();
    setAuthSession(null);
    setVerifiedAccess(null);
    setAccessListEntries([]);
    setPortalUsersEntries([]);
    setHistoryLogs([]);
    setLoginAuthError(null);
    setFirebaseConnectError(null);
    setFirebaseUnauthorizedHost(null);
    setEditingProject(null);
    setSelectedProject(null);
    setDetailModalProject(null);
    setDailyUpdateModalProject(null);
    setIsDailyUpdateModalOpen(false);
    setIsAddProjectModalOpen(false);
    setIsAlertsDrawerOpen(false);
    setIsOfflineDrawerOpen(false);
    setIsFirebaseHistoryOpen(false);
    setIsSlidePresentationOpen(false);
    setCurrentView('dashboard');
    try {
      localStorage.removeItem(ROLE_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    void signOutGoogleFirebase().catch((err) => {
      console.error('Firebase sign-out error:', err);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Switch between CTS Admin, CTS Project (Rollout), Per-Contractor Portals, Wayleave, Finance & Management (Master Admin only)
  const handleChangeDashboardRole = (role: DashboardRole) => {
    if (!authSession || authSession.role !== 'cts-admin' || !authSession.canSwitchDashboards) {
      return;
    }
    setDashboardRole(role);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // ignore storage errors
    }
    setEditingProject(null);
    setSelectedProject(null);
    setDetailModalProject(null);
    setDailyUpdateModalProject(null);
    setIsDailyUpdateModalOpen(false);
    setIsAlertsDrawerOpen(false);
    setIsOfflineDrawerOpen(false);
    setCurrentView('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Open Log Daily Update with specific project (and optional stage) pre-selected
  const handleOpenDailyUpdate = (project?: TelecomProject, stage?: MilestoneStage) => {
    if (
      !isMasterAdmin &&
      (dashboardRole === 'wayleave-admin' ||
        dashboardRole === 'finance-admin' ||
        dashboardRole === 'management-admin')
    ) {
      return;
    }
    const allowedList = isContractorScope
      ? contractorScopedProjects
      : isCtsOperationsDashboard
      ? activeCtsProjects
      : projects;
    const validTarget =
      project && allowedList.some((p) => p.id === project.id)
        ? project
        : allowedList[0] || null;
    setDailyUpdateModalProject(validTarget);
    setDailyUpdateModalDefaultStage(stage || null);
    setIsDailyUpdateModalOpen(true);
  };

  // Open Add New Project Page
  const handleOpenAddProject = () => {
    if (!isMasterAdmin && !isCtsOperationsDashboard) return;
    setEditingProject(null);
    setCurrentView('add-project');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Open Edit Existing Project Page
  const handleOpenEditProject = (project: TelecomProject) => {
    if (!isMasterAdmin && !isCtsOperationsDashboard) return;
    setDetailModalProject(null);
    setSelectedProject(project);
    setEditingProject(project);
    setCurrentView('add-project');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Add New Project (Online or Offline)
  const handleAddNewProject = (newProject: TelecomProject, openDetailImmediately: boolean = true) => {
    const matchedFinancePo = newProject.linkedFinancePoId
      ? financePos.find((fp) => fp.id === newProject.linkedFinancePoId)
      : undefined;
    const resolvedDivision =
      newProject.dashboardDivision || (isCtsNetworkDashboard ? 'cts-network' : 'cts-project');
    const enrichedNewProject: TelecomProject = matchedFinancePo?.poDocumentDataUrl
      ? {
          ...newProject,
          dashboardDivision: resolvedDivision,
          poDocumentName: matchedFinancePo.poDocumentName,
          poDocumentSizeBytes: matchedFinancePo.poDocumentSizeBytes,
          poDocumentDataUrl: matchedFinancePo.poDocumentDataUrl
        }
      : {
          ...newProject,
          dashboardDivision: resolvedDivision
        };
    const recalculated = recalculateProjectMetrics(enrichedNewProject);

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'CREATE_PROJECT',
        projectId: newProject.id,
        timestamp: new Date().toISOString(),
        payload: recalculated,
        retryCount: 0
      };

      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());

      const updated = [recalculated, ...projects];
      setProjects(updated);
      saveProjects(updated);

      showToast(`Site project "${newProject.code}" saved locally! Queued for auto-sync.`, 'info');
    } else {
      const updated = [recalculated, ...projects];
      setProjects(updated);
      saveProjects(updated);

      showToast(`Project "${newProject.code} - ${newProject.name}" successfully registered!`, 'success');
    }

    // Reset search filters so user immediately sees their newly added site
    setFilters(prev => ({
      ...prev,
      search: '',
      region: '',
      technician: '',
      projectType: '',
      projectStatus: '',
      status: '',
      hasAlertsOnly: false
    }));

    setSelectedProject(recalculated);

    // If CTS selected a Finance Uploaded PO while registering this project, mark it as linked
    let linkedPoToSync: FinanceUploadedPo | undefined;
    if (recalculated.linkedFinancePoId) {
      const nowIso = new Date().toISOString();
      const nextFinancePos = financePos.map((fp) => {
        if (fp.id === recalculated.linkedFinancePoId) {
          const updatedFp: FinanceUploadedPo = {
            ...fp,
            linkedProjectId: recalculated.id,
            linkedProjectCode: recalculated.code,
            linkedProjectName: recalculated.name,
            linkedAt: fp.linkedAt || nowIso
          };
          linkedPoToSync = updatedFp;
          return updatedFp;
        }
        return fp;
      });
      setFinancePos(nextFinancePos);
      saveFinancePos(nextFinancePos);
    }

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        if (linkedPoToSync) {
          await saveFinancePoToFirebase(user, linkedPoToSync);
        }
        await logHistoryToCloud(user, {
          actionType: 'PROJECT_CREATED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `Registered new project "${recalculated.code} - ${recalculated.name}" (${recalculated.region} · ${recalculated.contractor}).`,
          snapshot: {
            projectType: recalculated.projectType || '',
            ctsRfsDate: recalculated.ctsRfsDate || '',
            poNumber: recalculated.poNumber || ''
          }
        });
      });
    }

    if (openDetailImmediately) {
      setCurrentView('dashboard');
      setDetailModalProject(recalculated);
    }
  };

  // Update Existing Project (Online or Offline)
  const handleUpdateProject = (updatedProject: TelecomProject, openDetailImmediately: boolean = true) => {
    const matchedFinancePo = updatedProject.linkedFinancePoId
      ? financePos.find((fp) => fp.id === updatedProject.linkedFinancePoId)
      : undefined;
    const enrichedUpdatedProject: TelecomProject = matchedFinancePo?.poDocumentDataUrl
      ? {
          ...updatedProject,
          poDocumentName: matchedFinancePo.poDocumentName,
          poDocumentSizeBytes: matchedFinancePo.poDocumentSizeBytes,
          poDocumentDataUrl: matchedFinancePo.poDocumentDataUrl
        }
      : updatedProject;
    const recalculated = recalculateProjectMetrics(enrichedUpdatedProject);

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: updatedProject.id,
        timestamp: new Date().toISOString(),
        payload: recalculated,
        retryCount: 0
      };

      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());

      const updatedList = projects.map(p => (p.id === updatedProject.id ? recalculated : p));
      setProjects(updatedList);
      saveProjects(updatedList);

      showToast(`Changes to "${recalculated.code}" saved offline! Queued for auto-sync.`, 'info');
    } else {
      const updatedList = projects.map(p => (p.id === updatedProject.id ? recalculated : p));
      setProjects(updatedList);
      saveProjects(updatedList);

      showToast(`Project "${recalculated.code} - ${recalculated.name}" updated successfully!`, 'success');
    }

    // Keep Finance PO link registry synced if linked PO changed during Edit Project
    const nowIso = new Date().toISOString();
    const changedPosToSync: FinanceUploadedPo[] = [];
    const nextFinancePos = financePos.map((fp) => {
      if (recalculated.linkedFinancePoId && fp.id === recalculated.linkedFinancePoId) {
        const updatedFp: FinanceUploadedPo = {
          ...fp,
          linkedProjectId: recalculated.id,
          linkedProjectCode: recalculated.code,
          linkedProjectName: recalculated.name,
          linkedAt: fp.linkedAt || nowIso
        };
        changedPosToSync.push(updatedFp);
        return updatedFp;
      }
      if (fp.linkedProjectId === recalculated.id && fp.id !== recalculated.linkedFinancePoId) {
        const unlinkedFp: FinanceUploadedPo = {
          ...fp,
          linkedProjectId: undefined,
          linkedProjectCode: undefined,
          linkedProjectName: undefined,
          linkedAt: undefined
        };
        changedPosToSync.push(unlinkedFp);
        return unlinkedFp;
      }
      return fp;
    });
    setFinancePos(nextFinancePos);
    saveFinancePos(nextFinancePos);

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        for (const fp of changedPosToSync) {
          await saveFinancePoToFirebase(user, fp);
        }
        await logHistoryToCloud(user, {
          actionType: 'PROJECT_UPDATED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `Updated site details for "${recalculated.code} - ${recalculated.name}" (${recalculated.overallProgress}% · ${recalculated.projectStatus || recalculated.status}).`
        });
      });
    }

    setEditingProject(null);
    setSelectedProject(recalculated);
    setCurrentView('dashboard');

    if (openDetailImmediately) {
      setDetailModalProject(recalculated);
    }
  };

  // Finance Dept: Upload New PO Issuance (Card 1)
  const handleUploadFinancePo = (poInput: Omit<FinanceUploadedPo, 'id' | 'uploadedAt'>) => {
    if (dashboardRole !== 'finance-admin' && !isMasterAdmin) return;
    const newItem: FinanceUploadedPo = {
      ...poInput,
      id: `fin-po-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uploadedAt: new Date().toISOString(),
      uploadedBy: authSession?.displayName || 'Finance Department'
    };
    const nextList = [newItem, ...financePos];
    setFinancePos(nextList);
    const saved = saveFinancePos(nextList);

    void runFirebaseTask(async (user) => {
      await saveFinancePoToFirebase(user, newItem);
      await logHistoryToCloud(user, {
        actionType: 'FINANCE_PO_UPLOADED',
        contractor: newItem.vendor,
        summary: `Uploaded Finance PO ${newItem.poNumber} (${newItem.poTotalValue} · ${newItem.vendor}, RFS ${newItem.rfsDate}).`,
        details: newItem.remarks || undefined
      });
    });

    if (!saved) {
      showToast(
        `PO ${newItem.poNumber} added in session, but browser storage is full for large PDFs. Clear older uploads or use a smaller PDF.`,
        'alert'
      );
      return;
    }
    showToast(
      `New PO ${newItem.poNumber} (${newItem.poTotalValue} · ${newItem.vendor})${
        newItem.poDocumentName ? ` with PDF "${newItem.poDocumentName}"` : ''
      } registered — available in CTS PO Number dropdown.`,
      'success'
    );
  };

  const handleAttachFinancePoPdf = (
    poId: string,
    doc: { poDocumentName: string; poDocumentSizeBytes: number; poDocumentDataUrl: string }
  ) => {
    if (dashboardRole !== 'finance-admin' && !isMasterAdmin) return;
    const target = financePos.find((fp) => fp.id === poId);
    if (!target) return;
    const updatedPoItem: FinanceUploadedPo = {
      ...target,
      poDocumentName: doc.poDocumentName,
      poDocumentSizeBytes: doc.poDocumentSizeBytes,
      poDocumentDataUrl: doc.poDocumentDataUrl
    };
    const nextList = financePos.map((fp) => (fp.id === poId ? updatedPoItem : fp));
    setFinancePos(nextList);
    const saved = saveFinancePos(nextList);

    let linkedProjectUpdated: TelecomProject | undefined;
    if (target.linkedProjectId) {
      const updatedProjects = projects.map((p) => {
        if (p.id === target.linkedProjectId) {
          linkedProjectUpdated = {
            ...p,
            poDocumentName: doc.poDocumentName,
            poDocumentSizeBytes: doc.poDocumentSizeBytes,
            poDocumentDataUrl: doc.poDocumentDataUrl,
            lastSyncAt: new Date().toISOString()
          };
          return linkedProjectUpdated;
        }
        return p;
      });
      setProjects(updatedProjects);
      saveProjects(updatedProjects);
      if (selectedProject?.id === target.linkedProjectId) {
        setSelectedProject(updatedProjects.find((p) => p.id === selectedProject.id) || null);
      }
      if (detailModalProject?.id === target.linkedProjectId) {
        setDetailModalProject(updatedProjects.find((p) => p.id === detailModalProject.id) || null);
      }
    }

    void runFirebaseTask(async (user) => {
      await saveFinancePoToFirebase(user, updatedPoItem);
      if (linkedProjectUpdated) {
        await saveProjectToFirebase(user, linkedProjectUpdated, actorDisplayName, dashboardRole);
      }
      await logHistoryToCloud(user, {
        actionType: 'FINANCE_PO_UPDATED',
        projectId: linkedProjectUpdated?.id,
        projectCode: linkedProjectUpdated?.code,
        projectName: linkedProjectUpdated?.name,
        contractor: updatedPoItem.vendor,
        summary: `Attached PDF "${doc.poDocumentName}" to PO ${target.poNumber}.`
      });
    });

    showToast(
      saved
        ? `Attached PDF "${doc.poDocumentName}" to PO ${target.poNumber}.`
        : `Attached PDF "${doc.poDocumentName}" to PO ${target.poNumber}, but browser storage quota is full.`,
      saved ? 'success' : 'alert'
    );
  };

  const handleUploadFinancePosBatch = (items: Array<Omit<FinanceUploadedPo, 'id' | 'uploadedAt'>>) => {
    if ((dashboardRole !== 'finance-admin' && !isMasterAdmin) || items.length === 0) return;
    const nowIso = new Date().toISOString();
    const created: FinanceUploadedPo[] = items.map((item, idx) => ({
      ...item,
      id: `fin-po-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      uploadedAt: nowIso,
      uploadedBy: authSession?.displayName || 'Finance Department'
    }));
    const nextList = [...created, ...financePos];
    setFinancePos(nextList);
    saveFinancePos(nextList);

    void runFirebaseTask(async (user) => {
      for (const po of created) {
        await saveFinancePoToFirebase(user, po);
      }
      await logHistoryToCloud(user, {
        actionType: 'FINANCE_PO_UPLOADED',
        summary: `Batch uploaded ${created.length} Finance PO(s) (${created.slice(0, 3).map((p) => p.poNumber).join(', ')}${created.length > 3 ? '...' : ''}).`
      });
    });

    showToast(
      `Uploaded ${created.length} New PO${created.length !== 1 ? 's' : ''} — available in CTS PO Number dropdown.`,
      'success'
    );
  };

  const handleDeleteUnlinkedFinancePo = (poId: string) => {
    if (dashboardRole !== 'finance-admin' && !isMasterAdmin) return;
    const target = financePos.find((fp) => fp.id === poId);
    if (!target || target.linkedProjectId) return;
    const nextList = financePos.filter((fp) => fp.id !== poId);
    setFinancePos(nextList);
    saveFinancePos(nextList);

    void runFirebaseTask(async (user) => {
      await deleteFinancePoFromFirebase(poId);
      await logHistoryToCloud(user, {
        actionType: 'FINANCE_PO_DELETED',
        contractor: target.vendor,
        summary: `Removed unlinked Finance PO ${target.poNumber} (${target.poTotalValue}).`
      });
    });

    showToast(`Removed unlinked PO ${target.poNumber}.`, 'info');
  };

  const handleClearFinancePos = () => {
    if (dashboardRole !== 'finance-admin' && !isMasterAdmin) return;
    const previousPos = [...financePos];
    clearFinancePos();
    setFinancePos([]);

    const hasLinkedRefs = projects.some((p) => Boolean(p.linkedFinancePoId));
    let cleanedProjects: TelecomProject[] = [];
    if (hasLinkedRefs) {
      cleanedProjects = projects.map((p) => {
        if (!p.linkedFinancePoId) return p;
        const { linkedFinancePoId: _removed, ...rest } = p;
        return { ...rest, lastSyncAt: new Date().toISOString() };
      });
      setProjects(cleanedProjects);
      saveProjects(cleanedProjects);
      if (selectedProject?.linkedFinancePoId) {
        const refreshed = cleanedProjects.find((p) => p.id === selectedProject.id) || null;
        setSelectedProject(refreshed);
      }
      if (detailModalProject?.linkedFinancePoId) {
        const refreshed = cleanedProjects.find((p) => p.id === detailModalProject.id) || null;
        setDetailModalProject(refreshed);
      }
    }

    void runFirebaseTask(async (user) => {
      for (const po of previousPos) {
        await deleteFinancePoFromFirebase(po.id);
      }
      for (const proj of cleanedProjects) {
        await saveProjectToFirebase(user, proj, actorDisplayName, dashboardRole);
      }
      await logHistoryToCloud(user, {
        actionType: 'FINANCE_PO_DELETED',
        summary: `Cleared all ${previousPos.length} Finance uploaded PO(s).`
      });
    });

    showToast('Cleared all Finance uploaded POs.', 'info');
  };

  // CTS Project / CTS Network Dashboard: Choose uploaded Finance PO from PO Number dropdown -> auto-fills PO Date, PO Value, RFS Date
  const handleLinkFinancePoToProject = (projectId: string, financePoId: string) => {
    if (!isMasterAdmin && !isCtsOperationsDashboard) return;
    const targetProj = projects.find((p) => p.id === projectId);
    const chosenPo = financePos.find((fp) => fp.id === financePoId);
    if (!targetProj || !chosenPo) return;

    const poSummary = computeProjectPoSummary({
      poValue: chosenPo.poTotalValue,
      budget: chosenPo.poTotalValue,
      voPos: targetProj.voPos,
      poStatus: targetProj.poStatus || 'Open PO',
      overallProgress: targetProj.overallProgress,
      projectStatus: targetProj.projectStatus
    });

    const updatedProj: TelecomProject = {
      ...targetProj,
      poNumber: chosenPo.poNumber,
      poDate: chosenPo.poDate,
      poValue: chosenPo.poTotalValue,
      poVendor: chosenPo.vendor,
      poRemarks: chosenPo.remarks?.trim() || targetProj.poRemarks,
      linkedFinancePoId: chosenPo.id,
      poDocumentName: chosenPo.poDocumentName,
      poDocumentSizeBytes: chosenPo.poDocumentSizeBytes,
      poDocumentDataUrl: chosenPo.poDocumentDataUrl,
      poStatus: targetProj.poStatus || 'Open PO',
      totalPoValue: poSummary.formattedTotal,
      budget: poSummary.formattedTotal,
      lastSyncAt: new Date().toISOString()
    };

    const recalculated = recalculateProjectMetrics(updatedProj);

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: recalculated.id,
        timestamp: new Date().toISOString(),
        payload: recalculated,
        retryCount: 0
      };
      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());
    }

    const updatedProjects = projects.map((p) => (p.id === recalculated.id ? recalculated : p));
    setProjects(updatedProjects);
    saveProjects(updatedProjects);

    if (selectedProject && selectedProject.id === recalculated.id) {
      setSelectedProject(recalculated);
    }
    if (detailModalProject && detailModalProject.id === recalculated.id) {
      setDetailModalProject(recalculated);
    }

    const nowIso = new Date().toISOString();
    const changedPosToSync: FinanceUploadedPo[] = [];
    const nextFinancePos = financePos.map((fp) => {
      if (fp.id === chosenPo.id) {
        const linkedFp: FinanceUploadedPo = {
          ...fp,
          linkedProjectId: recalculated.id,
          linkedProjectCode: recalculated.code,
          linkedProjectName: recalculated.name,
          linkedAt: nowIso
        };
        changedPosToSync.push(linkedFp);
        return linkedFp;
      }
      if (fp.linkedProjectId === recalculated.id) {
        const unlinkedFp: FinanceUploadedPo = {
          ...fp,
          linkedProjectId: undefined,
          linkedProjectCode: undefined,
          linkedProjectName: undefined,
          linkedAt: undefined
        };
        changedPosToSync.push(unlinkedFp);
        return unlinkedFp;
      }
      return fp;
    });
    setFinancePos(nextFinancePos);
    saveFinancePos(nextFinancePos);

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        for (const fp of changedPosToSync) {
          await saveFinancePoToFirebase(user, fp);
        }
        await logHistoryToCloud(user, {
          actionType: 'FINANCE_PO_LINKED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `Linked Finance PO ${chosenPo.poNumber} (${chosenPo.poTotalValue}) to ${recalculated.code}.`
        });
      });
    }

    showToast(
      `Linked PO ${chosenPo.poNumber} to ${recalculated.code} — auto-filled Date PO (${chosenPo.poDate}), PO Value (${chosenPo.poTotalValue})${chosenPo.remarks?.trim() ? ', and PO notes' : ''}.`,
      'success'
    );
  };

  // Finance / CTS Admin PO & VO update — syncs live across all dashboards
  const handleUpdateFinancePo = (updatedProject: TelecomProject) => {
    if (dashboardRole !== 'finance-admin' && !isMasterAdmin && !isCtsOperationsDashboard) return;
    const existing = projects.find((p) => p.id === updatedProject.id);
    const poScopedProject: TelecomProject = existing
      ? {
          ...existing,
          poNumber: updatedProject.poNumber,
          poValue: updatedProject.poValue,
          poDate: updatedProject.poDate,
          sofDate: updatedProject.sofDate,
          poStatus: updatedProject.poStatus,
          poProgress: updatedProject.poProgress,
          voPos: updatedProject.voPos,
          totalPoValue: updatedProject.totalPoValue,
          budget: updatedProject.budget,
          lastSyncAt: updatedProject.lastSyncAt || new Date().toISOString()
        }
      : updatedProject;
    const recalculated = recalculateProjectMetrics(poScopedProject);

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: recalculated.id,
        timestamp: new Date().toISOString(),
        payload: recalculated,
        retryCount: 0
      };
      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());
    }

    const updatedList = projects.map((p) => (p.id === recalculated.id ? recalculated : p));
    setProjects(updatedList);
    saveProjects(updatedList);

    let syncedLinkedPo: FinanceUploadedPo | undefined;
    if (recalculated.linkedFinancePoId) {
      const nextFinancePos = financePos.map((fp) => {
        if (fp.id === recalculated.linkedFinancePoId) {
          syncedLinkedPo = {
            ...fp,
            poNumber: recalculated.poNumber || fp.poNumber,
            poDate: recalculated.poDate || fp.poDate,
            poTotalValue: recalculated.poValue || fp.poTotalValue
          };
          return syncedLinkedPo;
        }
        return fp;
      });
      setFinancePos(nextFinancePos);
      saveFinancePos(nextFinancePos);
    }

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        if (syncedLinkedPo) {
          await saveFinancePoToFirebase(user, syncedLinkedPo);
        }
        await logHistoryToCloud(user, {
          actionType: 'FINANCE_PO_UPDATED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `Updated PO/VO details for ${recalculated.code} (${recalculated.poStatus || 'Open PO'} · ${recalculated.totalPoValue || recalculated.poValue || 'RM 0'}).`
        });
      });
    }

    if (selectedProject && selectedProject.id === recalculated.id) {
      setSelectedProject(recalculated);
    }
    if (detailModalProject && detailModalProject.id === recalculated.id) {
      setDetailModalProject(recalculated);
    }

    showToast(
      `${
        dashboardRole === 'cts-admin'
          ? 'CTS Project Admin'
          : dashboardRole === 'cts-network-admin'
          ? 'CTS Project Admin (Rollout)'
          : 'Finance'
      } updated PO & VO progress for ${recalculated.code} (${recalculated.poStatus || 'Open PO'} • ${recalculated.totalPoValue || recalculated.poValue || 'RM 0'}) — synced to all dashboards.`,
      'success'
    );
  };

  // Contractor Admin Handover Documents / Completion Report update — syncs live across all dashboards
  const handleUpdateContractorHandoverDocs = (updatedProject: TelecomProject, toastText?: string) => {
    if (activeContractorOrg && !isSameContractor(updatedProject.contractor, activeContractorOrg)) return;
    const recalculated = recalculateProjectMetrics(updatedProject);

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: recalculated.id,
        timestamp: new Date().toISOString(),
        payload: recalculated,
        retryCount: 0
      };
      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());
    }

    const updatedList = projects.map((p) => (p.id === recalculated.id ? recalculated : p));
    setProjects(updatedList);
    saveProjects(updatedList);

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        await logHistoryToCloud(user, {
          actionType: 'HANDOVER_UPDATED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: toastText || `Updated handover documents for ${recalculated.code}.`
        });
      });
    }

    if (selectedProject && selectedProject.id === recalculated.id) {
      setSelectedProject(recalculated);
    }
    if (detailModalProject && detailModalProject.id === recalculated.id) {
      setDetailModalProject(recalculated);
    }

    showToast(
      toastText || `Updated handover documents for ${recalculated.code} — synced across dashboards.`,
      'success'
    );
  };

  // Wayleave Progress Monitoring update (Wayleave Admin or Master Admin)
  const handleUpdateWayleave = (payload: WayleaveSavePayload) => {
    if (dashboardRole !== 'wayleave-admin' && !isMasterAdmin) return;
    const { project, updatedWayleave } = payload;

    const updatedProj: TelecomProject = {
      ...project,
      wayleave: updatedWayleave,
      lastSyncAt: new Date().toISOString()
    };

    const recalculated = recalculateProjectMetrics(updatedProj);

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: recalculated.id,
        timestamp: new Date().toISOString(),
        payload: recalculated,
        retryCount: 0
      };
      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());
    }

    const updatedList = projects.map((p) => (p.id === recalculated.id ? recalculated : p));
    setProjects(updatedList);
    saveProjects(updatedList);

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        await logHistoryToCloud(user, {
          actionType: 'WAYLEAVE_UPDATED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `Wayleave updated to "${updatedWayleave.wayleaveStatus}" (${updatedWayleave.progressPercentage}%) — Authority: ${updatedWayleave.authority}.`,
          details: updatedWayleave.remarks || undefined
        });
      });
    }

    if (selectedProject && selectedProject.id === recalculated.id) {
      setSelectedProject(recalculated);
    }
    if (detailModalProject && detailModalProject.id === recalculated.id) {
      setDetailModalProject(recalculated);
    }

    showToast(
      `Wayleave updated for ${recalculated.code} (${updatedWayleave.wayleaveStatus} • ${updatedWayleave.progressPercentage}%) — synced to all dashboards.`,
      'success'
    );
  };

  // Contractor EOT (Extension of Time) Submission — sent to CTS Project Dashboard for approval
  const handleSubmitEot = (projectId: string, payload: EotSubmitPayload) => {
    if (!isContractorScope) return;
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    if (activeContractorOrg && !isSameContractor(target.contractor, activeContractorOrg)) return;

    const todayIso = new Date().toISOString().split('T')[0];
    const currentRfsDate =
      target.ctsRfsDate && target.ctsRfsDate !== '-'
        ? target.ctsRfsDate
        : target.targetEndDate && target.targetEndDate !== '-'
        ? target.targetEndDate
        : '';

    const newEot: EotApplication = {
      id: `eot-${Date.now()}`,
      eotRefNo: generateNextEotRefNo(target),
      projectId: target.id,
      contractor: target.contractor,
      submittedBy: payload.submittedBy.trim() || authSession?.displayName || `${target.contractor} Officer`,
      submittedAt: new Date().toISOString(),
      submittedDate: todayIso,
      currentRfsDate,
      requestedNewRfsDate: payload.requestedNewRfsDate,
      extensionDays: computeEotExtensionDays(currentRfsDate, payload.requestedNewRfsDate),
      justificationCategory: payload.justificationCategory,
      detailedJustification: payload.detailedJustification.trim(),
      mitigationPlan: payload.mitigationPlan?.trim() || undefined,
      status: 'Pending CTS Approval'
    };

    const recalculated = recalculateProjectMetrics({
      ...target,
      eotApplications: [newEot, ...(target.eotApplications || [])],
      lastSyncAt: new Date().toISOString()
    });

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: recalculated.id,
        timestamp: new Date().toISOString(),
        payload: recalculated,
        retryCount: 0
      };
      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());
    }

    const updatedList = projects.map((p) => (p.id === recalculated.id ? recalculated : p));
    setProjects(updatedList);
    saveProjects(updatedList);

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        await logHistoryToCloud(user, {
          actionType: 'EOT_SUBMITTED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `Submitted EOT ${newEot.eotRefNo} requesting New RFS ${newEot.requestedNewRfsDate} (+${newEot.extensionDays}d) — ${newEot.justificationCategory}.`,
          details: newEot.detailedJustification
        });
      });
    }

    if (selectedProject && selectedProject.id === recalculated.id) {
      setSelectedProject(recalculated);
    }
    if (detailModalProject && detailModalProject.id === recalculated.id) {
      setDetailModalProject(recalculated);
    }

    showToast(
      `EOT ${newEot.eotRefNo} submitted for ${
        target.dashboardDivision === 'cts-network'
          ? 'CTS Project (Rollout) & CTS Project Admin'
          : 'CTS Project Admin'
      } approval (Requested New RFS: ${newEot.requestedNewRfsDate}).`,
      'success'
    );
  };

  // CTS Project Master Admin / CTS Network Admin EOT Review (Approve or Reject EOT) — updates New RFS Date upon approval
  const handleReviewEot = (
    projectId: string,
    eotId: string,
    decision: 'Approved' | 'Rejected',
    approvedNewRfsDate?: string,
    decisionRemarks?: string
  ) => {
    if (!isMasterAdmin && !isCtsOperationsDashboard) return;
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;

    const existingEots = target.eotApplications || [];
    const targetEot = existingEots.find((e) => e.id === eotId);
    if (!targetEot) return;

    const resolvedApprovedDate =
      decision === 'Approved'
        ? approvedNewRfsDate && approvedNewRfsDate !== '-'
          ? approvedNewRfsDate
          : targetEot.requestedNewRfsDate
        : undefined;

    const updatedEots: EotApplication[] = existingEots.map((e) =>
      e.id === eotId
        ? {
            ...e,
            status: decision,
            reviewedBy: authSession?.displayName || 'CTS Admin',
            reviewedAt: new Date().toISOString(),
            decisionRemarks: decisionRemarks?.trim() || undefined,
            approvedNewRfsDate: resolvedApprovedDate
          }
        : e
    );

    const baseUpdatedProj: TelecomProject = {
      ...target,
      eotApplications: updatedEots,
      lastSyncAt: new Date().toISOString()
    };

    if (decision === 'Approved' && resolvedApprovedDate) {
      baseUpdatedProj.originalCtsRfsDate =
        target.originalCtsRfsDate ||
        (target.ctsRfsDate && target.ctsRfsDate !== '-'
          ? target.ctsRfsDate
          : targetEot.currentRfsDate || target.targetEndDate);
      baseUpdatedProj.approvedEotRfsDate = resolvedApprovedDate;
      baseUpdatedProj.ctsRfsDate = resolvedApprovedDate;
    }

    const recalculated = recalculateProjectMetrics(baseUpdatedProj);

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: recalculated.id,
        timestamp: new Date().toISOString(),
        payload: recalculated,
        retryCount: 0
      };
      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());
    }

    const updatedList = projects.map((p) => (p.id === recalculated.id ? recalculated : p));
    setProjects(updatedList);
    saveProjects(updatedList);

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        await logHistoryToCloud(user, {
          actionType: 'EOT_REVIEWED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary:
            decision === 'Approved'
              ? `Approved EOT ${targetEot.eotRefNo} — New RFS Date set to ${resolvedApprovedDate}.`
              : `Rejected EOT ${targetEot.eotRefNo} for ${recalculated.code}.`,
          details: decisionRemarks?.trim() || undefined
        });
      });
    }

    if (selectedProject && selectedProject.id === recalculated.id) {
      setSelectedProject(recalculated);
    }
    if (detailModalProject && detailModalProject.id === recalculated.id) {
      setDetailModalProject(recalculated);
    }

    showToast(
      decision === 'Approved'
        ? `EOT ${targetEot.eotRefNo} Approved for ${recalculated.code} — New RFS Date set to ${resolvedApprovedDate}.`
        : `EOT ${targetEot.eotRefNo} Rejected for ${recalculated.code}.`,
      decision === 'Approved' ? 'success' : 'info'
    );
  };

  // Contractor Greenbook / Final Claim Submission — sent to CTS Project Dashboard (Master & Rollout) & visible in Finance
  const handleSubmitGreenbook = (projectId: string, payload: GreenbookSubmitPayload) => {
    if (!isContractorScope) return;
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    if (activeContractorOrg && !isSameContractor(target.contractor, activeContractorOrg)) return;

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];

    const newSubmission: GreenbookSubmission = {
      id: `gb-${Date.now()}`,
      greenbookRefNo: generateNextGreenbookRefNo(projects),
      projectId: target.id,
      contractor: target.contractor,
      targetType: payload.targetType,
      poNumber: payload.poNumber.trim() || target.poNumber || target.code,
      voId: payload.voId,
      submittedTo: payload.submittedTo.trim() || 'CTS Project',
      submittedDate: payload.submittedDate || todayIso,
      submittedBy: payload.submittedBy.trim() || authSession?.displayName || `${target.contractor} Officer`,
      submittedAt: nowIso,
      remarks: payload.remarks?.trim() || undefined,
      documentName: payload.documentName,
      documentSizeBytes: payload.documentSizeBytes,
      documentType: payload.documentType,
      documentDataUrl: payload.documentDataUrl,
      status: 'Submitted to CTS'
    };

    const recalculated = recalculateProjectMetrics({
      ...target,
      greenbookSubmissions: [newSubmission, ...(target.greenbookSubmissions || [])],
      lastSyncAt: nowIso
    });

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: recalculated.id,
        timestamp: nowIso,
        payload: recalculated,
        retryCount: 0
      };
      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());
    }

    const updatedList = projects.map((p) => (p.id === recalculated.id ? recalculated : p));
    setProjects(updatedList);
    saveProjects(updatedList);

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, verifiedAccess?.role === 'contractor');
        await logHistoryToCloud(user, {
          actionType: 'GREENBOOK_SUBMITTED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `Registered Greenbook / Final Claim ${newSubmission.greenbookRefNo} (To: ${newSubmission.submittedTo}) for ${
            newSubmission.targetType === 'VO_PO' ? 'VO PO' : 'Base PO'
          } ${newSubmission.poNumber}.`,
          details: newSubmission.remarks
        });
      });
    }

    if (selectedProject && selectedProject.id === recalculated.id) {
      setSelectedProject(recalculated);
    }
    if (detailModalProject && detailModalProject.id === recalculated.id) {
      setDetailModalProject(recalculated);
    }

    showToast(
      `Greenbook / Final Claim ${newSubmission.greenbookRefNo} submitted to ${newSubmission.submittedTo} for ${newSubmission.poNumber}.`,
      'success'
    );
  };

  // CTS Project Dashboard (Master / Rollout) & Finance Department Greenbook / Final Claim Review & Flow Update
  const handleReviewGreenbook = (
    projectId: string,
    greenbookId: string,
    newStatus: GreenbookStatus,
    remarks?: string
  ) => {
    const isFinanceReviewer = dashboardRole === 'finance-admin';
    if (!isMasterAdmin && !isCtsOperationsDashboard && !isFinanceReviewer) return;

    const target = projects.find((p) => p.id === projectId);
    if (!target) return;

    const existingList = target.greenbookSubmissions || [];
    const targetSubmission = existingList.find((gb) => gb.id === greenbookId);
    if (!targetSubmission) return;

    const nowIso = new Date().toISOString();
    const reviewerName =
      authSession?.displayName || (isFinanceReviewer ? 'Finance Officer' : 'CTS Admin');
    const trimmedRemarks = remarks?.trim() || undefined;

    const updatedSubmissions: GreenbookSubmission[] = existingList.map((gb) => {
      if (gb.id !== greenbookId) return gb;
      if (newStatus === 'Finance Received / Paid') {
        return {
          ...gb,
          status: newStatus,
          financeReceivedBy: reviewerName,
          financeReceivedAt: nowIso,
          financeRemarks: trimmedRemarks ?? gb.financeRemarks
        };
      }
      return {
        ...gb,
        status: newStatus,
        reviewedBy: reviewerName,
        reviewedAt: nowIso,
        ctsRemarks: trimmedRemarks ?? gb.ctsRemarks,
        forwardedToFinanceAt:
          newStatus === 'Approved & Forwarded to Finance'
            ? nowIso
            : gb.forwardedToFinanceAt
      };
    });

    const recalculated = recalculateProjectMetrics({
      ...target,
      greenbookSubmissions: updatedSubmissions,
      lastSyncAt: nowIso
    });

    if (!isOnline) {
      const offlineAction: QueuedOfflineAction = {
        id: `offline-action-${Date.now()}`,
        type: 'UPDATE_PROJECT',
        projectId: recalculated.id,
        timestamp: nowIso,
        payload: recalculated,
        retryCount: 0
      };
      addToOfflineQueue(offlineAction);
      setOfflineQueue(getOfflineQueue());
    }

    const updatedList = projects.map((p) => (p.id === recalculated.id ? recalculated : p));
    setProjects(updatedList);
    saveProjects(updatedList);

    if (isOnline) {
      void runFirebaseTask(async (user) => {
        await saveProjectToFirebase(user, recalculated, actorDisplayName, dashboardRole, false);
        await logHistoryToCloud(user, {
          actionType: 'GREENBOOK_UPDATED',
          projectId: recalculated.id,
          projectCode: recalculated.code,
          projectName: recalculated.name,
          contractor: recalculated.contractor,
          summary: `${targetSubmission.greenbookRefNo} (${targetSubmission.poNumber}) updated to "${newStatus}" by ${reviewerName}.`,
          details: trimmedRemarks
        });
      });
    }

    if (selectedProject && selectedProject.id === recalculated.id) {
      setSelectedProject(recalculated);
    }
    if (detailModalProject && detailModalProject.id === recalculated.id) {
      setDetailModalProject(recalculated);
    }

    showToast(
      `${targetSubmission.greenbookRefNo} (${recalculated.code}) marked as ${newStatus}.`,
      newStatus === 'Returned to Contractor' ? 'info' : 'success'
    );
  };

  // Filtered Projects List (scoped to active CTS Project or CTS Network dashboard)
  const filteredProjects = useMemo(() => {
    return activeCtsProjects.filter((p) => {
      // 1. Text Search
      if (filters.search) {
        const query = filters.search.toLowerCase();
        const matchesCode = p.code.toLowerCase().includes(query);
        const matchesName = p.name.toLowerCase().includes(query);
        const matchesDesc = p.description ? p.description.toLowerCase().includes(query) : false;
        const matchesType = p.projectType ? p.projectType.toLowerCase().includes(query) : false;
        const matchesContractor = p.contractor.toLowerCase().includes(query);
        const matchesAddress = p.siteAddress.toLowerCase().includes(query);
        const matchesTech = p.leadTechnician.toLowerCase().includes(query);
        if (!matchesCode && !matchesName && !matchesDesc && !matchesType && !matchesContractor && !matchesAddress && !matchesTech) {
          return false;
        }
      }

      // 2. Region Filter
      if (filters.region && p.region !== filters.region) {
        return false;
      }

      // 3. Technician Filter
      if (filters.technician && p.leadTechnician !== filters.technician) {
        return false;
      }

      // 4. Project Type Filter
      if (filters.projectType && p.projectType !== filters.projectType) {
        return false;
      }

      // 4.1 Contractor Filter
      if (filters.contractor && p.contractor !== filters.contractor) {
        return false;
      }

      // 4.2 Project Status Lifecycle Filter
      if (filters.projectStatus && p.projectStatus !== filters.projectStatus) {
        return false;
      }

      // 5. Status Filter
      if (filters.status && p.status !== filters.status) {
        return false;
      }

      // 6. Date Filter (matches project deadline or start date or any stage deadline)
      if (filters.date) {
        const milestonesList = Object.values(p.milestones) as MilestoneProgress[];
        const hasMatchingDeadline = milestonesList.some(m => m.targetDeadline === filters.date);
        const matchesTargetEnd = p.targetEndDate === filters.date;
        const matchesStart = p.startDate === filters.date;
        if (!hasMatchingDeadline && !matchesTargetEnd && !matchesStart) {
          return false;
        }
      }

      // 7. CTS RFS Target Alerts Only Filter (RFS 30d MAJOR / 14d CRITICAL)
      if (filters.hasAlertsOnly) {
        const hasRfsAlert = !!evaluateRfsAlertForProject(p);
        if (!hasRfsAlert) {
          return false;
        }
      }

      return true;
    });
  }, [activeCtsProjects, filters]);

  // Grouped Projects Structure
  const groupedProjects = useMemo(() => {
    if (filters.groupBy === 'none') {
      return null;
    }

    const groups: Record<string, TelecomProject[]> = {};

    filteredProjects.forEach((p) => {
      let key = 'Other';
      if (filters.groupBy === 'region') {
        key = p.region;
      } else if (filters.groupBy === 'technician') {
        key = p.leadTechnician;
      } else if (filters.groupBy === 'status') {
        key = p.status;
      } else if (filters.groupBy === 'projectType') {
        key = p.projectType || 'Standard Projects';
      } else if (filters.groupBy === 'contractor') {
        key = p.contractor || 'Unassigned Contractor';
      } else if (filters.groupBy === 'projectStatus') {
        key = p.projectStatus || 'Unassigned Status';
      }

      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    });

    return groups;
  }, [filteredProjects, filters.groupBy]);

  if (!authSession) {
    return (
      <LoginPage
        projectsCount={projects.length}
        contractors={contractors}
        contractorSiteCounts={contractorSiteCounts}
        firebaseUserEmail={firebaseUser?.email || null}
        isCheckingAccess={isCheckingAccess}
        isSigningInGoogle={isFirebaseAuthLoading}
        authError={loginAuthError}
        onClearAuthError={() => setLoginAuthError(null)}
        onPortalLoginSuccess={handlePortalLoginSuccess}
        onSignInWithGoogle={handleSignInGoogleFirebase}
      />
    );
  }

  return (
    <div className="min-h-screen exec-canvas text-white flex flex-col font-sans relative overflow-x-hidden selection:bg-[#14B8A6] selection:text-slate-950">
      {/* Ambient Blurred Background Glows (low opacity teal & blue) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-40 -left-32 w-[540px] h-[540px] rounded-full bg-[#14B8A6]/12 blur-[140px]" />
        <div className="absolute top-1/3 -right-40 w-[560px] h-[560px] rounded-full bg-[#2563EB]/14 blur-[150px]" />
        <div className="absolute -bottom-48 left-1/3 w-[520px] h-[520px] rounded-full bg-[#0EA5E9]/10 blur-[145px]" />
      </div>

      <div className="relative z-10 flex flex-col flex-1">
      {/* Navigation Header */}
      <Navbar
        dashboardRole={dashboardRole}
        onChangeDashboardRole={handleChangeDashboardRole}
        contractors={contractors}
        contractorSiteCounts={contractorSiteCounts}
        currentView={currentView}
        onNavigateView={(view) => {
          setEditingProject(null);
          setCurrentView(view);
        }}
        isOnline={isOnline}
        isSimulatingOffline={isSimulatingOffline}
        onToggleSimulateOffline={handleToggleSimulateOffline}
        offlineQueue={scopedOfflineQueue}
        onManualSync={() => runAutoSync()}
        isSyncing={isSyncing}
        alerts={scopedAlerts}
        isAlertsPulsing={hasUnacknowledgedScopedAlerts}
        onOpenAlerts={handleOpenAlertsWithAcknowledge}
        onOpenOfflineQueue={() => setIsOfflineDrawerOpen(true)}
        onOpenNewUpdate={() => handleOpenDailyUpdate()}
        onOpenAddProject={handleOpenAddProject}
        onResetData={handleResetData}
        projectsCount={
          activeContractorOrg
            ? contractorScopedProjects.length
            : isCtsOperationsDashboard
            ? activeCtsProjects.length
            : projects.length
        }
        ctsProjectCount={projects.length}
        ctsNetworkCount={projects.length}
        authSession={authSession}
        onLogout={handleLogout}
        firebaseUser={firebaseUser}
        isCloudSyncing={isCloudSyncing}
        historyLogsCount={historyLogs.length}
        onOpenFirebaseHistory={() => setIsFirebaseHistoryOpen(true)}
        accessListCount={accessListEntries.length}
        onOpenAccessList={
          isMasterAdmin
            ? () => {
                setEditingProject(null);
                setCurrentView('access-list');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            : undefined
        }
      />

      {/* Slim Master Admin Glass Strip (32px high, gold crown icon, short text) */}
      {isMasterAdmin && currentView === 'dashboard' && (
        <div className="glass-strip px-4">
          <div className="max-w-7xl mx-auto min-h-[32px] py-1 flex items-center justify-between gap-3 flex-wrap text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-semibold text-white/95 shrink-0">Master Admin</span>
              <span className="text-white/30">·</span>
              <span className="text-white/70 truncate">
                {dashboardRole === 'cts-admin' ? (
                  'Full oversight across all CTS dashboards & contractor portals'
                ) : (
                  <>
                    Full access on{' '}
                    <strong className="text-white font-semibold">
                      {isCtsNetworkDashboard
                        ? 'CTS Project Dashboard (Rollout)'
                        : dashboardRole === 'wayleave-admin'
                        ? 'Wayleave Monitor Dashboard'
                        : dashboardRole === 'finance-admin'
                        ? 'Finance Dept Dashboard'
                        : dashboardRole === 'management-admin'
                        ? 'Management Executive Dashboard'
                        : `${activeContractorOrg} Portal`}
                    </strong>
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {dashboardRole !== 'cts-admin' && (
                <>
                  <MasterDashboardSelectorButton
                    activeRole={dashboardRole}
                    onSelectRole={handleChangeDashboardRole}
                    contractors={contractors}
                    contractorSiteCounts={contractorSiteCounts}
                    totalProjectsCount={projects.length}
                    variant="oversight"
                    buttonLabel="Switch Dashboard"
                  />
                  <button
                    id="btn-master-return-cts-project"
                    type="button"
                    onClick={() => handleChangeDashboardRole('cts-admin')}
                    className="h-6 px-2.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors duration-150 shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Master</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slim Firebase Cloud Connection Prompt (shown when signed in with username/password before connecting Firebase Cloud) */}
      {(!firebaseUser || !verifiedAccess) && isOnline && (
        <div
          className={`backdrop-blur-md border-b text-xs py-2 px-4 ${
            firebaseConnectError
              ? 'bg-rose-950/75 border-rose-400/35 text-rose-100'
              : 'bg-blue-950/65 border-blue-400/25 text-blue-100'
          }`}
        >
          <div className="max-w-7xl mx-auto w-full space-y-1.5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                {firebaseConnectError ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                )}
                <span className={firebaseConnectError ? 'leading-snug' : 'truncate'}>
                  {firebaseConnectError ? (
                    <>
                      <strong className="text-white font-semibold">Firebase connection issue:</strong>{' '}
                      {firebaseConnectError}
                    </>
                  ) : (
                    <>
                      <strong className="text-white font-semibold">Firebase Cloud Sync not connected yet.</strong>{' '}
                      Connect Google ({BOOTSTRAPPED_ADMIN_EMAIL} or an Access List email) to save &amp; sync all sites, POs, and updates to Firebase Firestore.
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {firebaseUnauthorizedHost && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(firebaseUnauthorizedHost);
                      setCopiedDomainNotice(true);
                      setTimeout(() => setCopiedDomainNotice(false), 2000);
                    }}
                    className="h-6 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 font-semibold text-[11px] whitespace-nowrap cursor-pointer"
                  >
                    {copiedDomainNotice ? 'Copied Domain!' : `Copy "${firebaseUnauthorizedHost}"`}
                  </button>
                )}
                <button
                  id="btn-connect-firebase-banner"
                  type="button"
                  disabled={isFirebaseAuthLoading}
                  onClick={() => void handleSignInGoogleFirebase(true)}
                  className="h-6 px-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-slate-950 font-semibold text-[11px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isFirebaseAuthLoading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Cloud className="w-3 h-3" />
                  )}
                  <span>
                    {isFirebaseAuthLoading
                      ? 'Connecting...'
                      : firebaseConnectError
                      ? 'Retry Connect Firebase'
                      : 'Connect Firebase Cloud'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* One-Time Master Admin Prompt: Activate All 34 Username & Password Accounts in Firebase */}
      {firebaseUser?.emailVerified &&
        verifiedAccess?.role === 'master_admin' &&
        isOnline &&
        currentView === 'dashboard' &&
        portalUsersEntries.length < 34 && (
          <div className="bg-teal-950/75 backdrop-blur-md border-b border-teal-400/30 text-teal-100 text-xs py-2 px-4">
            <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <Cloud className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                <span className="leading-snug">
                  <strong className="text-white font-semibold">
                    Enable Username &amp; Password Firebase Sync ({portalUsersEntries.length}/34 active):
                  </strong>{' '}
                  Click once so all external &amp; team users can log in using only their username &amp; password without Google or registration.
                  {portalActivationError && (
                    <span className="block text-rose-200 font-semibold mt-0.5">
                      {portalActivationError}
                    </span>
                  )}
                </span>
              </div>
              <button
                id="btn-banner-activate-portals"
                type="button"
                disabled={isActivatingPortals}
                onClick={() => void handleActivatePortalAccounts()}
                className="h-6 px-3 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-60 text-slate-950 font-semibold text-[11px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isActivatingPortals ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>{portalActivationProgress || 'Activating...'}</span>
                  </>
                ) : (
                  <>
                    <Cloud className="w-3 h-3" />
                    <span>Activate All 34 Portal Accounts</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

      {/* Offline Alert Strip if in Offline Mode */}
      {!isOnline && (
        <div className="bg-amber-500/20 backdrop-blur-md border-b border-amber-400/30 text-amber-100 text-xs font-medium py-2 px-4">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] shrink-0" />
              <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>
                <strong className="text-white font-semibold">Remote Site Offline Mode Active.</strong> Contractor updates and inspection photos queue locally and auto-sync when online.
              </span>
            </div>
            <button
              onClick={() => setIsOfflineDrawerOpen(true)}
              className="underline text-amber-200 hover:text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              View Queue ({offlineQueue.length})
            </button>
          </div>
        </div>
      )}

      {/* View Switcher: Access List (Master Admin) vs Add / Edit Project Page vs Role Dashboards */}
      {isMasterAdmin && currentView === 'access-list' ? (
        <AccessListPage
          entries={accessListEntries}
          contractors={contractors}
          maxUsersPerContractor={maxUsersPerContractor}
          currentAdminEmail={verifiedAccess?.email || firebaseUser?.email || authSession.username}
          isSaving={isCloudSyncing}
          onBackToDashboard={() => setCurrentView('dashboard')}
          onAddUser={handleAddAccessUser}
          onToggleStatus={handleToggleAccessUserStatus}
          onRemoveUser={handleRemoveAccessUser}
          onUpdateMaxUsersPerContractor={handleUpdateMaxUsersPerContractor}
          portalUsersCount={portalUsersEntries.length}
          totalPortalAccounts={34}
          isActivatingPortals={isActivatingPortals}
          portalActivationProgress={portalActivationProgress}
          portalActivationError={portalActivationError}
          onActivatePortalAccounts={
            firebaseUser?.emailVerified ? handleActivatePortalAccounts : undefined
          }
        />
      ) : currentView === 'add-project' ? (
        <div className="flex-1 w-full py-6 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto solid-surface text-slate-900 overflow-hidden">
            <AddProjectPage
              key={
                editingProject
                  ? editingProject.id
                  : `new-project-${dashboardRole}-${preselectedFinancePoIdForAdd || 'blank'}`
              }
              onBackToDashboard={() => {
                setEditingProject(null);
                setPreselectedFinancePoIdForAdd(null);
                setCurrentView('dashboard');
              }}
              onSubmitProject={(newProject, openDetailImmediately) => {
                setPreselectedFinancePoIdForAdd(null);
                handleAddNewProject(newProject, openDetailImmediately);
              }}
              editingProject={editingProject}
              onUpdateProject={(updatedProject, openDetailImmediately) => handleUpdateProject(updatedProject, openDetailImmediately)}
              existingProjectsCount={projects.length}
              projectTypes={projectTypes}
              contractors={contractors}
              financePos={financePos}
              initialFinancePoId={preselectedFinancePoIdForAdd || undefined}
              defaultDivision={isCtsNetworkDashboard ? 'cts-network' : 'cts-project'}
              canChooseDivision={isMasterAdmin}
              onAddProjectType={handleAddProjectType}
              onAddContractor={handleAddContractor}
            />
          </div>
        </div>
      ) : isContractorScope ? (
        /* ISOLATED PER-CONTRACTOR ORGANIZATION DASHBOARD */
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8 text-slate-900">
          <ContractorUpdateDashboard
            projects={contractorScopedProjects}
            projectTypes={projectTypes}
            contractors={contractors}
            onAddContractor={handleAddContractor}
            selectedContractor={activeContractorOrg || 'ALL'}
            onChangeContractor={() => {}}
            lockedContractor={activeContractorOrg || undefined}
            offlineQueue={scopedOfflineQueue}
            isOnline={isOnline}
            onOpenDailyUpdate={(p, stg) => handleOpenDailyUpdate(p, stg)}
            onOpenDetails={(p) => {
              if (activeContractorOrg && !isSameContractor(p.contractor, activeContractorOrg)) return;
              setSelectedProject(p);
              setDetailModalProject(p);
            }}
            onOpenOfflineQueue={() => setIsOfflineDrawerOpen(true)}
            onLogCheckInOut={handleLogCheckInOut}
            onUpdateSiteSafetyDocs={handleUpdateSiteSafetyDocs}
            defaultActorName={actorDisplayName}
            acknowledgedAlertIds={acknowledgedAlertIds}
            acknowledgedOverdueKeys={acknowledgedOverdueKeys}
            onAcknowledgeAlerts={handleAcknowledgeAlerts}
            onAcknowledgeOverdue={handleAcknowledgeOverdue}
          />
        </main>
      ) : dashboardRole === 'wayleave-admin' ? (
        /* WAYLEAVE PROGRESS MONITORING DASHBOARD */
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8 text-slate-900">
          <WayleaveDashboard
            projects={projects}
            projectTypes={projectTypes}
            contractors={contractors}
            isOnline={isOnline}
            onOpenDetails={(p) => {
              setSelectedProject(p);
              setDetailModalProject(p);
            }}
            onUpdateWayleave={handleUpdateWayleave}
            onChangeDashboardRole={
              authSession.canSwitchDashboards ? handleChangeDashboardRole : undefined
            }
            acknowledgedOverdueKeys={acknowledgedOverdueKeys}
            onAcknowledgeOverdue={handleAcknowledgeOverdue}
          />
        </main>
      ) : dashboardRole === 'finance-admin' ? (
        /* FINANCE DEPARTMENT LIVE MONITOR (Open PO, Project Name, PO Value, VO, VO Value, Progress & RFS) */
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8 text-slate-900">
          <FinanceMonitorDashboard
            projects={projects}
            financePos={financePos}
            projectTypes={projectTypes}
            contractors={contractors}
            onOpenDetails={(p) => {
              setSelectedProject(p);
              setDetailModalProject(p);
            }}
            onUpdateFinancePo={handleUpdateFinancePo}
            onUploadFinancePo={handleUploadFinancePo}
            onUploadFinancePosBatch={handleUploadFinancePosBatch}
            onAttachFinancePoPdf={handleAttachFinancePoPdf}
            onDeleteUnlinkedFinancePo={handleDeleteUnlinkedFinancePo}
            onClearAllFinancePos={handleClearFinancePos}
            onChangeDashboardRole={
              authSession.canSwitchDashboards ? handleChangeDashboardRole : undefined
            }
            onOpenAlerts={handleOpenAlertsWithAcknowledge}
            acknowledgedAlertIds={acknowledgedAlertIds}
            onAcknowledgeAlerts={handleAcknowledgeAlerts}
            onReviewGreenbook={handleReviewGreenbook}
            acknowledgedGreenbookIds={acknowledgedGreenbookIds}
            onAcknowledgeGreenbooks={handleAcknowledgeGreenbooks}
          />
        </main>
      ) : dashboardRole === 'management-admin' ? (
        /* MANAGEMENT LIVE DASHBOARD (Executive Portfolio, RFS Trajectory & Contractor Scorecard) */
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8 text-slate-900">
          <ManagementDashboard
            projects={projects}
            projectTypes={projectTypes}
            contractors={contractors}
            onOpenDetails={(p) => {
              setSelectedProject(p);
              setDetailModalProject(p);
            }}
            onChangeDashboardRole={
              authSession.canSwitchDashboards ? handleChangeDashboardRole : undefined
            }
            onOpenAlerts={handleOpenAlertsWithAcknowledge}
            acknowledgedAlertIds={acknowledgedAlertIds}
            onAcknowledgeAlerts={handleAcknowledgeAlerts}
          />
        </main>
      ) : (
        /* CTS PROJECT DASHBOARD (MASTER) & CTS PROJECT DASHBOARD (ROLLOUT) */
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">

          {/* Compact Executive Glass Hero Banner */}
          <div className="glass-panel px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white p-1.5 shadow-md border border-white/80 flex items-center justify-center shrink-0">
                <img
                  src="/cts-logo.png"
                  alt="CTS Company Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#14B8A6]/18 text-[#5EEAD4] border border-[#14B8A6]/35">
                    {isCtsNetworkDashboard ? (
                      <Network className="w-3 h-3" />
                    ) : (
                      <ShieldCheck className="w-3 h-3" />
                    )}
                    <span>
                      {isCtsNetworkDashboard ? 'Rollout Operations' : 'Master Oversight'}
                    </span>
                  </span>
                  <span className="text-xs text-white/60 font-medium">
                    Progress Monitoring &amp; Delivery Oversight
                  </span>
                </div>
                <h2 className="text-[24px] leading-snug font-semibold text-white tracking-tight">
                  {isCtsNetworkDashboard ? 'CTS Project Dashboard (Rollout)' : 'CTS Project Dashboard'}
                </h2>
                <p className="text-[14px] text-white/70 truncate max-w-2xl">
                  {isCtsNetworkDashboard
                    ? 'Live-synced rollout completions vs. target RFS, Sabah GPS routes, and site records.'
                    : 'Live-synced across CTS Project, Rollout, Wayleave, Finance, Management & all Contractor Portals.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              {isMasterAdmin && isCtsProjectDashboard && (
                <MasterDashboardSelectorButton
                  activeRole={dashboardRole}
                  onSelectRole={handleChangeDashboardRole}
                  contractors={contractors}
                  contractorSiteCounts={contractorSiteCounts}
                  totalProjectsCount={projects.length}
                  variant="banner"
                  buttonLabel="View Other Dashboard"
                />
              )}

              <button
                id="btn-cts-generate-presentation"
                type="button"
                onClick={() => setIsSlidePresentationOpen(true)}
                className="h-10 px-4 rounded-xl border border-white/25 bg-white/6 hover:bg-white/14 hover:border-white/40 text-white text-xs font-medium transition-all duration-150 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Presentation className="w-4 h-4 text-[#14B8A6]" />
                <span>Generate Slide Presentation</span>
              </button>
            </div>
          </div>

          {/* Section 01: Executive KPIs & EOT Approvals */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/70">
                01 · Executive KPIs &amp; Pending EOT Approvals
              </h3>
              <span className="text-xs font-medium text-white/55 tabular-nums">
                {activeCtsProjects.length} Active Site{activeCtsProjects.length !== 1 ? 's' : ''}
              </span>
            </div>
            <CtsAdminKpiCards
              projects={activeCtsProjects}
              alerts={activeCtsAlerts}
              financePos={financePos}
              onOpenDetails={(p) => {
                setSelectedProject(p);
                setDetailModalProject(p);
              }}
              onOpenDailyUpdate={(p, stage) => handleOpenDailyUpdate(p, stage)}
              onOpenAlertsDrawer={handleOpenAlertsWithAcknowledge}
              onFilterToRfsAlerts={() => {
                setFilters((prev) => ({ ...prev, hasAlertsOnly: true }));
                const listEl = document.getElementById('cts-project-list');
                if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              onCreateProjectFromPo={(poId) => {
                setEditingProject(null);
                setPreselectedFinancePoIdForAdd(poId);
                setCurrentView('add-project');
              }}
              onReviewEot={handleReviewEot}
              onReviewGreenbook={handleReviewGreenbook}
              acknowledgedAlertIds={acknowledgedAlertIds}
              acknowledgedOverdueKeys={acknowledgedOverdueKeys}
              acknowledgedFinancePoIds={acknowledgedFinancePoIds}
              acknowledgedGreenbookIds={acknowledgedGreenbookIds}
              onAcknowledgeAlerts={handleAcknowledgeAlerts}
              onAcknowledgeOverdue={handleAcknowledgeOverdue}
              onAcknowledgeFinancePos={handleAcknowledgeFinancePos}
              onAcknowledgeGreenbooks={handleAcknowledgeGreenbooks}
            />
          </section>

          {/* Section 02: Unified Search, Filters & Project Directory */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/70">
                02 · {isCtsNetworkDashboard ? 'Rollout Site Directory & Filters' : 'Project Directory & Filters'}
              </h3>
              <span className="text-xs font-medium text-white/55 tabular-nums">
                Showing {filteredProjects.length} of {activeCtsProjects.length}
              </span>
            </div>

            <CtsAdminProjectList
              projects={filteredProjects}
              totalCount={activeCtsProjects.length}
              groupedProjects={groupedProjects}
              financePos={financePos}
              dashboardTitle={
                isCtsNetworkDashboard
                  ? 'CTS Project List (Rollout)'
                  : 'CTS Project List'
              }
              showDivisionBadge={false}
              filterBar={
                <ProjectFilters
                  embedded
                  filters={filters}
                  onFilterChange={setFilters}
                  regions={regions}
                  technicians={technicians}
                  projectTypes={projectTypes}
                  contractors={contractors}
                  onAddProjectType={handleAddProjectType}
                  onAddContractor={handleAddContractor}
                  totalResultsCount={filteredProjects.length}
                  totalAlertsCount={activeCtsAlerts.length}
                />
              }
              onLinkFinancePo={handleLinkFinancePoToProject}
              onOpenDetails={(p) => {
                setSelectedProject(p);
                setDetailModalProject(p);
              }}
              onEditProject={(p) => handleOpenEditProject(p)}
              onDeleteProject={
                isMasterAdmin && isCtsProjectDashboard ? handleDeleteProject : undefined
              }
              onOpenDailyUpdate={(p) => handleOpenDailyUpdate(p)}
              onOpenSlidePresentation={() => setIsSlidePresentationOpen(true)}
              onResetFilters={() =>
                setFilters({
                  search: '',
                  region: '',
                  technician: '',
                  projectType: '',
                  contractor: '',
                  projectStatus: '',
                  date: '',
                  status: '',
                  hasAlertsOnly: false,
                  groupBy: 'none'
                })
              }
            />
          </section>

          {/* Section 03: Progress Status Breakdown & Contractor Performance Scorecard */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/70">
                03 · Delivery Progress &amp; Contractor Performance Scorecard
              </h3>
              <button
                id="btn-toggle-section-03"
                type="button"
                onClick={() => setIsSection03Collapsed((prev) => !prev)}
                aria-expanded={!isSection03Collapsed}
                className="px-3 py-1 rounded-lg border border-white/20 bg-white/8 hover:bg-white/16 text-white/85 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{isSection03Collapsed ? 'Show Section' : 'Hide'}</span>
                {isSection03Collapsed ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            {!isSection03Collapsed && (
              <div className="text-slate-900 space-y-4">
                <DashboardCharts
                  sections="progress-status-only"
                  projects={activeCtsProjects}
                  projectTypes={projectTypes}
                  contractors={contractors}
                  selectedProject={selectedProject}
                  onOpenProjectDetails={(p) => {
                    setSelectedProject(p);
                    setDetailModalProject(p);
                  }}
                />

                <ContractorPerformanceScorecard
                  projects={activeCtsProjects}
                  contractors={contractors}
                  projectTypes={projectTypes}
                  onOpenProjectDetails={(p) => {
                    setSelectedProject(p);
                    setDetailModalProject(p);
                  }}
                />
              </div>
            )}
          </section>

          {/* Section 04: Monthly RFS Trajectory & Sabah Geographic Network Map */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/70">
                04 · Monthly RFS Trajectory &amp; Sabah Geographic Network Map
              </h3>
              <button
                id="btn-toggle-section-04"
                type="button"
                onClick={() => setIsSection04Collapsed((prev) => !prev)}
                aria-expanded={!isSection04Collapsed}
                className="px-3 py-1 rounded-lg border border-white/20 bg-white/8 hover:bg-white/16 text-white/85 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{isSection04Collapsed ? 'Show Section' : 'Hide'}</span>
                {isSection04Collapsed ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            {!isSection04Collapsed && (
              <div className="text-slate-900 space-y-4">
                <DashboardCharts
                  sections="charts-only"
                  projects={activeCtsProjects}
                  projectTypes={projectTypes}
                  contractors={contractors}
                  selectedProject={selectedProject}
                  onOpenProjectDetails={(p) => {
                    setSelectedProject(p);
                    setDetailModalProject(p);
                  }}
                />

                <SabahMap
                  mode="fleet"
                  projects={filteredProjects}
                  selectedProjectId={selectedProject?.id || null}
                  onSelectProject={(p) => setSelectedProject(p)}
                  onOpenProjectDetails={(p) => {
                    setSelectedProject(p);
                    setDetailModalProject(p);
                  }}
                  heightClass="h-[420px]"
                  title={
                    isCtsNetworkDashboard
                      ? 'CTS Project (Rollout) — Sabah Geographic Corridor Map (Start → End GPS Routes)'
                      : 'Sabah Geographic Network Map (Start → End GPS Routes)'
                  }
                  subtitle={`Plotting ${filteredProjects.length} site corridor${filteredProjects.length !== 1 ? 's' : ''} across Sabah • Click any Start (S) or End (E) route pin to inspect`}
                />
              </div>
            )}
          </section>

        </main>
      )}
      </div>

      {/* Floating Quick Action Button (Contractor Dashboards only; CTS Admin & Network Admin use Navbar buttons) */}
      {currentView === 'dashboard' && isContractorScope && (
        <div className="fixed bottom-6 right-6 z-40 flex flex-col sm:flex-row items-end sm:items-center gap-3">
          <button
            id="btn-floating-log-update"
            onClick={() => handleOpenDailyUpdate()}
            disabled={contractorScopedProjects.length === 0}
            className="flex items-center gap-2 px-5 py-3 rounded-full bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-50 text-slate-950 font-semibold text-sm shadow-xl transition-all duration-150 cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Update Site Progress</span>
          </button>
        </div>
      )}

      {/* Add New Project Modal */}
      <AddProjectModal
        isOpen={isAddProjectModalOpen}
        onClose={() => setIsAddProjectModalOpen(false)}
        onSubmitProject={handleAddNewProject}
        isOnline={isOnline}
        projectTypes={projectTypes}
        contractors={contractors}
        financePos={financePos}
        onAddProjectType={handleAddProjectType}
        onAddContractor={handleAddContractor}
      />

      {/* Project Detail & Remote Oversight Modal */}
      <ProjectDetailModal
        isOpen={Boolean(
          detailModalProject &&
            (!activeContractorOrg || isSameContractor(detailModalProject.contractor, activeContractorOrg))
        )}
        project={
          detailModalProject &&
          (!activeContractorOrg || isSameContractor(detailModalProject.contractor, activeContractorOrg))
            ? detailModalProject
            : null
        }
        onClose={() => setDetailModalProject(null)}
        onOpenDailyUpdate={
          isMasterAdmin ||
          isCtsOperationsDashboard ||
          isContractorScope
            ? (p) => handleOpenDailyUpdate(p)
            : undefined
        }
        onEditProject={
          isMasterAdmin || isCtsOperationsDashboard
            ? (p) => handleOpenEditProject(p)
            : undefined
        }
        onDeleteProject={
          isMasterAdmin && isCtsProjectDashboard ? handleDeleteProject : undefined
        }
        onUpdateStageDeadline={
          isMasterAdmin || isCtsOperationsDashboard
            ? handleUpdateStageDeadline
            : undefined
        }
        onUpdateActualCompletionDate={
          isMasterAdmin || isCtsOperationsDashboard || isContractorScope
            ? handleUpdateActualCompletionDate
            : undefined
        }
        canEditPoVoProgress={
          !isContractorScope &&
          (isMasterAdmin || isCtsOperationsDashboard || dashboardRole === 'finance-admin')
        }
        onUpdateProjectPoVo={
          !isContractorScope &&
          (isMasterAdmin || isCtsOperationsDashboard || dashboardRole === 'finance-admin')
            ? handleUpdateFinancePo
            : undefined
        }
        contractorMode={isContractorScope}
        wayleaveMode={dashboardRole === 'wayleave-admin'}
        financeMode={dashboardRole === 'finance-admin'}
        rolloutMode={isCtsNetworkDashboard}
        masterAdminMode={isMasterAdmin}
        onUpdateWayleave={
          isMasterAdmin || dashboardRole === 'wayleave-admin'
            ? handleUpdateWayleave
            : undefined
        }
        onSubmitEot={isContractorScope ? handleSubmitEot : undefined}
        onReviewEot={
          isMasterAdmin || isCtsOperationsDashboard ? handleReviewEot : undefined
        }
        onSubmitGreenbook={isContractorScope ? handleSubmitGreenbook : undefined}
        defaultActorName={actorDisplayName}
        financePos={financePos}
        onLinkFinancePo={
          !isContractorScope &&
          !isCtsNetworkDashboard &&
          (isMasterAdmin || isCtsProjectDashboard)
            ? handleLinkFinancePoToProject
            : undefined
        }
        isOnline={isOnline}
      />

      {/* Daily Work, Photos & Handover Document Modal */}
      <DailyUpdateModal
        isOpen={isDailyUpdateModalOpen}
        onClose={() => setIsDailyUpdateModalOpen(false)}
        projects={contractorScopedProjects}
        projectTypes={projectTypes}
        defaultProject={dailyUpdateModalProject}
        defaultStage={dailyUpdateModalDefaultStage}
        isOnline={isOnline}
        contractorMode={isContractorScope}
        lockedContractor={activeContractorOrg || undefined}
        onSubmitUpdate={handleSubmitDailyUpdate}
        onUpdateProjectHandoverDocs={handleUpdateContractorHandoverDocs}
        onUpdateStageDeadline={
          isMasterAdmin || isCtsOperationsDashboard || isContractorScope
            ? handleUpdateStageDeadline
            : undefined
        }
      />

      {/* Automated Deadline Alerts Drawer */}
      <AlertsDrawer
        isOpen={isAlertsDrawerOpen}
        onClose={() => setIsAlertsDrawerOpen(false)}
        alerts={scopedAlerts}
        onSelectProject={(projectId) => {
          const allowedList = activeContractorOrg
            ? contractorScopedProjects
            : isCtsOperationsDashboard
            ? activeCtsProjects
            : projects;
          const target = allowedList.find(p => p.id === projectId);
          if (target) {
            setSelectedProject(target);
            setDetailModalProject(target);
          }
        }}
      />

      {/* Offline Queue & Auto-Sync Engine Drawer */}
      <OfflineSyncDrawer
        isOpen={isOfflineDrawerOpen}
        onClose={() => setIsOfflineDrawerOpen(false)}
        isOnline={isOnline}
        isSimulatingOffline={isSimulatingOffline}
        onToggleSimulateOffline={handleToggleSimulateOffline}
        offlineQueue={scopedOfflineQueue}
        onManualSync={() => runAutoSync()}
        isSyncing={isSyncing}
      />

      {/* Firebase Cloud Sync & Full Dashboard History Drawer */}
      <FirebaseHistoryDrawer
        isOpen={isFirebaseHistoryOpen}
        onClose={() => setIsFirebaseHistoryOpen(false)}
        firebaseUser={firebaseUser}
        isAuthLoading={isFirebaseAuthLoading}
        isCloudSyncing={isCloudSyncing}
        lastCloudSyncAt={lastCloudSyncAt}
        historyLogs={historyLogs}
        projectsCount={projects.length}
        financePosCount={financePos.length}
        connectError={firebaseConnectError}
        unauthorizedDomainHost={firebaseUnauthorizedHost}
        onSignInGoogle={() => handleSignInGoogleFirebase(true)}
        onSignOutGoogle={handleLogout}
        onManualCloudBackup={handleManualCloudBackup}
        onSelectProject={(projectId) => {
          const allowedList = activeContractorOrg ? contractorScopedProjects : projects;
          const target = allowedList.find((p) => p.id === projectId);
          if (target) {
            setSelectedProject(target);
            setDetailModalProject(target);
          }
        }}
      />

      {/* Workspace Reset Confirmation Modal (Glass Modal) */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1424]/70 backdrop-blur-md p-4">
          <div className="glass-dropdown max-w-md w-full p-6 space-y-5 text-white">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-rose-500/20 border border-rose-400/35 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-300" />
              </div>
              <div>
                <h3 className="text-[15px] font-semibold text-white">
                  Clear All Workspace Projects?
                </h3>
                <p className="text-xs text-white/70 mt-1.5 leading-relaxed">
                  This will remove all current projects, Finance POs, and offline queue entries from
                  this workspace{firebaseUser ? ' and Firebase Firestore' : ''}. Historical audit logs
                  in Firebase remain preserved.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/12">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="h-9 px-4 rounded-xl border border-white/20 bg-white/8 hover:bg-white/14 text-white text-xs font-medium transition-colors duration-150 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResetData}
                className="h-9 px-4 rounded-xl bg-rose-500/90 hover:bg-rose-500 text-white text-xs font-semibold transition-colors duration-150 cursor-pointer"
              >
                Clear Workspace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CTS Project / CTS Project (Rollout) Slide Presentation Generator Modal */}
      <SlidePresentationModal
        isOpen={isSlidePresentationOpen}
        onClose={() => setIsSlidePresentationOpen(false)}
        projects={activeCtsProjects}
        projectTypes={projectTypes}
        contractors={contractors}
        districts={regions}
        initialProjectType={filters.projectType}
        initialContractor={filters.contractor}
        initialDistrict={filters.region}
        defaultTitle={
          isCtsNetworkDashboard
            ? 'CTS Project (Rollout) Progress Presentation'
            : 'CTS Project Progress Presentation'
        }
        dashboardLabel={
          isCtsNetworkDashboard ? 'CTS Project Dashboard (Rollout)' : 'CTS Project Dashboard'
        }
      />

      {/* Toast Notification Popup (Glass Toast) */}
      {toastMessage && (
        <div className="fixed bottom-6 left-6 z-50">
          <div className="glass-dropdown px-4 py-3 text-xs font-medium text-white flex items-center gap-2.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                toastMessage.type === 'success'
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : toastMessage.type === 'alert'
                  ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]'
                  : 'bg-[#14B8A6] shadow-[0_0_8px_rgba(20,184,166,0.8)]'
              }`}
            />
            {toastMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />}
            {toastMessage.type === 'alert' && <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />}
            {toastMessage.type === 'info' && <Info className="w-4 h-4 text-[#2DD4BF] shrink-0" />}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

    </div>
  );
}
