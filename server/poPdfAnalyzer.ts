import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { extractImages, extractText, getDocumentProxy } from 'unpdf';

export interface ExtractedPoFields {
  siteName: string;
  poNumber: string;
  poDate: string;
  poTotalValue: string;
  deliveryOrRfsDate: string;
  vendor: string;
  linkName: string;
  summaryNotes: string;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12'
};

function createGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please check Settings > Secrets or Netlify Environment Variables.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function normalizeIsoDate(raw: string): string {
  const trimmed = (raw || '').trim().replace(/(\d)(?:st|nd|rd|th)\b/gi, '$1');
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // YYYY/MM/DD or YYYY.MM.DD
  const ymd = trimmed.match(/^(\d{4})[\/\.\-](\d{1,2})[\/\.\-](\d{1,2})$/);
  if (ymd) {
    const [, yyyy, mm, dd] = ymd;
    const m = Number(mm);
    const d = Number(dd);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    }
  }
  // DD/MM/YYYY, DD-MM-YYYY, or DD.MM.YYYY (Malaysian standard)
  const dmy = trimmed.match(/^(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})$/);
  if (dmy) {
    const [, dd, mm, yy] = dmy;
    const yyyy = yy.length === 2 ? `20${yy}` : yy;
    const m = Number(mm);
    const d = Number(dd);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    }
  }
  // DD MMM YYYY or DD-MMM-YYYY (e.g., 10 May 2026, 10-May-26)
  const dMonY = trimmed.match(/^(\d{1,2})[\s\-\/\.]+([A-Za-z]{3,9})[\s\-\/\.,]+(\d{2,4})$/);
  if (dMonY) {
    const [, dd, mon, yy] = dMonY;
    const mm = MONTH_MAP[mon.toLowerCase()];
    const yyyy = yy.length === 2 ? `20${yy}` : yy;
    if (mm) {
      return `${yyyy}-${mm}-${dd.padStart(2, '0')}`;
    }
  }
  // MMM DD, YYYY (e.g., May 10, 2026)
  const monDY = trimmed.match(/^([A-Za-z]{3,9})[\s\-\.]+(\d{1,2}),?[\s\-]+(\d{2,4})$/);
  if (monDY) {
    const [, mon, dd, yy] = monDY;
    const mm = MONTH_MAP[mon.toLowerCase()];
    const yyyy = yy.length === 2 ? `20${yy}` : yy;
    if (mm) {
      return `${yyyy}-${mm}-${dd.padStart(2, '0')}`;
    }
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return '';
}

function isBuyerCompanyName(candidate: string): boolean {
  const lower = candidate.toLowerCase();
  return (
    lower.includes('celcom timur') ||
    lower.includes('cts horizon') ||
    /^cts\b/.test(lower) ||
    /\bcts\s+sdn\b/.test(lower)
  );
}

