export const CONTRACTOR_CHOICES = [
  'Maribumi',
  'Fiberhome',
  'Seri Pancar',
  'Seri Yakin',
  'Huawei',
  'Redhoway'
] as const;

export type ContractorChoice = typeof CONTRACTOR_CHOICES[number] | (string & {});

export interface ContractorTheme {
  name: string;
  colorLabel: string;
  /** Primary vibrant hex for bar charts, progress fills, and highlights */
  hex: string;
  /** Secondary lighter hex for dual-series bar charts (e.g. CTS Target RFS vs Actual) */
  hexLight: string;
  /** Deeper shade hex for bar chart value labels and high-contrast text */
  hexDark: string;
  /** Subtle tint hex for soft surface highlights */
  hexSoft: string;
  /** Light-mode pill/badge classes used across tables, cards, and modals */
  badgeClass: string;
  /** Small color indicator dot class */
  dotClass: string;
  /** Progress bar fill class */
  barClass: string;
  /** Contractor Portal workspace header gradient + border classes */
  bannerClass: string;
  /** Contractor Portal header subtitle text class */
  bannerSubtextClass: string;
  /** Contractor Portal primary white button text & hover class */
  bannerActionClass: string;
  /** Contractor Portal accent icon class on light surfaces */
  iconClass: string;
  /** Login page circular logo ring class */
  loginRingClass: string;
  /** Login page selected button classes */
  loginSelectedClass: string;
  /** Login page unselected hover classes */
  loginHoverClass: string;
  /** Login page selected checkmark & eyebrow accent class */
  loginAccentTextClass: string;
  /** Login page primary Sign In CTA button classes */
  loginCtaClass: string;
  /** Navbar & switcher active dark-glass highlight classes */
  navActiveClass: string;
  /** Light-mode card/row active ring & border highlight classes */
  highlightBorderClass: string;
  /** Light-mode subtle card hover border class */
  hoverBorderClass: string;
}

