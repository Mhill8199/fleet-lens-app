import AsyncStorage from '@react-native-async-storage/async-storage';

import type { LineItemPartAllocation } from '@/services/partsInvoice';

export type LaborStatus =
  | 'diagnostics'
  | 'repair'
  | 'waiting_parts'
  | 'waiting_approval'
  | 'road_test_regen'
  | 'shop_indirect'
  | 'travel';

export type SystemTag =
  | 'aftertreatment'
  | 'engine_cooling'
  | 'electrical'
  | 'air_brakes'
  | 'driveline_suspension'
  | 'pm_dot'
  | 'hydraulics_pto';

export type TimeType = 'billable' | 'warranty' | 'internal' | 'travel';

export const LABOR_STATUSES: LaborStatus[] = [
  'diagnostics',
  'repair',
  'waiting_parts',
  'waiting_approval',
  'road_test_regen',
  'shop_indirect',
  'travel',
];

export const SYSTEM_TAGS: SystemTag[] = [
  'aftertreatment',
  'engine_cooling',
  'electrical',
  'air_brakes',
  'driveline_suspension',
  'pm_dot',
  'hydraulics_pto',
];

export const TIME_TYPES: TimeType[] = ['billable', 'warranty', 'internal', 'travel'];

export const LABOR_STATUS_LABELS: Record<LaborStatus, string> = {
  diagnostics: 'Diagnostics',
  repair: 'Repair',
  waiting_parts: 'Waiting Parts',
  waiting_approval: 'Waiting Approval',
  road_test_regen: 'Road Test / Regen',
  shop_indirect: 'Shop Indirect',
  travel: 'Drive Time',
};

export const SYSTEM_TAG_LABELS: Record<SystemTag, string> = {
  aftertreatment: 'Aftertreatment',
  engine_cooling: 'Engine / Cooling',
  electrical: 'Electrical',
  air_brakes: 'Air Brakes',
  driveline_suspension: 'Driveline / Suspension',
  pm_dot: 'PM / DOT',
  hydraulics_pto: 'Hydraulics / PTO',
};

export const TIME_TYPE_LABELS: Record<TimeType, string> = {
  billable: 'Billable',
  warranty: 'Warranty',
  internal: 'Internal',
  travel: 'Travel',
};

export const DEFAULT_LABOR_STATUS: LaborStatus = 'repair';
export const DEFAULT_TIME_TYPE: TimeType = 'billable';

