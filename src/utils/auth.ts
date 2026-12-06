import type { DashboardRole } from '../components/Navbar';

export interface DashboardPortalMeta {
  id: string;
  role: DashboardRole;
  category: 'core' | 'contractor-org';
  displayName: string;
  portalName: string;
  description: string;
  accentColor: 'blue' | 'cyan' | 'amber' | 'teal' | 'emerald' | 'indigo' | 'slate';
  canSwitchDashboards: boolean;
  contractorName?: string;
  usernames: string[];
  usernameSummary: string;
}

export interface AuthSession {
  accountId: string;
  role: DashboardRole;
  username: string;
  displayName: string;
  portalName: string;
  canSwitchDashboards: boolean;
  contractorName?: string;
  authMethod?: 'portal-password' | 'firebase-google';
  loggedInAt: string;
}

const AUTH_STORAGE_KEY = 'cts_auth_session_v1';

// In-memory Bearer token for server-verified portal sessions (never stored in localStorage/sessionStorage)
let inMemoryPortalBearerToken: string | null = null;

export function setInMemoryPortalToken(token: string | null): void {
  inMemoryPortalBearerToken = token;
}

export function getInMemoryPortalToken(): string | null {
  return inMemoryPortalBearerToken;
}

const CORE_DASHBOARD_PORTALS: DashboardPortalMeta[] = [
  {
    id: 'portal-cts-admin',
    role: 'cts-admin',
    category: 'core',
    displayName: 'CTS Project Admin (Master)',
    portalName: 'CTS Project Dashboard (Master)',
    description:
      'Master Admin — view & edit all dashboards (CTS Project, CTS Project (Network), Wayleave, Finance, Management & Contractors)',
    accentColor: 'blue',
    canSwitchDashboards: true,
    usernames: ['cts.admin1', 'cts.admin2'],
    usernameSummary: 'cts.admin1 – cts.admin2'
  },
  {
    id: 'portal-cts-network-admin',
    role: 'cts-network-admin',
    category: 'core',
    displayName: 'CTS Project Dashboard (Network)',
    portalName: 'CTS Project Dashboard (Network)',
    description:
      'Dedicated CTS Project (Network) monitoring, site registration, alerts, RFS tracking & slide presentations',
    accentColor: 'cyan',
    canSwitchDashboards: false,
    usernames: ['cts.rollout1', 'cts.rollout2', 'cts.rollout3', 'cts.rollout4', 'cts.rollout5'],
    usernameSummary: 'cts.rollout1 – cts.rollout5'
  },
  {
    id: 'portal-wayleave-admin',
    role: 'wayleave-admin',
    category: 'core',
    displayName: 'Wayleave Officer',
    portalName: 'Wayleave Monitor Dashboard',
    description: 'Manage DBKK, JKR Sabah, SESB & authority permits across all sites',
    accentColor: 'teal',
    canSwitchDashboards: false,
    usernames: ['cts.sa1', 'cts.sa2', 'cts.sa3'],
    usernameSummary: 'cts.sa1 – cts.sa3'
  },
  {
    id: 'portal-finance-admin',
    role: 'finance-admin',
    category: 'core',
    displayName: 'Finance Department',
    portalName: 'Finance Monitor Dashboard',
    description: 'Update main PO, VO PO values, SOF dates, claims & billing progress',
    accentColor: 'emerald',
    canSwitchDashboards: false,
    usernames: ['cts.finance1', 'cts.finance2', 'cts.finance3'],
    usernameSummary: 'cts.finance1 – cts.finance3'
  },
  {
    id: 'portal-management-admin',
    role: 'management-admin',
    category: 'core',
    displayName: 'Management Executive',
    portalName: 'Management Executive Dashboard',
    description: 'Executive delivery health, RFS trajectory & contractor performance scorecard',
    accentColor: 'indigo',
    canSwitchDashboards: false,
    usernames: ['cts.management1', 'cts.management2', 'cts.management3'],
    usernameSummary: 'cts.management1 – cts.management3'
  }
];

export function makeContractorSlug(name: string): { dotSlug: string; compactSlug: string } {
  const cleaned = name.trim().toLowerCase();
  const dotSlug = cleaned.replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'contractor';
  const compactSlug = cleaned.replace(/[^a-z0-9]+/g, '') || 'contractor';
  return { dotSlug, compactSlug };
}

export function getCoreDashboardPortals(): DashboardPortalMeta[] {
  return CORE_DASHBOARD_PORTALS;
}

export function getContractorDashboardPortals(contractors: string[]): DashboardPortalMeta[] {
  return contractors.map((orgName) => {
    const { dotSlug, compactSlug } = makeContractorSlug(orgName);
    const usernames = [`${dotSlug}1`, `${dotSlug}2`, `${dotSlug}3`];
    return {
      id: `portal-org-${compactSlug}`,
      role: `contractor-org:${orgName}` as DashboardRole,
      category: 'contractor-org',
      displayName: orgName,
      portalName: `${orgName} Contractor Portal`,
      description: `Isolated portal — view and update only sites assigned to ${orgName}`,
      accentColor: 'amber',
      canSwitchDashboards: false,
      contractorName: orgName,
      usernames,
      usernameSummary: `${dotSlug}1–3`
    };
  });
}

export function getAllDashboardPortals(contractors: string[]): DashboardPortalMeta[] {
  return [...CORE_DASHBOARD_PORTALS, ...getContractorDashboardPortals(contractors)];
}

export function findPortalByUsername(
  usernameInput: string,
  contractors: string[]
): DashboardPortalMeta | null {
  const clean = usernameInput.trim().toLowerCase();
  if (!clean) return null;
  const all = getAllDashboardPortals(contractors);
  return all.find((portal) => portal.usernames.includes(clean)) || null;
}

export interface ServerAuthAttemptResult {
  ok: boolean;
  session?: AuthSession;
  token?: string;
  firebaseBridge?: {
    email: string;
    password: string;
  };
  error?: string;
}

export async function authenticatePortalUserViaServer(
  usernameInput: string,
  passwordInput: string,
  keepSignedIn: boolean
): Promise<ServerAuthAttemptResult> {
  const username = usernameInput.trim().toLowerCase();
  const password = passwordInput.trim();

  if (!username || !password) {
    return {
      ok: false,
      error: 'Please enter both your username and password.'
    };
  }

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify({
        username,
        password,
        keepSignedIn
      })
    });

    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      session?: AuthSession;
      firebaseBridge?: { email: string; password: string };
      error?: string;
    };

    if (!res.ok || !data.session || !data.token) {
      return {
        ok: false,
        error: data.error || 'Invalid username or password. Please verify your portal credentials.'
      };
    }

    setInMemoryPortalToken(data.token);
    return {
      ok: true,
      session: {
        ...data.session,
        authMethod: 'portal-password'
      },
      token: data.token,
      firebaseBridge: data.firebaseBridge
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach the authentication server. Please try again.'
    };
  }
}

export async function logoutPortalUserViaServer(): Promise<void> {
  const token = inMemoryPortalBearerToken;
  setInMemoryPortalToken(null);
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
  } catch {
    // ignore network errors on logout
  }
}

export function clearAuthSession(): void {
  setInMemoryPortalToken(null);
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
