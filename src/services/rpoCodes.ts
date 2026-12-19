export type BuildSpecCategory =
  | 'axle'
  | 'locker'
  | 'transmission'
  | 'transfer_case'
  | 'brake_suspension'
  | 'other';

export type RpoLookupEntry = {
  code: string;
  meaning: string;
  category: BuildSpecCategory;
};

export type DecodedRpoCode = {
  code: string;
  meaning?: string;
  category?: BuildSpecCategory;
  recognized: boolean;
};

export type BuildSpec = {
  axleGearRatio: string;
  lockerDiffType: string;
  transmission: string;
  transferCase: string;
  brakeSuspensionPackage: string;
};

export const EMPTY_BUILD_SPEC: BuildSpec = {
  axleGearRatio: '',
  lockerDiffType: '',
  transmission: '',
  transferCase: '',
  brakeSuspensionPackage: '',
};

/**
 * Starter OEM lookup. Unrecognized codes stay saved verbatim.
 * Swap or extend this table when AI / OCR decode lands.
 */
export const RPO_LOOKUP: RpoLookupEntry[] = [
  { code: 'GU4', meaning: '3.08 axle ratio', category: 'axle' },
  { code: 'GU5', meaning: '3.23 axle ratio', category: 'axle' },
  { code: 'GU6', meaning: '3.42 ratio', category: 'axle' },
  { code: 'GT4', meaning: '3.73 ratio', category: 'axle' },
  { code: 'GT5', meaning: '4.10 axle ratio', category: 'axle' },
  { code: 'G80', meaning: 'Locking diff', category: 'locker' },
  { code: 'G86', meaning: 'Limited-slip differential', category: 'locker' },
  { code: 'MYC', meaning: '6L80 6-speed automatic', category: 'transmission' },
  { code: 'MYD', meaning: '6L90 6-speed automatic', category: 'transmission' },
  { code: 'MQE', meaning: '8-speed automatic', category: 'transmission' },
  { code: 'NQH', meaning: 'Autotrac 2-speed transfer case', category: 'transfer_case' },
  { code: 'NQF', meaning: 'Manual 2-speed transfer case', category: 'transfer_case' },
  { code: 'Z71', meaning: 'Off-road suspension package', category: 'brake_suspension' },
  { code: 'Z85', meaning: 'Increased capacity suspension', category: 'brake_suspension' },
  { code: 'JL1', meaning: 'Integrated trailer brake controller', category: 'brake_suspension' },
  { code: '3.31', meaning: '3.31 axle ratio', category: 'axle' },
  { code: '3.55', meaning: '3.55 axle ratio', category: 'axle' },
  { code: '3.73', meaning: '3.73 axle ratio', category: 'axle' },
  { code: '4.10', meaning: '4.10 axle ratio', category: 'axle' },
  { code: 'XL3', meaning: 'Electronic locking rear differential', category: 'locker' },
  { code: 'X3L', meaning: '3.31 axle ratio', category: 'axle' },
  { code: 'X5L', meaning: '3.55 axle ratio', category: 'axle' },
  { code: 'X7L', meaning: '3.73 axle ratio', category: 'axle' },
  { code: '44G', meaning: '3.55 axle ratio', category: 'axle' },
  { code: '10R80', meaning: '10-speed automatic', category: 'transmission' },
  { code: '6R80', meaning: '6-speed automatic', category: 'transmission' },
  { code: 'DSA', meaning: '3.21 axle ratio', category: 'axle' },
  { code: 'DMC', meaning: '3.55 axle ratio', category: 'axle' },
  { code: 'DMD', meaning: '3.92 axle ratio', category: 'axle' },
  { code: 'DSH', meaning: 'Anti-spin rear differential', category: 'locker' },
  { code: 'DSE', meaning: 'Electronic locking rear differential', category: 'locker' },
  { code: 'DFP', meaning: '8-speed automatic', category: 'transmission' },
  { code: 'DH7', meaning: 'Heavy-duty brake package', category: 'brake_suspension' },
];

const LOOKUP_BY_CODE = new Map(
  RPO_LOOKUP.map((entry) => [entry.code.toUpperCase(), entry]),
);

const SKIP_TOKENS = new Set([
  'VIN',
  'RPO',
  'CODE',
  'CODES',
  'YEAR',
  'MAKE',
  'MODEL',
  'PAINT',
  'TRIM',
  'AXLE',
  'ENGINE',
  'TRANS',
  'COLOR',
  'OPTION',
  'OPTIONS',
  'BUILD',
  'DATA',
  'STICKER',
  'LABEL',
  'GM',
  'FORD',
  'RAM',
  'CHEVY',
  'GMC',
  'THE',
  'AND',
  'FOR',
  'WITH',
  'SERVICE',
  'PARTS',
  'IDENTIFICATION',
  'SIERRA',
  'SILVERADO',
  'TAHOE',
  'SUBURBAN',
  'COLORADO',
  'CANYON',
]);

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function normalizeRpoCode(value: string): string {
  return value.replace(/[^A-Za-z0-9.]/g, '').toUpperCase();
}

