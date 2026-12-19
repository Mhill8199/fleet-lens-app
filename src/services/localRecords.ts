import AsyncStorage from '@react-native-async-storage/async-storage';

export type SignedAuthorization = {
  id: string;
  jobId: string;
  status: string;
  signedAt: string;
  signerName?: string;
  notes?: string;
};

export type BulkFluidLog = {
  id: string;
  jobId?: string;
  fluid: string;
  gallons?: string;
  loggedAt: string;
  notes?: string;
};

const AUTHORIZATIONS_KEY = 'fleet-lens:signed-authorizations';
const BULK_FLUID_LOGS_KEY = 'fleet-lens:bulk-fluid-logs';

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeAuthorization(raw: unknown): SignedAuthorization | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<SignedAuthorization>;
  const id = asString(item.id).trim();
  const jobId = asString(item.jobId).trim();
  const signedAt = asString(item.signedAt).trim();
  if (!id || !jobId || !signedAt) return null;
  return {
    id,
    jobId,
    status: asString(item.status).trim() || 'signed',
    signedAt,
    signerName: asString(item.signerName).trim() || undefined,
    notes: asString(item.notes).trim() || undefined,
  };
}

function normalizeBulkFluidLog(raw: unknown): BulkFluidLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<BulkFluidLog>;
  const id = asString(item.id).trim();
  const fluid = asString(item.fluid).trim();
  const loggedAt = asString(item.loggedAt).trim();
  if (!id || !fluid || !loggedAt) return null;
  return {
    id,
    jobId: asString(item.jobId).trim() || undefined,
    fluid,
    gallons: asString(item.gallons).trim() || undefined,
    loggedAt,
    notes: asString(item.notes).trim() || undefined,
  };
}

async function readArray<T>(
  key: string,
  normalize: (raw: unknown) => T | null,
): Promise<T[]> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalize(item))
      .filter((item): item is T => item !== null);
  } catch {
    return [];
  }
}

export async function loadSignedAuthorizations(): Promise<SignedAuthorization[]> {
  return readArray(AUTHORIZATIONS_KEY, normalizeAuthorization);
}

export async function replaceSignedAuthorizations(
  raw: unknown,
): Promise<SignedAuthorization[]> {
  const records = Array.isArray(raw)
    ? raw
        .map((item) => normalizeAuthorization(item))
        .filter((item): item is SignedAuthorization => item !== null)
    : [];
  await AsyncStorage.setItem(AUTHORIZATIONS_KEY, JSON.stringify(records));
  return records;
}

export async function loadBulkFluidLogs(): Promise<BulkFluidLog[]> {
  return readArray(BULK_FLUID_LOGS_KEY, normalizeBulkFluidLog);
}

export async function replaceBulkFluidLogs(raw: unknown): Promise<BulkFluidLog[]> {
  const records = Array.isArray(raw)
    ? raw
        .map((item) => normalizeBulkFluidLog(item))
        .filter((item): item is BulkFluidLog => item !== null)
    : [];
  await AsyncStorage.setItem(BULK_FLUID_LOGS_KEY, JSON.stringify(records));
  return records;
}
