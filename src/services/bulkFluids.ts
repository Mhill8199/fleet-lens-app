export const PRESET_BULK_FLUIDS = [
  { id: 'engine_oil', name: 'Engine Oil' },
  { id: 'hydraulic_oil', name: 'Hydraulic Oil' },
  { id: 'coolant', name: 'Coolant' },
  { id: 'def', name: 'DEF' },
  { id: 'transmission_fluid', name: 'Transmission Fluid' },
  { id: 'gear_oil', name: 'Gear Oil' },
  { id: 'waste_oil', name: 'Waste Oil' },
] as const;

export type PresetBulkFluidId = (typeof PRESET_BULK_FLUIDS)[number]['id'];

export type BulkFluidTank = {
  id: string;
  name: string;
  carried: boolean;
  tankCapacityGal: string;
  currentGal: string;
  custom: boolean;
};

export type BulkFluidCompliance = {
  tanks: BulkFluidTank[];
  lastTankInspectionDate: string;
  lastDumpDate: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function emptyPresetTank(id: string, name: string): BulkFluidTank {
  return {
    id,
    name,
    carried: false,
    tankCapacityGal: '',
    currentGal: '',
    custom: false,
  };
}

export const DEFAULT_BULK_FLUID_COMPLIANCE: BulkFluidCompliance = {
  tanks: PRESET_BULK_FLUIDS.map((fluid) => emptyPresetTank(fluid.id, fluid.name)),
  lastTankInspectionDate: '',
  lastDumpDate: '',
};

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function sanitizeGallonInput(value: string): string {
  const cleaned = value.replace(/[^\d.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return (
    cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '')
  );
}

export function sanitizeDateInput(value: string): string {
  return value.replace(/[^\d-]/g, '').slice(0, 10);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeTank(raw: unknown, fallback?: BulkFluidTank): BulkFluidTank | null {
  if (!raw || typeof raw !== 'object') return fallback ?? null;
  const tank = raw as Partial<BulkFluidTank>;
  const id = asString(tank.id).trim() || fallback?.id || '';
  const name = asString(tank.name).trim() || fallback?.name || '';
  if (!id || !name) return null;
  return {
    id,
    name,
    carried: Boolean(tank.carried),
    tankCapacityGal: sanitizeGallonInput(asString(tank.tankCapacityGal)),
    currentGal: sanitizeGallonInput(asString(tank.currentGal)),
    custom: Boolean(tank.custom ?? fallback?.custom),
  };
}

export function normalizeBulkFluidCompliance(value: unknown): BulkFluidCompliance {
  const source =
    value && typeof value === 'object'
      ? (value as Partial<BulkFluidCompliance>)
      : undefined;
  const rawTanks = Array.isArray(source?.tanks) ? source.tanks : [];
  const byId = new Map<string, unknown>();
  for (const tank of rawTanks) {
    if (tank && typeof tank === 'object' && 'id' in tank) {
      const id = asString((tank as { id?: unknown }).id).trim();
      if (id) byId.set(id, tank);
    }
  }

  const tanks: BulkFluidTank[] = PRESET_BULK_FLUIDS.map((preset) => {
    const fallback = emptyPresetTank(preset.id, preset.name);
    const normalized = normalizeTank(byId.get(preset.id), fallback) ?? fallback;
    return {
      ...normalized,
      id: preset.id,
      name: preset.name,
      custom: false,
    };
  });

  for (const tank of rawTanks) {
    const normalized = normalizeTank(tank);
    if (!normalized?.custom) continue;
    if (tanks.some((existing) => existing.id === normalized.id)) continue;
    tanks.push({ ...normalized, custom: true, carried: true });
  }

  const lastTankInspectionDate = sanitizeDateInput(
    asString(source?.lastTankInspectionDate),
  );
  const lastDumpDate = sanitizeDateInput(asString(source?.lastDumpDate));

  return {
    tanks,
    lastTankInspectionDate,
    lastDumpDate,
  };
}

export function createCustomFluidId(): string {
  return `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
