export const CONTRACTOR_CHOICES = [
  'Maribumi',
  'Fiberhome',
  'Seri Pancar',
  'Seri Yakin',
  'Huawei',
  'Redhoway'
] as const;

export type ContractorChoice = typeof CONTRACTOR_CHOICES[number] | (string & {});

export const CONTRACTOR_BADGES: Record<string, string> = {
  'Maribumi': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Fiberhome': 'bg-blue-50 text-blue-800 border-blue-200',
  'Seri Pancar': 'bg-purple-50 text-purple-800 border-purple-200',
  'Seri Yakin': 'bg-amber-50 text-amber-800 border-amber-200',
  'Huawei': 'bg-rose-50 text-rose-800 border-rose-200',
  'Redhoway': 'bg-cyan-50 text-cyan-800 border-cyan-200',
};

export function isSameContractor(a?: string | null, b?: string | null): boolean {
  const left = (a || '').trim().toLowerCase();
  const right = (b || '').trim().toLowerCase();
  return Boolean(left) && left === right;
}

const CUSTOM_CONTRACTORS_STORAGE_KEY = 'cts_custom_contractors_v1';

const CUSTOM_CONTRACTOR_BADGE_CLASSES = [
  'bg-cyan-50 text-cyan-800 border-cyan-200',
  'bg-indigo-50 text-indigo-800 border-indigo-200',
  'bg-teal-50 text-teal-800 border-teal-200',
  'bg-orange-50 text-orange-800 border-orange-200',
  'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200'
];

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
  if (CONTRACTOR_BADGES[name]) {
    return CONTRACTOR_BADGES[name];
  }
  const matchedKey = Object.keys(CONTRACTOR_BADGES).find(
    (k) => k.toLowerCase() === (name || '').trim().toLowerCase()
  );
  if (matchedKey) {
    return CONTRACTOR_BADGES[matchedKey];
  }
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % CUSTOM_CONTRACTOR_BADGE_CLASSES.length;
  }
  return CUSTOM_CONTRACTOR_BADGE_CLASSES[Math.abs(hash) % CUSTOM_CONTRACTOR_BADGE_CLASSES.length];
}