export const CONTRACTOR_THEMES: Record<string, ContractorTheme> = {
  Maribumi: {
    name: 'Maribumi',
    colorLabel: 'Green',
    hex: '#16a34a',
    hexLight: '#4ade80',
    hexDark: '#15803d',
    hexSoft: '#f0fdf4',
    badgeClass: 'bg-green-50 text-green-800 border-green-300',
    dotClass: 'bg-green-600',
    barClass: 'bg-green-600',
    bannerClass: 'from-green-700 via-emerald-700 to-green-800 border-green-400/45',
    bannerSubtextClass: 'text-green-50',
    bannerActionClass: 'text-green-800 hover:bg-green-50',
    iconClass: 'text-green-600',
    loginRingClass: 'ring-green-400/85',
    loginSelectedClass: 'border-green-400 bg-green-500/20 ring-1 ring-green-400/50 shadow-lg',
    loginHoverClass: 'hover:border-green-400/55 hover:bg-green-500/10',
    loginAccentTextClass: 'text-green-300',
    loginCtaClass: 'bg-green-500 hover:bg-green-400 active:bg-green-600 text-slate-950',
    navActiveClass: 'bg-green-500/20 border-green-400/55 text-white',
    highlightBorderClass: 'border-green-500 ring-2 ring-green-200',
    hoverBorderClass: 'hover:border-green-400'
  },
  Fiberhome: {
    name: 'Fiberhome',
    colorLabel: 'Orange',
    hex: '#ea580c',
    hexLight: '#fb923c',
    hexDark: '#c2410c',
    hexSoft: '#fff7ed',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-300',
    dotClass: 'bg-orange-500',
    barClass: 'bg-orange-500',
    bannerClass: 'from-orange-600 via-amber-600 to-orange-700 border-orange-400/45',
    bannerSubtextClass: 'text-orange-50',
    bannerActionClass: 'text-orange-800 hover:bg-orange-50',
    iconClass: 'text-orange-600',
    loginRingClass: 'ring-orange-400/85',
    loginSelectedClass: 'border-orange-400 bg-orange-500/20 ring-1 ring-orange-400/50 shadow-lg',
    loginHoverClass: 'hover:border-orange-400/55 hover:bg-orange-500/10',
    loginAccentTextClass: 'text-orange-300',
    loginCtaClass: 'bg-orange-500 hover:bg-orange-400 active:bg-orange-600 text-slate-950',
    navActiveClass: 'bg-orange-500/20 border-orange-400/55 text-white',
    highlightBorderClass: 'border-orange-500 ring-2 ring-orange-200',
    hoverBorderClass: 'hover:border-orange-400'
  },
  'Seri Pancar': {
    name: 'Seri Pancar',
    colorLabel: 'Blue',
    hex: '#2563eb',
    hexLight: '#60a5fa',
    hexDark: '#1d4ed8',
    hexSoft: '#eff6ff',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-300',
    dotClass: 'bg-blue-600',
    barClass: 'bg-blue-600',
    bannerClass: 'from-blue-700 via-blue-600 to-indigo-700 border-blue-400/45',
    bannerSubtextClass: 'text-blue-50',
    bannerActionClass: 'text-blue-800 hover:bg-blue-50',
    iconClass: 'text-blue-600',
    loginRingClass: 'ring-blue-400/85',
    loginSelectedClass: 'border-blue-400 bg-blue-500/20 ring-1 ring-blue-400/50 shadow-lg',
    loginHoverClass: 'hover:border-blue-400/55 hover:bg-blue-500/10',
    loginAccentTextClass: 'text-blue-300',
    loginCtaClass: 'bg-blue-500 hover:bg-blue-400 active:bg-blue-600 text-white',
    navActiveClass: 'bg-blue-500/20 border-blue-400/55 text-white',
    highlightBorderClass: 'border-blue-500 ring-2 ring-blue-200',
    hoverBorderClass: 'hover:border-blue-400'
  },
  Redhoway: {
    name: 'Redhoway',
    colorLabel: 'Red',
    hex: '#dc2626',
    hexLight: '#ef4444',
    hexDark: '#b91c1c',
    hexSoft: '#fef2f2',
    badgeClass: 'bg-red-100 text-red-900 border-red-400',
    dotClass: 'bg-red-600',
    barClass: 'bg-red-600',
    bannerClass: 'from-red-700 via-red-600 to-red-800 border-red-400/50',
    bannerSubtextClass: 'text-red-50',
    bannerActionClass: 'text-red-800 hover:bg-red-50',
    iconClass: 'text-red-600',
    loginRingClass: 'ring-red-500/90',
    loginSelectedClass: 'border-red-500 bg-red-600/22 ring-1 ring-red-400/60 shadow-lg',
    loginHoverClass: 'hover:border-red-400/60 hover:bg-red-500/12',
    loginAccentTextClass: 'text-red-300',
    loginCtaClass: 'bg-red-600 hover:bg-red-500 active:bg-red-700 text-white',
    navActiveClass: 'bg-red-600/22 border-red-400/60 text-white',
    highlightBorderClass: 'border-red-600 ring-2 ring-red-200',
    hoverBorderClass: 'hover:border-red-400'
  },
  Huawei: {
    name: 'Huawei',
    colorLabel: 'Soft Red',
    hex: '#fb7185',
    hexLight: '#fda4af',
    hexDark: '#e11d48',
    hexSoft: '#fff1f2',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-400',
    barClass: 'bg-rose-400',
    bannerClass: 'from-rose-400 via-rose-500 to-rose-400 border-rose-300/55',
    bannerSubtextClass: 'text-rose-50',
    bannerActionClass: 'text-rose-700 hover:bg-rose-50',
    iconClass: 'text-rose-500',
    loginRingClass: 'ring-rose-300/85',
    loginSelectedClass: 'border-rose-300 bg-rose-400/20 ring-1 ring-rose-300/55 shadow-lg',
    loginHoverClass: 'hover:border-rose-300/55 hover:bg-rose-400/10',
    loginAccentTextClass: 'text-rose-200',
    loginCtaClass: 'bg-rose-400 hover:bg-rose-300 active:bg-rose-500 text-slate-950',
    navActiveClass: 'bg-rose-400/20 border-rose-300/55 text-white',
    highlightBorderClass: 'border-rose-400 ring-2 ring-rose-200',
    hoverBorderClass: 'hover:border-rose-300'
  },
  'Seri Yakin': {
    name: 'Seri Yakin',
    colorLabel: 'Grey',
    hex: '#64748b',
    hexLight: '#94a3b8',
    hexDark: '#475569',
    hexSoft: '#f8fafc',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-500',
    barClass: 'bg-slate-500',
    bannerClass: 'from-slate-600 via-slate-700 to-slate-800 border-slate-400/45',
    bannerSubtextClass: 'text-slate-100',
    bannerActionClass: 'text-slate-800 hover:bg-slate-100',
    iconClass: 'text-slate-600',
    loginRingClass: 'ring-slate-400/85',
    loginSelectedClass: 'border-slate-300 bg-slate-400/22 ring-1 ring-slate-300/55 shadow-lg',
    loginHoverClass: 'hover:border-slate-300/55 hover:bg-slate-400/12',
    loginAccentTextClass: 'text-slate-200',
    loginCtaClass: 'bg-slate-300 hover:bg-slate-200 active:bg-slate-400 text-slate-950',
    navActiveClass: 'bg-slate-400/22 border-slate-300/55 text-white',
    highlightBorderClass: 'border-slate-500 ring-2 ring-slate-200',
    hoverBorderClass: 'hover:border-slate-400'
  }
};

