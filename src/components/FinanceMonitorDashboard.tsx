import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Landmark,
  Search,
  X,
  Download,
  ExternalLink,
  Edit2,
  Plus,
  Receipt,
  AlertTriangle,
  ShieldAlert,
  TrendingUp,
  ArrowUpDown,
  Tag,
  Building2,
  Calendar,
  Trash2,
  Save,
  Ban,
  Upload,
  CheckCircle2,
  Link2,
  FilePlus2,
  Archive,
  FileText,
  Eye,
  Paperclip,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Loader2,
  RefreshCw,
  BookOpenCheck,
  BellRing
} from 'lucide-react';
import { FinanceUploadedPo, GreenbookStatus, PoStatusChoice, TelecomProject, VoPoItem } from '../types';
import {
  GREENBOOK_FLOW_STEPS,
  collectGreenbookSubmissions,
  getGreenbookFlowStepIndex,
  getGreenbookStatusBadgeClass
} from '../utils/greenbookUtils';
import { getProjectTypeMeta } from '../data/projectTypes';
import { getContractorBadgeClass } from '../data/contractors';
import { PROJECT_STATUS_METAS } from '../data/projectStatus';
import {
  PO_STATUS_OPTIONS,
  PO_PROGRESS_OPTIONS,
  getEffectivePoStatus,
  getPoStatusBadgeClass,
  getPoProgressBadgeClass,
  computeProjectPoSummary,
  computeFleetPoIssuanceSummary,
  formatRmCurrency,
  parsePoAmount,
  formatPoDocSize,
  readPdfFileAsDataUrl,
  createPdfBlobUrl
} from '../utils/poUtils';
import { evaluateRfsAlertForProject } from '../utils/alertEngine';
import { getEffectiveWayleave, getWayleaveStatusMeta } from '../utils/wayleaveUtils';

interface FinanceMonitorDashboardProps {
  projects: TelecomProject[];
  financePos: FinanceUploadedPo[];
  projectTypes: string[];
  contractors: string[];
  onOpenDetails: (project: TelecomProject) => void;
  onUpdateFinancePo: (updatedProject: TelecomProject) => void;
  onUploadFinancePo: (po: Omit<FinanceUploadedPo, 'id' | 'uploadedAt'>) => void;
  onUploadFinancePosBatch?: (pos: Array<Omit<FinanceUploadedPo, 'id' | 'uploadedAt'>>) => void;
  onAttachFinancePoPdf?: (
    poId: string,
    doc: { poDocumentName: string; poDocumentSizeBytes: number; poDocumentDataUrl: string }
  ) => void;
  onDeleteUnlinkedFinancePo: (poId: string) => void;
  onClearAllFinancePos?: () => void;
  onChangeDashboardRole?: (role: any) => void;
  onOpenAlerts?: () => void;
  acknowledgedAlertIds?: Set<string>;
  onAcknowledgeAlerts?: (alertIds: string[]) => void;
  onReviewGreenbook?: (
    projectId: string,
    greenbookId: string,
    newStatus: GreenbookStatus,
    remarks?: string
  ) => void;
  acknowledgedGreenbookIds?: Set<string>;
  onAcknowledgeGreenbooks?: (greenbookIds: string[]) => void;
}

type PoFilterScope = 'all' | 'open' | 'closed' | 'cancelled' | 'with-vo';
type SortKey = 'rfs-asc' | 'po-date-desc' | 'total-desc' | 'vo-desc' | 'progress-desc' | 'name-asc';
type FinanceCardKey = 'new-po' | 'linked-po' | 'closed-po-vo' | 'greenbook-flow';

interface PoPdfPreviewState {
  poNumber: string;
  fileName: string;
  sizeBytes?: number;
  dataUrl: string;
  blobUrl: string | null;
}

