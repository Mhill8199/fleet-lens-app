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