const FALLBACK_CUSTOM_THEMES: ContractorTheme[] = [
  {
    name: 'Custom',
    colorLabel: 'Teal',
    hex: '#0d9488',
    hexLight: '#2dd4bf',
    hexDark: '#0f766e',
    hexSoft: '#f0fdfa',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-300',
    dotClass: 'bg-teal-600',
    barClass: 'bg-teal-600',
    bannerClass: 'from-teal-700 via-teal-600 to-cyan-700 border-teal-400/45',
    bannerSubtextClass: 'text-teal-50',
    bannerActionClass: 'text-teal-800 hover:bg-teal-50',
    iconClass: 'text-teal-600',
    loginRingClass: 'ring-teal-400/80',
    loginSelectedClass: 'border-teal-400 bg-teal-500/20 ring-1 ring-teal-400/50 shadow-lg',
    loginHoverClass: 'hover:border-teal-400/50 hover:bg-teal-500/10',
    loginAccentTextClass: 'text-teal-300',
    loginCtaClass: 'bg-teal-500 hover:bg-teal-400 active:bg-teal-600 text-slate-950',
    navActiveClass: 'bg-teal-500/20 border-teal-400/55 text-white',
    highlightBorderClass: 'border-teal-500 ring-2 ring-teal-200',
    hoverBorderClass: 'hover:border-teal-400'
  },
  {
    name: 'Custom',
    colorLabel: 'Violet',
    hex: '#7c3aed',
    hexLight: '#a78bfa',
    hexDark: '#6d28d9',
    hexSoft: '#f5f3ff',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-300',
    dotClass: 'bg-violet-600',
    barClass: 'bg-violet-600',
    bannerClass: 'from-violet-700 via-purple-700 to-violet-800 border-violet-400/45',
    bannerSubtextClass: 'text-violet-50',
    bannerActionClass: 'text-violet-800 hover:bg-violet-50',
    iconClass: 'text-violet-600',
    loginRingClass: 'ring-violet-400/80',
    loginSelectedClass: 'border-violet-400 bg-violet-500/20 ring-1 ring-violet-400/50 shadow-lg',
    loginHoverClass: 'hover:border-violet-400/50 hover:bg-violet-500/10',
    loginAccentTextClass: 'text-violet-300',
    loginCtaClass: 'bg-violet-500 hover:bg-violet-400 active:bg-violet-600 text-white',
    navActiveClass: 'bg-violet-500/20 border-violet-400/55 text-white',
    highlightBorderClass: 'border-violet-500 ring-2 ring-violet-200',
    hoverBorderClass: 'hover:border-violet-400'
  },
  {
    name: 'Custom',
    colorLabel: 'Cyan',
    hex: '#0891b2',
    hexLight: '#22d3ee',
    hexDark: '#0e7490',
    hexSoft: '#ecfeff',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-300',
    dotClass: 'bg-cyan-600',
    barClass: 'bg-cyan-600',
    bannerClass: 'from-cyan-700 via-sky-700 to-cyan-800 border-cyan-400/45',
    bannerSubtextClass: 'text-cyan-50',
    bannerActionClass: 'text-cyan-800 hover:bg-cyan-50',
    iconClass: 'text-cyan-600',
    loginRingClass: 'ring-cyan-400/80',
    loginSelectedClass: 'border-cyan-400 bg-cyan-500/20 ring-1 ring-cyan-400/50 shadow-lg',
    loginHoverClass: 'hover:border-cyan-400/50 hover:bg-cyan-500/10',
    loginAccentTextClass: 'text-cyan-300',
    loginCtaClass: 'bg-cyan-500 hover:bg-cyan-400 active:bg-cyan-600 text-slate-950',
    navActiveClass: 'bg-cyan-500/20 border-cyan-400/55 text-white',
    highlightBorderClass: 'border-cyan-500 ring-2 ring-cyan-200',
    hoverBorderClass: 'hover:border-cyan-400'
  }
];

