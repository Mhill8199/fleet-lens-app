import type { HudSettings } from '@/components/HudSettingsModal';
import {
  DEFAULT_BULK_FLUID_COMPLIANCE,
  normalizeBulkFluidCompliance,
} from '@/services/bulkFluids';
import { listDriveMiles, replaceDriveMiles, type DriveMilesRecord } from '@/services/driveTime';
import { pickBackupJsonText, saveAndShareTextFile } from '@/services/fileExport';
import {
  chassisVinFor,
  engineSerialFor,
  historyStampFor,
  loadHudSettings,
  loadJobStore,
  normalizeJob,
  readStoredJobStore,
  saveHudSettings,
  saveJobStore,
  vehicleLabelFor,
  type DiagnosticJob,
  type LocalJobStore,
} from '@/services/localJobs';
import {
  loadBulkFluidLogs,
  loadSignedAuthorizations,
  replaceBulkFluidLogs,
  replaceSignedAuthorizations,
  type BulkFluidLog,
  type SignedAuthorization,
} from '@/services/localRecords';
import {
  isOnboardingComplete,
  restoreOnboardingComplete,
} from '@/services/onboarding';
import {
  listPartsRequests,
  replacePartsRequests,
  type PartsRequest,
} from '@/services/partsRequisition';
import { printHtmlSummary } from '@/services/printSummary';
import {
  DEFAULT_SCAN_SOURCE,
  isScanSource,
  loadScanSource,
  saveScanSource,
  type ScanSource,
} from '@/services/scanPreferences';
import {
  loadTechIdentity,
  saveTechIdentity,
  type TechIdentity,
} from '@/services/techIdentity';
import {
  elapsedSeconds,
  formatDuration,
  loadTimeEntries,
  replaceTimeEntries,
  type TimeEntry,
} from '@/services/timeTracker';
import { normalizeWorkspaceMode, type WorkspaceMode } from '@/services/workspaceMode';

export const BACKUP_FORMAT = 'fleet-lens-backup';
export const BACKUP_VERSION = 1;

export type TaxPeriodMode = 'all' | 'year' | 'quarter';

export type TaxPeriodFilter = {
  mode: TaxPeriodMode;
  year: number;
  quarter: 1 | 2 | 3 | 4;
};

export type VinEsnCapture = {
  jobId: string;
  vin: string;
  esn: string;
  capturedAt: string;
};

export type RpoCapture = {
  jobId: string;
  rpoCodes: string[];
  rpoRawText: string;
  capturedAt: string;
};

export type UsageCapture = {
  jobId: string;
  mileage: string;
  engineHours: string;
  ptoHours: string;
  capturedAt: string;
};

export type WorkspaceBackupSettings = {
  hudSettings: HudSettings;
  scanSource: ScanSource;
  techIdentity: TechIdentity;
  onboardingComplete: boolean;
};

export type FleetLensBackup = {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  workOrders: DiagnosticJob[];
  activeJobId: string;
  signedAuthorizations: SignedAuthorization[];
  vinEsnCaptures: VinEsnCapture[];
  rpoCaptures: RpoCapture[];
  usageCaptures: UsageCapture[];
  bulkFluidLogs: BulkFluidLog[];
  timeEntries: TimeEntry[];
  driveMiles: DriveMilesRecord[];
  partsRequests: PartsRequest[];
  workspaceSettings: WorkspaceBackupSettings;
};

export type RestoreMode = 'merge' | 'replace';