function parsePoFieldsFromPlainText(
  rawText: string,
  knownVendors: string[]
): ExtractedPoFields {
  const normalizedText = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ');

  const lines = normalizedText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const joinedText = lines.join('\n');

  const datePatternStr =
    '(?:\\d{4}[\\/\\.\\-]\\d{1,2}[\\/\\.\\-]\\d{1,2}|\\d{1,2}[\\/\\.\\-]\\d{1,2}[\\/\\.\\-]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?[\\s\\-\\/\\.]+[A-Za-z]{3,9}[\\s\\-\\/\\.,]+\\d{2,4}|[A-Za-z]{3,9}[\\s\\-\\.]+\\d{1,2}(?:st|nd|rd|th)?,?[\\s\\-]+\\d{2,4})';

  // 1. Purchase Order Number
  let poNumber = '';
  const poPatterns = [
    /(?:Purchase\s+Order|P\.?\s*O\.?)\s*(?:No\.?|Number|#|Ref\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\/\-_\.]{2,40})/i,
    /(?:Order|Doc(?:ument)?)\s*(?:No\.?|Number|#|Ref\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\/\-_\.]{2,40})/i,
    /(?:Purchase\s+Order|P\.?\s*O\.?)\s*(?:No\.?|Number|#|Ref\.?)\s*\n\s*([A-Z0-9][A-Z0-9\/\-_\.]{2,40})/i,
    /\b(CTS[\-\/]PO[\-\/][A-Z0-9\-\/]{2,32})\b/i,
    /\b(PO[\-\/][A-Z0-9\-\/]{3,32})\b/i,
    /\b(45\d{8})\b/
  ];
  for (const regex of poPatterns) {
    const match = joinedText.match(regex);
    if (match?.[1]) {
      const candidate = match[1].trim().replace(/[;,.:]+$/, '');
      if (candidate.length >= 3 && !/^(DATE|TOTAL|VALUE|VENDOR|DELIVERY|RFS)$/i.test(candidate)) {
        poNumber = candidate;
        break;
      }
    }
  }

  // 2. PO Date
  let poDate = '';
  const poDatePatterns = [
    new RegExp(
      `(?:Purchase\\s+Order|P\\.?\\s*O\\.?|Order|Issued?|Document)\\s*Date\\s*[:\\-]?\\s*(${datePatternStr})`,
      'i'
    ),
    new RegExp(
      `(?:Purchase\\s+Order|P\\.?\\s*O\\.?|Order|Issued?|Document)\\s*Date\\s*\\n\\s*(${datePatternStr})`,
      'i'
    ),
    new RegExp(`(?:^|\\n)\\s*Date\\s*[:\\-]\\s*(${datePatternStr})`, 'i')
  ];
  for (const regex of poDatePatterns) {
    const match = joinedText.match(regex);
    if (match?.[1]) {
      const iso = normalizeIsoDate(match[1]);
      if (iso) {
        poDate = iso;
        break;
      }
    }
  }

  // 3. Delivery Date / RFS Date
  let deliveryOrRfsDate = '';
  const deliveryDatePatterns = [
    new RegExp(
      `(?:Delivery\\s*\\/?\\s*RFS|RFS\\s*\\/?\\s*Delivery|Required\\s+Delivery|Expected\\s+Delivery|Target\\s+(?:Completion|Delivery|RFS)|Delivery|RFS|Completion|Required\\s+By|Due)\\s*Date\\s*[:\\-]?\\s*(${datePatternStr})`,
      'i'
    ),
    new RegExp(
      `(?:Delivery\\s*\\/?\\s*RFS|Delivery|RFS|Required\\s+By|Due)\\s*(?:Date)?\\s*[:\\-]\\s*(${datePatternStr})`,
      'i'
    ),
    new RegExp(
      `(?:Delivery\\s*\\/?\\s*RFS|Delivery|RFS|Completion)\\s*Date\\s*\\n\\s*(${datePatternStr})`,
      'i'
    )
  ];
  for (const regex of deliveryDatePatterns) {
    const match = joinedText.match(regex);
    if (match?.[1]) {
      const iso = normalizeIsoDate(match[1]);
      if (iso) {
        deliveryOrRfsDate = iso;
        break;
      }
    }
  }

  // 4. PO Total Value
  let poTotalValue = '';
  const totalPatterns = [
    /(?:Grand\s+Total|Net\s+Total|Total\s+(?:PO\s+)?(?:Value|Amount|Payable|Price|Cost|Sum|Incl\.?\s*(?:SST|Tax|GST))|P\.?\s*O\.?\s*(?:Total\s+)?(?:Value|Amount))\s*(?:\(\s*(RM|MYR|USD|SGD)\s*\))?\s*[:\-]?\s*(RM|MYR|USD|SGD)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:Grand\s+Total|Net\s+Total|Total\s+(?:Value|Amount|Payable)|Total)\s*[:\-]?\s*\(?(RM|MYR|USD|SGD)\)?\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:Grand\s+Total|Net\s+Total|Total\s+(?:Value|Amount)|Total)\s*\n\s*\(?(RM|MYR|USD|SGD)?\)?\s*([\d,]+(?:\.\d{1,2})?)/i
  ];
  for (const regex of totalPatterns) {
    const match = joinedText.match(regex);
    const amountRaw = match?.[3] || match?.[2];
    const currencyRaw = match?.[3] ? match[1] || match[2] : match?.[1];
    if (amountRaw) {
      const numeric = parseFloat(amountRaw.replace(/,/g, ''));
      if (Number.isFinite(numeric) && numeric > 0) {
        const currency =
          (currencyRaw || 'RM').toUpperCase() === 'MYR' ? 'RM' : (currencyRaw || 'RM').toUpperCase();
        poTotalValue = `${currency} ${numeric.toLocaleString('en-MY', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        })}`;
        break;
      }
    }
  }
  if (!poTotalValue) {
    const rmMatches = Array.from(joinedText.matchAll(/\b(?:RM|MYR)\s*([\d,]+(?:\.\d{1,2})?)\b/gi));
    let maxVal = 0;
    for (const m of rmMatches) {
      const val = parseFloat((m[1] || '').replace(/,/g, ''));
      if (Number.isFinite(val) && val > maxVal) {
        maxVal = val;
      }
    }
    if (maxVal > 0) {
      poTotalValue = `RM ${maxVal.toLocaleString('en-MY', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
    }
  }

  // 5. Vendor / Contractor Name
  let vendor = '';
  const vendorPatterns = [
    /(?:Vendor|Supplier|Contractor)(?:\s+Name)?\s*[:\-]\s*([^\n]{2,90})/i,
    /(?:Issued\s+To|To|Messrs\.?|M\/S)\s*[:\-]?\s*([^\n]{2,90})/i,
    /(?:Vendor|Supplier|Contractor|Messrs\.?|M\/S)(?:\s+Name)?\s*\n\s*([^\n]{2,90})/i
  ];
  for (const regex of vendorPatterns) {
    const match = joinedText.match(regex);
    if (match?.[1]) {
      const cleanedVendor = match[1]
        .replace(/\b(?:Delivery|RFS|PO\s*Date|PO\s*No|Total|Date|Attn|Tel|Fax|Email)\b.*$/i, '')
        .trim()
        .replace(/[;,:\-]+$/, '')
        .trim();
      if (cleanedVendor.length >= 2 && !isBuyerCompanyName(cleanedVendor)) {
        vendor = cleanedVendor;
        break;
      }
    }
  }

  if (!vendor && knownVendors.length > 0) {
    const lowerText = joinedText.toLowerCase();
    for (const kv of knownVendors) {
      const trimmedKv = kv.trim();
      if (trimmedKv.length >= 3 && lowerText.includes(trimmedKv.toLowerCase())) {
        const lineMatch = lines.find(
          (ln) => ln.toLowerCase().includes(trimmedKv.toLowerCase()) && !isBuyerCompanyName(ln)
        );
        if (lineMatch && lineMatch.length <= 80) {
          vendor = lineMatch.replace(/^(?:Vendor|Supplier|Contractor|To)\s*[:\-]\s*/i, '').trim();
        } else {
          vendor = trimmedKv;
        }
        break;
      }
    }
  }

  // 6. Site Name
  let siteName = '';
  const sitePatterns = [
    /(?:Site\s+Name|Project\s+Site|Site\s+ID\s*(?:&|\/)\s*Name|Site\s+Location|Delivery\s+Site|Station\s+Name)\s*[:\-]\s*([^\n]{2,140})/i,
    /(?:Site\s+Name|Project\s+Site|Site\s+Location)\s*\n\s*([^\n]{2,140})/i,
    /(?:^|\n)\s*Site\s*[:\-]\s*([^\n]{2,140})/i
  ];
  for (const regex of sitePatterns) {
    const match = joinedText.match(regex);
    if (match?.[1]) {
      const cleanedSite = match[1]
        .replace(/\b(?:PO\s*No|PO\s*Date|Delivery\s*Date|RFS\s*Date|Link\s*Name|Vendor|Total)\b.*$/i, '')
        .trim()
        .replace(/[;,:\-]+$/, '')
        .trim();
      if (cleanedSite.length >= 2 && !isBuyerCompanyName(cleanedSite)) {
        siteName = cleanedSite.slice(0, 200);
        break;
      }
    }
  }

  // 7. Link Name
  let linkName = '';
  const linkPatterns = [
    /(?:Link\s+Name|Fibre\s+Link|Fiber\s+Link|Optical\s+Link|Link\s+Description|Link\s*\/\s*Route|Route\s+Name|Span\s+Name)\s*[:\-]\s*([^\n]{2,180})/i,
    /(?:Link\s+Name|Fibre\s+Link|Fiber\s+Link|Link\s+Description)\s*\n\s*([^\n]{2,180})/i,
    /(?:^|\n)\s*(?:Link|Route|Span)\s*[:\-]\s*([^\n]{2,180})/i
  ];
  for (const regex of linkPatterns) {
    const match = joinedText.match(regex);
    if (match?.[1]) {
      const cleanedLink = match[1]
        .replace(/\b(?:PO\s*No|PO\s*Date|Delivery\s*Date|RFS\s*Date|Site\s*Name|Vendor|Total)\b.*$/i, '')
        .trim()
        .replace(/[;,:\-]+$/, '')
        .trim();
      if (cleanedLink.length >= 2) {
        linkName = cleanedLink.slice(0, 220);
        break;
      }
    }
  }

  // 8. Optional brief summary note
  let summaryNotes = '';
  const scopeMatch = joinedText.match(
    /(?:Subject|Project|Description|Scope|Title)\s*[:\-]\s*([^\n]{4,140})/i
  );
  if (scopeMatch?.[1]) {
    summaryNotes = scopeMatch[1].trim().slice(0, 140);
  }

  return {
    siteName,
    poNumber,
    poDate,
    poTotalValue,
    deliveryOrRfsDate,
    vendor,
    linkName,
    summaryNotes
  };
}

async function extractPoFieldsFromPdfBuffer(
  pdfBase64: string,
  knownVendors: string[]
): Promise<{ extracted: ExtractedPoFields; hasTextLayer: boolean; capturedCount: number }> {
  const buffer = Buffer.from(pdfBase64, 'base64');
  const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
  const rawText = (typeof text === 'string' ? text : '').trim();
  if (!rawText) {
    return {
      extracted: {
        siteName: '',
        poNumber: '',
        poDate: '',
        poTotalValue: '',
        deliveryOrRfsDate: '',
        vendor: '',
        linkName: '',
        summaryNotes: ''
      },
      hasTextLayer: false,
      capturedCount: 0
    };
  }
  const extracted = parsePoFieldsFromPlainText(rawText, knownVendors);
  const capturedCount = [
    extracted.siteName,
    extracted.poNumber,
    extracted.poDate,
    extracted.poTotalValue,
    extracted.deliveryOrRfsDate,
    extracted.vendor,
    extracted.linkName
  ].filter(Boolean).length;

  return { extracted, hasTextLayer: true, capturedCount };
}

function safeParseExtractedJson(rawText: string): Partial<ExtractedPoFields> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Partial<ExtractedPoFields>;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]) as Partial<ExtractedPoFields>;
    }
    throw new Error('Could not parse extracted Purchase Order fields from PDF response.');
  }
}

const unavailableModels = new Set<string>();

function sanitizeShortErrorHint(raw: string): string {
  const cleaned = raw
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[redacted]')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const msgMatch = cleaned.match(/"message"\s*:\s*"([^"]{4,120})"/);
  if (msgMatch?.[1]) {
    return msgMatch[1];
  }
  const statusMatch = cleaned.match(/"status"\s*:\s*"([A-Z_]+)"/) || cleaned.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  if (statusMatch?.[1]) {
    return statusMatch[1];
  }
  return cleaned.slice(0, 100);
}

function formatFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      message:
        'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets or Netlify Environment Variables.'
    };
  }
  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('UNAUTHENTICATED') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    raw.includes('403') ||
    raw.includes('401')
  ) {
    return {
      status: 403,
      message:
        'Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets (or Netlify Environment Variables), or enter the PO details manually.'
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Daily free-tier Gemini API quota reached for PDF auto-analysis. You can upgrade to a billing-enabled API key in Settings > Secrets for higher quota, or fill in the PO fields manually below.'
    };
  }
  if (
    raw.includes('NOT_FOUND') ||
    raw.includes('404') ||
    lower.includes('unable to find suitable provider')
  ) {
    const hint = sanitizeShortErrorHint(raw);
    return {
      status: 404,
      message: `Gemini model unavailable for this deployment (${hint || '404'}). Please verify your Gemini API configuration or fill in the PO details manually.`
    };
  }
  if (
    raw.includes('INVALID_ARGUMENT') ||
    raw.includes('400') ||
    lower.includes('document has no pages') ||
    lower.includes('password')
  ) {
    const hint = sanitizeShortErrorHint(raw);
    return {
      status: 400,
      message: hint
        ? `This PDF could not be read by Gemini AI (400: ${hint}). Please make sure the PDF is not password-protected or corrupted, or fill in the PO details manually.`
        : 'This PDF could not be read by Gemini AI (400). Please make sure the PDF is not password-protected or corrupted, or fill in the PO details manually.'
    };
  }
  if (
    raw.includes('503') ||
    raw.includes('504') ||
    raw.includes('UNAVAILABLE') ||
    lower.includes('timeout') ||
    lower.includes('fetch failed')
  ) {
    return {
      status: 503,
      message:
        'Gemini AI service temporarily timed out or was unavailable. Please click Retry in a moment, or fill in the PO details manually.'
    };
  }
  const hint = sanitizeShortErrorHint(raw);
  return {
    status: 500,
    message: hint
      ? `Unable to extract fields automatically from this PDF (${hint}). Please verify the file is a readable, unencrypted PDF or fill in the PO details manually.`
      : 'Unable to extract fields automatically from this PDF. Please verify the file is a readable, unencrypted PDF or fill in the PO details manually.'
  };
}

async function extractEmbeddedPngImagesFromPdf(pdfBase64: string): Promise<string[]> {
  try {
    const buffer = Buffer.from(pdfBase64, 'base64');
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const maxPages = Math.min(pdf.numPages || 1, 2);
    const pngBase64List: string[] = [];
    let totalBytes = 0;

    for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
      const pageImages = await extractImages(pdf, pageNum, { format: 'png' });
      if (!Array.isArray(pageImages) || pageImages.length === 0) continue;

      // Prefer larger scan/page images over tiny logos/icons
      const sorted = [...pageImages].sort((a, b) => b.width * b.height - a.width * a.height);
      const meaningful = sorted.filter((img) => img.width >= 120 || img.height >= 120);
      const selected = (meaningful.length > 0 ? meaningful : sorted).slice(0, 2);

      for (const img of selected) {
        if (!img.data || img.data.length === 0) continue;
        if (totalBytes + img.data.length > 3.5 * 1024 * 1024) continue;
        totalBytes += img.data.length;
        pngBase64List.push(Buffer.from(img.data).toString('base64'));
      }
    }
    return pngBase64List;
  } catch (err) {
    console.error('PO PDF embedded PNG extraction skipped:', err);
    return [];
  }
}

async function extractRawTextFromPdf(pdfBase64: string): Promise<string> {
  try {
    const buffer = Buffer.from(pdfBase64, 'base64');
    const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
    return (typeof text === 'string' ? text : '').trim();
  } catch {
    return '';
  }
}

function normalizeParsedPo(parsed: Partial<ExtractedPoFields>): ExtractedPoFields {
  return {
    siteName: String(parsed.siteName ?? '').trim().slice(0, 200),
    poNumber: String(parsed.poNumber ?? '').trim(),
    poDate: normalizeIsoDate(String(parsed.poDate ?? '')),
    poTotalValue: String(parsed.poTotalValue ?? '').trim(),
    deliveryOrRfsDate: normalizeIsoDate(String(parsed.deliveryOrRfsDate ?? '')),
    vendor: String(parsed.vendor ?? '').trim(),
    linkName: String(parsed.linkName ?? '').trim().slice(0, 220),
    summaryNotes: String(parsed.summaryNotes ?? '').trim()
  };
}

function isAuthErrorMessage(errMsg: string): boolean {
  const errLower = errMsg.toLowerCase();
  return (
    errMsg.includes('API_KEY_INVALID') ||
    errMsg.includes('PERMISSION_DENIED') ||
    errMsg.includes('UNAUTHENTICATED') ||
    errLower.includes('api key not valid') ||
    errLower.includes('invalid api key') ||
    errMsg.includes('403') ||
    errMsg.includes('401')
  );
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  if (timeoutMs <= 0) {
    return Promise.reject(new Error(`Request timeout (${label})`));
  }
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Request timeout after ${timeoutMs}ms (${label})`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function analyzePoPdfWithRetry(
  pdfBase64: string,
  fileName: string,
  knownVendors: string[]
): Promise<ExtractedPoFields> {
  const ai = createGeminiClient();

  const vendorHint =
    knownVendors.length > 0
      ? `Known system contractors/vendors include: ${knownVendors.join(', ')}. If the PO vendor clearly matches one of these (even with Sdn Bhd / Technologies / Engineering suffix), still return the exact vendor name shown on the PO document.`
      : '';

  const prompt = [
    'You are a Finance Purchase Order (PO) document extraction assistant for a Malaysian telecommunications company (CTS / Celcom Timur Sabah).',
    'Analyze the attached Purchase Order document (including scanned images, stamps, or tables) carefully and extract ONLY the exact values for these 7 fields:',
    '1. siteName: The Site Name, Project Site, Site ID & Name, Tower/POP/Exchange/Building Site, or Delivery Site location referenced on the PO (NOT the buyer company name Celcom Timur Sabah / CTS).',
    '2. poNumber: The Purchase Order Number (e.g., CTS-PO-26-04-058, PO-2026-1234, 4500012345, CTS/PO/...).',
    '3. poDate: The Purchase Order Date / Issue Date / Document Date in strictly YYYY-MM-DD format.',
    '4. poTotalValue: The Purchase Order Total Value / Grand Total / Net Total (including SST/tax if grand total is shown). Include currency symbol like "RM 250,000.00" or numeric amount.',
    '5. deliveryOrRfsDate: The Delivery Date, RFS Date, Required Delivery Date, Target Completion Date, or Required By Date in strictly YYYY-MM-DD format.',
    '6. vendor: The Vendor / Supplier / Contractor company name to whom the Purchase Order is issued (NOT the buyer/issuer Celcom Timur Sabah / CTS).',
    '7. linkName: The Link Name, Fiber Link, Transmission Link, Route / Span name (e.g., "Site A - Site B", "KK Bypass - Tuaran", or the link/corridor description listed in the PO subject, header, or line items).',
    '8. summaryNotes: Optional concise 1-line summary of the PO scope if visible (max 140 characters).',
    vendorHint,
    `File name for reference: ${fileName || 'purchase-order.pdf'}.`,
    'If a specific field cannot be found anywhere in the document, return an empty string "" for that field. Do not invent or guess values.'
  ]
    .filter(Boolean)
    .join('\n');

  const plainJsonPrompt = `${prompt}\nReturn ONLY a raw JSON object with exact keys: siteName, poNumber, poDate, poTotalValue, deliveryOrRfsDate, vendor, linkName, summaryNotes.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      siteName: {
        type: Type.STRING,
        description: 'Site Name, Project Site, or Delivery Site location referenced on the PO, or empty string if absent.'
      },
      poNumber: {
        type: Type.STRING,
        description: 'Purchase Order Number extracted from the PDF, or empty string if absent.'
      },
      poDate: {
        type: Type.STRING,
        description: 'Purchase Order Date in YYYY-MM-DD format, or empty string if absent.'
      },
      poTotalValue: {
        type: Type.STRING,
        description:
          'Total value / grand total of the Purchase Order (e.g. RM 125,000.00), or empty string if absent.'
      },
      deliveryOrRfsDate: {
        type: Type.STRING,
        description: 'Delivery Date or RFS Date in YYYY-MM-DD format, or empty string if absent.'
      },
      vendor: {
        type: Type.STRING,
        description: 'Vendor / supplier / contractor company name receiving the PO, or empty string if absent.'
      },
      linkName: {
        type: Type.STRING,
        description:
          'Link Name, Fiber Link, Route, or Span description (e.g. Site A - Site B) extracted from the PO, or empty string if absent.'
      },
      summaryNotes: {
        type: Type.STRING,
        description: 'Optional brief 1-line summary of PO description/project scope.'
      }
    },
    required: [
      'siteName',
      'poNumber',
      'poDate',
      'poTotalValue',
      'deliveryOrRfsDate',
      'vendor',
      'linkName',
      'summaryNotes'
    ]
  };

  // On Netlify free tier, functions have a strict 10-second hard timeout.
  // Prioritize ultra-fast zero-thinking models first on Netlify (1.2-2.5s per PDF) and enforce an 8.2s deadline
  // so real 200KB-4MB scanned POs always return clean JSON well before Netlify's 10s gateway cutoff.
  const isNetlify = process.env.NETLIFY === 'true' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
  const deadlineMs = Date.now() + (isNetlify ? 8200 : 25000);
  const getRemainingMs = () => deadlineMs - Date.now();

  type Candidate = {
    model: string;
    thinkingMode: 'low-level' | 'zero-budget' | 'none';
    useSchema: boolean;
    useJsonMime: boolean;
  };

  const allCandidates: Candidate[] = isNetlify
    ? [
        { model: 'gemini-3.1-flash-lite', thinkingMode: 'none', useSchema: true, useJsonMime: true },
        { model: 'gemini-2.5-flash-lite', thinkingMode: 'none', useSchema: true, useJsonMime: true },
        { model: 'gemini-2.5-flash', thinkingMode: 'zero-budget', useSchema: true, useJsonMime: true },
        { model: 'gemini-4-hydrogen', thinkingMode: 'low-level', useSchema: true, useJsonMime: true }
      ]
    : [
        { model: 'gemini-4-hydrogen', thinkingMode: 'low-level', useSchema: true, useJsonMime: true },
        { model: 'gemini-3.1-flash-lite', thinkingMode: 'none', useSchema: true, useJsonMime: true },
        { model: 'gemini-2.5-flash-lite', thinkingMode: 'none', useSchema: true, useJsonMime: true },
        { model: 'gemini-2.5-flash', thinkingMode: 'zero-budget', useSchema: true, useJsonMime: true }
      ];

  let primaryModelError: unknown = null;
  let lastError: unknown = null;

  // Stage 1: Direct PDF multimodal extraction (application/pdf)
  for (const candidate of allCandidates) {
    if (unavailableModels.has(candidate.model)) {
      continue;
    }
    const remaining = getRemainingMs();
    if (remaining < 900) {
      break;
    }

    const maxAttempts = isNetlify ? 1 : 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const thinkingConfig =
          candidate.thinkingMode === 'low-level'
            ? { thinkingLevel: ThinkingLevel.LOW }
            : candidate.thinkingMode === 'zero-budget'
              ? { thinkingBudget: 0 }
              : undefined;

        const configObj =
          thinkingConfig || candidate.useSchema || candidate.useJsonMime
            ? {
                ...(thinkingConfig ? { thinkingConfig } : {}),
                ...(candidate.useJsonMime ? { responseMimeType: 'application/json' } : {}),
                ...(candidate.useSchema ? { responseSchema } : {})
              }
            : undefined;

        const callTimeoutMs = Math.min(getRemainingMs(), isNetlify ? 6500 : 18000);
        const response = await withTimeout(
          ai.models.generateContent({
            model: candidate.model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    inlineData: {
                      mimeType: 'application/pdf',
                      data: pdfBase64
                    }
                  },
                  {
                    text: candidate.useSchema ? prompt : plainJsonPrompt
                  }
                ]
              }
            ],
            ...(configObj ? { config: configObj } : {})
          }),
          callTimeoutMs,
          candidate.model
        );

        const rawText = (response.text ?? '{}').trim();
        return normalizeParsedPo(safeParseExtractedJson(rawText));
      } catch (err) {
        lastError = err;
        if (!primaryModelError) {
          primaryModelError = err;
        }
        const errMsg = err instanceof Error ? err.message : String(err);
        if (isAuthErrorMessage(errMsg)) {
          throw err;
        }

        const isModelUnavailable =
          errMsg.includes('404') ||
          errMsg.includes('NOT_FOUND') ||
          errMsg.toLowerCase().includes('unable to find suitable provider');
        if (isModelUnavailable) {
          unavailableModels.add(candidate.model);
          break;
        }

        const isTransient =
          errMsg.includes('503') ||
          errMsg.includes('502') ||
          errMsg.includes('500') ||
          errMsg.includes('UNAVAILABLE') ||
          errMsg.includes('ECONNRESET');

        if (attempt < maxAttempts && isTransient && getRemainingMs() > 2500) {
          await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
          continue;
        }
        break;
      }
    }
  }

  // Stage 2: Extract embedded scan PNG images from the PDF and send image/png to Gemini Vision
  if (getRemainingMs() > 2200) {
    const embeddedPngs = await extractEmbeddedPngImagesFromPdf(pdfBase64);
    if (embeddedPngs.length > 0) {
      const visionModels = [
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite',
        'gemini-4-hydrogen',
        'gemini-2.5-flash'
      ].filter((m) => !unavailableModels.has(m));
      for (const model of visionModels.slice(0, 2)) {
        const rem = getRemainingMs();
        if (rem < 1500) break;
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: [
                {
                  role: 'user',
                  parts: [
                    ...embeddedPngs.map((data) => ({
                      inlineData: {
                        mimeType: 'image/png',
                        data
                      }
                    })),
                    { text: plainJsonPrompt }
                  ]
                }
              ]
            }),
            rem,
            `${model}:png`
          );
          const rawText = (response.text ?? '{}').trim();
          return normalizeParsedPo(safeParseExtractedJson(rawText));
        } catch (err) {
          lastError = err;
          const errMsg = err instanceof Error ? err.message : String(err);
          if (isAuthErrorMessage(errMsg)) {
            throw err;
          }
        }
      }
    }
  }

  // Stage 3: Send extracted digital PDF text layer directly to Gemini (lightweight, < 1s)
  if (getRemainingMs() > 1200) {
    const rawPdfText = await extractRawTextFromPdf(pdfBase64);
    if (rawPdfText.length >= 20) {
      const textModels = [
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite',
        'gemini-4-hydrogen',
        'gemini-2.5-flash'
      ].filter((m) => !unavailableModels.has(m));
      for (const model of textModels.slice(0, 2)) {
        const rem = getRemainingMs();
        if (rem < 1000) break;
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: `${plainJsonPrompt}\n\n--- PURCHASE ORDER TEXT ---\n${rawPdfText.slice(0, 12000)}`
            }),
            rem,
            `${model}:text`
          );
          const rawText = (response.text ?? '{}').trim();
          return normalizeParsedPo(safeParseExtractedJson(rawText));
        } catch (err) {
          lastError = err;
          const errMsg = err instanceof Error ? err.message : String(err);
          if (isAuthErrorMessage(errMsg)) {
            throw err;
          }
        }
      }
    }
  }

  const finalErr = lastError || primaryModelError;
  throw finalErr instanceof Error ? finalErr : new Error('PO PDF analysis failed.');
}

export async function handleAnalyzePoPdfRequest(
  payload: { pdfBase64?: unknown; fileName?: unknown; knownVendors?: unknown } | null | undefined
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    const { pdfBase64, fileName, knownVendors } = payload || {};

    if (typeof pdfBase64 !== 'string' || !pdfBase64.trim()) {
      return {
        status: 400,
        body: { error: 'Missing PDF file payload for analysis.' }
      };
    }

    const cleanBase64 = pdfBase64
      .trim()
      .replace(/^data:[^;]*;base64,/i, '')
      .replace(/\s+/g, '');

    const approxBytes = Math.floor((cleanBase64.length * 3) / 4);
    if (approxBytes > 5 * 1024 * 1024) {
      return {
        status: 413,
        body: { error: 'PDF file exceeds the 5 MB analysis limit. Please upload a smaller PDF.' }
      };
    }

    const safeFileName =
      typeof fileName === 'string' ? fileName.slice(0, 200) : 'purchase-order.pdf';
    const safeVendors = Array.isArray(knownVendors)
      ? knownVendors
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          .slice(0, 60)
      : [];

    try {
      const extracted = await analyzePoPdfWithRetry(cleanBase64, safeFileName, safeVendors);
      return { status: 200, body: { extracted, analysisSource: 'gemini' } };
    } catch (geminiErr) {
      console.error('PO PDF Gemini analysis error:', geminiErr);
      const friendly = formatFriendlyGeminiError(geminiErr);

      // Genuine digital PDF text-layer extraction fallback when Gemini API is unavailable/rate-limited
      try {
        const parsedPdf = await extractPoFieldsFromPdfBuffer(cleanBase64, safeVendors);
        if (parsedPdf.hasTextLayer && parsedPdf.capturedCount > 0) {
          return {
            status: 200,
            body: {
              extracted: parsedPdf.extracted,
              analysisSource: 'pdf-text',
              notice:
                'Captured directly from the PDF text layer (Gemini AI vision unavailable or quota reached). Please verify all fields before registering.'
            }
          };
        }
      } catch (pdfParseErr) {
        console.error('PO PDF text-layer extraction fallback failed:', pdfParseErr);
      }

      return { status: friendly.status, body: { error: friendly.message } };
    }
  } catch (err) {
    console.error('PO PDF analysis error:', err);
    const friendly = formatFriendlyGeminiError(err);
    return { status: friendly.status, body: { error: friendly.message } };
  }
}
