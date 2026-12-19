import AsyncStorage from '@react-native-async-storage/async-storage';

export type WorkOrderLineItem = {
  id: string;
  title: string;
  status: 'open' | 'in_progress' | 'done';
};

export type TimeEntry = {
  id: string;
  jobId: string;
  jobLabel: string;
  lineItemId?: string;
  lineItemLabel?: string;
  startedAt: string;
  endedAt?: string;
  durationSeconds?: number;
};

export type TimeTrackerState = {
  entries: TimeEntry[];
  activeEntry: TimeEntry | null;
};

export type JobOnInput = {
  jobId: string;
  jobLabel: string;
  lineItemId?: string;
  lineItemLabel?: string;
};

const TIME_ENTRIES_KEY = '@fleet_lens_time_entries_v1';

function createTimeEntryId(): string {
  return `time-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asOptionalString(value: unknown): string | undefined {
  const next = asString(value).trim();
  return next ? next : undefined;
}

function normalizeEntry(raw: unknown): TimeEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Partial<TimeEntry>;
  const id = asString(entry.id);
  const jobId = asString(entry.jobId);
  const startedAt = asString(entry.startedAt);
  if (!id || !jobId || !startedAt) return null;

  const endedAt = asOptionalString(entry.endedAt);
  const durationSeconds =
    typeof entry.durationSeconds === 'number' && Number.isFinite(entry.durationSeconds)
      ? Math.max(0, Math.floor(entry.durationSeconds))
      : undefined;

  return {
    id,
    jobId,
    jobLabel: asString(entry.jobLabel) || 'Untitled job',
    lineItemId: asOptionalString(entry.lineItemId),
    lineItemLabel: asOptionalString(entry.lineItemLabel),
    startedAt,
    endedAt,
    durationSeconds: endedAt ? durationSeconds : undefined,
  };
}

function findActiveEntry(entries: TimeEntry[]): TimeEntry | null {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    if (!entries[index].endedAt) return entries[index];
  }
  return null;
}

export function elapsedSeconds(entry: TimeEntry, nowMs = Date.now()): number {
  if (entry.endedAt && typeof entry.durationSeconds === 'number') {
    return Math.max(0, Math.floor(entry.durationSeconds));
  }

  const startedMs = Date.parse(entry.startedAt);
  if (!Number.isFinite(startedMs)) return 0;
  const endedMs = entry.endedAt ? Date.parse(entry.endedAt) : nowMs;
  if (!Number.isFinite(endedMs)) return 0;
  return Math.max(0, Math.floor((endedMs - startedMs) / 1000));
}

function closeEntry(entry: TimeEntry, endedAt: string): TimeEntry {
  return {
    ...entry,
    endedAt,
    durationSeconds: elapsedSeconds({ ...entry, endedAt }, Date.parse(endedAt)),
  };
}

async function readEntries(): Promise<TimeEntry[]> {
  const raw = await AsyncStorage.getItem(TIME_ENTRIES_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeEntry(item))
      .filter((item): item is TimeEntry => item !== null);
  } catch {
    return [];
  }
}

async function writeEntries(entries: TimeEntry[]): Promise<void> {
  await AsyncStorage.setItem(TIME_ENTRIES_KEY, JSON.stringify(entries));
}

export async function loadTimeEntries(): Promise<TimeEntry[]> {
  return readEntries();
}

export async function loadActiveTimeEntry(): Promise<TimeEntry | null> {
  const entries = await readEntries();
  return findActiveEntry(entries);
}

export async function loadTimeTrackerState(): Promise<TimeTrackerState> {
  const entries = await readEntries();
  return { entries, activeEntry: findActiveEntry(entries) };
}

export async function jobOn(input: JobOnInput): Promise<TimeTrackerState> {
  const entries = await readEntries();
  const now = new Date().toISOString();
  const closed = entries.map((entry) => (entry.endedAt ? entry : closeEntry(entry, now)));

  const next: TimeEntry = {
    id: createTimeEntryId(),
    jobId: input.jobId,
    jobLabel: input.jobLabel.trim() || 'Untitled job',
    lineItemId: input.lineItemId?.trim() || undefined,
    lineItemLabel: input.lineItemLabel?.trim() || undefined,
    startedAt: now,
  };

  const saved = [...closed, next];
  await writeEntries(saved);
  return { entries: saved, activeEntry: next };
}

export async function jobOff(): Promise<TimeTrackerState> {
  const entries = await readEntries();
  const active = findActiveEntry(entries);
  if (!active) {
    return { entries, activeEntry: null };
  }

  const now = new Date().toISOString();
  const saved = entries.map((entry) =>
    entry.id === active.id ? closeEntry(entry, now) : entry,
  );
  await writeEntries(saved);
  return { entries: saved, activeEntry: null };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainder = safe % 60;
  return [hours, minutes, remainder]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function totalSecondsForJob(
  entries: TimeEntry[],
  jobId: string,
  nowMs = Date.now(),
): number {
  return entries
    .filter((entry) => entry.jobId === jobId)
    .reduce((sum, entry) => sum + elapsedSeconds(entry, nowMs), 0);
}

export function totalSecondsForLineItem(
  entries: TimeEntry[],
  jobId: string,
  lineItemId: string,
  nowMs = Date.now(),
): number {
  return entries
    .filter((entry) => entry.jobId === jobId && entry.lineItemId === lineItemId)
    .reduce((sum, entry) => sum + elapsedSeconds(entry, nowMs), 0);
}
