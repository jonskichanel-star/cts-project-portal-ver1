import { ProjectType } from '../types';

export interface ProjectTypeMeta {
  type: ProjectType;
  prefix: string;
  label: string;
  badgeClass: string;
  dotColor: string;
  hexColor?: string;
  description: string;
}

export const PROJECT_TYPES_LIST: ProjectType[] = [
  'Jendela',
  'POP Island',
  'POP2',
  'KKOM Protection',
  'Relocation',
  'BAU',
  'FTTx',
  'UM5G'
];

export const ALL_PROJECT_TYPES = PROJECT_TYPES_LIST;

const CUSTOM_PROJECT_TYPES_STORAGE_KEY = 'cts_custom_project_types_v1';

const CUSTOM_TYPE_COLOR_PALETTE = [
  {
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-300 ring-sky-200',
    dotColor: 'bg-sky-500',
    hexColor: '#0284c7'
  },
  {
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-300 ring-teal-200',
    dotColor: 'bg-teal-500',
    hexColor: '#0d9488'
  },
  {
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-300 ring-violet-200',
    dotColor: 'bg-violet-500',
    hexColor: '#7c3aed'
  },
  {
    badgeClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-300 ring-fuchsia-200',
    dotColor: 'bg-fuchsia-500',
    hexColor: '#c026d3'
  },
  {
    badgeClass: 'bg-lime-50 text-lime-800 border-lime-300 ring-lime-200',
    dotColor: 'bg-lime-600',
    hexColor: '#65a30d'
  }
];

export type SabahDivision = 'West Coast' | 'Interior' | 'Kudat' | 'Sandakan' | 'Tawau';

export const SABAH_DISTRICTS_BY_DIVISION: Record<SabahDivision, string[]> = {
  'West Coast': ['Kota Kinabalu', 'Penampang', 'Putatan', 'Tuaran', 'Papar', 'Kota Belud', 'Ranau'],
  'Interior': ['Keningau', 'Tambunan', 'Tenom', 'Nabawan', 'Beaufort', 'Kuala Penyu', 'Sipitang'],
  'Kudat': ['Kudat', 'Kota Marudu', 'Pitas'],
  'Sandakan': ['Sandakan', 'Kinabatangan', 'Beluran', 'Telupid', 'Tongod'],
  'Tawau': ['Tawau', 'Lahad Datu', 'Semporna', 'Kunak', 'Kalabakan']
};

export const ALL_SABAH_DISTRICTS: string[] = [
  'Kota Kinabalu', 'Penampang', 'Putatan', 'Tuaran', 'Papar', 'Kota Belud', 'Ranau',
  'Keningau', 'Tambunan', 'Tenom', 'Nabawan', 'Beaufort', 'Kuala Penyu', 'Sipitang',
  'Kudat', 'Kota Marudu', 'Pitas',
  'Sandakan', 'Kinabatangan', 'Beluran', 'Telupid', 'Tongod',
  'Tawau', 'Lahad Datu', 'Semporna', 'Kunak', 'Kalabakan'
];

export const PROJECT_TYPE_METAS: Record<string, ProjectTypeMeta> = {
  'Jendela': {
    type: 'Jendela',
    prefix: 'JND',
    label: 'Jendela',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-300 ring-emerald-200',
    dotColor: 'bg-emerald-500',
    hexColor: '#059669',
    description: 'Jalinan Digital Negara national fiber & wireless coverage rollout'
  },
  'POP Island': {
    type: 'POP Island',
    prefix: 'POPI',
    label: 'POP Island',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-300 ring-cyan-200',
    dotColor: 'bg-cyan-500',
    hexColor: '#06b6d4',
    description: 'Point of Presence for Sabah island communities & offshore hubs'
  },
  'POP2': {
    type: 'POP2',
    prefix: 'POP2',
    label: 'POP2',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-300 ring-indigo-200',
    dotColor: 'bg-indigo-500',
    hexColor: '#2563eb',
    description: 'Point of Presence Phase 2 inland fiber aggregation hubs'
  },
  'KKOM Protection': {
    type: 'KKOM Protection',
    prefix: 'KKOM',
    label: 'KKOM Protection',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300 ring-amber-200',
    dotColor: 'bg-amber-500',
    hexColor: '#dc2626',
    description: 'Ministry & critical telco infrastructure protection monitoring'
  },
  'Relocation': {
    type: 'Relocation',
    prefix: 'RELO',
    label: 'Relocation',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-300 ring-orange-200',
    dotColor: 'bg-orange-500',
    hexColor: '#d97706',
    description: 'Utility relocation, road-widening fiber shift & pole realignment'
  },
  'BAU': {
    type: 'BAU',
    prefix: 'BAU',
    label: 'BAU',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300 ring-slate-200',
    dotColor: 'bg-slate-500',
    hexColor: '#64748b',
    description: 'Business As Usual routine maintenance, extension & civil works'
  },
  'FTTx': {
    type: 'FTTx',
    prefix: 'FTTX',
    label: 'FTTx',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-300 ring-purple-200',
    dotColor: 'bg-purple-500',
    hexColor: '#7c3aed',
    description: 'Fiber-To-The-Home / Building high-speed broadband last mile'
  },
  'UM5G': {
    type: 'UM5G',
    prefix: 'UM5G',
    label: 'UM5G',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-300 ring-rose-200',
    dotColor: 'bg-rose-500',
    hexColor: '#ec4899',
    description: 'Ultra Mobile 5G macro towers & small cell fiber backhaul'
  }
};

