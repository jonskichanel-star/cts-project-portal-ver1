import crypto from 'crypto';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const BOOTSTRAPPED_ADMIN_EMAIL = 'jonskichanel@gmail.com';

export interface ServerPortalAccount {
  id: string;
  username: string;
  passwordHash: string; // format: "<hex-salt>:<hex-scrypt-32>"
  role: string;
  displayName: string;
  portalName: string;
  canSwitchDashboards: boolean;
  contractorName?: string;
}

export interface SignedPortalTokenPayload {
  accountId: string;
  role: string;
  username: string;
  displayName: string;
  portalName: string;
  canSwitchDashboards: boolean;
  contractorName?: string;
  authMethod: 'portal-password';
  loggedInAt: string;
  iat: number;
  exp: number;
}

export interface PortalSessionResponse {
  accountId: string;
  role: string;
  username: string;
  displayName: string;
  portalName: string;
  canSwitchDashboards: boolean;
  contractorName?: string;
  authMethod: 'portal-password';
  loggedInAt: string;
}

export interface PortalFirebaseBridgeCredentials {
  email: string;
  password: string;
}

export interface PortalProvisionAccountItem {
  accountId: string;
  username: string;
  displayName: string;
  portalRole: string;
  accessRole: 'master_admin' | 'contractor';
  contractor: string;
  firebaseEmail: string;
  firebasePassword: string;
}

