import { parseRpoCodes } from '@/services/rpoCodes';

export type ScanMode = 'vin' | 'esn' | 'work_order' | 'parts_invoice' | 'rpo_codes';

export type ParsedInvoicePart = {
  description: string;
  partNumber?: string;
  quantity: number;
  unitCost?: number;
};

export type ParsedScanResult = {
  year?: string;
  make?: string;
  model?: string;
  vin?: string;
  esn?: string;
  engineModel?: string;
  mileage?: string;
  complaint?: string;
  vendor?: string;
  invoiceNumber?: string;
  invoiceParts?: ParsedInvoicePart[];
  rpoCodes?: string[];
  photoUri?: string;
  rawText: string;
};

export const SAMPLE_VIN_SCAN_TEXT = `KENWORTH TRUCK COMPANY
CERTIFICATION LABEL
VIN: 1XKAD49X1KJ211847
YEAR: 2019
MAKE: KENWORTH
MODEL: T880
GVWR: 80,000 LBS
GAWR FRONT: 14,600 LBS
GAWR REAR: 40,000 LBS
ENGINE: CUMMINS X15
ESN: 80123456
ODOMETER: 412887 MI
DATE OF MFR: 03/2019`;

export const SAMPLE_WORK_ORDER_SCAN_TEXT = `SOLIS NOIR FLEET SERVICES
WORK ORDER #: WO-44821
DATE: 12/18/2026
CUSTOMER: NORTHLINE HAULING
UNIT: 1842

YEAR: 2018
MAKE: PETERBILT
MODEL: 579
VIN: 1XPBD49X8JD512903
ODOMETER: 412,887 MI
ENGINE: CUMMINS X15
ESN: 79844102

COMPLAINT: Check engine lamp on. Loss of power on grade. DPF regen will not complete.
CONCERN: Driver reports frequent parked regens and a sulfur smell after shutdown.

TECH NOTES: SPN 3251 FMI 0`;

export const SAMPLE_ESN_SCAN_TEXT = `CUMMINS INC
ENGINE DATA PLATE
ENGINE: CUMMINS X15
ESN: 80123456
ENGINE SERIAL NUMBER: 80123456
HOURS: 12840`;

export const SAMPLE_VENDOR_INVOICE_SCAN_TEXT = `FLEETPRIDE TRUCK PARTS
INVOICE #: INV-908441
DATE: 12/19/2026
CUSTOMER: SOLIS NOIR FLEET SERVICES
PO / WO: WO-44821

QTY  PART NUMBER     DESCRIPTION                      UNIT
1    4358814         DPF DIFFERENTIAL PRESSURE SENSOR  186.40
2    4928594         SENSOR TUBE KIT                  42.15
1    5417891         DOSER GASKET                     18.90
CORE  4358814        DPF SENSOR CORE CHARGE           75.00

SUBTOTAL  364.60
TAX         29.17
TOTAL      393.77`;

export const SAMPLE_RPO_STICKER_SCAN_TEXT = `GM SERVICE PARTS IDENTIFICATION
GMC SIERRA 1500
RPO CODES
GU6  GT4  G80  Z71  MYC  NQH  G86
PAINT: GAZ  TRIM: H2R
AXLE: GU6`;

const VIN_CHAR = 'A-HJ-NPR-Z0-9';
const VIN_PATTERN = new RegExp(`\\b[${VIN_CHAR}]{17}\\b`, 'i');
const VIN_LABELED_PATTERN = new RegExp(
  `\\b(?:VIN|VEHICLE\\s*ID(?:ENTIFICATION)?(?:\\s*NO\\.?)?)\\s*[:#-]?\\s*([${VIN_CHAR}\\s-]{17,25})`,
  'i',
);

const YEAR_MIN = 1980;
const YEAR_MAX = 2027;

const MAKES: { canonical: string; aliases: string[] }[] = [
  { canonical: 'Freightliner', aliases: ['freightliner'] },
  { canonical: 'Peterbilt', aliases: ['peterbilt'] },
  { canonical: 'Kenworth', aliases: ['kenworth'] },
  { canonical: 'International', aliases: ['international', 'navistar'] },
  { canonical: 'Volvo', aliases: ['volvo'] },
  { canonical: 'Mack', aliases: ['mack'] },
  { canonical: 'Cummins', aliases: ['cummins'] },
  { canonical: 'Ford', aliases: ['ford'] },
  { canonical: 'Chevy', aliases: ['chevy', 'chevrolet'] },
  { canonical: 'RAM', aliases: ['ram'] },
  { canonical: 'Oshkosh', aliases: ['oshkosh'] },
  { canonical: 'Rosenbauer', aliases: ['rosenbauer'] },
  { canonical: 'Pierce', aliases: ['pierce'] },
  { canonical: 'Caterpillar', aliases: ['caterpillar', 'cat'] },
];

function normalizeText(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ').trim();
}

function isValidYear(value: string): boolean {
  const year = Number(value);
  return Number.isInteger(year) && year >= YEAR_MIN && year <= YEAR_MAX;
}