function todayStamp(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function backupFilename(date = new Date()): string {
  return `fleet-lens-backup-${todayStamp(date)}.json`;
}

export function taxSummaryFilename(filter: TaxPeriodFilter, date = new Date()): string {
  if (filter.mode === 'year') {
    return `fleet-lens-tax-summary-${filter.year}.csv`;
  }
  if (filter.mode === 'quarter') {
    return `fleet-lens-tax-summary-${filter.year}-Q${filter.quarter}.csv`;
  }
  return `fleet-lens-tax-summary-all-time-${todayStamp(date)}.csv`;
}

function csvCell(value: string | number | undefined | null): string {
  const text = value == null ? '' : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function jobDate(job: DiagnosticJob): Date {
  const stamp = historyStampFor(job);
  const parsed = new Date(stamp);
  return Number.isFinite(parsed.getTime()) ? parsed : new Date(job.createdAt);
}

export function jobMatchesTaxPeriod(job: DiagnosticJob, filter: TaxPeriodFilter): boolean {
  if (filter.mode === 'all') return true;
  const date = jobDate(job);
  if (date.getFullYear() !== filter.year) return false;
  if (filter.mode === 'year') return true;
  const quarter = (Math.floor(date.getMonth() / 3) + 1) as 1 | 2 | 3 | 4;
  return quarter === filter.quarter;
}

function vinEsnCapturesFrom(jobs: DiagnosticJob[]): VinEsnCapture[] {
  return jobs
    .map((job) => ({
      jobId: job.id,
      vin: chassisVinFor(job),
      esn: engineSerialFor(job),
      capturedAt: job.updatedAt || job.createdAt,
    }))
    .filter((capture) => capture.vin || capture.esn);
}

function rpoCapturesFrom(jobs: DiagnosticJob[]): RpoCapture[] {
  return jobs
    .map((job) => ({
      jobId: job.id,
      rpoCodes: job.rpoCodes ?? [],
      rpoRawText: job.rpoRawText ?? '',
      capturedAt: job.buildStickerCapturedAt || job.updatedAt || job.createdAt,
    }))
    .filter((capture) => capture.rpoCodes.length > 0 || capture.rpoRawText.trim());
}

function usageCapturesFrom(jobs: DiagnosticJob[]): UsageCapture[] {
  return jobs
    .map((job) => ({
      jobId: job.id,
      mileage: job.mileage ?? '',
      engineHours: job.engineHours ?? '',
      ptoHours: job.ptoHours ?? '',
      capturedAt: job.updatedAt || job.createdAt,
    }))
    .filter(
      (capture) => capture.mileage.trim() || capture.engineHours.trim() || capture.ptoHours.trim(),
    );
}

export async function collectBackupSnapshot(): Promise<FleetLensBackup> {
  const [
    store,
    hudSettings,
    scanSource,
    techIdentity,
    onboardingComplete,
    timeEntries,
    driveMiles,
    partsRequests,
    signedAuthorizations,
    bulkFluidLogs,
  ] = await Promise.all([
    loadJobStore(),
    loadHudSettings(),
    loadScanSource(),
    loadTechIdentity(),
    isOnboardingComplete(),
    loadTimeEntries(),
    listDriveMiles(),
    listPartsRequests(),
    loadSignedAuthorizations(),
    loadBulkFluidLogs(),
  ]);

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    workOrders: store.jobs,
    activeJobId: store.activeJobId,
    signedAuthorizations,
    vinEsnCaptures: vinEsnCapturesFrom(store.jobs),
    rpoCaptures: rpoCapturesFrom(store.jobs),
    usageCaptures: usageCapturesFrom(store.jobs),
    bulkFluidLogs,
    timeEntries,
    driveMiles,
    partsRequests,
    workspaceSettings: {
      hudSettings,
      scanSource,
      techIdentity,
      onboardingComplete,
    },
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function parseJobs(value: unknown): DiagnosticJob[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (item && typeof item === 'object' ? normalizeJob(item as Partial<DiagnosticJob>) : null))
    .filter((job): job is DiagnosticJob => Boolean(job?.id));
}

export function parseBackupJson(raw: string): FleetLensBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error('That file is not valid JSON.');
  }

  const record = asRecord(parsed);
  if (!record) {
    throw new Error('Backup file is missing a JSON object.');
  }

  const workOrders = parseJobs(record.workOrders ?? record.jobs);
  if (record.format && record.format !== BACKUP_FORMAT) {
    throw new Error('This file is not a Fleet Lens backup.');
  }
  if (!record.format && workOrders.length === 0 && !Array.isArray(record.workOrders)) {
    throw new Error('This file is not a Fleet Lens backup.');
  }

  const settings = asRecord(record.workspaceSettings) ?? {};
  const hudRaw = asRecord(settings.hudSettings) ?? {};
  const identityRaw = asRecord(settings.techIdentity);
  const scanSource = isScanSource(settings.scanSource)
    ? settings.scanSource
    : DEFAULT_SCAN_SOURCE;

  const hudSettings: HudSettings = {
    displayMode:
      hudRaw.displayMode === 'high-contrast-white' ? 'high-contrast-white' : 'mono-green',
    textSize: hudRaw.textSize === 'large' ? 'large' : 'standard',
    autoDimTimer:
      hudRaw.autoDimTimer === 'off' ||
      hudRaw.autoDimTimer === '15s' ||
      hudRaw.autoDimTimer === '60s' ||
      hudRaw.autoDimTimer === '2m'
        ? hudRaw.autoDimTimer
        : '30s',
    rokidRv101Connected: Boolean(hudRaw.rokidRv101Connected),
    workspaceMode: normalizeWorkspaceMode(hudRaw.workspaceMode),
    hourlyRate:
      typeof hudRaw.hourlyRate === 'number' && Number.isFinite(hudRaw.hourlyRate)
        ? hudRaw.hourlyRate
        : 145,
    travelRate:
      typeof hudRaw.travelRate === 'number' && Number.isFinite(hudRaw.travelRate)
        ? hudRaw.travelRate
        : 85,
    carriesBulkFluids: Boolean(hudRaw.carriesBulkFluids),
    bulkFluidCompliance: hudRaw.bulkFluidCompliance
      ? normalizeBulkFluidCompliance(hudRaw.bulkFluidCompliance)
      : DEFAULT_BULK_FLUID_COMPLIANCE,
  };

  const activeJobId =
    typeof record.activeJobId === 'string' && record.activeJobId.trim()
      ? record.activeJobId
      : workOrders[0]?.id ?? '';

  return {
    format: BACKUP_FORMAT,
    version: typeof record.version === 'number' ? record.version : BACKUP_VERSION,
    exportedAt:
      typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
    workOrders,
    activeJobId,
    signedAuthorizations: Array.isArray(record.signedAuthorizations)
      ? (record.signedAuthorizations as SignedAuthorization[])
      : [],
    vinEsnCaptures: Array.isArray(record.vinEsnCaptures)
      ? (record.vinEsnCaptures as VinEsnCapture[])
      : vinEsnCapturesFrom(workOrders),
    rpoCaptures: Array.isArray(record.rpoCaptures)
      ? (record.rpoCaptures as RpoCapture[])
      : rpoCapturesFrom(workOrders),
    usageCaptures: Array.isArray(record.usageCaptures)
      ? (record.usageCaptures as UsageCapture[])
      : usageCapturesFrom(workOrders),
    bulkFluidLogs: Array.isArray(record.bulkFluidLogs)
      ? (record.bulkFluidLogs as BulkFluidLog[])
      : [],
    timeEntries: Array.isArray(record.timeEntries) ? (record.timeEntries as TimeEntry[]) : [],
    driveMiles: Array.isArray(record.driveMiles)
      ? (record.driveMiles as DriveMilesRecord[])
      : [],
    partsRequests: Array.isArray(record.partsRequests)
      ? (record.partsRequests as PartsRequest[])
      : [],
    workspaceSettings: {
      hudSettings,
      scanSource,
      techIdentity: identityRaw
        ? {
            authorId:
              typeof identityRaw.authorId === 'string' ? identityRaw.authorId : 'tech-local',
            authorName:
              typeof identityRaw.authorName === 'string' ? identityRaw.authorName : 'Mateo',
          }
        : { authorId: 'tech-local', authorName: 'Mateo' },
      onboardingComplete: Boolean(settings.onboardingComplete),
    },
  };
}

