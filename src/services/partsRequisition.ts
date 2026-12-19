import AsyncStorage from '@react-native-async-storage/async-storage';

import { chassisVinFor, populatedUsageLabels, type DiagnosticJob } from '@/services/localJobs';
import type { BuildSpec } from '@/services/rpoCodes';
import type { TechIdentity } from '@/services/techIdentity';
import {
  systemTagLabel,
  type TimeEntry,
  type WorkOrderLineItem,
} from '@/services/timeTracker';

export type PartsRequestUrgency = 'routine' | 'vor';
export type PartsRequestStatus = 'open' | 'ordered' | 'received' | 'cancelled';
export type PartsRequestDeliveryStatus = 'queued_offline' | 'sent';

export type PartsRequest = {
  id: string;
  jobId: string;
  lineItemId?: string;
  description: string;
  partNumber?: string;
  quantity: number;
  urgency: PartsRequestUrgency;
  photoUri?: string;
  status: PartsRequestStatus;
  deliveryStatus: PartsRequestDeliveryStatus;
  year: string;
  make: string;
  model: string;
  vehicleLabel: string;
  vin: string;
  vinLast8: string;
  mileage: string;
  workOrderLabel: string;
  lineItemTitle: string;
  systemTagLabel?: string;
  requestedBy: string;
  requestedAt: string;
  stoppedProgress?: boolean;
  rpoCodes?: string[];
  buildSpec?: BuildSpec;
};

export type RequisitionPacket = {
  jobId: string;
  lineItemId?: string;
  year: string;
  make: string;
  model: string;
  vehicleLabel: string;
  vin: string;
  vinLast8: string;
  mileage: string;
  workOrderLabel: string;
  lineItemTitle: string;
  systemTagLabel?: string;
  requestedBy: string;
  requestedAt: string;
  rpoCodes: string[];
  buildSpec: BuildSpec;
};

