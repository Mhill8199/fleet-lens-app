export type WorkspaceMode = 'fleet' | 'mobile' | 'auto_shop' | 'gearhead';

export const WORKSPACE_MODES: WorkspaceMode[] = [
  'fleet',
  'mobile',
  'auto_shop',
  'gearhead',
];

export const DEFAULT_WORKSPACE_MODE: WorkspaceMode = 'mobile';

export function normalizeWorkspaceMode(value: unknown): WorkspaceMode {
  if (value === 'solo' || value === 'mobile') return 'mobile';
  if (value === 'fleet' || value === 'auto_shop' || value === 'gearhead') {
    return value;
  }
  return DEFAULT_WORKSPACE_MODE;
}

export function showsDriveTimer(mode: WorkspaceMode): boolean {
  return mode !== 'auto_shop' && mode !== 'gearhead';
}

export function showsQuotesAndBilling(mode: WorkspaceMode): boolean {
  return mode !== 'gearhead';
}

export function usesIndependentPartsLabels(mode: WorkspaceMode): boolean {
  return mode !== 'fleet';
}

export function asksBulkFluidsQuestion(mode: WorkspaceMode): boolean {
  return mode === 'mobile';
}

export function displayNameFieldLabel(mode: WorkspaceMode): string {
  return mode === 'gearhead' ? 'Builder / Your name' : 'Technician display name';
}

export function displayNameBadgePrefix(mode: WorkspaceMode): string {
  return mode === 'gearhead' ? 'Builder' : 'Tech';
}