const PORTAL_SESSION_SECRET =
  process.env.PORTAL_SESSION_SECRET && process.env.PORTAL_SESSION_SECRET.length >= 16
    ? process.env.PORTAL_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const DEFAULT_PORTAL_ACCOUNTS: ServerPortalAccount[] = [
  // i. CTS Project Admin (Master) Access (2 accounts)
  {
    id: 'acc-cts-admin-1',
    username: 'cts.admin1',
    passwordHash: '73b15341a8480a8e97f3118b0834ddde:6f1baca98ec7798045a8d7fab9aba3e25bfeb7d547080b2cdec27fbb08211462',
    role: 'cts-admin',
    displayName: 'CTS Project Admin 1 (Master)',
    portalName: 'CTS Project Dashboard (Master)',
    canSwitchDashboards: true
  },
  {
    id: 'acc-cts-admin-2',
    username: 'cts.admin2',
    passwordHash: '3adc72716fdad200be063671e7862e1b:1fc44a1576c709a2d242bdeddc7678b339fb9a04926cca434b990a6f56ed6ae9',
    role: 'cts-admin',
    displayName: 'CTS Project Admin 2 (Master)',
    portalName: 'CTS Project Dashboard (Master)',
    canSwitchDashboards: true
  },

  // ii. CTS Project Dashboard (Network) Access (5 accounts)
  {
    id: 'acc-cts-rollout-1',
    username: 'cts.rollout1',
    passwordHash: 'dcd085274986cafe6bd87a76efd1cbd1:dd9eff28ff02d93881d4dde5a0e32189cdd8f5ec0110473dbc02783328ca2c58',
    role: 'cts-network-admin',
    displayName: 'CTS Network Coordinator 1',
    portalName: 'CTS Project Dashboard (Network)',
    canSwitchDashboards: false
  },
  {
    id: 'acc-cts-rollout-2',
    username: 'cts.rollout2',
    passwordHash: '6b1e117d04c1b9594189e5a19b354914:f33756aefb5a9f20b76b105c10a8c93e1a11b4298d100c293a5b30b1738e916b',
    role: 'cts-network-admin',
    displayName: 'CTS Network Coordinator 2',
    portalName: 'CTS Project Dashboard (Network)',
    canSwitchDashboards: false
  },
  {
    id: 'acc-cts-rollout-3',
    username: 'cts.rollout3',
    passwordHash: 'e238b818942e63de176698a5822914e1:467db1d2865bb0d19570ed4ca71173ba8efcf09793a83d048d8b2c88bdd6f985',
    role: 'cts-network-admin',
    displayName: 'CTS Network Coordinator 3',
    portalName: 'CTS Project Dashboard (Network)',
    canSwitchDashboards: false
  },
  {
    id: 'acc-cts-rollout-4',
    username: 'cts.rollout4',
    passwordHash: 'e966f2da488460179e022c2340ae1ac1:a7ca8d6c47d3aa62468e86e90d018e1f47af75c2c7d25d64bf570c4d21818445',
    role: 'cts-network-admin',
    displayName: 'CTS Network Coordinator 4',
    portalName: 'CTS Project Dashboard (Network)',
    canSwitchDashboards: false
  },
  {
    id: 'acc-cts-rollout-5',
    username: 'cts.rollout5',
    passwordHash: '76fe9bb2477eec2b6f5a5f3673168d53:fa649620ca1c75340a25e3b37412b595197f985048ba3eeb694814f928129fbb',
    role: 'cts-network-admin',
    displayName: 'CTS Network Coordinator 5',
    portalName: 'CTS Project Dashboard (Network)',
    canSwitchDashboards: false
  },

  // iii. Wayleave Officer Access (3 accounts)
  {
    id: 'acc-wayleave-1',
    username: 'cts.sa1',
    passwordHash: 'e8106c0537f7e60cecb4a0a5aa27eaa2:8b6202a305b19d2b6f045b2e7073b6d0f6c13e00635da6feb0763c1680115bd8',
    role: 'wayleave-admin',
    displayName: 'Wayleave Officer 1',
    portalName: 'Wayleave Monitor Dashboard',
    canSwitchDashboards: false
  },
  {
    id: 'acc-wayleave-2',
    username: 'cts.sa2',
    passwordHash: '0a594090780337a87f0f0c2d757d39c8:50f001d660762e595fda6010008dfc4ab870a1164c4d37bc86841cc1c7c1f2a9',
    role: 'wayleave-admin',
    displayName: 'Wayleave Officer 2',
    portalName: 'Wayleave Monitor Dashboard',
    canSwitchDashboards: false
  },
  {
    id: 'acc-wayleave-3',
    username: 'cts.sa3',
    passwordHash: '907437a40b71c8519539ed0c92bf08d6:ed83a7314b708e84eaf3115bd07878da3af34587d653f7ee0f35f1f45840561b',
    role: 'wayleave-admin',
    displayName: 'Wayleave Officer 3',
    portalName: 'Wayleave Monitor Dashboard',
    canSwitchDashboards: false
  },

  // iv. Finance Department Access (3 accounts)
  {
    id: 'acc-finance-1',
    username: 'cts.finance1',
    passwordHash: '83009c292d10c83331b2fd8583ed90b3:8d1477ad69ab171db1aa90cb728284b5b5cac05096b6b23574050b0e6c64d09e',
    role: 'finance-admin',
    displayName: 'Finance Officer 1',
    portalName: 'Finance Monitor Dashboard',
    canSwitchDashboards: false
  },
  {
    id: 'acc-finance-2',
    username: 'cts.finance2',
    passwordHash: '2482deaae1d4e569817f3f15e7ed2d72:d9c2679f1c289cb64fc787561a39ae5850b0bc0cdc0f144733fee72b8ab0417f',
    role: 'finance-admin',
    displayName: 'Finance Officer 2',
    portalName: 'Finance Monitor Dashboard',
    canSwitchDashboards: false
  },
  {
    id: 'acc-finance-3',
    username: 'cts.finance3',
    passwordHash: 'bd476051c47777d19fcf6973843668f0:d4cb8b55d5fdb3271ec8a79bfbd470afdc725fbea909c81e646ea59b3e57413a',
    role: 'finance-admin',
    displayName: 'Finance Officer 3',
    portalName: 'Finance Monitor Dashboard',
    canSwitchDashboards: false
  },

  // v. Management Executive Access (3 accounts)
  {
    id: 'acc-management-1',
    username: 'cts.management1',
    passwordHash: '5c8103f6ffca6b5832ff142e8b699c93:5c921616a08f7893ee1f7df9fb92587ffd99521a9270154f64abd47c0c259b40',
    role: 'management-admin',
    displayName: 'Management Executive 1',
    portalName: 'Management Executive Dashboard',
    canSwitchDashboards: false
  },
  {
    id: 'acc-management-2',
    username: 'cts.management2',
    passwordHash: '62c4b2e0655618e074d45f68204c3b65:9826263e88c1dc8f7e94375d1f054b862a7ad967c5b304095bc58c34bca11675',
    role: 'management-admin',
    displayName: 'Management Executive 2',
    portalName: 'Management Executive Dashboard',
    canSwitchDashboards: false
  },
  {
    id: 'acc-management-3',
    username: 'cts.management3',
    passwordHash: '2b72d628bd572616df989816e459c1dd:949f16ed2cd310f922ca819c9fe396047f219370429d9d1dbaa4d038e2873af3',
    role: 'management-admin',
    displayName: 'Management Executive 3',
    portalName: 'Management Executive Dashboard',
    canSwitchDashboards: false
  },

  // vi. Contractor Organization Portals (3 accounts per contractor)
  // Maribumi
  {
    id: 'acc-org-maribumi-1',
    username: 'maribumi1',
    passwordHash: '842718913709bb2b86055396def88dd2:27a9dd5180913c05c3926784c3e816cc19ea7939144d836bad0319d3a5d627c5',
    role: 'contractor-org:Maribumi',
    displayName: 'Maribumi Team 1',
    portalName: 'Maribumi Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Maribumi'
  },
  {
    id: 'acc-org-maribumi-2',
    username: 'maribumi2',
    passwordHash: 'dfde592f0b6d32330d23cbfe9f374c62:7183bf7e60387d72ee57163cf4d7d8cc674258b4318c9886f425e804f50b5182',
    role: 'contractor-org:Maribumi',
    displayName: 'Maribumi Team 2',
    portalName: 'Maribumi Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Maribumi'
  },
  {
    id: 'acc-org-maribumi-3',
    username: 'maribumi3',
    passwordHash: 'bb56e94b1927e7c1f2540e694cc97282:6b0b795327d48d529a160b654e24cedbc11129e54f8de76f95435318775ecb2b',
    role: 'contractor-org:Maribumi',
    displayName: 'Maribumi Team 3',
    portalName: 'Maribumi Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Maribumi'
  },
  // Fiberhome
  {
    id: 'acc-org-fiberhome-1',
    username: 'fiberhome1',
    passwordHash: '4696f12827ba43482e85ef99931c2943:4d6f9559cfc637dd490ada3bee9924ab5108aa99af5e20905e9408ddca756f66',
    role: 'contractor-org:Fiberhome',
    displayName: 'Fiberhome Team 1',
    portalName: 'Fiberhome Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Fiberhome'
  },
  {
    id: 'acc-org-fiberhome-2',
    username: 'fiberhome2',
    passwordHash: '102be87c2e8f2beabd1fa7cb57e5529c:6b1b602ebf5271a70f703b8c0a998ffb8300d65d15b8b77f1d2d7feba704b274',
    role: 'contractor-org:Fiberhome',
    displayName: 'Fiberhome Team 2',
    portalName: 'Fiberhome Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Fiberhome'
  },
  {
    id: 'acc-org-fiberhome-3',
    username: 'fiberhome3',
    passwordHash: 'ebad806e8e70768a0e1637a247148a71:9ac8cc86015ead89b1961adb11abf03ede00526653b3217c6eb0f35876038328',
    role: 'contractor-org:Fiberhome',
    displayName: 'Fiberhome Team 3',
    portalName: 'Fiberhome Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Fiberhome'
  },
  // Seri Pancar
  {
    id: 'acc-org-seripancar-1',
    username: 'seri.pancar1',
    passwordHash: 'f1ca255810dbd8f0b1a479b3686d624b:1815797620784c17f35352bc182a0c866ebf448502ecc7d6b1d6bf47ea4e9fa5',
    role: 'contractor-org:Seri Pancar',
    displayName: 'Seri Pancar Team 1',
    portalName: 'Seri Pancar Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Seri Pancar'
  },
  {
    id: 'acc-org-seripancar-2',
    username: 'seri.pancar2',
    passwordHash: 'da7190d11a247110765f29129add4bf2:9d72081ea1f53cbbb12d932c5a48aa6270bb07294c7c34b81e8b7fa4c0304e11',
    role: 'contractor-org:Seri Pancar',
    displayName: 'Seri Pancar Team 2',
    portalName: 'Seri Pancar Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Seri Pancar'
  },
  {
    id: 'acc-org-seripancar-3',
    username: 'seri.pancar3',
    passwordHash: '0756e4643051ab784addc26e56d05fa8:a693152b301b5943191e23bfaa3183014640b9ad250eafe844d0f076528ab60e',
    role: 'contractor-org:Seri Pancar',
    displayName: 'Seri Pancar Team 3',
    portalName: 'Seri Pancar Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Seri Pancar'
  },
  // Seri Yakin
  {
    id: 'acc-org-seriyakin-1',
    username: 'seri.yakin1',
    passwordHash: 'edd3fb0263af962a2fe6b1bd42f24284:2344e2c0b1edec8d74e038a326ce5165087690ef0e531dde106ff0f335d84e57',
    role: 'contractor-org:Seri Yakin',
    displayName: 'Seri Yakin Team 1',
    portalName: 'Seri Yakin Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Seri Yakin'
  },
  {
    id: 'acc-org-seriyakin-2',
    username: 'seri.yakin2',
    passwordHash: '90e755a6f13f4e3c1c75710894293e7c:4f425135eec6aa9cebfb67ab479beaddc637cd1d873a8db3176f4cc395531da9',
    role: 'contractor-org:Seri Yakin',
    displayName: 'Seri Yakin Team 2',
    portalName: 'Seri Yakin Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Seri Yakin'
  },
  {
    id: 'acc-org-seriyakin-3',
    username: 'seri.yakin3',
    passwordHash: '1de056f9220d76137ac09d651611cc8b:f24fda5bdadb78bf6ea41cc925d5e195884e5454d7644e8af42abaece176086c',
    role: 'contractor-org:Seri Yakin',
    displayName: 'Seri Yakin Team 3',
    portalName: 'Seri Yakin Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Seri Yakin'
  },
  // Huawei
  {
    id: 'acc-org-huawei-1',
    username: 'huawei1',
    passwordHash: '89759c1c804e8f5f4a91dd554cabb912:a1945ed35c7d44f2badfef013c620b491f8221796b8611e8e0692030541ef082',
    role: 'contractor-org:Huawei',
    displayName: 'Huawei Team 1',
    portalName: 'Huawei Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Huawei'
  },
  {
    id: 'acc-org-huawei-2',
    username: 'huawei2',
    passwordHash: '76478af36855f9708a2892ce737e80df:e593623a77e2fb5afd9f95f010a9b38bce65fa49c590f1b3b895941798cce61b',
    role: 'contractor-org:Huawei',
    displayName: 'Huawei Team 2',
    portalName: 'Huawei Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Huawei'
  },
  {
    id: 'acc-org-huawei-3',
    username: 'huawei3',
    passwordHash: 'cfec0d92f521b7010549699cbfe5bae4:c04c3f55f53d2235a8778a8f2dd9e46e653b0a90925f0434ddc3acc393dd966d',
    role: 'contractor-org:Huawei',
    displayName: 'Huawei Team 3',
    portalName: 'Huawei Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Huawei'
  },
  // Redhoway
  {
    id: 'acc-org-redhoway-1',
    username: 'redhoway1',
    passwordHash: 'dee98b80486f6f317438199fe14e0628:76a567faca62e1bedc89e9b452df6862a8dbf0680fc0f6618d324cea6999e591',
    role: 'contractor-org:Redhoway',
    displayName: 'Redhoway Team 1',
    portalName: 'Redhoway Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Redhoway'
  },
  {
    id: 'acc-org-redhoway-2',
    username: 'redhoway2',
    passwordHash: '066b7e110c8a4032ede96656cf65d8fa:e9bfb8bfbef6680965fb568526bdcf73150f22f9133d46d1d29f144e26373786',
    role: 'contractor-org:Redhoway',
    displayName: 'Redhoway Team 2',
    portalName: 'Redhoway Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Redhoway'
  },
  {
    id: 'acc-org-redhoway-3',
    username: 'redhoway3',
    passwordHash: '844c8335645ac18d4e88adebcfd32e81:9ead1cbbd2e12116b3123a9383ae83113f1976049ba8e07cf51a61f2f229b744',
    role: 'contractor-org:Redhoway',
    displayName: 'Redhoway Team 3',
    portalName: 'Redhoway Contractor Portal',
    canSwitchDashboards: false,
    contractorName: 'Redhoway'
  }
];

function hashPortalPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyScryptPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function loadServerPortalAccounts(): ServerPortalAccount[] {
  const accountMap = new Map<string, ServerPortalAccount>();
  for (const acc of DEFAULT_PORTAL_ACCOUNTS) {
    accountMap.set(acc.username.toLowerCase(), acc);
  }
  const envRaw = process.env.PORTAL_USERS_JSON?.trim();
  if (envRaw && envRaw.startsWith('[') && envRaw.endsWith(']')) {
    try {
      const parsed = JSON.parse(envRaw);
      if (Array.isArray(parsed)) {
        parsed.forEach((item, idx) => {
          if (
            item &&
            typeof item.username === 'string' &&
            item.username.trim() &&
            typeof item.role === 'string' &&
            item.role.trim() &&
            (typeof item.password === 'string' || typeof item.passwordHash === 'string')
          ) {
            const uname = item.username.trim().toLowerCase();
            const pwHash =
              typeof item.passwordHash === 'string' && item.passwordHash.includes(':')
                ? item.passwordHash
                : hashPortalPassword(String(item.password));
            accountMap.set(uname, {
              id: typeof item.id === 'string' ? item.id : `acc-env-${idx + 1}`,
              username: uname,
              passwordHash: pwHash,
              role: item.role.trim(),
              displayName:
                typeof item.displayName === 'string' && item.displayName.trim()
                  ? item.displayName.trim()
                  : uname,
              portalName:
                typeof item.portalName === 'string' && item.portalName.trim()
                  ? item.portalName.trim()
                  : 'CTS Project Dashboard',
              canSwitchDashboards: Boolean(item.canSwitchDashboards),
              contractorName:
                typeof item.contractorName === 'string' ? item.contractorName.trim() : undefined
            });
          }
        });
      }
    } catch {
      // Ignore malformed or placeholder PORTAL_USERS_JSON and use default salted-hash portal accounts
    }
  }
  return Array.from(accountMap.values());
}

