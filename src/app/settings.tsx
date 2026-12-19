import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DEFAULT_HUD_SETTINGS,
  HudSettingsForm,
  type HudSettings,
} from '@/components/HudSettingsModal';
import { useAuth } from '@/services/auth';
import {
  clearLocalJobStore,
  loadHudSettings,
  saveHudSettings,
} from '@/services/localJobs';
import { resetOnboarding } from '@/services/onboarding';
import {
  DEFAULT_SCAN_SOURCE,
  loadScanSource,
  saveScanSource,
  type ScanSource,
} from '@/services/scanPreferences';
import {
  DEFAULT_TECH_IDENTITY,
  loadTechIdentity,
  saveTechDisplayName,
  type TechIdentity,
} from '@/services/techIdentity';

export default function SettingsScreen() {
  const { signOut } = useAuth();
  const [hydrated, setHydrated] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [hudSettings, setHudSettings] = useState<HudSettings>(DEFAULT_HUD_SETTINGS);
  const [scanSource, setScanSource] = useState<ScanSource>(DEFAULT_SCAN_SOURCE);
  const [techIdentity, setTechIdentity] = useState<TechIdentity>(DEFAULT_TECH_IDENTITY);

  const hydrate = useCallback(async () => {
    const [settings, preferredScanSource, identity] = await Promise.all([
      loadHudSettings(),
      loadScanSource(),
      loadTechIdentity(),
    ]);
    setHudSettings(settings);
    setScanSource(preferredScanSource);
    setTechIdentity(identity);
    setHydrated(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void hydrate();
    }, [hydrate]),
  );

  const handleHudSettingsChange = (settings: HudSettings) => {
    setHudSettings(settings);
    void saveHudSettings(settings);
  };

  const handleDisplayNameChange = async (name: string) => {
    const identity = await saveTechDisplayName(name);
    setTechIdentity(identity);
  };

  const handleScanSourceChange = (source: ScanSource) => {
    setScanSource(source);
    void saveScanSource(source);
  };

  const handleResetOnboarding = async () => {
    await resetOnboarding();
    router.replace('/(tabs)');
  };

  const handleClearLocalWorkOrders = async () => {
    await clearLocalJobStore();
  };

  const handleRestored = async () => {
    await hydrate();
    setFormKey((current) => current + 1);
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/sign-in');
  };

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loading}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <ActivityIndicator color="#D4AF37" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <HudSettingsForm
        key={formKey}
        presentation="screen"
        initialSettings={hudSettings}
        onChange={handleHudSettingsChange}
        scanSource={scanSource}
        onScanSourceChange={handleScanSourceChange}
        displayName={techIdentity.authorName}
        onDisplayNameChange={(name) => void handleDisplayNameChange(name)}
        onResetOnboarding={() => void handleResetOnboarding()}
        onSignOut={() => void handleSignOut()}
        onClearLocalWorkOrders={() => void handleClearLocalWorkOrders()}
        onRestored={() => void handleRestored()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  loading: { flex: 1, padding: 20, justifyContent: 'center', gap: 8 },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
});