function compactVinCandidate(value: string): string | undefined {
  const compact = value.replace(/[\s-]/g, '').toUpperCase();
  if (new RegExp(`^[${VIN_CHAR}]{17}$`).test(compact)) {
    return compact;
  }
  return undefined;
}

function extractVin(text: string, labeledOnly = false): string | undefined {
  const labeled = text.match(VIN_LABELED_PATTERN);
  if (labeled?.[1]) {
    const compact = compactVinCandidate(labeled[1]);
    if (compact) return compact;
  }

  if (labeledOnly) return undefined;

  const direct = text.toUpperCase().match(VIN_PATTERN);
  if (direct?.[0]) return direct[0];

  for (const line of text.split('\n')) {
    const collapsedMatch = line.toUpperCase().replace(/[^A-Z0-9]/g, '').match(
      new RegExp(`[${VIN_CHAR}]{17}`),
    );
    if (collapsedMatch?.[0]) return collapsedMatch[0];
  }

  return undefined;
}

function extractLabeledYear(text: string): string | undefined {
  const labeled = text.match(
    /\b(?:MODEL\s*YEAR|YEAR|YR)\s*[:#-]?\s*((?:19|20)\d{2})\b/i,
  );
  if (labeled?.[1] && isValidYear(labeled[1])) {
    return labeled[1];
  }
  return undefined;
}

function extractLabeledMake(text: string): string | undefined {
  const labeled = text.match(/\b(?:MAKE|MANUFACTURER|MFG)\s*[:#-]?\s*([A-Za-z]+)/i);
  if (labeled?.[1]) {
    return matchMake(labeled[1]);
  }
  return undefined;
}

function extractLabeledModel(text: string): string | undefined {
  const labeled = text.match(
    /\b(?:MODEL|SERIES)\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9\-/.]{0,20})/i,
  );
  if (labeled?.[1] && !isValidYear(labeled[1])) {
    return labeled[1].replace(/[.,;]+$/, '');
  }
  return undefined;
}

function extractYear(text: string): string | undefined {
  const labeled = text.match(
    /\b(?:MODEL\s*YEAR|YEAR|YR)\s*[:#-]?\s*((?:19|20)\d{2})\b/i,
  );
  if (labeled?.[1] && isValidYear(labeled[1])) {
    return labeled[1];
  }

  const years = [...text.matchAll(/\b((?:19|20)\d{2})\b/g)]
    .map((match) => match[1])
    .filter(isValidYear);

  return years[0];
}

function extractMake(text: string): string | undefined {
  const labeled = text.match(/\b(?:MAKE|MANUFACTURER|MFG)\s*[:#-]?\s*([A-Za-z]+)/i);
  if (labeled?.[1]) {
    const fromLabel = matchMake(labeled[1]);
    if (fromLabel) return fromLabel;
  }

  return matchMake(text);
}

function matchMake(text: string): string | undefined {
  const haystack = text.toLowerCase();
  for (const make of MAKES) {
    for (const alias of make.aliases) {
      const pattern = new RegExp(`\\b${alias}\\b`, 'i');
      if (pattern.test(haystack)) {
        return make.canonical;
      }
    }
  }
  return undefined;
}

function extractModel(text: string, make?: string): string | undefined {
  const labeled = text.match(
    /\b(?:MODEL|SERIES)\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9\-/.]{0,20})/i,
  );
  if (labeled?.[1] && !isValidYear(labeled[1])) {
    return labeled[1].replace(/[.,;]+$/, '');
  }

  if (!make) return undefined;

  const makeEntry = MAKES.find((entry) => entry.canonical === make);
  const aliases = makeEntry?.aliases ?? [make];
  for (const alias of aliases) {
    const nearby = text.match(
      new RegExp(
        `\\b${alias}\\b(?:\\s+TRUCK(?:\\s+COMPANY)?)?\\s+([A-Za-z]?\\d{2,4}[A-Za-z]{0,4}|[A-Za-z][A-Za-z0-9\\-]{1,16})`,
        'i',
      ),
    );
    const candidate = nearby?.[1];
    if (
      candidate &&
      !isValidYear(candidate) &&
      !/^(truck|company|motors|vin|year|make|model)$/i.test(candidate)
    ) {
      return candidate;
    }
  }

  return undefined;
}

function extractEsn(text: string): string | undefined {
  const labeled = text.match(
    /\b(?:ESN|ENGINE\s*SERIAL(?:\s*(?:NO\.?|NUMBER|#))?|ENGINE\s*S\/N|ENG(?:INE)?\s*SER(?:IAL)?)\s*[:#-]?\s*([A-Z0-9-]{5,20})\b/i,
  );
  if (labeled?.[1]) {
    return labeled[1].replace(/-/g, '').toUpperCase();
  }
  return undefined;
}

function extractEngineModel(text: string): string | undefined {
  const labeled = text.match(
    /\b(?:ENGINE(?:\s*MODEL)?|ENG)\s*[:#-]\s*([A-Za-z0-9][A-Za-z0-9 .+\-/]{1,32})/i,
  );
  const value = labeled?.[1]?.split('\n')[0]?.replace(/[.,;]+$/, '').trim();
  if (!value) return undefined;
  if (/^(serial|esn|hours|vin)$/i.test(value)) return undefined;
  return value;
}

function extractMileage(text: string): string | undefined {
  const labeled = text.match(
    /\b(?:ODOMETER|MILEAGE|MILES|ODO)\s*[:#-]?\s*([0-9][0-9,]{0,8})\s*(?:MI|MILES|KM)?\b/i,
  );
  if (labeled?.[1]) {
    return labeled[1].replace(/,/g, '');
  }

  const hours = text.match(
    /\b(?:ENGINE\s*HOURS|HOUR\s*METER|HOURS|HRS)\s*[:#-]?\s*([0-9][0-9,.]{0,8})\s*(?:HRS?|HOURS)?\b/i,
  );
  if (hours?.[1]) {
    return hours[1].replace(/,/g, '');
  }

  const trailing = text.match(/\b([0-9][0-9,]{2,8})\s*(?:MI|MILES|HRS?|HOURS)\b/i);
  return trailing?.[1]?.replace(/,/g, '');
}

function extractComplaint(text: string): string | undefined {
  const chunks: string[] = [];
  const pattern =
    /\b(?:CUSTOMER\s+)?(?:COMPLAINT|CONCERN|REASON\s+FOR\s+VISIT)\s*[:#-]?\s*(.+)/gi;

  for (const match of text.matchAll(pattern)) {
    const line = match[1]?.split('\n')[0]?.trim();
    if (line) chunks.push(line);
  }

  if (chunks.length === 0) return undefined;
  return [...new Set(chunks)].join(' ');
}

function extractVendor(text: string): string | undefined {
  const labeled = text.match(/\b(?:VENDOR|SUPPLIER|SOLD\s*BY)\s*[:#-]\s*(.+)/i);
  if (labeled?.[1]) return labeled[1].split('\n')[0]?.trim();
  const firstLine = text.split('\n')[0]?.trim();
  return firstLine || undefined;
}

function extractInvoiceNumber(text: string): string | undefined {
  const match = text.match(
    /\b(?:INVOICE|INV)\s*(?:#|NO\.?|NUMBER)?\s*[:#-]?\s*([A-Z0-9-]{4,})/i,
  );
  return match?.[1];
}

function parseInvoiceLines(text: string): ParsedInvoicePart[] {
  const parts: ParsedInvoicePart[] = [];
  const linePattern =
    /^\s*(?:CORE\s+)?(\d+)\s+([A-Z0-9-]{4,})\s+(.+?)\s+(\d+\.\d{2})\s*$/gim;

  for (const match of text.matchAll(linePattern)) {
    const quantity = Number(match[1]);
    const partNumber = match[2];
    const description = match[3]?.replace(/\s+/g, ' ').trim();
    const unitCost = Number(match[4]);
    if (!description || !Number.isFinite(quantity)) continue;
    parts.push({
      description,
      partNumber,
      quantity: Math.max(1, quantity),
      ...(Number.isFinite(unitCost) ? { unitCost } : {}),
    });
  }

  return parts;
}

export function parseInvoiceScanText(text: string): ParsedScanResult {
  const rawText = normalizeText(text);
  const invoiceParts = parseInvoiceLines(rawText);
  return {
    rawText,
    vendor: extractVendor(rawText),
    invoiceNumber: extractInvoiceNumber(rawText),
    invoiceParts,
  };
}

export function parseRpoScanText(text: string): ParsedScanResult {
  const rawText = normalizeText(text);
  return {
    rawText,
    rpoCodes: parseRpoCodes(rawText),
  };
}

export function parseScanText(text: string, mode: ScanMode): ParsedScanResult {
  if (mode === 'parts_invoice') {
    return parseInvoiceScanText(text);
  }

  if (mode === 'rpo_codes') {
    return parseRpoScanText(text);
  }

  const rawText = normalizeText(text);
  const identityOnly = mode === 'esn';
  const vin = extractVin(rawText, identityOnly);
  const esn = extractEsn(rawText);
  const year = identityOnly ? extractLabeledYear(rawText) : extractYear(rawText);
  const make = identityOnly ? extractLabeledMake(rawText) : extractMake(rawText);
  const model = identityOnly
    ? extractLabeledModel(rawText)
    : extractModel(rawText, make);
  const engineModel = extractEngineModel(rawText);
  const mileage = extractMileage(rawText);

  const result: ParsedScanResult = {
    rawText,
    ...(year ? { year } : {}),
    ...(make ? { make } : {}),
    ...(model ? { model } : {}),
    ...(vin ? { vin } : {}),
    ...(esn ? { esn } : {}),
    ...(engineModel ? { engineModel } : {}),
    ...(mileage ? { mileage } : {}),
  };

  if (mode === 'work_order') {
    const complaint = extractComplaint(rawText);
    if (complaint) result.complaint = complaint;
  }

  return result;
}
