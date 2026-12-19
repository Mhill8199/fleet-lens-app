import AsyncStorage from '@react-native-async-storage/async-storage';

const ONBOARDING_KEY = 'fleet-lens:onboarding-complete';
const HUD_SETTINGS_KEY = 'fleet-lens:hud-settings';

export async function isOnboardingComplete(): Promise<boolean> {
  const flag = await AsyncStorage.getItem(ONBOARDING_KEY);
  if (flag === '1') return true;

  const existingSettings = await AsyncStorage.getItem(HUD_SETTINGS_KEY);
  if (existingSettings) {
    await markOnboardingComplete();
    return true;
  }

  return false;
}

export async function markOnboardingComplete(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_KEY, '1');
}
