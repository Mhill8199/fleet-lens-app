import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BulkFluidComplianceFields } from '@/components/BulkFluidComplianceFields';
import {
  DEFAULT_HUD_SETTINGS,
  type HudSettings,
} from '@/components/HudSettingsModal';
import { WorkspaceModePicker } from '@/components/WorkspaceModePicker';
import { DEFAULT_DISPLAY_NAME } from '@/services/techIdentity';
import { displayNameFieldLabel } from '@/services/workspaceMode';

export type OnboardingFlowProps = {
  onComplete: (result: {
    settings: HudSettings;
    displayName: string;
  }) => void;
};

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [settings, setSettings] = useState<HudSettings>(DEFAULT_HUD_SETTINGS);
  const [displayName, setDisplayName] = useState(DEFAULT_DISPLAY_NAME);

  const nameLabel = displayNameFieldLabel(settings.workspaceMode);

  const handleFinish = () => {
    onComplete({
      settings,
      displayName: displayName.trim() || DEFAULT_DISPLAY_NAME,
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.kicker}>FIRST LAUNCH • STEP {step} OF 2</Text>
          {step === 1 ? (
            <>
              <Text style={styles.title}>Choose your workspace</Text>
              <Text style={styles.subtitle}>
                Fleet, mobile, independent shop, or gearhead. You can change this later
                in Settings.
              </Text>
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>Workspace Mode</Text>
                <WorkspaceModePicker
                  value={settings.workspaceMode}
                  carriesBulkFluids={settings.carriesBulkFluids}
                  onChange={(workspaceMode) =>
                    setSettings((prev) => ({ ...prev, workspaceMode }))
                  }
                  onBulkFluidsChange={(carriesBulkFluids) =>
                    setSettings((prev) => ({ ...prev, carriesBulkFluids }))
                  }
                  complianceSection={
                    <BulkFluidComplianceFields
                      value={settings.bulkFluidCompliance}
                      onChange={(bulkFluidCompliance) =>
                        setSettings((prev) => ({ ...prev, bulkFluidCompliance }))
                      }
                    />
                  }
                />
              </View>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => setStep(2)}
                accessibilityRole="button"
                accessibilityLabel="Continue to display name"
              >
                <Text style={styles.primaryBtnText}>Continue</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.title}>{nameLabel}</Text>
              <Text style={styles.subtitle}>
                This name is used on job logs, comments, quotes, and sign-offs.
                You can edit it later in Settings.
              </Text>
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>{nameLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="e.g. Mateo"
                  placeholderTextColor="#6B7280"
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleFinish}
                />
              </View>
              <Pressable
                style={styles.primaryBtn}
                onPress={handleFinish}
                accessibilityRole="button"
                accessibilityLabel="Finish onboarding"
              >
                <Text style={styles.primaryBtnText}>Start using Fleet Lens</Text>
              </Pressable>
              <Pressable onPress={() => setStep(1)}>
                <Text style={styles.backLink}>← Back to workspace mode</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  flex: { flex: 1 },
  scroll: { padding: 20, gap: 16, paddingBottom: 40 },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  kicker: { color: '#9CA3AF', fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  title: { color: '#F9FAFB', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#9CA3AF', fontSize: 14, lineHeight: 20 },
  card: {
    backgroundColor: '#131922',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 12,
  },
  sectionLabel: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: '#0B0F14',
    color: '#F9FAFB',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#374151',
    minHeight: 52,
    fontSize: 18,
  },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
  backLink: { color: '#D4AF37', fontSize: 13, fontWeight: '600' },
});
