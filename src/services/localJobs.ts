import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_HUD_SETTINGS,
  type HudSettings,
} from '@/components/HudSettingsModal';
import { normalizeBulkFluidCompliance } from '@/services/bulkFluids';
import {
  EMPTY_BUILD_SPEC,
  normalizeBuildSpec,
  normalizeRpoCodes,
  type BuildSpec,
} from '@/services/rpoCodes';
import { normalizeWorkspaceMode } from '@/services/workspaceMode';
import {
  normalizeAllocations,
  normalizeInvoiceParts,
  type StagedInvoicePart,
} from '@/services/partsInvoice';
import {
  isSystemTag,
  normalizeLineItemComments,
  type WorkOrderLineItem,
} from '@/services/timeTracker';

export type LogEntry = {
  id: string;
  speaker: 'tech' | 'ai';
  text: string;
};

export type HudCardState = {
  step: string;
  spec: string;
  next: string;
};

export type DiagnosticJob = {
  id: string;
  vehicleYmm: string;
  year: string;
  make: string;
  model: string;
  engineModel: string;
  vin: string;
  esn: string;
  esnVin: string;
  mileage: string;
  engineHours: string;
  ptoHours: string;
  complaint: string;
  faultCode: string;
  logs: LogEntry[];
  hudState: HudCardState;
  lineItems: WorkOrderLineItem[];
  invoiceParts: StagedInvoicePart[];
  diagnosticStepIndex: number;
  diagnosisComplete: boolean;
  suggestedRepairTitle?: string;
  toolCheckPhotoUri?: string;
  toolCheckCapturedAt?: string;
  rpoCodes: string[];
  rpoRawText: string;
  buildStickerPhotoUri?: string;
  buildStickerCapturedAt?: string;
  buildSpec: BuildSpec;
  status: WorkOrderStatus;
  createdAt: string;
  closedAt?: string;
  updatedAt: string;
};

export type WorkOrderStatus = 'open' | 'closed';

export type LocalJobStore = {
  activeJobId: string;
  jobs: DiagnosticJob[];
};

const JOBS_KEY = 'fleet-lens:jobs';
const HUD_SETTINGS_KEY = 'fleet-lens:hud-settings';

export const DEFAULT_HUD_CARD: HudCardState = {
  step: 'Check DPF diff. sensor tubes',
  spec: '4.75-5.25V ref | 0.5-4.5V sig',
  next: 'Say "Clear" or "Blocked"',
};

