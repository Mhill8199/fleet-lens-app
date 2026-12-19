import AsyncStorage from '@react-native-async-storage/async-storage';

const ONBOARDING_KEY = 'fleet-lens:onboarding-complete';
const HUD_SETTINGS_KEY = 'fleet-lens:hud-settings';
const ONBOARDING_COMPLETE = '1';
const ONBOARDING_RESET = '0';

export async function isOnboardingComplete(): Promise<boolean> {
  const flag = await AsyncStorage.getItem(ONBOARDING_KEY);
  if (flag === ONBOARDING_COMPLETE) return true;
  if (flag === ONBOARDING_RESET) return false;

  const existingSettings = await AsyncStorage.getItem(HUD_SETTINGS_KEY);
  if (existingSettings) {
    await markOnboardingComplete();
    return true;
  }

  return false;
}

export async function markOnboardingComplete(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_KEY, ONBOARDING_COMPLETE);
}

export async function resetOnboarding(): Promise<void> {
  // Write an explicit incomplete flag so the HUD-settings migration
  // fallback does not immediately mark onboarding complete again.
  await AsyncStorage.setItem(ONBOARDING_KEY, ONBOARDING_RESET);
}

export async function restoreOnboardingComplete(complete: boolean): Promise<void> {
  await AsyncStorage.setItem(
    ONBOARDING_KEY,
    complete ? ONBOARDING_COMPLETE : ONBOARDING_RESET,
  );
}
