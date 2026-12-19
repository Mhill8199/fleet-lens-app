import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_HUD_SETTINGS,
  type HudSettings,
} from '@/components/HudSettingsModal';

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
  engineModel: string;
  esnVin: string;
  faultCode: string;
  logs: LogEntry[];
  hudState: HudCardState;
  updatedAt: string;
};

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

export function createDemoJob(): DiagnosticJob {
  return {
    id: createJobId(),
    vehicleYmm: '2019 Kenworth T880',
    engineModel: 'Cummins X15',
    esnVin: '80123456',
    faultCode: '1922 / SPN 3251 FMI 0',
    logs: [
      {
        id: '1',
        speaker: 'ai',
        text: 'Locked to Cummins X15 (ESN 80123456). Active fault 1922: DPF Soot Load. Step 1: Inspect DPF differential pressure sensor tubes for restriction or moisture.',
      },
    ],
    hudState: { ...DEFAULT_HUD_CARD },
    updatedAt: new Date().toISOString(),
  };
}

export function createBlankJob(): DiagnosticJob {
  return {
    id: createJobId(),
    vehicleYmm: '',
    engineModel: '',
    esnVin: '',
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
    return parsed;
  } catch {
    const demo = createDemoJob();
    return { activeJobId: demo.id, jobs: [demo] };
  }
}

export async function saveJobStore(store: LocalJobStore): Promise<void> {
  await AsyncStorage.setItem(JOBS_KEY, JSON.stringify(store));
}

export async function loadHudSettings(): Promise<HudSettings> {
  const raw = await AsyncStorage.getItem(HUD_SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_HUD_SETTINGS };

  try {
    return { ...DEFAULT_HUD_SETTINGS, ...(JSON.parse(raw) as Partial<HudSettings>) };
  } catch {
    return { ...DEFAULT_HUD_SETTINGS };
  }
}

export async function saveHudSettings(settings: HudSettings): Promise<void> {
  await AsyncStorage.setItem(HUD_SETTINGS_KEY, JSON.stringify(settings));
}