export function createJobId(): string {
  return `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function composeVehicleYmm(year: string, make: string, model: string): string {
  return [year, make, model].map((part) => part.trim()).filter(Boolean).join(' ');
}

const VIN_CHARSET = /^[A-HJ-NPR-Z0-9]{17}$/i;

export function looksLikeVin(value: string): boolean {
  return VIN_CHARSET.test(value.replace(/[\s-]/g, ''));
}

export function composeLockIdentity(vin: string, esn: string, legacy = ''): string {
  return vin.trim() || esn.trim() || legacy.trim();
}

export function engineSerialFor(job: {
  esn?: string;
  esnVin?: string;
}): string {
  const esn = (job.esn ?? '').trim();
  if (esn) return esn;
  const legacy = (job.esnVin ?? '').trim();
  return legacy && !looksLikeVin(legacy) ? legacy : '';
}

export function chassisVinFor(job: {
  vin?: string;
  esnVin?: string;
}): string {
  const vin = (job.vin ?? '').trim();
  if (vin) return vin;
  const legacy = (job.esnVin ?? '').trim();
  return looksLikeVin(legacy) ? legacy : '';
}

export function vehicleLabelFor(job: {
  year?: string;
  make?: string;
  model?: string;
  vehicleYmm?: string;
}): string {
  const derived = composeVehicleYmm(job.year ?? '', job.make ?? '', job.model ?? '');
  return derived || (job.vehicleYmm ?? '').trim() || 'Untitled job';
}

export function isOpenWorkOrder(job: { status?: WorkOrderStatus }): boolean {
  return job.status !== 'closed';
}

export function workOrderSearchText(job: DiagnosticJob): string {
  return [
    job.id,
    job.vehicleYmm,
    job.year,
    job.make,
    job.model,
    vehicleLabelFor(job),
    chassisVinFor(job),
    engineSerialFor(job),
    job.esnVin,
    job.engineModel,
    job.complaint,
    job.mileage,
    job.engineHours,
    job.ptoHours,
  ]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function matchesWorkOrderSearch(job: DiagnosticJob, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return workOrderSearchText(job).includes(needle);
}

function digitsOnly(value: string): string {
  return value.replace(/[^\d.]/g, '');
}

export function splitLegacyUsage(raw: unknown): {
  mileage: string;
  engineHours: string;
  ptoHours: string;
} {
  const text = asString(raw).trim();
  if (!text) return { mileage: '', engineHours: '', ptoHours: '' };
  const lower = text.toLowerCase();
  const numbers = text.replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? [];
  const hasMiles = /\bmi\b|mile/.test(lower);
  const hasHours = /\bhrs?\b|hour/.test(lower);
  const hasPto = /\bpto\b/.test(lower);

  if (hasPto && numbers[0] && !hasMiles && !hasHours) {
    return { mileage: '', engineHours: '', ptoHours: numbers[0] };
  }
  if (hasHours && !hasMiles && numbers[0]) {
    return {
      mileage: '',
      engineHours: numbers[0],
      ptoHours: hasPto ? numbers[1] ?? '' : '',
    };
  }
  if (hasMiles && numbers[0]) {
    return {
      mileage: numbers[0],
      engineHours: hasHours ? numbers[1] ?? '' : '',
      ptoHours: hasPto ? numbers[hasHours ? 2 : 1] ?? '' : '',
    };
  }
  if (numbers.length === 1) {
    return { mileage: numbers[0], engineHours: '', ptoHours: '' };
  }
  return { mileage: digitsOnly(text) || text, engineHours: '', ptoHours: '' };
}

export function populatedUsageLabels(job: {
  mileage?: string;
  engineHours?: string;
  ptoHours?: string;
}): string[] {
  const labels: string[] = [];
  const mileage = (job.mileage ?? '').trim();
  const engineHours = (job.engineHours ?? '').trim();
  const ptoHours = (job.ptoHours ?? '').trim();
  if (mileage) labels.push(/mi|mile/i.test(mileage) ? mileage : `${mileage} mi`);
  if (engineHours) {
    labels.push(/hrs?|hour/i.test(engineHours) ? engineHours : `${engineHours} hrs`);
  }
  if (ptoHours) {
    labels.push(/pto/i.test(ptoHours) ? ptoHours : `${ptoHours} PTO hrs`);
  }
  return labels;
}

export function historyStampFor(job: DiagnosticJob): string {
  return job.closedAt || job.updatedAt || job.createdAt;
}

export function historyGroupKey(
  job: DiagnosticJob,
  mode: 'quarter' | 'year',
): string {
  const date = new Date(historyStampFor(job));
  const valid = Number.isFinite(date.getTime());
  const year = valid ? date.getFullYear() : new Date().getFullYear();
  if (mode === 'year') return String(year);
  const month = valid ? date.getMonth() : 0;
  return `Q${Math.floor(month / 3) + 1} ${year}`;
}

export function groupHistoryJobs(
  jobs: DiagnosticJob[],
  mode: 'quarter' | 'year',
): { key: string; jobs: DiagnosticJob[] }[] {
  const groups = new Map<string, DiagnosticJob[]>();
  const sorted = [...jobs].sort((left, right) => {
    const leftTime = Date.parse(historyStampFor(left));
    const rightTime = Date.parse(historyStampFor(right));
    return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
  });
  for (const job of sorted) {
    const key = historyGroupKey(job, mode);
    const bucket = groups.get(key);
    if (bucket) bucket.push(job);
    else groups.set(key, [job]);
  }
  return [...groups.entries()].map(([key, grouped]) => ({ key, jobs: grouped }));
}

function splitLegacyVehicle(vehicleYmm: string): {
  year: string;
  make: string;
  model: string;
} {
  const parts = vehicleYmm.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { year: '', make: '', model: '' };
  const year = /^(19|20)\d{2}$/.test(parts[0] ?? '') ? parts[0] : '';
  const rest = year ? parts.slice(1) : parts;
  return {
    year,
    make: rest[0] ?? '',
    model: rest.slice(1).join(' '),
  };
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeLineItem(raw: unknown): WorkOrderLineItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<WorkOrderLineItem>;
  const id = asString(item.id);
  const title = asString(item.title).trim();
  if (!id || !title) return null;
  const status =
    item.status === 'in_progress' || item.status === 'done' ? item.status : 'open';
  return {
    id,
    title,
    status,
    systemTag: isSystemTag(item.systemTag) ? item.systemTag : undefined,
    comments: normalizeLineItemComments(item.comments, id),
    parts: normalizeAllocations(item.parts),
  };
}

export function normalizeLineItems(value: unknown): WorkOrderLineItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => normalizeLineItem(item))
    .filter((item): item is WorkOrderLineItem => item !== null);
}

export function createLineItemId(): string {
  return `line-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeJob(job: Partial<DiagnosticJob> | undefined): DiagnosticJob {
  const blank = createBlankJob();
  if (!job) return blank;

  let year = asString(job.year);
  let make = asString(job.make);
  let model = asString(job.model);
  const legacyVehicle = asString(job.vehicleYmm);
  if (!year && !make && !model && legacyVehicle) {
    const split = splitLegacyVehicle(legacyVehicle);
    year = split.year;
    make = split.make;
    model = split.model;
  }
  const vehicleYmm = composeVehicleYmm(year, make, model) || legacyVehicle;

  let vin = asString(job.vin);
  let esn = asString(job.esn);
  const legacyIdentity = asString(job.esnVin);
  if (!vin && !esn && legacyIdentity) {
    if (looksLikeVin(legacyIdentity)) {
      vin = legacyIdentity.replace(/[\s-]/g, '').toUpperCase();
    } else {
      esn = legacyIdentity;
    }
  }
  const esnVin = composeLockIdentity(vin, esn, legacyIdentity);
  const storedEngineHours = asString(job.engineHours);
  const storedPtoHours = asString(job.ptoHours);
  const legacyUsage = asString(
    (job as Partial<DiagnosticJob> & { mileageOrHours?: unknown }).mileageOrHours,
  );
  const usage =
    storedEngineHours || storedPtoHours
      ? {
          mileage: asString(job.mileage),
          engineHours: storedEngineHours,
          ptoHours: storedPtoHours,
        }
      : splitLegacyUsage(asString(job.mileage) || legacyUsage);

  return {
    ...blank,
    ...job,
    id: asString(job.id) || blank.id,
    vehicleYmm,
    year,
    make,
    model,
    engineModel: asString(job.engineModel),
    vin,
    esn,
    esnVin,
    mileage: usage.mileage,
    engineHours: usage.engineHours,
    ptoHours: usage.ptoHours,
    complaint: asString(job.complaint),
    faultCode: asString(job.faultCode),
    logs: Array.isArray(job.logs) ? job.logs : blank.logs,
    hudState: job.hudState ?? blank.hudState,
    lineItems: normalizeLineItems(job.lineItems),
    invoiceParts: normalizeInvoiceParts(job.invoiceParts),
    diagnosticStepIndex:
      typeof job.diagnosticStepIndex === 'number' && Number.isFinite(job.diagnosticStepIndex)
        ? Math.max(0, Math.floor(job.diagnosticStepIndex))
        : 0,
    diagnosisComplete: Boolean(job.diagnosisComplete),
    suggestedRepairTitle: asString(job.suggestedRepairTitle).trim() || undefined,
    toolCheckPhotoUri: asString(job.toolCheckPhotoUri).trim() || undefined,
    toolCheckCapturedAt: asString(job.toolCheckCapturedAt).trim() || undefined,
    rpoCodes: normalizeRpoCodes(job.rpoCodes),
    rpoRawText: asString(job.rpoRawText),
    buildStickerPhotoUri: asString(job.buildStickerPhotoUri).trim() || undefined,
    buildStickerCapturedAt: asString(job.buildStickerCapturedAt).trim() || undefined,
    buildSpec: normalizeBuildSpec(job.buildSpec, normalizeRpoCodes(job.rpoCodes)),
    status: job.status === 'closed' ? 'closed' : 'open',
    createdAt: asString(job.createdAt) || asString(job.updatedAt) || blank.createdAt,
    closedAt: asString(job.closedAt).trim() || undefined,
    updatedAt: asString(job.updatedAt) || blank.updatedAt,
  };
}

export function createDemoJob(): DiagnosticJob {
  return {
    id: createJobId(),
    vehicleYmm: '2019 Kenworth T880',
    year: '2019',
    make: 'Kenworth',
    model: 'T880',
    engineModel: 'Cummins X15',
    vin: '',
    esn: '80123456',
    esnVin: '80123456',
    mileage: '',
    engineHours: '',
    ptoHours: '',
    complaint: '',
    faultCode: '1922 / SPN 3251 FMI 0',
    logs: [
      {
        id: '1',
        speaker: 'ai',
        text: 'Locked to Cummins X15 (ESN 80123456). Active fault 1922: DPF Soot Load. Step 1: Inspect DPF differential pressure sensor tubes for restriction or moisture.',
      },
    ],
    hudState: { ...DEFAULT_HUD_CARD },
    lineItems: [],
    invoiceParts: [],
    diagnosticStepIndex: 0,
    diagnosisComplete: false,
    rpoCodes: [],
    rpoRawText: '',
    buildSpec: { ...EMPTY_BUILD_SPEC },
    status: 'open',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function createBlankJob(): DiagnosticJob {
  return {
    id: createJobId(),
    vehicleYmm: '',
    year: '',
    make: '',
    model: '',
    engineModel: '',
    vin: '',
    esn: '',
    esnVin: '',
    mileage: '',
    engineHours: '',
    ptoHours: '',
    complaint: '',
    faultCode: '',
    logs: [
      {
        id: `${Date.now()}`,
        speaker: 'ai',
        text: 'New diagnostic job ready. Lock the chassis, ESN, and fault codes, then start live triage.',
      },
    ],
    hudState: {
      step: 'Confirm vehicle lock',
      spec: 'Year / make / model + ESN',
      next: 'Start live triage',
    },
    lineItems: [],
    invoiceParts: [],
    diagnosticStepIndex: 0,
    diagnosisComplete: false,
    rpoCodes: [],
    rpoRawText: '',
    buildSpec: { ...EMPTY_BUILD_SPEC },
    status: 'open',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function loadJobStore(): Promise<LocalJobStore> {
  const raw = await AsyncStorage.getItem(JOBS_KEY);
  if (!raw) {
    const demo = createDemoJob();
    return { activeJobId: demo.id, jobs: [demo] };
  }

  try {
    const parsed = JSON.parse(raw) as LocalJobStore;
    if (!parsed?.jobs?.length || !parsed.activeJobId) {
      const demo = createDemoJob();
      return { activeJobId: demo.id, jobs: [demo] };
    }
    const jobs = parsed.jobs.map((job) => normalizeJob(job));
    const activeJobId = jobs.some((job) => job.id === parsed.activeJobId)
      ? parsed.activeJobId
      : jobs[0].id;
    return { activeJobId, jobs };
  } catch {
    const demo = createDemoJob();
    return { activeJobId: demo.id, jobs: [demo] };
  }
}

export async function saveJobStore(store: LocalJobStore): Promise<void> {
  await AsyncStorage.setItem(JOBS_KEY, JSON.stringify(store));
}

export async function readStoredJobStore(): Promise<LocalJobStore | null> {
  const raw = await AsyncStorage.getItem(JOBS_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LocalJobStore;
    if (!parsed?.jobs?.length || !parsed.activeJobId) return null;
    const jobs = parsed.jobs.map((job) => normalizeJob(job));
    const activeJobId = jobs.some((job) => job.id === parsed.activeJobId)
      ? parsed.activeJobId
      : jobs[0].id;
    return { activeJobId, jobs };
  } catch {
    return null;
  }
}

export async function clearLocalJobStore(): Promise<LocalJobStore> {
  await AsyncStorage.removeItem(JOBS_KEY);
  return loadJobStore();
}

export async function loadHudSettings(): Promise<HudSettings> {
  const raw = await AsyncStorage.getItem(HUD_SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_HUD_SETTINGS };

  try {
    const parsed = JSON.parse(raw) as Partial<HudSettings> & {
      workspaceMode?: unknown;
    };
    return {
      ...DEFAULT_HUD_SETTINGS,
      ...parsed,
      workspaceMode: normalizeWorkspaceMode(parsed.workspaceMode),
      carriesBulkFluids: Boolean(parsed.carriesBulkFluids),
      bulkFluidCompliance: normalizeBulkFluidCompliance(parsed.bulkFluidCompliance),
    };
  } catch {
    return { ...DEFAULT_HUD_SETTINGS };
  }
}

export async function saveHudSettings(settings: HudSettings): Promise<void> {
  const next: HudSettings = {
    ...settings,
    workspaceMode: normalizeWorkspaceMode(settings.workspaceMode),
    carriesBulkFluids: Boolean(settings.carriesBulkFluids),
    bulkFluidCompliance: normalizeBulkFluidCompliance(settings.bulkFluidCompliance),
  };
  await AsyncStorage.setItem(HUD_SETTINGS_KEY, JSON.stringify(next));
}
