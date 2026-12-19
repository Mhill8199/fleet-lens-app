import AsyncStorage from '@react-native-async-storage/async-storage';

export type ScanSource = 'phone_camera' | 'smart_glasses' | 'photo_import';

export type ScanSourceOption = {
  id: ScanSource;
  label: string;
  shortLabel: string;
  description: string;
};

export const DEFAULT_SCAN_SOURCE: ScanSource = 'phone_camera';

export const SCAN_SOURCE_OPTIONS: ScanSourceOption[] = [
  {
    id: 'phone_camera',
    label: 'Phone Camera',
    shortLabel: 'Phone',
    description: 'Use the phone viewfinder to photograph a VIN plate or work order.',
  },
  {
    id: 'smart_glasses',
    label: 'Smart Glasses',
    shortLabel: 'Glasses',
    description:
      'Works with non-HUD glasses paired to a phone or toolbox tablet. Voice and photo intake with audio confirmation.',
  },
  {
    id: 'photo_import',
    label: 'Photo Import',
    shortLabel: 'Photo',
    description:
      'Pick an existing photo of a VIN plate or work order from the gallery.',
  },
];

const SCAN_SOURCE_KEY = 'fleet-lens:scan-source';

export function isScanSource(value: unknown): value is ScanSource {
  return (
    value === 'phone_camera' ||
    value === 'smart_glasses' ||
    value === 'photo_import'
  );
}

export function getScanSourceOption(source: ScanSource): ScanSourceOption {
  return (
    SCAN_SOURCE_OPTIONS.find((option) => option.id === source) ??
    SCAN_SOURCE_OPTIONS[0]
  );
}

export async function loadScanSource(): Promise<ScanSource> {
  const raw = await AsyncStorage.getItem(SCAN_SOURCE_KEY);
  return isScanSource(raw) ? raw : DEFAULT_SCAN_SOURCE;
}

export async function saveScanSource(source: ScanSource): Promise<void> {
  await AsyncStorage.setItem(SCAN_SOURCE_KEY, source);
}