const REQUESTS_KEY = 'fleet-lens:parts-requests';

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function createPartsRequestId(): string {
  return `preq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function vehicleLabelFromJob(job: DiagnosticJob): string {
  const derived = [job.year, job.make, job.model]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  return derived || job.vehicleYmm.trim() || 'Untitled job';
}

export function vinLast8(vin: string): string {
  const compact = vin.replace(/\s+/g, '');
  return compact.slice(-8) || '—';
}

export function buildRequisitionPacket(input: {
  job: DiagnosticJob;
  activeEntry: TimeEntry | null;
  identity: TechIdentity;
  lineItem?: WorkOrderLineItem | null;
}): RequisitionPacket {
  const { job, activeEntry, identity } = input;
  const clockedLine =
    input.lineItem ??
    job.lineItems.find((item) => item.id === activeEntry?.lineItemId) ??
    null;
  const requestedAt = new Date().toISOString();

  return {
    jobId: job.id,
    lineItemId: clockedLine?.id,
    year: job.year,
    make: job.make,
    model: job.model,
    vehicleLabel: vehicleLabelFromJob(job),
    vin: chassisVinFor(job) || job.esnVin,
    vinLast8: vinLast8(chassisVinFor(job) || job.esnVin),
    mileage: populatedUsageLabels(job).join(' • ') || job.mileage,
    workOrderLabel: job.esnVin || job.id,
    lineItemTitle: clockedLine?.title || 'Whole vehicle',
    systemTagLabel: systemTagLabel(clockedLine?.systemTag ?? activeEntry?.systemTag),
    requestedBy: identity.authorName,
    requestedAt,
    rpoCodes: job.rpoCodes ?? [],
    buildSpec: job.buildSpec,
  };
}

function normalizeRequest(raw: unknown): PartsRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<PartsRequest>;
  const id = asString(item.id).trim();
  const jobId = asString(item.jobId).trim();
  const description = asString(item.description).trim();
  if (!id || !jobId || !description) return null;

  const urgency: PartsRequestUrgency = item.urgency === 'vor' ? 'vor' : 'routine';
  const status: PartsRequestStatus =
    item.status === 'ordered' ||
    item.status === 'received' ||
    item.status === 'cancelled'
      ? item.status
      : 'open';
  const deliveryStatus: PartsRequestDeliveryStatus =
    item.deliveryStatus === 'sent' ? 'sent' : 'queued_offline';

  return {
    id,
    jobId,
    lineItemId: asString(item.lineItemId).trim() || undefined,
    description,
    partNumber: asString(item.partNumber).trim() || undefined,
    quantity:
      typeof item.quantity === 'number' && Number.isFinite(item.quantity)
        ? Math.max(1, Math.floor(item.quantity))
        : 1,
    urgency,
    photoUri: asString(item.photoUri).trim() || undefined,
    status,
    deliveryStatus,
    year: asString(item.year),
    make: asString(item.make),
    model: asString(item.model),
    vehicleLabel: asString(item.vehicleLabel) || 'Untitled job',
    vin: asString(item.vin),
    vinLast8: asString(item.vinLast8) || vinLast8(asString(item.vin)),
    mileage: asString(item.mileage),
    workOrderLabel: asString(item.workOrderLabel),
    lineItemTitle: asString(item.lineItemTitle) || 'Whole vehicle',
    systemTagLabel: asString(item.systemTagLabel).trim() || undefined,
    requestedBy: asString(item.requestedBy) || 'Technician',
    requestedAt: asString(item.requestedAt) || new Date().toISOString(),
    stoppedProgress:
      typeof item.stoppedProgress === 'boolean' ? item.stoppedProgress : undefined,
    rpoCodes: Array.isArray(item.rpoCodes)
      ? item.rpoCodes.filter((code): code is string => typeof code === 'string')
      : undefined,
    buildSpec: item.buildSpec,
  };
}

async function readRequests(): Promise<PartsRequest[]> {
  const raw = await AsyncStorage.getItem(REQUESTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeRequest(item))
      .filter((item): item is PartsRequest => item !== null);
  } catch {
    return [];
  }
}

async function writeRequests(requests: PartsRequest[]): Promise<void> {
  await AsyncStorage.setItem(REQUESTS_KEY, JSON.stringify(requests));
}

export async function listPartsRequests(jobId?: string): Promise<PartsRequest[]> {
  const requests = await readRequests();
  return jobId ? requests.filter((item) => item.jobId === jobId) : requests;
}

export async function replacePartsRequests(raw: unknown): Promise<PartsRequest[]> {
  const requests = Array.isArray(raw)
    ? raw
        .map((item) => normalizeRequest(item))
        .filter((item): item is PartsRequest => item !== null)
    : [];
  await writeRequests(requests);
  return requests;
}

export async function createPartsRequest(
  packet: RequisitionPacket,
  input: {
    description: string;
    partNumber?: string;
    quantity?: number;
    urgency?: PartsRequestUrgency;
    photoUri?: string;
    stoppedProgress?: boolean;
  },
): Promise<PartsRequest> {
  const description = input.description.trim();
  if (!description) {
    throw new Error('Parts Request description is required.');
  }

  const next: PartsRequest = {
    id: createPartsRequestId(),
    ...packet,
    description,
    partNumber: input.partNumber?.trim() || undefined,
    quantity: Math.max(1, Math.floor(input.quantity ?? 1)),
    urgency: input.urgency === 'vor' ? 'vor' : 'routine',
    photoUri: input.photoUri?.trim() || undefined,
    status: 'open',
    deliveryStatus: 'queued_offline',
    stoppedProgress: input.stoppedProgress,
  };

  const requests = await readRequests();
  await writeRequests([next, ...requests]);
  return next;
}

export async function updatePartsRequestStatus(
  id: string,
  status: PartsRequestStatus,
): Promise<PartsRequest[]> {
  const requests = await readRequests();
  const saved = requests.map((item) => (item.id === id ? { ...item, status } : item));
  await writeRequests(saved);
  return saved;
}

export function partsRequestBadge(requests: PartsRequest[]): string | null {
  if (requests.length === 0) return null;
  const queued = requests.some((item) => item.deliveryStatus === 'queued_offline');
  const countLabel = `${requests.length} Request${requests.length === 1 ? '' : 's'}`;
  return queued ? `${countLabel} • Queued for Parts` : countLabel;
}