export function looksLikeRpoCode(value: string): boolean {
  const code = normalizeRpoCode(value);
  if (!code || SKIP_TOKENS.has(code)) return false;
  if (/^\d{4}$/.test(code)) return false;
  if (/^[A-HJ-NPR-Z0-9]{17}$/.test(code)) return false;
  if (LOOKUP_BY_CODE.has(code)) return true;
  if (/^\d+\.\d{1,2}$/.test(code)) return true;
  return /^[A-Z0-9]{2,8}$/.test(code);
}

function uniqueCodes(tokens: string[]): string[] {
  const seen = new Set<string>();
  const codes: string[] = [];
  for (const token of tokens) {
    if (seen.has(token)) continue;
    seen.add(token);
    codes.push(token);
  }
  return codes;
}

export function parseRpoCodes(text: string): string[] {
  const tokens = text
    .replace(/\r\n/g, '\n')
    .split(/[\s,;|/\\]+/)
    .map((token) => normalizeRpoCode(token))
    .filter((token) => looksLikeRpoCode(token));

  return uniqueCodes(tokens);
}

export function lookupRpoCode(code: string): RpoLookupEntry | undefined {
  return LOOKUP_BY_CODE.get(normalizeRpoCode(code));
}

export function decodeRpoCode(code: string): DecodedRpoCode {
  const normalized = normalizeRpoCode(code) || code.trim();
  const match = lookupRpoCode(normalized);
  if (!match) {
    return { code: normalized, recognized: false };
  }
  return {
    code: match.code,
    meaning: match.meaning,
    category: match.category,
    recognized: true,
  };
}

export function decodeRpoCodes(codes: string[]): DecodedRpoCode[] {
  return normalizeRpoCodes(codes).map((code) => decodeRpoCode(code));
}

export function buildSpecFromCodes(codes: string[]): BuildSpec {
  const spec: BuildSpec = { ...EMPTY_BUILD_SPEC };
  for (const decoded of decodeRpoCodes(codes)) {
    if (!decoded.recognized || !decoded.meaning || !decoded.category) continue;
    if (decoded.category === 'axle') spec.axleGearRatio = decoded.meaning;
    if (decoded.category === 'locker') spec.lockerDiffType = decoded.meaning;
    if (decoded.category === 'transmission') spec.transmission = decoded.meaning;
    if (decoded.category === 'transfer_case') spec.transferCase = decoded.meaning;
    if (decoded.category === 'brake_suspension') {
      spec.brakeSuspensionPackage = decoded.meaning;
    }
  }
  return spec;
}

export function normalizeRpoCodes(value: unknown): string[] {
  if (typeof value === 'string') return parseRpoCodes(value);
  if (!Array.isArray(value)) return [];
  return parseRpoCodes(value.map((item) => asString(item)).join(' '));
}

export function normalizeBuildSpec(value: unknown, codes: string[] = []): BuildSpec {
  const derived = buildSpecFromCodes(codes);
  if (!value || typeof value !== 'object') return derived;
  const raw = value as Partial<BuildSpec>;
  return {
    axleGearRatio: asString(raw.axleGearRatio).trim() || derived.axleGearRatio,
    lockerDiffType: asString(raw.lockerDiffType).trim() || derived.lockerDiffType,
    transmission: asString(raw.transmission).trim() || derived.transmission,
    transferCase: asString(raw.transferCase).trim() || derived.transferCase,
    brakeSuspensionPackage:
      asString(raw.brakeSuspensionPackage).trim() || derived.brakeSuspensionPackage,
  };
}

export function hasBuildSpec(spec: BuildSpec | undefined, codes: string[] = []): boolean {
  if (codes.length > 0) return true;
  if (!spec) return false;
  return Boolean(
    spec.axleGearRatio ||
      spec.lockerDiffType ||
      spec.transmission ||
      spec.transferCase ||
      spec.brakeSuspensionPackage,
  );
}

export function formatBuildSpecLines(spec: BuildSpec | undefined): string[] {
  if (!spec) return [];
  const rows: [string, string][] = [
    ['Axle / Gear Ratio', spec.axleGearRatio],
    ['Locker / Differential Type', spec.lockerDiffType],
    ['Transmission', spec.transmission],
    ['Transfer Case', spec.transferCase],
    ['Brake / Suspension Package', spec.brakeSuspensionPackage],
  ];
  return rows
    .filter(([, value]) => value.trim())
    .map(([label, value]) => `${label}: ${value}`);
}

export function formatDecodedCode(decoded: DecodedRpoCode): string {
  return decoded.recognized && decoded.meaning
    ? `${decoded.code} = ${decoded.meaning}`
    : decoded.code;
}

/**
 * Placeholder hook for later AI / OCR decode of a sticker photo.
 * Expo Go cannot OCR the image today, so callers should keep using
 * typed, pasted, barcode, or simulated scan text.
 */
export async function decodeBuildStickerPhoto(
  _photoUri: string,
): Promise<string[] | null> {
  return null;
}