export const CONTRACTOR_BADGES: Record<string, string> = {
  Maribumi: CONTRACTOR_THEMES.Maribumi.badgeClass,
  Fiberhome: CONTRACTOR_THEMES.Fiberhome.badgeClass,
  'Seri Pancar': CONTRACTOR_THEMES['Seri Pancar'].badgeClass,
  'Seri Yakin': CONTRACTOR_THEMES['Seri Yakin'].badgeClass,
  Huawei: CONTRACTOR_THEMES.Huawei.badgeClass,
  Redhoway: CONTRACTOR_THEMES.Redhoway.badgeClass
};

export function getContractorTheme(name?: string | null): ContractorTheme {
  const clean = (name || '').trim();
  if (!clean) {
    return CONTRACTOR_THEMES['Seri Yakin'];
  }
  if (CONTRACTOR_THEMES[clean]) {
    return CONTRACTOR_THEMES[clean];
  }
  const lower = clean.toLowerCase();
  const matchedKey = Object.keys(CONTRACTOR_THEMES).find((k) => k.toLowerCase() === lower);
  if (matchedKey) {
    return CONTRACTOR_THEMES[matchedKey];
  }
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % FALLBACK_CUSTOM_THEMES.length;
  }
  return FALLBACK_CUSTOM_THEMES[Math.abs(hash) % FALLBACK_CUSTOM_THEMES.length];
}

export function getContractorChartHex(name?: string | null): string {
  return getContractorTheme(name).hex;
}

export function isSameContractor(a?: string | null, b?: string | null): boolean {
  const left = (a || '').trim().toLowerCase();
  const right = (b || '').trim().toLowerCase();
  return Boolean(left) && left === right;
}

const CUSTOM_CONTRACTORS_STORAGE_KEY = 'cts_custom_contractors_v1';

export function loadCustomContractors(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CONTRACTORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

export function saveCustomContractors(list: string[]): void {
  try {
    localStorage.setItem(CUSTOM_CONTRACTORS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function addCustomContractor(name: string): { contractorName: string; allContractors: string[]; added: boolean } {
  const trimmed = name.trim();
  const builtInMatch = CONTRACTOR_CHOICES.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (builtInMatch) {
    return { contractorName: builtInMatch, allContractors: getAllContractors(), added: false };
  }

  const existingCustom = loadCustomContractors();
  const customMatch = existingCustom.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (customMatch) {
    return { contractorName: customMatch, allContractors: getAllContractors(), added: false };
  }

  const nextCustom = [...existingCustom, trimmed];
  saveCustomContractors(nextCustom);

  return {
    contractorName: trimmed,
    allContractors: getAllContractors(),
    added: true
  };
}

export function getAllContractors(extraContractors: Array<string | undefined> = []): string[] {
  const custom = loadCustomContractors();
  const seen = new Set<string>();
  const result: string[] = [];

  [...CONTRACTOR_CHOICES, ...custom, ...extraContractors].forEach((item) => {
    const clean = (item || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  });

  return result;
}

export function getContractorBadgeClass(name: string): string {
  return getContractorTheme(name).badgeClass;
}