function mergeById<T extends { id: string }>(
  local: T[],
  incoming: T[],
  stamp: (item: T) => string,
): T[] {
  const map = new Map(local.map((item) => [item.id, item]));
  for (const item of incoming) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      continue;
    }
    const incomingTime = Date.parse(stamp(item));
    const localTime = Date.parse(stamp(existing));
    if (!Number.isFinite(localTime) || incomingTime >= localTime) {
      map.set(item.id, item);
    }
  }
  return [...map.values()];
}

function mergeDriveMiles(
  local: DriveMilesRecord[],
  incoming: DriveMilesRecord[],
): DriveMilesRecord[] {
  const map = new Map(local.map((item) => [item.jobId, item]));
  for (const item of incoming) {
    const existing = map.get(item.jobId);
    if (!existing) {
      map.set(item.jobId, item);
      continue;
    }
    const incomingTime = Date.parse(item.updatedAt);
    const localTime = Date.parse(existing.updatedAt);
    if (!Number.isFinite(localTime) || incomingTime >= localTime) {
      map.set(item.jobId, item);
    }
  }
  return [...map.values()];
}

async function writeJobStore(jobs: DiagnosticJob[], preferredActiveId: string): Promise<void> {
  if (jobs.length === 0) {
    await saveJobStore({ activeJobId: preferredActiveId, jobs: [] });
    return;
  }
  const activeJobId = jobs.some((job) => job.id === preferredActiveId)
    ? preferredActiveId
    : jobs[0].id;
  const store: LocalJobStore = { activeJobId, jobs };
  await saveJobStore(store);
}