const SERVER_PORTAL_ACCOUNTS = loadServerPortalAccounts();

export function signPortalToken(payload: SignedPortalTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', PORTAL_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyPortalToken(token: string): SignedPortalTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;
  const expectedSig = crypto
    .createHmac('sha256', PORTAL_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedPortalTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// Per-IP login attempt rate limiter (25 attempts per 15 min per warm instance)
const loginAttemptBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(ipKey: string): boolean {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const existing = loginAttemptBuckets.get(ipKey);
  if (!existing || now > existing.resetAt) {
    loginAttemptBuckets.set(ipKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= 25) {
    return false;
  }
  existing.count += 1;
  return true;
}

export function handlePortalLogin(
  body: { username?: unknown; password?: unknown; keepSignedIn?: unknown } | null | undefined,
  ipKey: string
): { status: number; body: Record<string, unknown> } {
  if (!checkLoginRateLimit(ipKey || 'unknown')) {
    return {
      status: 429,
      body: {
        error: 'Too many sign-in attempts. Please wait a few minutes and try again.'
      }
    };
  }

  const { username, password, keepSignedIn } = body || {};
  const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password.trim() : '';

  if (!cleanUsername || !cleanPassword) {
    return {
      status: 400,
      body: { error: 'Please enter both your username and password.' }
    };
  }

  const matched = SERVER_PORTAL_ACCOUNTS.find((acc) => acc.username === cleanUsername);
  if (!matched || !verifyScryptPassword(cleanPassword, matched.passwordHash)) {
    return {
      status: 401,
      body: { error: 'Invalid username or password. Please verify your portal credentials.' }
    };
  }

  const now = Date.now();
  const ttlMs = keepSignedIn ? 7 * 24 * 60 * 60 * 1000 : 8 * 60 * 60 * 1000;
  const loggedInAt = new Date(now).toISOString();
  const tokenPayload: SignedPortalTokenPayload = {
    accountId: matched.id,
    role: matched.role,
    username: matched.username,
    displayName: matched.displayName,
    portalName: matched.portalName,
    canSwitchDashboards: matched.canSwitchDashboards,
    contractorName: matched.contractorName,
    authMethod: 'portal-password',
    loggedInAt,
    iat: now,
    exp: now + ttlMs
  };

  const token = signPortalToken(tokenPayload);
  const session: PortalSessionResponse = {
    accountId: matched.id,
    role: matched.role,
    username: matched.username,
    displayName: matched.displayName,
    portalName: matched.portalName,
    canSwitchDashboards: matched.canSwitchDashboards,
    contractorName: matched.contractorName,
    authMethod: 'portal-password',
    loggedInAt
  };

  const firebaseBridge: PortalFirebaseBridgeCredentials = {
    email: getPortalFirebaseEmail(matched.username),
    password: derivePortalFirebasePassword(matched)
  };

  return {
    status: 200,
    body: { token, session, firebaseBridge }
  };
}

export function getPortalFirebaseEmail(username: string): string {
  const clean = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${clean}@cts-portal.app`;
}

export function derivePortalFirebasePassword(account: ServerPortalAccount): string {
  const bridgeSecret = process.env.PORTAL_FIREBASE_BRIDGE_SECRET?.trim() || '';
  const digest = bridgeSecret
    ? crypto
        .createHmac('sha256', bridgeSecret)
        .update(`${account.id}:${account.username}:${account.passwordHash}`)
        .digest('base64url')
    : crypto
        .createHash('sha256')
        .update(`${account.id}:${account.username}:${account.passwordHash}`)
        .digest('base64url');
  return `CtsFb#${digest.slice(0, 26)}`;
}

export async function handlePortalProvisionRequest(
  authHeader: string | null | undefined
): Promise<{ status: number; body: Record<string, unknown> }> {
  const header = authHeader || '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!idToken || idToken.length < 20) {
    return { status: 401, body: { error: 'Missing Firebase Master Admin authentication token.' } };
  }

  const apiKey = typeof firebaseConfig.apiKey === 'string' ? firebaseConfig.apiKey.trim() : '';
  if (!apiKey) {
    return { status: 500, body: { error: 'Firebase API configuration is missing on the server.' } };
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      }
    );

    if (!lookupRes.ok) {
      return { status: 401, body: { error: 'Invalid or expired Firebase ID token.' } };
    }

    const lookupData = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const verifiedUser = lookupData.users?.[0];
    const verifiedEmail = (verifiedUser?.email || '').trim().toLowerCase();

    if (!verifiedUser?.emailVerified || verifiedEmail !== BOOTSTRAPPED_ADMIN_EMAIL) {
      return {
        status: 403,
        body: {
          error: `Only the verified Master Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) can activate portal accounts in Firebase.`
        }
      };
    }

    const accounts: PortalProvisionAccountItem[] = SERVER_PORTAL_ACCOUNTS.map((acc) => ({
      accountId: acc.id,
      username: acc.username,
      displayName: acc.displayName,
      portalRole: acc.role,
      accessRole: acc.contractorName ? 'contractor' : 'master_admin',
      contractor: acc.contractorName || '',
      firebaseEmail: getPortalFirebaseEmail(acc.username),
      firebasePassword: derivePortalFirebasePassword(acc)
    }));

    return {
      status: 200,
      body: { accounts }
    };
  } catch {
    return {
      status: 500,
      body: { error: 'Unable to verify Master Admin token with Firebase Auth.' }
    };
  }
}

export function handlePortalSessionCheck(
  authHeader: string | null | undefined
): { status: number; body: Record<string, unknown> } {
  const header = authHeader || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!bearer) {
    return { status: 401, body: { error: 'Not authenticated.' } };
  }
  const verified = verifyPortalToken(bearer);
  if (!verified) {
    return { status: 401, body: { error: 'Session expired or invalid.' } };
  }
  const session: PortalSessionResponse = {
    accountId: verified.accountId,
    role: verified.role,
    username: verified.username,
    displayName: verified.displayName,
    portalName: verified.portalName,
    canSwitchDashboards: verified.canSwitchDashboards,
    contractorName: verified.contractorName,
    authMethod: 'portal-password',
    loggedInAt: verified.loggedInAt
  };
  return { status: 200, body: { session } };
}
