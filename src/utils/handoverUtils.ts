import { HandoverDocumentItem, StandardHandoverCategory, TelecomProject } from '../types';

export interface StandardHandoverMeta {
  roman: string;
  category: StandardHandoverCategory;
  shortLabel: string;
  hint: string;
}

export const STANDARD_HANDOVER_CATEGORIES: StandardHandoverMeta[] = [
  {
    roman: 'i.',
    category: 'As-Built Drawing (ABD)',
    shortLabel: 'ABD',
    hint: 'As-Built Civil & Fiber Route Drawing (PDF, DWG, DXF, Image)'
  },
  {
    roman: 'ii.',
    category: 'SLD',
    shortLabel: 'SLD',
    hint: 'Single Line Diagram / Schematic Splice Allocation (PDF, DWG, Image)'
  },
  {
    roman: 'iii.',
    category: 'OTDR Result',
    shortLabel: 'OTDR',
    hint: 'Bi-directional Optical Time-Domain Reflectometer Trace & PDF Report'
  },
  {
    roman: 'iv.',
    category: 'Power Meter Result',
    shortLabel: 'Power Meter',
    hint: 'Optical Power Meter Insertion Loss Measurement Sheet (PDF, XLSX, CSV)'
  },
  {
    roman: 'v.',
    category: 'GIS Data',
    shortLabel: 'GIS Data',
    hint: 'As-Built GPS Coordinates, KML / KMZ / Shapefile / GeoJSON Package'
  }
];

export const MAX_INLINE_FILE_BYTES = 1.5 * 1024 * 1024; // 1.5 MB for localStorage safety

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readFileAsDataUrlSafe(file: File): Promise<{ dataUrl?: string; oversized: boolean }> {
  return new Promise((resolve) => {
    if (file.size > MAX_INLINE_FILE_BYTES) {
      resolve({ dataUrl: undefined, oversized: true });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      resolve({ dataUrl: (ev.target?.result as string) || undefined, oversized: false });
    };
    reader.onerror = () => {
      resolve({ dataUrl: undefined, oversized: false });
    };
    reader.readAsDataURL(file);
  });
}

export interface ProjectHandoverSummary {
  totalDocuments: number;
  uploadedStandardCount: number;
  totalStandardCount: number;
  customOtherCount: number;
  standardCategoryCounts: Record<StandardHandoverCategory, number>;
  otherDocuments: HandoverDocumentItem[];
  isAllStandardComplete: boolean;
}

export function computeHandoverSummary(project: TelecomProject): ProjectHandoverSummary {
  const docs = project.handoverDocuments || [];
  const counts: Record<StandardHandoverCategory, number> = {
    'As-Built Drawing (ABD)': 0,
    SLD: 0,
    'OTDR Result': 0,
    'Power Meter Result': 0,
    'GIS Data': 0
  };
  const otherDocuments: HandoverDocumentItem[] = [];

  docs.forEach((doc) => {
    if (doc.category === 'Other' || doc.isCustom) {
      otherDocuments.push(doc);
    } else if (doc.category in counts) {
      counts[doc.category as StandardHandoverCategory] += 1;
    }
  });

  const uploadedStandardCount = STANDARD_HANDOVER_CATEGORIES.filter(
    (meta) => counts[meta.category] > 0
  ).length;

  return {
    totalDocuments: docs.length,
    uploadedStandardCount,
    totalStandardCount: STANDARD_HANDOVER_CATEGORIES.length,
    customOtherCount: otherDocuments.length,
    standardCategoryCounts: counts,
    otherDocuments,
    isAllStandardComplete: uploadedStandardCount === STANDARD_HANDOVER_CATEGORIES.length
  };
}