export function derivePrefixFromTypeName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!cleaned) return 'CTS';
  return cleaned.slice(0, 4);
}

export function loadCustomProjectTypes(): ProjectTypeMeta[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PROJECT_TYPES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomProjectTypes(list: ProjectTypeMeta[]): void {
  try {
    localStorage.setItem(CUSTOM_PROJECT_TYPES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function addCustomProjectType(input: {
  name: string;
  prefix?: string;
  description?: string;
}): { meta: ProjectTypeMeta; allTypes: string[]; added: boolean } {
  const trimmedName = input.name.trim();
  const existingCustom = loadCustomProjectTypes();
  const builtInMatch = PROJECT_TYPES_LIST.find(
    (t) => t.toLowerCase() === trimmedName.toLowerCase()
  );
  if (builtInMatch) {
    return {
      meta: PROJECT_TYPE_METAS[builtInMatch],
      allTypes: getAllProjectTypes(),
      added: false
    };
  }

  const customMatch = existingCustom.find(
    (c) => c.type.toLowerCase() === trimmedName.toLowerCase()
  );
  if (customMatch) {
    return {
      meta: customMatch,
      allTypes: getAllProjectTypes(),
      added: false
    };
  }

  const palette = CUSTOM_TYPE_COLOR_PALETTE[existingCustom.length % CUSTOM_TYPE_COLOR_PALETTE.length];
  const prefix = (input.prefix?.trim() || derivePrefixFromTypeName(trimmedName))
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'CTS';

  const newMeta: ProjectTypeMeta = {
    type: trimmedName,
    prefix,
    label: trimmedName,
    badgeClass: palette.badgeClass,
    dotColor: palette.dotColor,
    hexColor: palette.hexColor,
    description: input.description?.trim() || `Custom project category: ${trimmedName}`
  };

  const nextCustom = [...existingCustom, newMeta];
  saveCustomProjectTypes(nextCustom);

  return {
    meta: newMeta,
    allTypes: getAllProjectTypes(),
    added: true
  };
}

export function getAllProjectTypes(extraProjectTypes: Array<string | undefined> = []): string[] {
  const custom = loadCustomProjectTypes().map((c) => c.type);
  const seen = new Set<string>();
  const result: string[] = [];

  [...PROJECT_TYPES_LIST, ...custom, ...extraProjectTypes].forEach((item) => {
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

export function getProjectTypeMeta(type?: string): ProjectTypeMeta {
  if (!type) {
    return PROJECT_TYPE_METAS['KKOM Protection'];
  }
  if (PROJECT_TYPE_METAS[type]) {
    return PROJECT_TYPE_METAS[type];
  }
  const custom = loadCustomProjectTypes().find(
    (c) => c.type.toLowerCase() === type.toLowerCase()
  );
  if (custom) {
    return custom;
  }
  const palette = CUSTOM_TYPE_COLOR_PALETTE[type.length % CUSTOM_TYPE_COLOR_PALETTE.length];
  return {
    type,
    prefix: derivePrefixFromTypeName(type),
    label: type,
    badgeClass: palette.badgeClass,
    dotColor: palette.dotColor,
    hexColor: palette.hexColor,
    description: `Custom project category: ${type}`
  };
}

/**
 * Generate a project code tailored to the project type and optionally district abbreviation
 */
export function generateProjectCode(type: ProjectType, district?: string): string {
  const meta = getProjectTypeMeta(type);
  const prefix = meta ? meta.prefix : 'TC';
  const randomSerial = Math.floor(100 + Math.random() * 900);
  
  if (district) {
    // Generate clean district code, e.g. "Kota Kinabalu" -> "KK", "Sandakan" -> "SDK", "Tawau" -> "TWU"
    const distCode = getDistrictCode(district);
    return `${prefix}-${distCode}-${randomSerial}`;
  }
  
  return `${prefix}-SBH-${randomSerial}`;
}

function getDistrictCode(district: string): string {
  const map: Record<string, string> = {
    'Kota Kinabalu': 'KK',
    'Penampang': 'PNP',
    'Putatan': 'PTN',
    'Tuaran': 'TRN',
    'Papar': 'PPR',
    'Kota Belud': 'KBD',
    'Ranau': 'RNU',
    'Sandakan': 'SDK',
    'Kinabatangan': 'KBT',
    'Beluran': 'BLR',
    'Telupid': 'TPD',
    'Tongod': 'TGD',
    'Tawau': 'TWU',
    'Lahad Datu': 'LDU',
    'Semporna': 'SMP',
    'Kunak': 'KNK',
    'Kalabakan': 'KLB',
    'Keningau': 'KGU',
    'Tambunan': 'TBN',
    'Tenom': 'TNM',
    'Nabawan': 'NBW',
    'Beaufort': 'BFT',
    'Kuala Penyu': 'KPY',
    'Sipitang': 'SPT',
    'Kudat': 'KDT',
    'Kota Marudu': 'KMD',
    'Pitas': 'PTS'
  };

  return map[district] || 'SBH';
}
