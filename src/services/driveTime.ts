import AsyncStorage from '@react-native-async-storage/async-storage';

export type DriveMilesRecord = {
  jobId: string;
  miles: number;
  roundTrip: boolean;
  updatedAt: string;
};

const DRIVE_MILES_KEY = 'fleet-lens:drive-miles';

async function readAll(): Promise<DriveMilesRecord[]> {
  const raw = await AsyncStorage.getItem(DRIVE_MILES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DriveMilesRecord[]) : [];
  } catch {
    return [];
  }
}

export async function loadDriveMiles(jobId: string): Promise<DriveMilesRecord | null> {
  const all = await readAll();
  return all.find((item) => item.jobId === jobId) ?? null;
}

export async function saveDriveMiles(
  jobId: string,
  miles: number,
  roundTrip: boolean,
): Promise<DriveMilesRecord> {
  const next: DriveMilesRecord = {
    jobId,
    miles: Math.max(0, miles),
    roundTrip,
    updatedAt: new Date().toISOString(),
  };
  const all = await readAll();
  const saved = [next, ...all.filter((item) => item.jobId !== jobId)];
  await AsyncStorage.setItem(DRIVE_MILES_KEY, JSON.stringify(saved));
  return next;
}

export async function listDriveMiles(): Promise<DriveMilesRecord[]> {
  return readAll();
}

function normalizeDriveMiles(raw: unknown): DriveMilesRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Partial<DriveMilesRecord>;
  const jobId = typeof record.jobId === 'string' ? record.jobId.trim() : '';
  if (!jobId) return null;
  const miles =
    typeof record.miles === 'number' && Number.isFinite(record.miles)
      ? Math.max(0, record.miles)
      : 0;
  return {
    jobId,
    miles,
    roundTrip: Boolean(record.roundTrip),
    updatedAt:
      typeof record.updatedAt === 'string' && record.updatedAt.trim()
        ? record.updatedAt
        : new Date().toISOString(),
  };
}

export async function replaceDriveMiles(raw: unknown): Promise<DriveMilesRecord[]> {
  const records = Array.isArray(raw)
    ? raw
        .map((item) => normalizeDriveMiles(item))
        .filter((item): item is DriveMilesRecord => item !== null)
    : [];
  await AsyncStorage.setItem(DRIVE_MILES_KEY, JSON.stringify(records));
  return records;
}
