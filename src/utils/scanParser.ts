export type ScanMode = 'vin' | 'work_order';

export type ParsedScanResult = {
  year?: string;
  make?: string;
  model?: string;
  vin?: string;
  mileage?: string;
  complaint?: string;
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

function extractVin(text: string): string | undefined {
  const labeled = text.match(VIN_LABELED_PATTERN);
  if (labeled?.[1]) {
    const compact = labeled[1].replace(/[\s-]/g, '').toUpperCase();
    if (new RegExp(`^[${VIN_CHAR}]{17}$`).test(compact)) {
      return compact;
    }
  }

  const direct = text.toUpperCase().match(VIN_PATTERN);
  if (direct?.[0]) return direct[0];

  const collapsed = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const collapsedMatch = collapsed.match(new RegExp(`[${VIN_CHAR}]{17}`));
  return collapsedMatch?.[0];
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

function extractMileage(text: string): string | undefined {
  const labeled = text.match(
    /\b(?:ODOMETER|MILEAGE|MILES|ODO)\s*[:#-]?\s*([0-9][0-9,]{0,8})\s*(?:MI|MILES|KM)?\b/i,
  );
  if (labeled?.[1]) {
    return labeled[1].replace(/,/g, '');
  }

  const trailing = text.match(/\b([0-9][0-9,]{2,8})\s*(?:MI|MILES)\b/i);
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

export function parseScanText(text: string, mode: ScanMode): ParsedScanResult {
  const rawText = normalizeText(text);
  const vin = extractVin(rawText);
  const year = extractYear(rawText);
  const make = extractMake(rawText);
  const model = extractModel(rawText, make);

  const result: ParsedScanResult = {
    rawText,
    ...(year ? { year } : {}),
    ...(make ? { make } : {}),
    ...(model ? { model } : {}),
    ...(vin ? { vin } : {}),
  };

  if (mode === 'work_order') {
    const mileage = extractMileage(rawText);
    const complaint = extractComplaint(rawText);
    if (mileage) result.mileage = mileage;
    if (complaint) result.complaint = complaint;
  }

  return result;
}