export interface LineItemComment {
  id: string;
  lineItemId: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export type WorkOrderLineItem = {
  id: string;
  title: string;
  status: 'open' | 'in_progress' | 'done';
  systemTag?: SystemTag;
  comments: LineItemComment[];
  parts: LineItemPartAllocation[];
};

export const COMMENT_REQUIRED_MESSAGE =
  'Technician comment required before closing this line item.';

export function createLineItemCommentId(): string {
  return `comment-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeLineItemComments(
  value: unknown,
  lineItemId: string,
): LineItemComment[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const comment = raw as Partial<LineItemComment>;
      const id = typeof comment.id === 'string' ? comment.id.trim() : '';
      const text = typeof comment.text === 'string' ? comment.text.trim() : '';
      const authorId =
        typeof comment.authorId === 'string' ? comment.authorId.trim() : '';
      const authorName =
        typeof comment.authorName === 'string' ? comment.authorName.trim() : '';
      const createdAt =
        typeof comment.createdAt === 'string' ? comment.createdAt.trim() : '';
      if (!id || !text || !authorId || !createdAt) return null;
      return {
        id,
        lineItemId:
          typeof comment.lineItemId === 'string' && comment.lineItemId.trim()
            ? comment.lineItemId.trim()
            : lineItemId,
        authorId,
        authorName: authorName || 'Technician',
        text,
        createdAt,
      } satisfies LineItemComment;
    })
    .filter((comment): comment is LineItemComment => comment !== null)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

export function appendLineItemComment(
  comments: LineItemComment[],
  input: {
    lineItemId: string;
    authorId: string;
    authorName: string;
    text: string;
  },
): LineItemComment[] {
  const text = input.text.trim();
  if (!text) {
    throw new Error('Comment text is required.');
  }

  const next: LineItemComment = {
    id: createLineItemCommentId(),
    lineItemId: input.lineItemId,
    authorId: input.authorId.trim() || 'tech-local',
    authorName: input.authorName.trim() || 'Technician',
    text,
    createdAt: new Date().toISOString(),
  };

  return [...comments, next];
}

export function canMarkLineItemDone(item: WorkOrderLineItem): boolean {
  return (item.comments?.length ?? 0) > 0;
}

export type TimeEntry = {
  id: string;
  jobId: string;
  jobLabel: string;
  lineItemId?: string;
  lineItemLabel?: string;
  startedAt: string;
  endedAt?: string;
  durationSeconds?: number;
  laborStatus?: LaborStatus;
  systemTag?: SystemTag;
  timeType?: TimeType;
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
  systemTag?: SystemTag;
  laborStatus?: LaborStatus;
  timeType?: TimeType;
};

export type ActiveEntryTagPatch = {
  laborStatus?: LaborStatus;
  systemTag?: SystemTag | null;
  timeType?: TimeType;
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

export function isLaborStatus(value: unknown): value is LaborStatus {
  return typeof value === 'string' && LABOR_STATUSES.includes(value as LaborStatus);
}

export function isSystemTag(value: unknown): value is SystemTag {
  return typeof value === 'string' && SYSTEM_TAGS.includes(value as SystemTag);
}

export function isTimeType(value: unknown): value is TimeType {
  return typeof value === 'string' && TIME_TYPES.includes(value as TimeType);
}

export function laborStatusLabel(status?: LaborStatus): string {
  return LABOR_STATUS_LABELS[status ?? DEFAULT_LABOR_STATUS];
}

export function systemTagLabel(tag?: SystemTag): string | undefined {
  return tag ? SYSTEM_TAG_LABELS[tag] : undefined;
}

export function timeTypeLabel(timeType?: TimeType): string {
  return TIME_TYPE_LABELS[timeType ?? DEFAULT_TIME_TYPE];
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
    laborStatus: isLaborStatus(entry.laborStatus)
      ? entry.laborStatus
      : DEFAULT_LABOR_STATUS,
    systemTag: isSystemTag(entry.systemTag) ? entry.systemTag : undefined,
    timeType: isTimeType(entry.timeType) ? entry.timeType : DEFAULT_TIME_TYPE,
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

export async function replaceTimeEntries(raw: unknown): Promise<TimeEntry[]> {
  const entries = Array.isArray(raw)
    ? raw
        .map((item) => normalizeEntry(item))
        .filter((item): item is TimeEntry => item !== null)
    : [];
  await writeEntries(entries);
  return entries;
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
    laborStatus: isLaborStatus(input.laborStatus)
      ? input.laborStatus
      : DEFAULT_LABOR_STATUS,
    timeType: isTimeType(input.timeType) ? input.timeType : DEFAULT_TIME_TYPE,
    systemTag: isSystemTag(input.systemTag) ? input.systemTag : undefined,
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

export async function updateActiveEntryTags(
  patch: ActiveEntryTagPatch,
): Promise<TimeTrackerState> {
  const entries = await readEntries();
  const active = findActiveEntry(entries);
  if (!active) {
    return { entries, activeEntry: null };
  }

  const nextActive: TimeEntry = {
    ...active,
    laborStatus: isLaborStatus(patch.laborStatus)
      ? patch.laborStatus
      : (active.laborStatus ?? DEFAULT_LABOR_STATUS),
    timeType: isTimeType(patch.timeType)
      ? patch.timeType
      : (active.timeType ?? DEFAULT_TIME_TYPE),
    systemTag:
      patch.systemTag === null
        ? undefined
        : isSystemTag(patch.systemTag)
          ? patch.systemTag
          : active.systemTag,
  };

  const saved = entries.map((entry) => (entry.id === active.id ? nextActive : entry));
  await writeEntries(saved);
  return { entries: saved, activeEntry: nextActive };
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

export async function getBreakdownByLaborStatus(): Promise<Record<LaborStatus, number>> {
  const entries = await readEntries();
  const nowMs = Date.now();
  const breakdown = LABOR_STATUSES.reduce(
    (acc, status) => {
      acc[status] = 0;
      return acc;
    },
    {} as Record<LaborStatus, number>,
  );

  for (const entry of entries) {
    const status = entry.laborStatus ?? DEFAULT_LABOR_STATUS;
    breakdown[status] += elapsedSeconds(entry, nowMs);
  }

  return breakdown;
}