export async function restoreBackup(
  backup: FleetLensBackup,
  mode: RestoreMode,
): Promise<void> {
  const currentStore = (await readStoredJobStore()) ?? (await loadJobStore());
  const [
    currentTime,
    currentDrive,
    currentParts,
    currentAuth,
    currentFluids,
  ] = await Promise.all([
    loadTimeEntries(),
    listDriveMiles(),
    listPartsRequests(),
    loadSignedAuthorizations(),
    loadBulkFluidLogs(),
  ]);

  if (mode === 'replace') {
    await writeJobStore(backup.workOrders, backup.activeJobId);
    await replaceTimeEntries(backup.timeEntries);
    await replaceDriveMiles(backup.driveMiles);
    await replacePartsRequests(backup.partsRequests);
    await replaceSignedAuthorizations(backup.signedAuthorizations);
    await replaceBulkFluidLogs(backup.bulkFluidLogs);
    await saveHudSettings(backup.workspaceSettings.hudSettings);
    await saveScanSource(backup.workspaceSettings.scanSource);
    await saveTechIdentity(backup.workspaceSettings.techIdentity);
    await restoreOnboardingComplete(backup.workspaceSettings.onboardingComplete);
    return;
  }

  const mergedJobs = mergeById(
    currentStore.jobs,
    backup.workOrders,
    (job) => job.updatedAt || job.createdAt,
  );
  await writeJobStore(mergedJobs, currentStore.activeJobId || backup.activeJobId);
  await replaceTimeEntries(
    mergeById(currentTime, backup.timeEntries, (entry) => entry.endedAt || entry.startedAt),
  );
  await replaceDriveMiles(mergeDriveMiles(currentDrive, backup.driveMiles));
  await replacePartsRequests(
    mergeById(currentParts, backup.partsRequests, (request) => request.requestedAt),
  );
  await replaceSignedAuthorizations(
    mergeById(currentAuth, backup.signedAuthorizations, (item) => item.signedAt),
  );
  await replaceBulkFluidLogs(
    mergeById(currentFluids, backup.bulkFluidLogs, (item) => item.loggedAt),
  );
}

export async function exportFullBackup(): Promise<string> {
  const snapshot = await collectBackupSnapshot();
  const filename = backupFilename();
  await saveAndShareTextFile({
    filename,
    contents: JSON.stringify(snapshot, null, 2),
    mimeType: 'application/json',
    dialogTitle: 'Export Fleet Lens backup',
  });
  return filename;
}

export async function readBackupFromPicker(): Promise<FleetLensBackup | null> {
  const raw = await pickBackupJsonText();
  if (raw == null) return null;
  return parseBackupJson(raw);
}

function money(value: number): string {
  return value.toFixed(2);
}

function partsNotes(job: DiagnosticJob, requests: PartsRequest[]): string {
  const assigned = job.lineItems.flatMap((item) =>
    (item.parts ?? []).map((part) => `${part.quantity}x ${part.description}`),
  );
  const staged = (job.invoiceParts ?? []).map(
    (part) => `${part.quantity}x ${part.description}`,
  );
  const requested = requests
    .filter((request) => request.jobId === job.id)
    .map((request) => `${request.quantity}x ${request.description}`);
  return [...assigned, ...staged, ...requested].join('; ');
}

function laborNotes(job: DiagnosticJob): string {
  return job.lineItems
    .map((item) => {
      const comments = (item.comments ?? []).map((comment) => comment.text).join(' | ');
      return comments ? `${item.title}: ${comments}` : item.title;
    })
    .join('; ');
}

