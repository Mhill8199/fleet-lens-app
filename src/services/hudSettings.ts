import {
  DEFAULT_BULK_FLUID_COMPLIANCE,
  type BulkFluidCompliance,
} from '@/services/bulkFluids';
import {
  DEFAULT_WORKSPACE_MODE,
  type WorkspaceMode,
} from '@/services/workspaceMode';

export type HudDisplayMode = 'mono-green' | 'high-contrast-white';
export type HudTextSize = 'standard' | 'large';
export type HudAutoDimTimer = 'off' | '15s' | '30s' | '60s' | '2m';

export type HudSettings = {
  displayMode: HudDisplayMode;
  textSize: HudTextSize;
  autoDimTimer: HudAutoDimTimer;
  rokidRv101Connected: boolean;
  workspaceMode: WorkspaceMode;
  hourlyRate: number;
  travelRate: number;
  carriesBulkFluids: boolean;
  bulkFluidCompliance: BulkFluidCompliance;
};

export const DEFAULT_HUD_SETTINGS: HudSettings = {
  displayMode: 'mono-green',
  textSize: 'standard',
  autoDimTimer: '30s',
  rokidRv101Connected: false,
  workspaceMode: DEFAULT_WORKSPACE_MODE,
  hourlyRate: 145,
  travelRate: 85,
  carriesBulkFluids: false,
  bulkFluidCompliance: DEFAULT_BULK_FLUID_COMPLIANCE,
};