export const FinanceMonitorDashboard: React.FC<FinanceMonitorDashboardProps> = ({
  projects,
  financePos,
  projectTypes,
  contractors,
  onOpenDetails,
  onUpdateFinancePo,
  onUploadFinancePo,
  onUploadFinancePosBatch,
  onAttachFinancePoPdf,
  onDeleteUnlinkedFinancePo,
  onClearAllFinancePos,
  onReviewGreenbook,
  acknowledgedGreenbookIds,
  onAcknowledgeGreenbooks
}) => {
  const todayStr = new Date().toISOString().split('T')[0];

  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [poScope, setPoScope] = useState<PoFilterScope>('all');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [contractorFilter, setContractorFilter] = useState<string>('ALL');
  const [divisionFilter, setDivisionFilter] = useState<'ALL' | 'cts-project' | 'cts-network'>('ALL');
  const [capexProgressFilter, setCapexProgressFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('rfs-asc');
  const [greenbookStageFilter, setGreenbookStageFilter] = useState<string>('ALL');
  const [financeGbRemarks, setFinanceGbRemarks] = useState<Record<string, string>>({});
  const [openCards, setOpenCards] = useState<Record<FinanceCardKey, boolean>>({
    'new-po': false,
    'linked-po': false,
    'closed-po-vo': false,
    'greenbook-flow': false
  });

  const greenbookStats = useMemo(() => {
    const items = collectGreenbookSubmissions(projects);
    const newlySubmitted = items.filter((i) => i.submission.status === 'Submitted to CTS');
    const inVerification = items.filter((i) => i.submission.status === 'Under CTS Verification');
    const forwardedToFinance = items.filter(
      (i) => i.submission.status === 'Approved & Forwarded to Finance'
    );
    const paid = items.filter((i) => i.submission.status === 'Finance Received / Paid');
    const returned = items.filter((i) => i.submission.status === 'Returned to Contractor');
    const attentionItems = items.filter(
      (i) =>
        i.submission.status === 'Submitted to CTS' ||
        i.submission.status === 'Approved & Forwarded to Finance'
    );
    return { items, newlySubmitted, inVerification, forwardedToFinance, paid, returned, attentionItems };
  }, [projects]);

  const filteredFinanceGreenbooks = useMemo(() => {
    if (greenbookStageFilter === 'ALL') return greenbookStats.items;
    return greenbookStats.items.filter((i) => i.submission.status === greenbookStageFilter);
  }, [greenbookStats.items, greenbookStageFilter]);

  const hasUnacknowledgedFinanceGreenbooks =
    greenbookStats.attentionItems.length > 0 &&
    (!acknowledgedGreenbookIds ||
      greenbookStats.attentionItems.some((i) => !acknowledgedGreenbookIds.has(i.submission.id)));

  const openCardCount = Object.values(openCards).filter(Boolean).length;
  const toggleFinanceCard = (key: FinanceCardKey) => {
    if (key === 'greenbook-flow' && greenbookStats.attentionItems.length > 0) {
      onAcknowledgeGreenbooks?.(greenbookStats.attentionItems.map((i) => i.submission.id));
    }
    setOpenCards((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const closeFinanceCard = (key: FinanceCardKey) => {
    setOpenCards((prev) => ({ ...prev, [key]: false }));
  };
  const collapseAllFinanceCards = () => {
    setOpenCards({
      'new-po': false,
      'linked-po': false,
      'closed-po-vo': false,
      'greenbook-flow': false
    });
  };
  const expandAllFinanceCards = () => {
    setOpenCards({
      'new-po': true,
      'linked-po': true,
      'closed-po-vo': true,
      'greenbook-flow': true
    });
  };

  // Card 1: New PO Upload Form State
  const [newPoSiteName, setNewPoSiteName] = useState<string>('');
  const [newPoNumber, setNewPoNumber] = useState<string>('');
  const [newPoDate, setNewPoDate] = useState<string>(todayStr);
  const [newPoTotalValue, setNewPoTotalValue] = useState<string>('');
  const [newPoRfsDate, setNewPoRfsDate] = useState<string>('');
  const [newPoVendor, setNewPoVendor] = useState<string>(contractors[0] || '');
  const [customVendorName, setCustomVendorName] = useState<string>('');
  const [newPoLinkName, setNewPoLinkName] = useState<string>('');
  const [newPoPdfName, setNewPoPdfName] = useState<string>('');
  const [newPoPdfSizeBytes, setNewPoPdfSizeBytes] = useState<number>(0);
  const [newPoPdfDataUrl, setNewPoPdfDataUrl] = useState<string>('');
  const [isAnalyzingPoPdf, setIsAnalyzingPoPdf] = useState<boolean>(false);
  const [poAnalysisError, setPoAnalysisError] = useState<string | null>(null);
  const [poAnalysisSummary, setPoAnalysisSummary] = useState<{
    capturedFields: string[];
    missingFields: string[];
    summaryNotes?: string;
    notice?: string;
  } | null>(null);
  const [newPoError, setNewPoError] = useState<string | null>(null);
  const [newPoSuccessNotice, setNewPoSuccessNotice] = useState<string | null>(null);
  const [confirmClearUploads, setConfirmClearUploads] = useState<boolean>(false);
  const [previewPdfDoc, setPreviewPdfDoc] = useState<PoPdfPreviewState | null>(null);
  const newPoPdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewPdfDoc?.blobUrl) {
        URL.revokeObjectURL(previewPdfDoc.blobUrl);
      }
    };
  }, [previewPdfDoc]);

  const handleOpenPoPdfPreview = (
    poNumber: string,
    fileName: string | undefined,
    sizeBytes: number | undefined,
    dataUrl: string | undefined
  ) => {
    if (!dataUrl) return;
    if (previewPdfDoc?.blobUrl) {
      URL.revokeObjectURL(previewPdfDoc.blobUrl);
    }
    const blobUrl = createPdfBlobUrl(dataUrl);
    setPreviewPdfDoc({
      poNumber,
      fileName: fileName || `${poNumber}.pdf`,
      sizeBytes,
      dataUrl,
      blobUrl
    });
  };

  const handleClosePoPdfPreview = () => {
    if (previewPdfDoc?.blobUrl) {
      URL.revokeObjectURL(previewPdfDoc.blobUrl);
    }
    setPreviewPdfDoc(null);
  };

  const matchExtractedVendor = (extractedVendor: string): { mode: 'list' | 'custom'; value: string } => {
    const clean = extractedVendor.trim();
    const normalize = (str: string) =>
      str
        .toLowerCase()
        .replace(/\b(sdn\.?\s*bhd\.?|berhad|bhd\.?|pte\.?\s*ltd\.?|ltd\.?|inc\.?|enterprise|technologies|technology|engineering|telecom|telecommunications|services|solutions|malaysia|\(m\))\b/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    const exact = contractors.find((c) => c.trim().toLowerCase() === clean.toLowerCase());
    if (exact) return { mode: 'list', value: exact };

    const normExtracted = normalize(clean);
    if (normExtracted.length >= 3) {
      const partial = contractors.find((c) => {
        const normC = normalize(c);
        return normC.length >= 3 && (normExtracted.includes(normC) || normC.includes(normExtracted));
      });
      if (partial) return { mode: 'list', value: partial };
    }

    return { mode: 'custom', value: clean };
  };

  const analyzeAttachedPoPdf = async (dataUrl: string, fileName: string) => {
    setIsAnalyzingPoPdf(true);
    setPoAnalysisError(null);
    setPoAnalysisSummary(null);
    setNewPoError(null);
    setNewPoSuccessNotice(null);

    try {
      const res = await fetch('/api/finance/analyze-po-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pdfBase64: dataUrl,
          fileName,
          knownVendors: contractors
        })
      });

      const payload = (await res.json().catch(() => ({}))) as {
        extracted?: {
          siteName?: string;
          poNumber?: string;
          poDate?: string;
          poTotalValue?: string;
          deliveryOrRfsDate?: string;
          vendor?: string;
          linkName?: string;
          summaryNotes?: string;
        };
        notice?: string;
        error?: string;
      };

      if (!res.ok || !payload.extracted) {
        throw new Error(
          payload.error || 'Unable to analyze PO PDF automatically. You can still fill in the fields manually.'
        );
      }

      const {
        siteName = '',
        poNumber = '',
        poDate = '',
        poTotalValue = '',
        deliveryOrRfsDate = '',
        vendor = '',
        linkName = '',
        summaryNotes = ''
      } = payload.extracted;

      const capturedFields: string[] = [];
      const missingFields: string[] = [];

      if (siteName.trim()) {
        setNewPoSiteName(siteName.trim());
        capturedFields.push('Site Name');
      } else {
        missingFields.push('Site Name');
      }

      if (poNumber.trim()) {
        setNewPoNumber(poNumber.trim());
        capturedFields.push('PO Number');
      } else {
        missingFields.push('PO Number');
      }

      if (/^\d{4}-\d{2}-\d{2}$/.test(poDate.trim())) {
        setNewPoDate(poDate.trim());
        capturedFields.push('PO Date');
      } else {
        missingFields.push('PO Date');
      }

      if (poTotalValue.trim()) {
        const parsedAmount = parsePoAmount(poTotalValue);
        setNewPoTotalValue(parsedAmount > 0 ? formatRmCurrency(parsedAmount) : poTotalValue.trim());
        capturedFields.push('PO Total Value');
      } else {
        missingFields.push('PO Total Value');
      }

      if (/^\d{4}-\d{2}-\d{2}$/.test(deliveryOrRfsDate.trim())) {
        setNewPoRfsDate(deliveryOrRfsDate.trim());
        capturedFields.push('Delivery / RFS Date');
      } else {
        missingFields.push('Delivery / RFS Date');
      }

      if (vendor.trim()) {
        const matched = matchExtractedVendor(vendor);
        if (matched.mode === 'list') {
          setNewPoVendor(matched.value);
          setCustomVendorName('');
        } else {
          setNewPoVendor('__CUSTOM__');
          setCustomVendorName(matched.value);
        }
        capturedFields.push('Vendor');
      } else {
        missingFields.push('Vendor');
      }

      if (linkName.trim()) {
        setNewPoLinkName(linkName.trim());
        capturedFields.push('Link Name');
      } else {
        missingFields.push('Link Name');
      }

      setPoAnalysisSummary({
        capturedFields,
        missingFields,
        summaryNotes: summaryNotes.trim() || undefined,
        notice: payload.notice?.trim() || undefined
      });
    } catch (err) {
      setPoAnalysisError(
        err instanceof Error
          ? err.message
          : 'Unable to analyze PO PDF automatically. Please enter the PO details manually.'
      );
    } finally {
      setIsAnalyzingPoPdf(false);
    }
  };

  const handleSelectNewPoPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewPoError(null);
    setPoAnalysisError(null);
    setPoAnalysisSummary(null);
    try {
      const parsed = await readPdfFileAsDataUrl(file);
      setNewPoPdfName(parsed.poDocumentName);
      setNewPoPdfSizeBytes(parsed.poDocumentSizeBytes);
      setNewPoPdfDataUrl(parsed.poDocumentDataUrl);
      // Automatically analyze attached PO PDF and auto-fill the 5 PO fields
      void analyzeAttachedPoPdf(parsed.poDocumentDataUrl, parsed.poDocumentName);
    } catch (err) {
      setNewPoError(err instanceof Error ? err.message : 'Unable to attach PDF document.');
      setNewPoPdfName('');
      setNewPoPdfSizeBytes(0);
      setNewPoPdfDataUrl('');
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveNewPoPdf = () => {
    setNewPoPdfName('');
    setNewPoPdfSizeBytes(0);
    setNewPoPdfDataUrl('');
    setPoAnalysisError(null);
    setPoAnalysisSummary(null);
    if (newPoPdfInputRef.current) {
      newPoPdfInputRef.current.value = '';
    }
  };

  const handleAttachPdfToExistingPo = async (
    poId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !onAttachFinancePoPdf) return;
    setNewPoError(null);
    setNewPoSuccessNotice(null);
    try {
      const parsed = await readPdfFileAsDataUrl(file);
      onAttachFinancePoPdf(poId, parsed);
    } catch (err) {
      setNewPoError(err instanceof Error ? err.message : 'Unable to attach PDF document.');
    } finally {
      e.target.value = '';
    }
  };

  // Exclusive Finance Inline PO / VO Editor State
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [draftPoNumber, setDraftPoNumber] = useState<string>('');
  const [draftPoValue, setDraftPoValue] = useState<string>('');
  const [draftPoDate, setDraftPoDate] = useState<string>('');
  const [draftSofDate, setDraftSofDate] = useState<string>('');
  const [draftPoStatus, setDraftPoStatus] = useState<PoStatusChoice>('Open PO');
  const [draftPoProgress, setDraftPoProgress] = useState<string>('');
  const [draftVoPos, setDraftVoPos] = useState<VoPoItem[]>([]);

  const handleTriggerSearch = () => {
    setAppliedSearch(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
  };

  const handleSubmitNewPoCard = (e: React.FormEvent) => {
    e.preventDefault();
    setNewPoError(null);
    setNewPoSuccessNotice(null);

    const cleanPoNum = newPoNumber.trim();
    const resolvedVendor =
      newPoVendor === '__CUSTOM__' ? customVendorName.trim() : newPoVendor.trim();
    const rawAmount = parsePoAmount(newPoTotalValue);

    if (!cleanPoNum) {
      setNewPoError('Please enter a Purchase Order Number.');
      return;
    }
    if (
      financePos.some(
        (existing) => existing.poNumber.trim().toLowerCase() === cleanPoNum.toLowerCase()
      )
    ) {
      setNewPoError(`PO Number "${cleanPoNum}" has already been uploaded.`);
      return;
    }
    if (!newPoDate) {
      setNewPoError('Please select a Purchase Order Date.');
      return;
    }
    if (!newPoTotalValue.trim() || rawAmount <= 0) {
      setNewPoError('Please enter a valid Purchase Order Total Value (e.g. RM 250,000).');
      return;
    }
    if (!newPoRfsDate) {
      setNewPoError('Please select the Delivery Date or RFS Date.');
      return;
    }
    if (!resolvedVendor) {
      setNewPoError('Please select or enter a Vendor name.');
      return;
    }
    if (!newPoPdfDataUrl || !newPoPdfName) {
      setNewPoError('Please attach the PO PDF document (.pdf) for New PO registration.');
      return;
    }

    const formattedValue = formatRmCurrency(rawAmount);
    const cleanSiteName = newPoSiteName.trim();
    const cleanLinkName = newPoLinkName.trim();

    onUploadFinancePo({
      siteName: cleanSiteName || undefined,
      poNumber: cleanPoNum,
      linkName: cleanLinkName || undefined,
      poDate: newPoDate,
      poTotalValue: formattedValue,
      rfsDate: newPoRfsDate,
      vendor: resolvedVendor,
      poDocumentName: newPoPdfName,
      poDocumentSizeBytes: newPoPdfSizeBytes || undefined,
      poDocumentDataUrl: newPoPdfDataUrl
    });

    setNewPoSiteName('');
    setNewPoNumber('');
    setNewPoTotalValue('');
    setNewPoRfsDate('');
    setNewPoLinkName('');
    handleRemoveNewPoPdf();
    if (newPoVendor === '__CUSTOM__') {
      setCustomVendorName('');
    }
    setNewPoSuccessNotice(
      `Registered ${cleanPoNum}${cleanSiteName ? ` · ${cleanSiteName}` : ''} (${formattedValue} · ${resolvedVendor}) with PDF "${newPoPdfName}" — now available in CTS Project Dashboard PO dropdown.`
    );
  };

  const handleResetNewPoForm = () => {
    setNewPoSiteName('');
    setNewPoNumber('');
    setNewPoDate(todayStr);
    setNewPoTotalValue('');
    setNewPoRfsDate('');
    setNewPoVendor(contractors[0] || '');
    setCustomVendorName('');
    setNewPoLinkName('');
    handleRemoveNewPoPdf();
    setNewPoError(null);
    setNewPoSuccessNotice(null);
  };

  const handleConfirmClearAllUploads = () => {
    if (!onClearAllFinancePos) return;
    onClearAllFinancePos();
    setConfirmClearUploads(false);
    setNewPoError(null);
    setNewPoSuccessNotice('All Finance uploaded POs have been cleared.');
  };

  const handleNewPoCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewPoError(null);
    setNewPoSuccessNotice(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length === 0) {
        setNewPoError('Uploaded CSV file is empty.');
        return;
      }

      const splitCsvLine = (line: string): string[] => {
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i += 1) {
          const ch = line[i];
          if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
              current += '"';
              i += 1;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
          } else {
            current += ch;
          }
        }
        result.push(current.trim());
        return result;
      };

      const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
      const hasHeader =
        firstCols.some((c) => c.includes('po') || c.includes('vendor') || c.includes('date'));
      const dataLines = hasHeader ? lines.slice(1) : lines;

      const existingSet = new Set(
        financePos.map((item) => item.poNumber.trim().toLowerCase())
      );
      const parsedItems: Array<Omit<FinanceUploadedPo, 'id' | 'uploadedAt'>> = [];

      dataLines.forEach((line) => {
        const cols = splitCsvLine(line);
        if (cols.length < 5) return;
        const [poNumRaw, poDateRaw, poValRaw, rfsRaw, vendorRaw, linkNameRaw, siteNameRaw] = cols;
        const poNum = (poNumRaw || '').trim();
        const amt = parsePoAmount(poValRaw);
        if (!poNum || existingSet.has(poNum.toLowerCase()) || amt <= 0) return;
        existingSet.add(poNum.toLowerCase());
        parsedItems.push({
          siteName: siteNameRaw?.trim() || undefined,
          poNumber: poNum,
          poDate: (poDateRaw || todayStr).trim(),
          poTotalValue: formatRmCurrency(amt),
          rfsDate: (rfsRaw || todayStr).trim(),
          vendor: (vendorRaw || contractors[0] || 'Vendor').trim(),
          linkName: linkNameRaw?.trim() || undefined
        });
      });

      if (parsedItems.length === 0) {
        setNewPoError(
          'No valid new PO rows found. Expected columns: PO Number, PO Date (YYYY-MM-DD), PO Total Value, RFS Date (YYYY-MM-DD), Vendor.'
        );
        return;
      }

      if (onUploadFinancePosBatch) {
        onUploadFinancePosBatch(parsedItems);
      } else {
        parsedItems.forEach((item) => onUploadFinancePo(item));
      }
      setNewPoSuccessNotice(
        `Imported ${parsedItems.length} New PO${parsedItems.length !== 1 ? 's' : ''} — ready for CTS selection.`
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const jumpToLedgerEditor = (proj: TelecomProject) => {
    openFinanceEditor(proj, false);
    setTimeout(() => {
      const rowEl = document.getElementById(`finance-ledger-row-${proj.id}`);
      if (rowEl) {
        rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  const openFinanceEditor = (project: TelecomProject, appendNewVo: boolean = false) => {
    const currentStatus = getEffectivePoStatus(project);
    const existingVos: VoPoItem[] = Array.isArray(project.voPos)
      ? project.voPos.map((v) => ({
          ...v,
          issuedDate: v.issuedDate || todayStr,
          voStatus: v.voStatus || 'Open PO'
        }))
      : [];

    if (appendNewVo) {
      const nextIdx = existingVos.length + 1;
      const prefix = project.poNumber?.trim()
        ? `VO-${project.poNumber.trim()}`
        : `VO-PO-${new Date().getFullYear()}`;
      existingVos.push({
        id: `vo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        voPoNumber: `${prefix}-${nextIdx}`,
        voPoValue: '',
        description: '',
        issuedDate: todayStr,
        voStatus: 'Open PO',
        voProgress: ''
      });
    }

    setEditingProjectId(project.id);
    setDraftPoNumber(project.poNumber || '');
    setDraftPoValue(project.poValue || project.budget || '');
    setDraftPoDate(project.poDate || project.startDate || todayStr);
    setDraftSofDate(project.sofDate || '');
    setDraftPoStatus(currentStatus);
    setDraftPoProgress(project.poProgress || '');
    setDraftVoPos(existingVos);
  };

  const closeFinanceEditor = () => {
    setEditingProjectId(null);
    setDraftVoPos([]);
  };

  const handleAddDraftVo = () => {
    const nextIdx = draftVoPos.length + 1;
    const prefix = draftPoNumber.trim()
      ? `VO-${draftPoNumber.trim()}`
      : `VO-PO-${new Date().getFullYear()}`;
    setDraftVoPos((prev) => [
      ...prev,
      {
        id: `vo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        voPoNumber: `${prefix}-${nextIdx}`,
        voPoValue: '',
        description: '',
        issuedDate: todayStr,
        voStatus: 'Open PO',
        voProgress: ''
      }
    ]);
  };

  const handleUpdateDraftVo = (id: string, field: keyof VoPoItem, value: string) => {
    setDraftVoPos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveDraftVo = (id: string) => {
    setDraftVoPos((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveFinanceEditor = (project: TelecomProject) => {
    const cleanedVos: VoPoItem[] = draftVoPos
      .filter((v) => v.voPoNumber.trim() || v.voPoValue.trim())
      .map((v) => ({
        ...v,
        voPoNumber: v.voPoNumber.trim() || 'VO-PO',
        voPoValue: v.voPoValue.trim() || 'RM 0',
        description: v.description?.trim() || undefined,
        issuedDate: v.issuedDate || todayStr,
        voStatus: v.voStatus || 'Open PO',
        voProgress: v.voProgress || undefined
      }));

    const summary = computeProjectPoSummary({
      poValue: draftPoValue.trim(),
      budget: project.budget,
      poStatus: draftPoStatus,
      voPos: cleanedVos,
      overallProgress: project.overallProgress,
      projectStatus: project.projectStatus
    });

    const updatedProj: TelecomProject = {
      ...project,
      poNumber: draftPoNumber.trim() || project.poNumber,
      poValue: draftPoValue.trim(),
      poDate: draftPoDate.trim() || project.poDate || project.startDate,
      sofDate: draftSofDate.trim() || undefined,
      poStatus: draftPoStatus,
      poProgress: draftPoProgress || undefined,
      voPos: cleanedVos,
      totalPoValue: summary.formattedTotal,
      budget: summary.formattedTotal,
      lastSyncAt: new Date().toISOString()
    };

    onUpdateFinancePo(updatedProj);
    closeFinanceEditor();
  };

  const handleQuickStatusChange = (project: TelecomProject, nextStatus: PoStatusChoice) => {
    const summary = computeProjectPoSummary({
      poValue: project.poValue,
      budget: project.budget,
      poStatus: nextStatus,
      voPos: project.voPos,
      overallProgress: project.overallProgress,
      projectStatus: project.projectStatus
    });

    const updatedProj: TelecomProject = {
      ...project,
      poStatus: nextStatus,
      poDate: project.poDate || project.startDate,
      totalPoValue: summary.formattedTotal,
      budget: summary.formattedTotal,
      lastSyncAt: new Date().toISOString()
    };

    onUpdateFinancePo(updatedProj);

    if (editingProjectId === project.id) {
      setDraftPoStatus(nextStatus);
    }
  };

  const divisionScopedProjects = useMemo(() => {
    if (divisionFilter === 'ALL') return projects;
    return projects.filter((p) => (p.dashboardDivision || 'cts-project') === divisionFilter);
  }, [projects, divisionFilter]);

  // Fleet-wide financial metrics (scoped to selected division or All)
  const fleetStats = useMemo(() => {
    const allSummary = computeFleetPoIssuanceSummary(divisionScopedProjects);
    const openProjects = divisionScopedProjects.filter((p) => getEffectivePoStatus(p) === 'Open PO');
    const openSummary = computeFleetPoIssuanceSummary(openProjects);
    const avgProgress =
      divisionScopedProjects.length > 0
        ? Math.round(
            divisionScopedProjects.reduce((sum, p) => sum + p.overallProgress, 0) /
              divisionScopedProjects.length
          )
        : 0;

    let criticalRfsCount = 0;
    let majorRfsCount = 0;
    divisionScopedProjects.forEach((p) => {
      const rfsAlert = evaluateRfsAlertForProject(p);
      if (rfsAlert?.label === 'CRITICAL') criticalRfsCount += 1;
      else if (rfsAlert?.label === 'MAJOR') majorRfsCount += 1;
    });

    return {
      allSummary,
      openSummary,
      openCount: allSummary.openPoCount,
      closedCount: allSummary.closedPoCount,
      cancelledCount: allSummary.cancelledPoCount,
      withVoCount: divisionScopedProjects.filter((p) => computeProjectPoSummary(p).voCount > 0).length,
      avgProgress,
      criticalRfsCount,
      majorRfsCount
    };
  }, [divisionScopedProjects]);

  // Card 1: New POs uploaded by Finance awaiting CTS project link
  const unlinkedNewPos = useMemo(() => {
    return [...financePos]
      .filter((po) => !po.linkedProjectId)
      .sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
  }, [financePos]);

  const unlinkedNewPoTotal = useMemo(() => {
    return unlinkedNewPos.reduce((sum, po) => sum + parsePoAmount(po.poTotalValue), 0);
  }, [unlinkedNewPos]);

  // Lookup map for FinanceUploadedPo linked to projects
  const financePoById = useMemo(() => {
    const map = new Map<string, FinanceUploadedPo>();
    financePos.forEach((po) => map.set(po.id, po));
    return map;
  }, [financePos]);

  // Card 2: POs already linked to a project (active / non-closed base POs)
  const linkedProjectPos = useMemo(() => {
    return divisionScopedProjects
      .filter((p) => {
        const hasPo = Boolean(p.poNumber && p.poNumber.trim() && p.poNumber !== 'N/A');
        if (!hasPo) return false;
        return getEffectivePoStatus(p) !== 'PO Closed';
      })
      .sort((a, b) => {
        const aLink = a.linkedFinancePoId ? financePoById.get(a.linkedFinancePoId)?.linkedAt || '' : '';
        const bLink = b.linkedFinancePoId ? financePoById.get(b.linkedFinancePoId)?.linkedAt || '' : '';
        if (aLink !== bLink) return bLink.localeCompare(aLink);
        return (b.poDate || b.startDate || '').localeCompare(a.poDate || a.startDate || '');
      });
  }, [divisionScopedProjects, financePoById]);

  const linkedProjectTotal = useMemo(() => {
    return linkedProjectPos.reduce((sum, p) => sum + computeProjectPoSummary(p).totalAmount, 0);
  }, [linkedProjectPos]);

  // Card 3: PO & VO Closed Only
  const closedPoVoRows = useMemo(() => {
    return divisionScopedProjects
      .map((p) => {
        const poSummary = computeProjectPoSummary(p);
        const isBaseClosed = poSummary.poStatus === 'PO Closed';
        const closedVos = poSummary.voPos.filter((v) => v.voStatus === 'PO Closed');
        if (!isBaseClosed && closedVos.length === 0) return null;

        const closedBaseAmount = isBaseClosed ? poSummary.baseAmount : 0;
        const closedVoAmount = closedVos.reduce((s, v) => s + parsePoAmount(v.voPoValue), 0);
        const closedCombinedAmount = closedBaseAmount + closedVoAmount;

        return {
          project: p,
          poSummary,
          isBaseClosed,
          closedVos,
          closedBaseAmount,
          closedVoAmount,
          closedCombinedAmount
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [divisionScopedProjects]);

  const closedPoVoStats = useMemo(() => {
    let closedBaseCount = 0;
    let closedVoCount = 0;
    let totalClosedAmount = 0;
    closedPoVoRows.forEach((row) => {
      if (row.isBaseClosed) closedBaseCount += 1;
      closedVoCount += row.closedVos.length;
      totalClosedAmount += row.closedCombinedAmount;
    });
    return {
      rowCount: closedPoVoRows.length,
      closedBaseCount,
      closedVoCount,
      totalClosedAmount
    };
  }, [closedPoVoRows]);

  // Filtered & sorted rows
  const filteredRows = useMemo(() => {
    const query = (appliedSearch || searchInput).trim().toLowerCase();

    const list = projects.filter((p) => {
      const status = getEffectivePoStatus(p);
      const poSummary = computeProjectPoSummary(p);

      if (poScope === 'open' && status !== 'Open PO') return false;
      if (poScope === 'closed' && status !== 'PO Closed') return false;
      if (poScope === 'cancelled' && status !== 'PO Cancelled') return false;
      if (poScope === 'with-vo' && poSummary.voCount === 0) return false;

      if (divisionFilter !== 'ALL' && (p.dashboardDivision || 'cts-project') !== divisionFilter) return false;
      if (typeFilter !== 'ALL' && p.projectType !== typeFilter) return false;
      if (contractorFilter !== 'ALL' && p.contractor !== contractorFilter) return false;

      if (capexProgressFilter !== 'ALL') {
        const allStages = [p.poProgress || '', ...(p.voPos || []).map((v) => v.voProgress || '')];
        if (capexProgressFilter === 'CAPEX_FINANCE') {
          const hasFinanceClaim = allStages.some(
            (s) => s.startsWith('3.') || s.startsWith('8.') || s.startsWith('9.')
          );
          if (!hasFinanceClaim) return false;
        } else if (capexProgressFilter === 'CAPEX_GRN') {
          const hasGrn = allStages.some((s) => s.startsWith('10.'));
          if (!hasGrn) return false;
        } else if (capexProgressFilter === 'CAPEX_REJECTED') {
          const hasRejected = allStages.some((s) => s.startsWith('5.'));
          if (!hasRejected) return false;
        } else if (capexProgressFilter === 'CAPEX_UNSET') {
          if (p.poProgress || (p.voPos || []).some((v) => v.voProgress)) return false;
        } else {
          if (!allStages.some((s) => s === capexProgressFilter)) return false;
        }
      }

      if (query) {
        const matchesPo = (p.poNumber || '').toLowerCase().includes(query);
        const matchesVo = (p.voPos || []).some(
          (v) =>
            (v.voPoNumber || '').toLowerCase().includes(query) ||
            (v.description || '').toLowerCase().includes(query) ||
            (v.voProgress || '').toLowerCase().includes(query)
        );
        const matchesPoProg = (p.poProgress || '').toLowerCase().includes(query);
        const matchesCode = p.code.toLowerCase().includes(query);
        const matchesName = p.name.toLowerCase().includes(query);
        const matchesContractor = p.contractor.toLowerCase().includes(query);
        const matchesRegion = p.region.toLowerCase().includes(query);
        const matchesClient = (p.clientOperator || '').toLowerCase().includes(query);
        if (
          !matchesPo &&
          !matchesVo &&
          !matchesPoProg &&
          !matchesCode &&
          !matchesName &&
          !matchesContractor &&
          !matchesRegion &&
          !matchesClient
        ) {
          return false;
        }
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const sumA = computeProjectPoSummary(a);
      const sumB = computeProjectPoSummary(b);

      if (sortBy === 'po-date-desc') {
        const dA = a.poDate || a.startDate || '';
        const dB = b.poDate || b.startDate || '';
        return dB.localeCompare(dA);
      }
      if (sortBy === 'total-desc') {
        return sumB.totalAmount - sumA.totalAmount;
      }
      if (sortBy === 'vo-desc') {
        return sumB.voTotalAmount - sumA.voTotalAmount;
      }
      if (sortBy === 'progress-desc') {
        return b.overallProgress - a.overallProgress;
      }
      if (sortBy === 'name-asc') {
        return a.name.localeCompare(b.name);
      }
      const validDate = (val?: string) => (val && val !== '-' ? val : '');
      const rfsA = a.ctsRfsDate || validDate(a.actualCompletionDate) || validDate(a.targetEndDate) || '9999-12-31';
      const rfsB = b.ctsRfsDate || validDate(b.actualCompletionDate) || validDate(b.targetEndDate) || '9999-12-31';
      return rfsA.localeCompare(rfsB);
    });
  }, [projects, appliedSearch, searchInput, poScope, divisionFilter, typeFilter, contractorFilter, capexProgressFilter, sortBy]);


  // Filtered table totals
  const filteredTotals = useMemo(() => {
    const summary = computeFleetPoIssuanceSummary(filteredRows);
    const avgProgress =
      filteredRows.length > 0
        ? Math.round(filteredRows.reduce((s, p) => s + p.overallProgress, 0) / filteredRows.length)
        : 0;
    const capexReadyRows = filteredRows.filter((p) => {
      const stages = [p.poProgress || '', ...(p.voPos || []).map((v) => v.voProgress || '')];
      return stages.some((s) => s.startsWith('3.') || s.startsWith('8.') || s.startsWith('9.') || s.startsWith('10.'));
    }).length;
    return {
      ...summary,
      avgProgress,
      capexReadyRows
    };
  }, [filteredRows]);

  // Export CSV for Finance Department
  const handleExportCsv = () => {
    const headers = [
      'PO Status',
      'PO Number',
      'Date PO',
      'SOF Date',
      'PO Progress',
      'Division',
      'Project Code',
      'Project Name',
      'Project Type',
      'Contractor',
      'Region',
      'Base PO Value (RM)',
      'VO PO Numbers',
      'VO Dates',
      'VO Statuses',
      'VO Progress',
      'Active VO Count',
      'Active VO Value (RM)',
      'Total PO Issuance (RM)',
      'Live Progress (%)',
      'Project Lifecycle Status',
      'CTS RFS Date',
      'Actual Completion Date'
    ];

    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = filteredRows.map((p) => {
      const poSummary = computeProjectPoSummary(p);
      const poDate = p.poDate || p.startDate || '-';
      const voNums = poSummary.voPos.map((v) => v.voPoNumber || 'VO').join(' | ');
      const voDates = poSummary.voPos.map((v) => v.issuedDate || '-').join(' | ');
      const voStatuses = poSummary.voPos.map((v) => v.voStatus || 'Open PO').join(' | ');
      const voProgresses = poSummary.voPos.map((v) => v.voProgress || '-').join(' | ');
      return [
        poSummary.poStatus,
        p.poNumber || 'N/A',
        poDate,
        p.sofDate || '-',
        p.poProgress || '-',
        p.dashboardDivision === 'cts-network' ? 'CTS Project (Rollout)' : 'CTS Project',
        p.code,
        p.name,
        p.projectType || '',
        p.contractor,
        p.region,
        poSummary.effectiveBaseAmount,
        voNums || '-',
        voDates || '-',
        voStatuses || '-',
        voProgresses || '-',
        poSummary.activeVoCount,
        poSummary.voTotalAmount,
        poSummary.totalAmount,
        `${p.overallProgress}%`,
        p.projectStatus || p.status,
        p.ctsRfsDate || '-',
        p.actualCompletionDate || p.targetEndDate || '-'
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `finance-po-live-monitor-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const draftPreviewSummary = useMemo(() => {
    if (!editingProjectId) return null;
    return computeProjectPoSummary({
      poValue: draftPoValue,
      poStatus: draftPoStatus,
      voPos: draftVoPos
    });
  }, [editingProjectId, draftPoValue, draftPoStatus, draftVoPos]);

  return (
    <div className="space-y-6">
      {/* Finance Department Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 rounded-2xl p-4 sm:p-5 text-white shadow-md border border-emerald-800/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                <Landmark className="w-3.5 h-3.5" />
                <span>Finance Department Live Monitor</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/25 text-emerald-100">
                <span>Live CAPEX &amp; PO/VO Sync</span>
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
              Open PO, PO Status Control, Date PO / VO Date, Live Progress &amp; RFS Date Monitor
            </h2>
            <p className="text-xs text-emerald-100/80">
              Finance-exclusive control to upload New POs, update PO/VO status (Open PO, PO Closed, PO Cancelled), dates, and values with real-time sync across CTS Project Admin, CTS Project Dashboard (Rollout), Wayleave &amp; Management.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            id="btn-finance-export-csv"
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0}
            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Finance PO & Greenbook Lifecycle Cards */}
      <section aria-label="Finance PO Workflow Cards" className="space-y-4">
        {/* 4-Card Summary Switcher Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            id="btn-finance-card-tab-new-po"
            type="button"
            onClick={() => toggleFinanceCard('new-po')}
            aria-expanded={openCards['new-po']}
            className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
              openCards['new-po']
                ? 'bg-emerald-50 border-emerald-500'
                : 'bg-white border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-800">01. New PO Issuance</span>
              <FilePlus2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {unlinkedNewPos.length}
              </span>
              <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                {formatRmCurrency(unlinkedNewPoTotal)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 truncate">
                Upload New PO · Awaiting CTS link
              </span>
              <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700 shrink-0">
                <span>{openCards['new-po'] ? 'Collapse' : 'Show Detail'}</span>
                {openCards['new-po'] ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </span>
            </div>
          </button>

          <button
            id="btn-finance-card-tab-linked-po"
            type="button"
            onClick={() => toggleFinanceCard('linked-po')}
            aria-expanded={openCards['linked-po']}
            className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
              openCards['linked-po']
                ? 'bg-blue-50 border-blue-500'
                : 'bg-white border-slate-200 hover:border-blue-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-blue-800">02. PO Linked to Project</span>
              <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {linkedProjectPos.length}
              </span>
              <span className="text-xs font-mono font-bold text-blue-700 tabular-nums">
                {formatRmCurrency(linkedProjectTotal)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 truncate">
                Selected by CTS · Active project POs
              </span>
              <span className="inline-flex items-center gap-0.5 font-bold text-blue-700 shrink-0">
                <span>{openCards['linked-po'] ? 'Collapse' : 'Show Detail'}</span>
                {openCards['linked-po'] ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </span>
            </div>
          </button>

          <button
            id="btn-finance-card-tab-closed-po-vo"
            type="button"
            onClick={() => toggleFinanceCard('closed-po-vo')}
            aria-expanded={openCards['closed-po-vo']}
            className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
              openCards['closed-po-vo']
                ? 'bg-slate-100 border-slate-700'
                : 'bg-white border-slate-200 hover:border-slate-400'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">03. PO &amp; VO Closed Only</span>
              <Archive className="w-4 h-4 text-slate-600 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {closedPoVoStats.closedBaseCount} PO / {closedPoVoStats.closedVoCount} VO
              </span>
              <span className="text-xs font-mono font-bold text-slate-800 tabular-nums">
                {formatRmCurrency(closedPoVoStats.totalClosedAmount)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 truncate">
                PO Closed only · Closed base &amp; VO
              </span>
              <span className="inline-flex items-center gap-0.5 font-bold text-slate-700 shrink-0">
                <span>{openCards['closed-po-vo'] ? 'Collapse' : 'Show Detail'}</span>
                {openCards['closed-po-vo'] ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </span>
            </div>
          </button>

          {/* 04. Greenbook / Final Claim Flow Card with Trigger Highlight */}
          <button
            id="btn-finance-card-tab-greenbook-flow"
            type="button"
            onClick={() => toggleFinanceCard('greenbook-flow')}
            aria-expanded={openCards['greenbook-flow']}
            className={`relative overflow-hidden text-left rounded-xl border p-4 transition-all cursor-pointer ${
              greenbookStats.attentionItems.length > 0
                ? openCards['greenbook-flow']
                  ? 'bg-teal-50 border-emerald-500 ring-2 ring-emerald-200'
                  : `bg-emerald-50/45 border-emerald-500 hover:border-emerald-600 ${
                      hasUnacknowledgedFinanceGreenbooks
                        ? 'attention-pulse-emerald'
                        : 'attention-glow-steady-emerald'
                    }`
                : openCards['greenbook-flow']
                ? 'bg-teal-50 border-teal-500'
                : 'bg-white border-slate-200 hover:border-teal-300'
            }`}
          >
            {greenbookStats.attentionItems.length > 0 && (
              <span className="absolute inset-x-0 top-0 h-[3px] bg-emerald-500" />
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900">
                <span>04. Greenbook / Final Claim</span>
                {greenbookStats.attentionItems.length > 0 && (
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full bg-emerald-500 shrink-0 ${
                      hasUnacknowledgedFinanceGreenbooks ? 'attention-dot-blink' : ''
                    }`}
                  />
                )}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {greenbookStats.attentionItems.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black uppercase">
                    NEW
                  </span>
                )}
                {greenbookStats.attentionItems.length > 0 ? (
                  <BellRing className="w-4 h-4 text-emerald-600" />
                ) : (
                  <BookOpenCheck className="w-4 h-4 text-teal-600" />
                )}
              </div>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {greenbookStats.items.length}
              </span>
              <span className="text-xs font-bold text-emerald-700 truncate">
                {greenbookStats.forwardedToFinance.length > 0
                  ? `${greenbookStats.forwardedToFinance.length} Sent to Finance`
                  : greenbookStats.newlySubmitted.length > 0
                  ? `${greenbookStats.newlySubmitted.length} New at CTS`
                  : `${greenbookStats.paid.length} Received`}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 truncate">
                Contractor → CTS → Finance flow
              </span>
              <span className="inline-flex items-center gap-0.5 font-bold text-teal-700 shrink-0">
                <span>{openCards['greenbook-flow'] ? 'Collapse' : 'View Flow'}</span>
                {openCards['greenbook-flow'] ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </span>
            </div>
          </button>
        </div>

        {/* Expand / Collapse All Detail Strip */}
        <div className="flex items-center justify-between gap-2 text-xs px-1">
          <span className="text-slate-500">
            {openCardCount === 0
              ? 'Click any card above to open its detail.'
              : `Showing ${openCardCount} of 4 card detail${openCardCount !== 1 ? 's' : ''}.`}
          </span>
          <div className="flex items-center gap-2">
            {openCardCount < 4 && (
              <button
                id="btn-finance-expand-all-cards"
                type="button"
                onClick={expandAllFinanceCards}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Expand All</span>
              </button>
            )}
            {openCardCount > 0 && (
              <button
                id="btn-finance-collapse-all-cards"
                type="button"
                onClick={collapseAllFinanceCards}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Collapse All</span>
              </button>
            )}
          </div>
        </div>

        {/* CARD 1: New PO (Upload New PO Issuance + Pending CTS Selection Queue) */}
        {openCards['new-po'] && (
          <div
            id="finance-card-new-po"
            className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  01. New PO — Upload New PO Issuance
                </h3>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5 tabular-nums">
                  <span>Pending CTS Link: {unlinkedNewPos.length}</span>
                  <span aria-hidden="true">·</span>
                  <span>Unlinked Total: {formatRmCurrency(unlinkedNewPoTotal)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Feeds CTS Project Dashboard PO Number dropdown</span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {onClearAllFinancePos && financePos.length > 0 && (
                  confirmClearUploads ? (
                    <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      <span className="text-[11px] font-semibold text-rose-800 whitespace-nowrap">
                        Clear all {financePos.length} uploaded PO{financePos.length !== 1 ? 's' : ''}?
                      </span>
                      <button
                        id="btn-finance-confirm-clear-uploads"
                        type="button"
                        onClick={handleConfirmClearAllUploads}
                        className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition-colors whitespace-nowrap"
                      >
                        Confirm Clear
                      </button>
                      <button
                        id="btn-finance-cancel-clear-uploads"
                        type="button"
                        onClick={() => setConfirmClearUploads(false)}
                        className="px-2 py-1 rounded bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      id="btn-finance-clear-uploads"
                      type="button"
                      onClick={() => setConfirmClearUploads(true)}
                      className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                      title="Clear all Finance uploaded POs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Uploads</span>
                    </button>
                  )
                )}

                <label
                  htmlFor="input-finance-po-csv-upload"
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  title="Upload CSV with columns: PO Number, PO Date, PO Total Value, RFS Date, Vendor"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Upload PO CSV</span>
                  <input
                    id="input-finance-po-csv-upload"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleNewPoCsvUpload}
                    className="hidden"
                  />
                </label>

                <button
                  id="btn-finance-close-card-new-po"
                  type="button"
                  onClick={() => closeFinanceCard('new-po')}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                  title="Collapse New PO detail"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {newPoError && (
                <div className="px-3.5 py-2.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{newPoError}</span>
                </div>
              )}

              {newPoSuccessNotice && (
                <div className="px-3.5 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{newPoSuccessNotice}</span>
                </div>
              )}

              <form onSubmit={handleSubmitNewPoCard} className="space-y-4">
                {/* STEP 1: Upload PO PDF Document First -> Auto-Analyze & Auto-Fill */}
                <div className="rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <label
                        htmlFor="input-finance-new-po-pdf"
                        className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 flex-wrap"
                      >
                        <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-bold uppercase tracking-wider">
                          Step 1
                        </span>
                        <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>Upload PO PDF Document (Auto-Analyze &amp; Auto-Fill) *</span>
                      </label>
                      <p className="text-[11px] text-slate-600 mt-1">
                        Upload the official Purchase Order PDF (.pdf, max 4 MB). The system will automatically analyze the PO and capture{' '}
                        <strong className="text-slate-800">
                          Site Name, Purchase Order Number, Purchase Order Date, Purchase Order Total Value, Delivery Date / RFS Date, Vendor &amp; Link Name
                        </strong>{' '}
                        to auto-fill the form below.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {newPoPdfDataUrl ? (
                        <>
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-semibold text-emerald-900 max-w-[260px]">
                            <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span className="truncate" title={newPoPdfName}>
                              {newPoPdfName}
                            </span>
                            {newPoPdfSizeBytes > 0 && (
                              <span className="text-[10px] font-mono text-emerald-700 shrink-0">
                                ({formatPoDocSize(newPoPdfSizeBytes)})
                              </span>
                            )}
                          </div>
                          <button
                            id="btn-finance-reanalyze-po-pdf"
                            type="button"
                            disabled={isAnalyzingPoPdf}
                            onClick={() => void analyzeAttachedPoPdf(newPoPdfDataUrl, newPoPdfName)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Re-analyze attached PO PDF and refresh auto-filled fields"
                          >
                            {isAnalyzingPoPdf ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            <span>{isAnalyzingPoPdf ? 'Analyzing...' : 'Re-analyze PDF'}</span>
                          </button>
                          <button
                            id="btn-finance-preview-draft-po-pdf"
                            type="button"
                            onClick={() =>
                              handleOpenPoPdfPreview(
                                newPoNumber.trim() || 'Draft PO',
                                newPoPdfName,
                                newPoPdfSizeBytes,
                                newPoPdfDataUrl
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-blue-600" />
                            <span>Preview</span>
                          </button>
                          <label
                            htmlFor="input-finance-new-po-pdf"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Upload className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Replace</span>
                          </label>
                          <button
                            id="btn-finance-remove-draft-po-pdf"
                            type="button"
                            onClick={handleRemoveNewPoPdf}
                            className="px-2 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Remove attached PDF"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </>
                      ) : (
                        <label
                          htmlFor="input-finance-new-po-pdf"
                          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
                        >
                          <Paperclip className="w-4 h-4" />
                          <span>Upload PO PDF &amp; Auto-Extract</span>
                        </label>
                      )}
                      <input
                        ref={newPoPdfInputRef}
                        id="input-finance-new-po-pdf"
                        type="file"
                        accept=".pdf,application/pdf"
                        onChange={handleSelectNewPoPdf}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {/* Live Analysis Progress Banner */}
                  {isAnalyzingPoPdf && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-white border border-emerald-300 text-xs font-semibold text-emerald-900 flex items-center gap-2.5 shadow-2xs">
                      <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
                      <span>
                        Analyzing PO PDF &ldquo;{newPoPdfName}&rdquo; — capturing Site Name, Purchase Order Number, Purchase Order Date, Purchase Order Total Value, Delivery Date / RFS Date, Vendor &amp; Link Name...
                      </span>
                    </div>
                  )}

                  {/* Analysis Error Banner */}
                  {!isAnalyzingPoPdf && poAnalysisError && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>{poAnalysisError}</span>
                      </div>
                      {newPoPdfDataUrl && (
                        <button
                          type="button"
                          onClick={() => void analyzeAttachedPoPdf(newPoPdfDataUrl, newPoPdfName)}
                          className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  )}

                  {/* Auto-Fill Capture Confirmation Banner */}
                  {!isAnalyzingPoPdf && poAnalysisSummary && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-white border border-emerald-200 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            PO PDF Analyzed — Auto-Filled {poAnalysisSummary.capturedFields.length} of 7 Fields
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          Review or edit any field below before clicking Register New PO
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {poAnalysisSummary.capturedFields.map((field) => (
                          <span
                            key={field}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-semibold"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{field}</span>
                          </span>
                        ))}
                        {poAnalysisSummary.missingFields.map((field) => (
                          <span
                            key={field}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-semibold"
                          >
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            <span>{field} (fill manually)</span>
                          </span>
                        ))}
                      </div>
                      {poAnalysisSummary.notice && (
                        <p className="text-[11px] text-slate-500 pt-0.5">{poAnalysisSummary.notice}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* STEP 2: Auto-Filled PO Details (Editable) */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 text-white text-[10px] font-bold uppercase tracking-wider">
                      Step 2
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      Verify Captured PO Details &amp; Register
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="input-finance-new-po-site-name"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Site Name
                      </label>
                      <input
                        id="input-finance-new-po-site-name"
                        type="text"
                        value={newPoSiteName}
                        onChange={(e) => setNewPoSiteName(e.target.value)}
                        placeholder="e.g. KK Industrial Park / SBH0123"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="input-finance-new-po-number"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Purchase Order Number *
                      </label>
                      <input
                        id="input-finance-new-po-number"
                        type="text"
                        value={newPoNumber}
                        onChange={(e) => setNewPoNumber(e.target.value)}
                        placeholder="e.g. PO-2026-9901"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="input-finance-new-po-date"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Purchase Order Date *
                      </label>
                      <input
                        id="input-finance-new-po-date"
                        type="date"
                        value={newPoDate}
                        onChange={(e) => setNewPoDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="input-finance-new-po-value"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Purchase Order Total Value *
                      </label>
                      <input
                        id="input-finance-new-po-value"
                        type="text"
                        value={newPoTotalValue}
                        onChange={(e) => setNewPoTotalValue(e.target.value)}
                        placeholder="e.g. RM 250,000"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="input-finance-new-po-rfs-date"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Delivery Date / RFS Date *
                      </label>
                      <input
                        id="input-finance-new-po-rfs-date"
                        type="date"
                        value={newPoRfsDate}
                        onChange={(e) => setNewPoRfsDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="select-finance-new-po-vendor"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Vendor *
                      </label>
                      <select
                        id="select-finance-new-po-vendor"
                        value={newPoVendor}
                        onChange={(e) => setNewPoVendor(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      >
                        {contractors.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                        <option value="__CUSTOM__">Other / Custom Vendor...</option>
                      </select>
                      {newPoVendor === '__CUSTOM__' && (
                        <input
                          id="input-finance-new-po-custom-vendor"
                          type="text"
                          value={customVendorName}
                          onChange={(e) => setCustomVendorName(e.target.value)}
                          placeholder="Enter vendor name..."
                          className="mt-1.5 w-full bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1">
                    <label
                      htmlFor="input-finance-new-po-link-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Link Name
                    </label>
                    <input
                      id="input-finance-new-po-link-name"
                      type="text"
                      value={newPoLinkName}
                      onChange={(e) => setNewPoLinkName(e.target.value)}
                      placeholder="Auto-captured Link Name from PO (e.g. Site A - Site B)..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      id="btn-finance-clear-new-po-form"
                      type="button"
                      onClick={handleResetNewPoForm}
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear Form</span>
                    </button>
                    <button
                      id="btn-finance-upload-new-po"
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Register New PO</span>
                    </button>
                  </div>
                </div>
              </form>

              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h4 className="text-xs font-bold text-slate-800">
                    Uploaded New POs Awaiting CTS Project Selection ({unlinkedNewPos.length})
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Moves to Card 2 automatically when CTS picks the PO for a project
                  </span>
                </div>

                {unlinkedNewPos.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                    No unlinked New POs waiting for CTS. Register a new PO with its PDF above so CTS Project Dashboard can select it from the PO Number dropdown.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500">
                          <th className="py-2 pr-3">Site Name</th>
                          <th className="py-2 px-3">PO Number</th>
                          <th className="py-2 px-3">PO Date</th>
                          <th className="py-2 px-3 text-right">PO Total Value</th>
                          <th className="py-2 px-3">Delivery / RFS Date</th>
                          <th className="py-2 px-3">Vendor</th>
                          <th className="py-2 px-3">PO PDF Document</th>
                          <th className="py-2 px-3">Link Name</th>
                          <th className="py-2 pl-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {unlinkedNewPos.map((po) => (
                          <tr key={po.id} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3 font-semibold text-slate-800 max-w-[180px] truncate" title={po.siteName || ''}>
                              {po.siteName || '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                              {po.poNumber}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                              {po.poDate}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                              {po.poTotalValue}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-blue-700 font-semibold whitespace-nowrap">
                              {po.rfsDate}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              {po.vendor}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {po.poDocumentDataUrl ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    id={`btn-view-unlinked-po-pdf-${po.id}`}
                                    type="button"
                                    onClick={() =>
                                      handleOpenPoPdfPreview(
                                        po.poNumber,
                                        po.poDocumentName,
                                        po.poDocumentSizeBytes,
                                        po.poDocumentDataUrl
                                      )
                                    }
                                    className="px-2 py-1 rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-semibold inline-flex items-center gap-1 max-w-[180px]"
                                    title={`Preview ${po.poDocumentName || 'PO PDF'}`}
                                  >
                                    <FileText className="w-3 h-3 text-rose-600 shrink-0" />
                                    <span className="truncate">
                                      {po.poDocumentName || `${po.poNumber}.pdf`}
                                    </span>
                                  </button>
                                  <a
                                    href={po.poDocumentDataUrl}
                                    download={po.poDocumentName || `${po.poNumber}.pdf`}
                                    className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                                    title="Download PO PDF"
                                  >
                                    <Download className="w-3 h-3" />
                                  </a>
                                  {onAttachFinancePoPdf && (
                                    <label
                                      htmlFor={`input-replace-po-pdf-${po.id}`}
                                      className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                                      title="Replace PO PDF"
                                    >
                                      <Upload className="w-3 h-3" />
                                      <input
                                        id={`input-replace-po-pdf-${po.id}`}
                                        type="file"
                                        accept=".pdf,application/pdf"
                                        onChange={(e) => handleAttachPdfToExistingPo(po.id, e)}
                                        className="hidden"
                                      />
                                    </label>
                                  )}
                                </div>
                              ) : onAttachFinancePoPdf ? (
                                <label
                                  htmlFor={`input-attach-po-pdf-${po.id}`}
                                  className="px-2.5 py-1 rounded-md border border-dashed border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  <span>Attach PDF</span>
                                  <input
                                    id={`input-attach-po-pdf-${po.id}`}
                                    type="file"
                                    accept=".pdf,application/pdf"
                                    onChange={(e) => handleAttachPdfToExistingPo(po.id, e)}
                                    className="hidden"
                                  />
                                </label>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate" title={po.linkName || po.remarks || ''}>
                              {po.linkName || po.remarks || '—'}
                            </td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                              <button
                                id={`btn-delete-unlinked-po-${po.id}`}
                                type="button"
                                onClick={() => onDeleteUnlinkedFinancePo(po.id)}
                                className="px-2 py-1 rounded text-rose-600 hover:bg-rose-50 text-[11px] font-semibold inline-flex items-center gap-1"
                                title="Remove unlinked PO"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
            <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => closeFinanceCard('new-po')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Collapse Detail</span>
              </button>
            </div>
          </div>
        )}

        {/* CARD 2: PO Already Linked to Project (After CTS chooses PO) */}
        {openCards['linked-po'] && (
          <div
            id="finance-card-linked-po"
            className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  02. PO Linked to Project
                </h3>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5 tabular-nums">
                  <span>Linked Active Projects: {linkedProjectPos.length}</span>
                  <span aria-hidden="true">·</span>
                  <span>Active Linked Value: {formatRmCurrency(linkedProjectTotal)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Populated after CTS selects PO for a project</span>
                </div>
              </div>
              <button
                id="btn-finance-close-card-linked-po"
                type="button"
                onClick={() => closeFinanceCard('linked-po')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                title="Collapse Linked PO detail"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>

            {linkedProjectPos.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No active POs linked to projects yet. Upload a New PO in Card 1 and select it on the CTS Project Dashboard to link it here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-600">
                      <th className="py-2.5 px-3">PO Number</th>
                      <th className="py-2.5 px-2.5 whitespace-nowrap">Project Code</th>
                      <th className="py-2.5 px-3 min-w-[240px] max-w-[310px]">Project Name</th>
                      <th className="py-2.5 px-2.5">Vendor / Contractor</th>
                      <th className="py-2.5 px-2.5">PO Date</th>
                      <th className="py-2.5 px-2.5 text-right">PO Total Value</th>
                      <th className="py-2.5 px-2.5">RFS Date</th>
                      <th className="py-2.5 px-2.5">PO Status &amp; Progress</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {linkedProjectPos.map((proj) => {
                      const poSummary = computeProjectPoSummary(proj);
                      const linkedMeta = proj.linkedFinancePoId
                        ? financePoById.get(proj.linkedFinancePoId)
                        : undefined;
                      const vendorDisplay = proj.poVendor || linkedMeta?.vendor || proj.contractor;
                      const attachedPdfUrl = linkedMeta?.poDocumentDataUrl || proj.poDocumentDataUrl;
                      const attachedPdfName = linkedMeta?.poDocumentName || proj.poDocumentName;
                      const attachedPdfSize = linkedMeta?.poDocumentSizeBytes || proj.poDocumentSizeBytes;

                      return (
                        <tr key={proj.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-900">
                              {proj.poNumber}
                            </div>
                            {linkedMeta?.linkedAt && (
                              <div className="text-[11px] text-blue-700 font-medium">
                                CTS Linked · {linkedMeta.linkedAt.slice(0, 10)}
                              </div>
                            )}
                            {attachedPdfUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenPoPdfPreview(
                                    proj.poNumber || 'PO',
                                    attachedPdfName,
                                    attachedPdfSize,
                                    attachedPdfUrl
                                  )
                                }
                                className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-[10.5px] font-semibold transition-colors"
                                title={attachedPdfName || 'View attached PO PDF'}
                              >
                                <FileText className="w-3 h-3 text-rose-600 shrink-0" />
                                <span>View PO PDF</span>
                              </button>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenDetails(proj)}
                              className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold hover:bg-emerald-700 transition-colors cursor-pointer"
                            >
                              {proj.code}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 min-w-[240px] max-w-[310px] whitespace-normal">
                            <button
                              type="button"
                              onClick={() => onOpenDetails(proj)}
                              className="text-left font-bold text-slate-900 hover:text-emerald-700 transition-colors leading-snug break-words cursor-pointer"
                            >
                              {proj.name}
                            </button>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {proj.region} · {proj.projectType || 'Project'}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-800">
                            {vendorDisplay}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-slate-700">
                            {proj.poDate || proj.startDate || '—'}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap font-mono tabular-nums">
                            <span className="font-bold text-emerald-700">
                              {poSummary.formattedTotal}
                            </span>
                            {poSummary.activeVoCount > 0 && (
                              <span className="block text-[10.5px] text-indigo-700">
                                Base {poSummary.formattedBase} + {poSummary.activeVoCount} VO
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-blue-700 font-semibold">
                            {proj.approvedEotRfsDate || proj.ctsRfsDate || '—'}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800 tabular-nums">
                              {poSummary.poStatus} · {proj.overallProgress}% site
                            </div>
                            {proj.poProgress && (
                              <div className="text-[11px] text-slate-500 max-w-[220px] truncate">
                                {proj.poProgress}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => jumpToLedgerEditor(proj)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit PO/VO</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenDetails(proj)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>View</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => closeFinanceCard('linked-po')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Collapse Detail</span>
              </button>
            </div>
          </div>
        )}

        {/* CARD 3: PO & VO Closed Only */}
        {openCards['closed-po-vo'] && (
          <div
            id="finance-card-closed-po-vo"
            className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  03. PO &amp; VO Closed Only
                </h3>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5 tabular-nums">
                  <span>Closed POs: {closedPoVoStats.closedBaseCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>Closed VOs: {closedPoVoStats.closedVoCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>Total Closed Value: {formatRmCurrency(closedPoVoStats.totalClosedAmount)}</span>
                </div>
              </div>
              <button
                id="btn-finance-close-card-closed-po-vo"
                type="button"
                onClick={() => closeFinanceCard('closed-po-vo')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                title="Collapse Closed PO & VO detail"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>

            {closedPoVoRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No PO or VO records are marked as PO Closed yet. Once Finance updates a Base PO or VO PO status to PO Closed, it appears exclusively in this card.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-600">
                      <th className="py-2.5 px-3 whitespace-nowrap">Project Code</th>
                      <th className="py-2.5 px-3 min-w-[240px] max-w-[310px]">Project Name</th>
                      <th className="py-2.5 px-2.5">Vendor / Contractor</th>
                      <th className="py-2.5 px-2.5">Closed Base PO</th>
                      <th className="py-2.5 px-2.5">Closed VO PO(s)</th>
                      <th className="py-2.5 px-2.5 text-right">Closed Total Value</th>
                      <th className="py-2.5 px-2.5">RFS / Completion</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {closedPoVoRows.map((row) => {
                      const { project: proj, poSummary, isBaseClosed, closedVos, closedCombinedAmount } = row;
                      const vendorDisplay = proj.poVendor || proj.contractor;

                      return (
                        <tr key={proj.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenDetails(proj)}
                              className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold hover:bg-emerald-700 transition-colors cursor-pointer"
                            >
                              {proj.code}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 min-w-[240px] max-w-[310px] whitespace-normal">
                            <button
                              type="button"
                              onClick={() => onOpenDetails(proj)}
                              className="text-left font-bold text-slate-900 hover:text-emerald-700 transition-colors leading-snug break-words cursor-pointer"
                            >
                              {proj.name}
                            </button>
                            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {proj.region} · {proj.overallProgress}% progress
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-800">
                            {vendorDisplay}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {isBaseClosed ? (
                              <div>
                                <div className="font-mono font-bold text-emerald-800">
                                  {proj.poNumber || 'N/A'} · PO Closed
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                  {proj.poDate || proj.startDate || '—'} · {poSummary.formattedBase}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Base PO ({poSummary.poStatus}) — VO Closed Only
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 min-w-[200px]">
                            {closedVos.length > 0 ? (
                              <div className="space-y-1">
                                {closedVos.map((vo) => (
                                  <div key={vo.id} className="text-[11px] font-mono tabular-nums">
                                    <span className="font-bold text-emerald-800">
                                      {vo.voPoNumber}
                                    </span>
                                    <span className="text-slate-400"> · </span>
                                    <span className="font-semibold text-slate-800">
                                      {vo.voPoValue || 'RM 0'}
                                    </span>
                                    <span className="text-slate-400"> · </span>
                                    <span className="text-emerald-700">PO Closed</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap font-mono font-bold text-emerald-800 tabular-nums">
                            {formatRmCurrency(closedCombinedAmount)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px] text-slate-600 tabular-nums">
                            <div>RFS: {proj.approvedEotRfsDate || proj.ctsRfsDate || '—'}</div>
                            <div>Comp: {proj.actualCompletionDate || proj.targetEndDate || '—'}</div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => jumpToLedgerEditor(proj)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit PO/VO</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenDetails(proj)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>View</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => closeFinanceCard('closed-po-vo')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Collapse Detail</span>
              </button>
            </div>
          </div>
        )}

        {/* CARD 4: Greenbook / Final Claim End-to-End Flow Monitor */}
        {openCards['greenbook-flow'] && (
          <div
            id="finance-card-greenbook-flow"
            className="bg-white rounded-2xl border border-teal-200 overflow-hidden shadow-xs"
          >
            <div className="px-5 py-3.5 bg-teal-50/70 border-b border-teal-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BookOpenCheck className="w-4 h-4 text-teal-700" />
                  <span>04. Greenbook / Final Claim Flow Monitor</span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Live end-to-end status of Greenbook &amp; Final Claim submissions from Contractor Portals through CTS Project Admin / Rollout to Finance receipt.
                </p>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { key: 'ALL', label: `All (${greenbookStats.items.length})` },
                  { key: 'Submitted to CTS', label: `New at CTS (${greenbookStats.newlySubmitted.length})` },
                  { key: 'Under CTS Verification', label: `Verifying (${greenbookStats.inVerification.length})` },
                  { key: 'Approved & Forwarded to Finance', label: `Sent to Finance (${greenbookStats.forwardedToFinance.length})` },
                  { key: 'Finance Received / Paid', label: `Received / Paid (${greenbookStats.paid.length})` },
                  { key: 'Returned to Contractor', label: `Returned (${greenbookStats.returned.length})` }
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setGreenbookStageFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      greenbookStageFilter === tab.key
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredFinanceGreenbooks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No Greenbook / Final Claim submissions recorded for this stage yet.
              </div>
            ) : (
              <div className="p-4 space-y-3 max-h-[460px] overflow-y-auto">
                {filteredFinanceGreenbooks.map(({ project, submission }) => {
                  const activeStepIdx = getGreenbookFlowStepIndex(submission.status);
                  const isReturned = submission.status === 'Returned to Contractor';
                  const isAwaitingFinance = submission.status === 'Approved & Forwarded to Finance';
                  const poSummary = computeProjectPoSummary(project);
                  const matchedVo =
                    submission.targetType === 'VO_PO'
                      ? (project.voPos || []).find(
                          (vo) =>
                            (submission.voId && vo.id === submission.voId) ||
                            vo.voPoNumber === submission.poNumber
                        )
                      : undefined;
                  const targetValueText =
                    submission.targetType === 'VO_PO'
                      ? matchedVo?.voPoValue || 'RM 0'
                      : poSummary.formattedBase;
                  const draftFinanceNote =
                    financeGbRemarks[submission.id] ?? submission.financeRemarks ?? '';

                  return (
                    <div
                      key={submission.id}
                      className={`p-3.5 rounded-xl border space-y-2.5 ${
                        isAwaitingFinance
                          ? 'bg-emerald-50/45 border-emerald-300'
                          : isReturned
                          ? 'bg-rose-50/35 border-rose-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between flex-wrap gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                              {submission.greenbookRefNo}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-bold">
                              To: {submission.submittedTo || 'CTS Project'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                submission.targetType === 'VO_PO'
                                  ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                  : 'bg-slate-100 text-slate-800 border-slate-200'
                              }`}
                            >
                              {submission.targetType === 'VO_PO' ? '+VO PO' : 'Base PO'}: {submission.poNumber} ({targetValueText})
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getGreenbookStatusBadgeClass(
                                submission.status
                              )}`}
                            >
                              {submission.status}
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-slate-900">
                            [{project.code}] {project.name} ·{' '}
                            <span className="text-slate-600 font-semibold">{submission.contractor}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 flex items-center gap-3 flex-wrap">
                            <span>
                              Submitted: <strong>{submission.submittedDate}</strong> ({submission.submittedBy})
                            </span>
                            {submission.reviewedBy && (
                              <span>
                                CTS Reviewer: <strong>{submission.reviewedBy}</strong>
                              </span>
                            )}
                            {submission.documentName && (
                              <span className="inline-flex items-center gap-1 text-teal-700 font-semibold">
                                <FileText className="w-3 h-3" />
                                <span>
                                  {submission.documentName}
                                  {submission.documentSizeBytes
                                    ? ` (${formatPoDocSize(submission.documentSizeBytes)})`
                                    : ''}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {submission.documentDataUrl && (
                            <a
                              href={submission.documentDataUrl}
                              download={submission.documentName || `${submission.greenbookRefNo}.pdf`}
                              className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                              <span>Doc</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenDetails(project)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Project Detail</span>
                          </button>
                        </div>
                      </div>

                      {/* 4-Step Visual Flow */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {GREENBOOK_FLOW_STEPS.map((step, idx) => {
                          const isCompleted = !isReturned && activeStepIdx >= idx;
                          const isCurrent = !isReturned && activeStepIdx === idx;
                          return (
                            <div
                              key={step.key}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 ${
                                isReturned && idx === 0
                                  ? 'bg-rose-100 border-rose-300 text-rose-900'
                                  : isCurrent
                                  ? 'bg-teal-600 border-teal-600 text-white'
                                  : isCompleted
                                  ? 'bg-teal-50 border-teal-200 text-teal-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-400'
                              }`}
                            >
                              <span>{idx + 1}.</span>
                              <span className="truncate">{step.label}</span>
                            </div>
                          );
                        })}
                      </div>

                      {(submission.remarks || submission.ctsRemarks || submission.financeRemarks) && (
                        <div className="text-[11px] space-y-1 bg-slate-50/80 p-2.5 rounded-lg border border-slate-100">
                          {submission.remarks && (
                            <p className="text-slate-600">
                              <strong className="text-slate-800">Contractor Note:</strong> {submission.remarks}
                            </p>
                          )}
                          {submission.ctsRemarks && (
                            <p className="text-blue-800">
                              <strong>CTS Review ({submission.reviewedBy || 'CTS'}):</strong>{' '}
                              {submission.ctsRemarks}
                            </p>
                          )}
                          {submission.financeRemarks && (
                            <p className="text-teal-800">
                              <strong>Finance Note ({submission.financeReceivedBy || 'Finance'}):</strong>{' '}
                              {submission.financeRemarks}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Finance Confirmation Bar when CTS has Forwarded to Finance */}
                      {onReviewGreenbook && isAwaitingFinance && (
                        <div className="pt-2 border-t border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                          <input
                            type="text"
                            value={draftFinanceNote}
                            onChange={(e) =>
                              setFinanceGbRemarks((prev) => ({
                                ...prev,
                                [submission.id]: e.target.value
                              }))
                            }
                            placeholder="Optional GRN / Invoice / Payment reference..."
                            className="flex-1 min-w-[200px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onReviewGreenbook(
                                project.id,
                                submission.id,
                                'Finance Received / Paid',
                                draftFinanceNote
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirm Finance Received / Paid</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => closeFinanceCard('greenbook-flow')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Collapse Detail</span>
              </button>
            </div>
          </div>
        )}
      </section>


      {/* Unified Search, Filters & Scrollable Finance Project List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Section Header */}
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-emerald-700" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Finance Department PO &amp; VO Live Ledger
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 tabular-nums">
              {filteredRows.length} project{filteredRows.length !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="text-xs text-slate-600 font-medium">
            Filtered Issuance: <strong className="text-emerald-700">{filteredTotals.formattedTotalIssuance}</strong>
            {' '}(Base {filteredTotals.formattedBase} + VO {filteredTotals.formattedVoTotal})
          </div>
        </div>

        {/* Integrated Search Engine, PO Status Tabs & Filters */}
        <div className="p-3.5 sm:p-4 bg-white border-b border-slate-200 space-y-3">
          {/* Top Row: Scope Pills & Search Bar with Search Button */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Scope Tabs */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                id="btn-finance-scope-all"
                type="button"
                onClick={() => setPoScope('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  poScope === 'all'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                All POs ({projects.length})
              </button>
              <button
                id="btn-finance-scope-open"
                type="button"
                onClick={() => setPoScope('open')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  poScope === 'open'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-blue-50/70 text-blue-800 border-blue-200 hover:bg-blue-100'
                }`}
              >
                Open PO ({fleetStats.openCount})
              </button>
              <button
                id="btn-finance-scope-closed"
                type="button"
                onClick={() => setPoScope('closed')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  poScope === 'closed'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                PO Closed ({fleetStats.closedCount})
              </button>
              <button
                id="btn-finance-scope-cancelled"
                type="button"
                onClick={() => setPoScope('cancelled')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  poScope === 'cancelled'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-rose-50/70 text-rose-800 border-rose-200 hover:bg-rose-100'
                }`}
              >
                PO Cancelled ({fleetStats.cancelledCount})
              </button>
              <button
                id="btn-finance-scope-vo"
                type="button"
                onClick={() => setPoScope('with-vo')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  poScope === 'with-vo'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-indigo-50/70 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                }`}
              >
                With VO PO ({fleetStats.withVoCount})
              </button>
            </div>

            {/* Search Input + Search Button */}
            <div className="flex items-center gap-2 w-full lg:w-auto lg:min-w-[360px]">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="input-finance-search"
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
                  placeholder="Search PO No, Project Name, Code, VO No..."
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:bg-white focus:outline-hidden"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Clear finance search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                id="btn-finance-search"
                type="button"
                onClick={handleTriggerSearch}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>
            </div>
          </div>

          {/* Bottom Row: Secondary Filters & Sort */}
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <label htmlFor="finance-filter-type" className="font-semibold text-slate-600 flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Type:</span>
                </label>
                <select
                  id="finance-filter-type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                >
                  <option value="ALL">All Types</option>
                  {projectTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="finance-filter-contractor" className="font-semibold text-slate-600 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Contractor:</span>
                </label>
                <select
                  id="finance-filter-contractor"
                  value={contractorFilter}
                  onChange={(e) => setContractorFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                >
                  <option value="ALL">All Contractors</option>
                  {contractors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="finance-filter-capex-progress" className="font-semibold text-slate-600 flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5 text-amber-600" />
                  <span>PO/VO Progress:</span>
                </label>
                <select
                  id="finance-filter-capex-progress"
                  value={capexProgressFilter}
                  onChange={(e) => setCapexProgressFilter(e.target.value)}
                  className="max-w-[240px] bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                >
                  <option value="ALL">All PO/VO Progress Stages</option>
                  <option value="CAPEX_FINANCE">Submitted to Finance (#3, #8, #9)</option>
                  <option value="CAPEX_GRN">Received Claim · Pending GRN/Invoice (#10)</option>
                  <option value="CAPEX_REJECTED">Rejected &amp; Returned (#5)</option>
                  <option value="CAPEX_UNSET">Pending Contractor Update</option>
                  {PO_PROGRESS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="finance-sort-by" className="font-semibold text-slate-600 flex items-center gap-1">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                <span>Sort:</span>
              </label>
              <select
                id="finance-sort-by"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              >
                <option value="rfs-asc">RFS Date (Earliest First)</option>
                <option value="po-date-desc">Date PO (Newest First)</option>
                <option value="total-desc">Total PO Value (High → Low)</option>
                <option value="vo-desc">VO Value (High → Low)</option>
                <option value="progress-desc">Live Progress (High → Low)</option>
                <option value="name-asc">Project Name (A → Z)</option>
              </select>
              {(appliedSearch || poScope !== 'all' || typeFilter !== 'ALL' || contractorFilter !== 'ALL' || capexProgressFilter !== 'ALL' || divisionFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    handleClearSearch();
                    setPoScope('all');
                    setDivisionFilter('ALL');
                    setTypeFilter('ALL');
                    setContractorFilter('ALL');
                    setCapexProgressFilter('ALL');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold transition-colors cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Project List Table */}
        {filteredRows.length === 0 ? (
          <div className="p-12 text-center">
            <Landmark className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-800">No PO records match your filter</h3>
            <p className="text-xs text-slate-500 mt-1">
              Try clearing your search or switching back to All POs.
            </p>
            <button
              type="button"
              onClick={() => {
                handleClearSearch();
                setPoScope('all');
                setDivisionFilter('ALL');
                setTypeFilter('ALL');
                setContractorFilter('ALL');
                setCapexProgressFilter('ALL');
              }}
              className="mt-4 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              Reset Finance Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto overflow-y-auto max-h-[600px]">
            <table className="w-full text-left border-collapse min-w-[1280px]">
              <thead className="sticky top-0 z-10 shadow-xs">
                <tr className="bg-slate-900 text-white text-[10.5px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-2.5">Open PO / Status</th>
                  <th className="py-2.5 px-2.5">Date PO / SOF / VO</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Project Code</th>
                  <th className="py-2.5 px-3 min-w-[240px] max-w-[310px]">Project Name</th>
                  <th className="py-2.5 px-2.5 text-right">PO Value</th>
                  <th className="py-2.5 px-2.5">VO</th>
                  <th className="py-2.5 px-2.5 text-right">VO Value</th>
                  <th className="py-2.5 px-2.5 text-right">Total PO Issuance</th>
                  <th className="py-2.5 px-2.5">PO &amp; VO Progress</th>
                  <th className="py-2.5 px-2.5">Live Progress</th>
                  <th className="py-2.5 px-2.5">RFS Date</th>
                  <th className="py-2.5 px-2.5 text-right">Finance Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredRows.map((proj) => {
                  const poSummary = computeProjectPoSummary(proj);
                  const rfsAlert = evaluateRfsAlertForProject(proj);
                  const typeMeta = getProjectTypeMeta(proj.projectType);
                  const statusMeta = proj.projectStatus ? PROJECT_STATUS_METAS[proj.projectStatus] : null;
                  const isEditingHere = editingProjectId === proj.id;
                  const displayPoDate = proj.poDate || proj.startDate || '-';

                  return (
                    <React.Fragment key={proj.id}>
                      <tr
                        id={`finance-ledger-row-${proj.id}`}
                        className={`transition-colors align-top ${
                          poSummary.isCancelled
                            ? 'bg-rose-50/30 hover:bg-rose-50/50'
                            : 'hover:bg-slate-50/90'
                        }`}
                      >
                        {/* Column 1: Open PO & Editable Status Selector (Finance Dept Only) */}
                        <td className="py-3.5 px-3.5 whitespace-nowrap">
                          <div className="space-y-1.5">
                            <div className="font-mono font-bold text-slate-900 text-xs">
                              {proj.poNumber || 'N/A'}
                            </div>
                            <select
                              aria-label={`PO Status for ${proj.code}`}
                              value={poSummary.poStatus}
                              onChange={(e) =>
                                handleQuickStatusChange(proj, e.target.value as PoStatusChoice)
                              }
                              className={`text-[10.5px] font-black rounded-md px-2 py-1 border cursor-pointer focus:ring-2 focus:ring-emerald-500 focus:outline-hidden ${getPoStatusBadgeClass(
                                poSummary.poStatus
                              )}`}
                            >
                              {PO_STATUS_OPTIONS.map((opt) => (
                                <option key={opt} value={opt} className="bg-white text-slate-900 font-semibold">
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>

                        {/* Column 2: Date PO including VO Date */}
                        <td className="py-3.5 px-3.5 whitespace-nowrap">
                          <div className="space-y-1.5">
                            <div>
                              <span className="text-[9.5px] font-bold uppercase text-slate-400 block">
                                Date PO
                              </span>
                              <span className="font-mono font-semibold text-slate-800 inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-emerald-600" />
                                <span>{displayPoDate}</span>
                              </span>
                            </div>
                            {proj.sofDate && (
                              <div>
                                <span className="text-[9.5px] font-bold uppercase text-blue-500 block">
                                  SOF Date
                                </span>
                                <span className="font-mono font-semibold text-blue-800 inline-flex items-center gap-1">
                                  <Calendar className="w-3 h-3 text-blue-500" />
                                  <span>{proj.sofDate}</span>
                                </span>
                              </div>
                            )}
                            {poSummary.voPos.length > 0 && (
                              <div className="pt-1 border-t border-slate-100 space-y-0.5">
                                <span className="text-[9.5px] font-bold uppercase text-indigo-600 block">
                                  VO Date{poSummary.voPos.length > 1 ? 's' : ''}
                                </span>
                                {poSummary.voPos.map((vo, idx) => (
                                  <div
                                    key={vo.id}
                                    className="text-[10.5px] font-mono text-indigo-900 flex items-center gap-1"
                                  >
                                    <span className="text-indigo-400 font-sans">#{idx + 1}:</span>
                                    <span>{vo.issuedDate || '-'}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Column 3: Project Code */}
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(proj)}
                            className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold hover:bg-emerald-700 transition-colors cursor-pointer"
                          >
                            {proj.code}
                          </button>
                        </td>

                        {/* Column 4: Project Name */}
                        <td className="py-2.5 px-3 min-w-[240px] max-w-[310px] whitespace-normal">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(proj)}
                            className="text-left font-bold text-[12.5px] text-slate-900 hover:text-emerald-700 transition-colors leading-snug whitespace-normal break-words cursor-pointer"
                          >
                            {proj.name}
                          </button>
                          <div className="flex items-center gap-1 flex-wrap mt-1">
                            {proj.projectType && (
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${typeMeta.badgeClass}`}>
                                {proj.projectType}
                              </span>
                            )}
                            <span className="text-[10.5px] font-medium text-slate-500">
                              {proj.contractor}
                            </span>
                          </div>
                        </td>

                        {/* Column 4: PO Value (Base PO) */}
                        <td className="py-3.5 px-3.5 text-right whitespace-nowrap tabular-nums">
                          <span
                            className={`font-bold ${
                              poSummary.isCancelled ? 'line-through text-rose-500' : 'text-slate-900'
                            }`}
                          >
                            {poSummary.formattedBase}
                          </span>
                          {poSummary.isCancelled && (
                            <span className="block text-[9.5px] font-bold text-rose-600">
                              PO Cancelled
                            </span>
                          )}
                        </td>

                        {/* Column 5: VO (Variation Order POs with VO Status) */}
                        <td className="py-3.5 px-3.5 min-w-[185px]">
                          {poSummary.voCount > 0 ? (
                            <div className="space-y-1">
                              {poSummary.voPos.map((vo) => {
                                const voStat = vo.voStatus || 'Open PO';
                                return (
                                  <div
                                    key={vo.id}
                                    className={`px-2 py-1 rounded border text-[11px] ${
                                      voStat === 'PO Cancelled'
                                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                                        : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className={`font-mono font-bold ${voStat === 'PO Cancelled' ? 'line-through' : ''}`}>
                                        {vo.voPoNumber || 'VO PO'}
                                      </span>
                                      <span className={`px-1 py-0.2 rounded text-[9px] font-black border ${getPoStatusBadgeClass(voStat)}`}>
                                        {voStat}
                                      </span>
                                    </div>
                                    {vo.description && (
                                      <div className="text-[10px] opacity-80 line-clamp-1 mt-0.5">
                                        {vo.description}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-500">
                              No VO
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openFinanceEditor(proj, true)}
                            className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 hover:text-indigo-900 hover:underline"
                          >
                            <Plus className="w-3 h-3" />
                            <span>+VO PO</span>
                          </button>
                        </td>

                        {/* Column 6: VO Value */}
                        <td className="py-3.5 px-3.5 text-right whitespace-nowrap tabular-nums">
                          {poSummary.voCount > 0 ? (
                            <div>
                              <span
                                className={`font-bold block ${
                                  poSummary.isCancelled ? 'line-through text-rose-500' : 'text-indigo-700'
                                }`}
                              >
                                {poSummary.formattedVoTotal}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                ({poSummary.activeVoCount}/{poSummary.voCount} active)
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 font-medium">RM 0</span>
                          )}
                        </td>

                        {/* Column 7: Total PO Issuance (PO + VO) */}
                        <td className="py-3.5 px-3.5 text-right whitespace-nowrap tabular-nums">
                          {poSummary.isCancelled ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-black bg-rose-100 text-rose-700">
                              <Ban className="w-3 h-3" />
                              <span>RM 0</span>
                            </span>
                          ) : (
                            <>
                              <span className="font-black text-emerald-700 text-xs sm:text-sm block">
                                {poSummary.formattedTotal}
                              </span>
                              {poSummary.activeVoCount > 0 && (
                                <span className="text-[10px] text-slate-500 block">
                                  incl. +{poSummary.activeVoCount} VO
                                </span>
                              )}
                            </>
                          )}
                        </td>

                        {/* Column 8: PO & VO Progress for CAPEX Update */}
                        <td className="py-3.5 px-3.5 min-w-[250px] max-w-[300px]">
                          <div className="space-y-1.5">
                            <div>
                              <span className="text-[9.5px] font-bold uppercase text-slate-400 block mb-0.5">
                                PO ({proj.poNumber || 'Base PO'})
                              </span>
                              {proj.poProgress ? (
                                <div
                                  className={`px-2 py-1 rounded border text-[10.5px] font-semibold leading-snug ${getPoProgressBadgeClass(
                                    proj.poProgress
                                  )}`}
                                >
                                  {proj.poProgress}
                                </div>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] text-slate-400 italic">
                                  Pending Contractor PO Progress
                                </span>
                              )}
                            </div>

                            {poSummary.voPos.length > 0 && (
                              <div className="pt-1 border-t border-slate-100 space-y-1">
                                <span className="text-[9.5px] font-bold uppercase text-indigo-600 block">
                                  +VO PO Progress ({poSummary.voPos.length})
                                </span>
                                {poSummary.voPos.map((vo, idx) => (
                                  <div key={vo.id} className="space-y-0.5">
                                    <span className="text-[9.5px] font-mono font-bold text-indigo-900 block">
                                      #{idx + 1} {vo.voPoNumber || 'VO PO'}
                                    </span>
                                    {vo.voProgress ? (
                                      <div
                                        className={`px-2 py-1 rounded border text-[10px] font-semibold leading-snug ${getPoProgressBadgeClass(
                                          vo.voProgress
                                        )}`}
                                      >
                                        {vo.voProgress}
                                      </div>
                                    ) : (
                                      <span className="inline-block px-1.5 py-0.5 rounded border border-indigo-100 bg-indigo-50/40 text-[9.5px] text-indigo-400 italic">
                                        Pending VO Progress
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Column 8: Live Project Progress */}
                        <td className="py-3.5 px-3.5 min-w-[170px]">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-slate-900 tabular-nums">
                                {proj.overallProgress}%
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  proj.status === 'Completed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : proj.status === 'Critical Overdue'
                                    ? 'bg-rose-100 text-rose-800'
                                    : proj.status === 'Delayed'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {proj.status}
                              </span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  proj.overallProgress >= 100
                                    ? 'bg-emerald-500'
                                    : proj.status === 'Critical Overdue'
                                    ? 'bg-rose-500'
                                    : proj.status === 'Delayed'
                                    ? 'bg-amber-500'
                                    : 'bg-blue-600'
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, proj.overallProgress))}%` }}
                              />
                            </div>
                            {proj.projectStatus && (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                  statusMeta?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {proj.projectStatus}
                              </span>
                            )}
                            {(() => {
                              const wl = getEffectiveWayleave(proj);
                              const wlMeta = getWayleaveStatusMeta(wl.wayleaveStatus);
                              return (
                                <div className="text-[10px] font-semibold tabular-nums">
                                  <span className="text-slate-500">WL: </span>
                                  <span className={wlMeta.textClass}>
                                    {wlMeta.shortLabel} ({wl.progressPercentage}%)
                                  </span>
                                </div>
                              );
                            })()}
                          </div>
                        </td>

                        {/* Column 9: RFS Date */}
                        <td className="py-3.5 px-3.5 whitespace-nowrap">
                          <div className="space-y-1">
                            <div className="font-bold text-blue-800 font-mono">
                              {proj.ctsRfsDate || 'Pending'}
                            </div>
                            {rfsAlert && (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black tracking-wide ${
                                  rfsAlert.label === 'CRITICAL'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-amber-500 text-white'
                                }`}
                              >
                                {rfsAlert.label === 'CRITICAL' ? (
                                  <ShieldAlert className="w-2.5 h-2.5" />
                                ) : (
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                )}
                                <span>
                                  {rfsAlert.label}{' '}
                                  {rfsAlert.daysRemaining < 0
                                    ? `(${Math.abs(rfsAlert.daysRemaining)}d late)`
                                    : rfsAlert.daysRemaining === 0
                                    ? '(Today)'
                                    : `(${rfsAlert.daysRemaining}d left)`}
                                </span>
                              </span>
                            )}
                            <div className="text-[10px] text-slate-500">
                              Comp: {proj.actualCompletionDate || proj.targetEndDate || '-'}
                            </div>
                          </div>
                        </td>

                        {/* Column 10: Finance Actions */}
                        <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                isEditingHere ? closeFinanceEditor() : openFinanceEditor(proj, false)
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 ${
                                isEditingHere
                                  ? 'bg-slate-800 text-white'
                                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200'
                              }`}
                              title="Edit PO / VO Status, Dates & Values (Finance Only)"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>{isEditingHere ? 'Close Editor' : 'Edit PO/VO'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenDetails(proj)}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                              title="Inspect Project Details"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>View</span>
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Exclusive Finance Department PO / VO Editor Drawer Row */}
                      {isEditingHere && (
                        <tr className="bg-emerald-50/60 border-y-2 border-emerald-300">
                          <td colSpan={12} className="p-4">
                            <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-xs space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-700 text-white uppercase tracking-wider">
                                    Finance PO / VO Editor
                                  </span>
                                  <span className="font-bold text-slate-900 text-xs">
                                    {proj.code} — {proj.name}
                                  </span>
                                </div>
                                <span className="text-[11px] text-emerald-700 font-semibold">
                                  Saves &amp; syncs live to CTS Admin, Contractor &amp; Management dashboards
                                </span>
                              </div>

                              {/* Base PO Edit Fields */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    PO Status (Open / Closed / Cancelled)
                                  </label>
                                  <select
                                    value={draftPoStatus}
                                    onChange={(e) => setDraftPoStatus(e.target.value as PoStatusChoice)}
                                    className={`w-full rounded-lg px-2.5 py-2 text-xs font-bold border focus:ring-2 focus:ring-emerald-500 focus:outline-hidden ${getPoStatusBadgeClass(
                                      draftPoStatus
                                    )}`}
                                  >
                                    {PO_STATUS_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt} className="bg-white text-slate-900">
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    PO Number
                                  </label>
                                  <input
                                    type="text"
                                    value={draftPoNumber}
                                    onChange={(e) => setDraftPoNumber(e.target.value)}
                                    placeholder="e.g. PO-2026-8812"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    Base PO Value (RM)
                                  </label>
                                  <input
                                    type="text"
                                    value={draftPoValue}
                                    onChange={(e) => setDraftPoValue(e.target.value)}
                                    placeholder="e.g. RM 195,000"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    Date PO
                                  </label>
                                  <input
                                    type="date"
                                    value={draftPoDate}
                                    onChange={(e) => setDraftPoDate(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-blue-600 mb-1">
                                    SOF Date
                                  </label>
                                  <input
                                    type="date"
                                    value={draftSofDate}
                                    onChange={(e) => setDraftSofDate(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                                  />
                                </div>

                                <div className="sm:col-span-2 lg:col-span-5">
                                  <label className="block text-[10px] font-bold uppercase text-amber-700 mb-1">
                                    PO Progress (CAPEX Claim / GRN Status)
                                  </label>
                                  <select
                                    value={draftPoProgress}
                                    onChange={(e) => setDraftPoProgress(e.target.value)}
                                    className={`w-full rounded-lg px-2.5 py-2 text-xs font-semibold border focus:ring-2 focus:ring-emerald-500 focus:outline-hidden ${getPoProgressBadgeClass(
                                      draftPoProgress
                                    )}`}
                                  >
                                    <option value="" className="bg-white text-slate-700">
                                      -- Select PO Progress --
                                    </option>
                                    {PO_PROGRESS_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt} className="bg-white text-slate-900">
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              {/* VO PO List */}
                              <div className="space-y-2 pt-2 border-t border-slate-100">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold uppercase text-indigo-800">
                                    Variation Order POs (+VO PO) — Number, Value, VO Date &amp; VO Status
                                  </span>
                                  <button
                                    type="button"
                                    onClick={handleAddDraftVo}
                                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>+VO PO</span>
                                  </button>
                                </div>

                                {draftVoPos.length === 0 ? (
                                  <p className="text-[11px] text-slate-400 italic">
                                    No VO POs attached. Click "+VO PO" to add one.
                                  </p>
                                ) : (
                                  <div className="space-y-2">
                                    {draftVoPos.map((vo, idx) => (
                                      <div
                                        key={vo.id}
                                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-indigo-50/50 border border-indigo-200 rounded-lg p-2.5"
                                      >
                                        <div className="sm:col-span-2">
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO #{idx + 1} No.
                                          </label>
                                          <input
                                            type="text"
                                            value={vo.voPoNumber}
                                            onChange={(e) =>
                                              handleUpdateDraftVo(vo.id, 'voPoNumber', e.target.value)
                                            }
                                            placeholder="VO-PO-..."
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-mono font-bold text-slate-900"
                                          />
                                        </div>

                                        <div className="sm:col-span-2">
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO Value (RM)
                                          </label>
                                          <input
                                            type="text"
                                            value={vo.voPoValue}
                                            onChange={(e) =>
                                              handleUpdateDraftVo(vo.id, 'voPoValue', e.target.value)
                                            }
                                            placeholder="RM 25,000"
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-bold text-indigo-900"
                                          />
                                        </div>

                                        <div className="sm:col-span-2">
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO Date
                                          </label>
                                          <input
                                            type="date"
                                            value={vo.issuedDate || ''}
                                            onChange={(e) =>
                                              handleUpdateDraftVo(vo.id, 'issuedDate', e.target.value)
                                            }
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-mono text-slate-900"
                                          />
                                        </div>

                                        <div className="sm:col-span-2">
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO Status
                                          </label>
                                          <select
                                            value={vo.voStatus || 'Open PO'}
                                            onChange={(e) =>
                                              handleUpdateDraftVo(vo.id, 'voStatus', e.target.value)
                                            }
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-bold text-slate-900"
                                          >
                                            {PO_STATUS_OPTIONS.map((opt) => (
                                              <option key={opt} value={opt}>
                                                {opt}
                                              </option>
                                            ))}
                                          </select>
                                        </div>

                                        <div className="sm:col-span-3">
                                          <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                                            VO Scope / Notes
                                          </label>
                                          <input
                                            type="text"
                                            value={vo.description || ''}
                                            onChange={(e) =>
                                              handleUpdateDraftVo(vo.id, 'description', e.target.value)
                                            }
                                            placeholder="Reason / remarks"
                                            className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-800"
                                          />
                                        </div>

                                        <div className="sm:col-span-1 flex justify-end">
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveDraftVo(vo.id)}
                                            className="p-1.5 rounded text-rose-600 hover:bg-rose-100"
                                            title="Remove VO PO"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </div>

                                        <div className="sm:col-span-12 pt-1.5 border-t border-indigo-100">
                                          <label className="block text-[9.5px] font-bold uppercase text-indigo-700 mb-0.5">
                                            VO #{idx + 1} PO Progress (CAPEX Claim / GRN Status)
                                          </label>
                                          <select
                                            value={vo.voProgress || ''}
                                            onChange={(e) =>
                                              handleUpdateDraftVo(vo.id, 'voProgress', e.target.value)
                                            }
                                            className={`w-full rounded px-2 py-1.5 text-xs font-semibold border ${getPoProgressBadgeClass(
                                              vo.voProgress
                                            )}`}
                                          >
                                            <option value="" className="bg-white text-slate-700">
                                              -- Select VO #{idx + 1} PO Progress --
                                            </option>
                                            {PO_PROGRESS_OPTIONS.map((opt) => (
                                              <option key={opt} value={opt} className="bg-white text-slate-900">
                                                {opt}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Live Total Preview & Save Bar */}
                              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                                <div className="text-xs text-slate-600">
                                  Updated PO Issuance:{' '}
                                  <strong className="text-emerald-700 text-sm">
                                    {draftPreviewSummary?.formattedTotal}
                                  </strong>
                                  {draftPreviewSummary && draftPreviewSummary.activeVoCount > 0 && (
                                    <span className="ml-2 text-indigo-700 font-semibold">
                                      (Base {draftPreviewSummary.formattedBase} + VO {draftPreviewSummary.formattedVoTotal})
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={closeFinanceEditor}
                                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveFinanceEditor(proj)}
                                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    <span>Save &amp; Sync All Dashboards</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 text-xs font-extrabold text-slate-900">
                  <td className="py-3 px-3.5" colSpan={3}>
                    TOTAL ACTIVE ({filteredRows.length} Project{filteredRows.length !== 1 ? 's' : ''})
                  </td>
                  <td className="py-3 px-3.5 text-right tabular-nums">
                    {filteredTotals.formattedBase}
                  </td>
                  <td className="py-3 px-3.5 text-indigo-700">
                    {filteredTotals.totalVoCount} Active VO{filteredTotals.totalVoCount !== 1 ? 's' : ''}
                  </td>
                  <td className="py-3 px-3.5 text-right tabular-nums text-indigo-800">
                    {filteredTotals.formattedVoTotal}
                  </td>
                  <td className="py-3 px-3.5 text-right tabular-nums text-emerald-700 text-sm">
                    {formatRmCurrency(filteredTotals.totalIssuanceAmount)}
                  </td>
                  <td className="py-3 px-3.5 text-indigo-800">
                    {filteredTotals.capexReadyRows} CAPEX Ready (#3/#8/#9/#10)
                  </td>
                  <td className="py-3 px-3.5">
                    <span className="inline-flex items-center gap-1 text-blue-800">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Avg: {filteredTotals.avgProgress}%</span>
                    </span>
                  </td>
                  <td className="py-3 px-3.5" colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* In-App PO PDF Document Preview Modal */}
      {previewPdfDoc && (
        <div
          id="modal-finance-po-pdf-preview"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={handleClosePoPdfPreview}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                  Purchase Order PDF · {previewPdfDoc.poNumber}
                </span>
                <h4 className="text-sm font-bold truncate flex items-center gap-2">
                  <span className="truncate">{previewPdfDoc.fileName}</span>
                  {previewPdfDoc.sizeBytes ? (
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      ({formatPoDocSize(previewPdfDoc.sizeBytes)})
                    </span>
                  ) : null}
                </h4>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewPdfDoc.blobUrl || previewPdfDoc.dataUrl}
                  download={previewPdfDoc.fileName}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
                <button
                  id="btn-close-finance-po-pdf-preview"
                  type="button"
                  onClick={handleClosePoPdfPreview}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  aria-label="Close PDF preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 p-4 flex flex-col items-center justify-center min-h-[420px]">
              <iframe
                title={`PO PDF Preview - ${previewPdfDoc.fileName}`}
                src={previewPdfDoc.blobUrl || previewPdfDoc.dataUrl}
                className="w-full h-[72vh] rounded-lg border border-slate-300 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