function laborTotals(
  job: DiagnosticJob,
  entries: TimeEntry[],
  settings: HudSettings,
): { hours: string; laborTotal: string; partsTotal: string; grandTotal: string } {
  const seconds = entries
    .filter((entry) => entry.jobId === job.id)
    .reduce((sum, entry) => sum + elapsedSeconds(entry), 0);
  const hours = seconds / 3600;
  const laborTotal = hours * settings.hourlyRate;
  const partsTotal = (job.invoiceParts ?? []).reduce((sum, part) => {
    const cost = typeof part.unitCost === 'number' ? part.unitCost : 0;
    return sum + cost * part.quantity;
  }, 0);
  return {
    hours: formatDuration(seconds),
    laborTotal: money(laborTotal),
    partsTotal: money(partsTotal),
    grandTotal: money(laborTotal + partsTotal),
  };
}

export async function buildTaxSummaryCsv(filter: TaxPeriodFilter): Promise<string> {
  const snapshot = await collectBackupSnapshot();
  const jobs = snapshot.workOrders.filter((job) => jobMatchesTaxPeriod(job, filter));
  const mode = snapshot.workspaceSettings.hudSettings.workspaceMode;
  const header = [
    'date',
    'work_order_id',
    'mode',
    'unit_vin',
    'authorization_status',
    'authorization_timestamp',
    'mileage',
    'engine_hours',
    'pto_hours',
    'fluid_logs',
    'parts_notes',
    'labor_notes',
    'labor_hours',
    'labor_total',
    'parts_total',
    'grand_total',
  ];

  const rows = jobs.map((job) => {
    const authorization = snapshot.signedAuthorizations.find((item) => item.jobId === job.id);
    const fluids = snapshot.bulkFluidLogs
      .filter((item) => !item.jobId || item.jobId === job.id)
      .map((item) =>
        [item.loggedAt, item.fluid, item.gallons, item.notes].filter(Boolean).join(' '),
      )
      .join('; ');
    const totals = laborTotals(
      job,
      snapshot.timeEntries,
      snapshot.workspaceSettings.hudSettings,
    );
    const unitVin = [vehicleLabelFor(job), chassisVinFor(job) || engineSerialFor(job)]
      .filter(Boolean)
      .join(' / ');
    return [
      jobDate(job).toISOString(),
      job.id,
      mode,
      unitVin,
      authorization?.status ?? '',
      authorization?.signedAt ?? '',
      job.mileage,
      job.engineHours,
      job.ptoHours,
      fluids,
      partsNotes(job, snapshot.partsRequests),
      laborNotes(job),
      totals.hours,
      totals.laborTotal,
      totals.partsTotal,
      totals.grandTotal,
    ].map(csvCell);
  });

  return [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

export async function exportTaxSummary(filter: TaxPeriodFilter): Promise<string> {
  const csv = await buildTaxSummaryCsv(filter);
  const filename = taxSummaryFilename(filter);
  await saveAndShareTextFile({
    filename,
    contents: csv,
    mimeType: 'text/csv',
    dialogTitle: 'Export tax summary',
  });
  return filename;
}

export function availableTaxYears(jobs: DiagnosticJob[]): number[] {
  const years = new Set<number>([new Date().getFullYear()]);
  for (const job of jobs) {
    years.add(jobDate(job).getFullYear());
  }
  return [...years].sort((left, right) => right - left);
}

export async function buildWorkOrderPrintHtml(jobId: string): Promise<string> {
  const snapshot = await collectBackupSnapshot();
  const job = snapshot.workOrders.find((item) => item.id === jobId);
  if (!job) {
    throw new Error('Work order not found.');
  }
  return renderWorkOrderHtml(job, snapshot);
}

export async function printWorkOrderSummary(jobId: string): Promise<void> {
  const html = await buildWorkOrderPrintHtml(jobId);
  await printHtmlSummary(html);
}

function renderWorkOrderHtml(job: DiagnosticJob, snapshot: FleetLensBackup): string {
  const settings = snapshot.workspaceSettings.hudSettings;
  const authorizations = snapshot.signedAuthorizations.filter((item) => item.jobId === job.id);
  const fluids = snapshot.bulkFluidLogs.filter((item) => !item.jobId || item.jobId === job.id);
  const totals = laborTotals(job, snapshot.timeEntries, settings);
  const vin = chassisVinFor(job) || '—';
  const esn = engineSerialFor(job) || '—';
  const mode: WorkspaceMode = settings.workspaceMode;

  const lineItems = job.lineItems
    .map((item) => {
      const comments = (item.comments ?? [])
        .map(
          (comment) =>
            `<li>${escapeHtml(comment.authorName)} • ${escapeHtml(comment.createdAt)}: ${escapeHtml(comment.text)}</li>`,
        )
        .join('');
      const parts = (item.parts ?? [])
        .map((part) => `<li>${escapeHtml(String(part.quantity))} × ${escapeHtml(part.description)}</li>`)
        .join('');
      return `<section>
        <h3>${escapeHtml(item.title)} (${escapeHtml(item.status)})</h3>
        ${parts ? `<p>Parts</p><ul>${parts}</ul>` : '<p>Parts: none</p>'}
        ${comments ? `<p>Labor notes</p><ul>${comments}</ul>` : '<p>Labor notes: none</p>'}
      </section>`;
    })
    .join('');

  const authHtml =
    authorizations.length === 0
      ? '<p>No signed authorization on file.</p>'
      : `<ul>${authorizations
          .map(
            (item) =>
              `<li>${escapeHtml(item.status)} • ${escapeHtml(item.signedAt)}${
                item.signerName ? ` • ${escapeHtml(item.signerName)}` : ''
              }${item.notes ? ` • ${escapeHtml(item.notes)}` : ''}</li>`,
          )
          .join('')}</ul>`;

  const fluidHtml =
    fluids.length === 0
      ? '<p>No bulk fluid logs on file.</p>'
      : `<ul>${fluids
          .map(
            (item) =>
              `<li>${escapeHtml(item.loggedAt)} • ${escapeHtml(item.fluid)}${
                item.gallons ? ` • ${escapeHtml(item.gallons)} gal` : ''
              }</li>`,
          )
          .join('')}</ul>`;

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Fleet Lens Work Order ${escapeHtml(job.id)}</title>
    <style>
      @page { margin: 20px; }
      body { font-family: Georgia, serif; color: #111; margin: 24px; }
      h1 { font-size: 22px; margin-bottom: 4px; }
      h2 { font-size: 16px; margin-top: 20px; }
      .meta { color: #333; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; }
      td, th { border: 1px solid #ccc; padding: 6px 8px; text-align: left; font-size: 13px; }
    </style>
  </head>
  <body>
    <h1>Fleet Lens Work Order Summary</h1>
    <p class="meta">Printed ${escapeHtml(new Date().toLocaleString())}</p>
    <table>
      <tr><th>Work order</th><td>${escapeHtml(job.id)}</td></tr>
      <tr><th>Mode</th><td>${escapeHtml(mode)}</td></tr>
      <tr><th>Unit</th><td>${escapeHtml(vehicleLabelFor(job))}</td></tr>
      <tr><th>VIN</th><td>${escapeHtml(vin)}</td></tr>
      <tr><th>ESN</th><td>${escapeHtml(esn)}</td></tr>
      <tr><th>Mileage</th><td>${escapeHtml(job.mileage || '—')}</td></tr>
      <tr><th>Engine hours</th><td>${escapeHtml(job.engineHours || '—')}</td></tr>
      <tr><th>PTO hours</th><td>${escapeHtml(job.ptoHours || '—')}</td></tr>
      <tr><th>Status</th><td>${escapeHtml(job.status)}</td></tr>
      <tr><th>Complaint</th><td>${escapeHtml(job.complaint || '—')}</td></tr>
    </table>
    <h2>Signed authorizations</h2>
    ${authHtml}
    <h2>Bulk fluid logs</h2>
    ${fluidHtml}
    <h2>Line items</h2>
    ${lineItems || '<p>No line items.</p>'}
    <h2>Totals</h2>
    <table>
      <tr><th>Labor hours</th><td>${escapeHtml(totals.hours)}</td></tr>
      <tr><th>Labor total</th><td>$${escapeHtml(totals.laborTotal)}</td></tr>
      <tr><th>Parts total</th><td>$${escapeHtml(totals.partsTotal)}</td></tr>
      <tr><th>Grand total</th><td>$${escapeHtml(totals.grandTotal)}</td></tr>
    </table>
  </body>
</html>`;
}
