import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BulkFluidComplianceFields } from '@/components/BulkFluidComplianceFields';
import { DataBackupsSection } from '@/components/DataBackupsSection';
import { WorkspaceModePicker } from '@/components/WorkspaceModePicker';
import {
  DEFAULT_BULK_FLUID_COMPLIANCE,
  normalizeBulkFluidCompliance,
  type BulkFluidCompliance,
} from '@/services/bulkFluids';
import {
  DEFAULT_SCAN_SOURCE,
  SCAN_SOURCE_OPTIONS,
  type ScanSource,
} from '@/services/scanPreferences';
import { DEFAULT_DISPLAY_NAME } from '@/services/techIdentity';
import {
  DEFAULT_WORKSPACE_MODE,
  asksBulkFluidsQuestion,
  displayNameFieldLabel,
  normalizeWorkspaceMode,
  type WorkspaceMode,
} from '@/services/workspaceMode';

export type HudDisplayMode = 'mono-green' | 'high-contrast-white';
export type HudTextSize = 'standard' | 'large';
export type HudAutoDimTimer = 'off' | '15s' | '30s' | '60s' | '2m';
export type { WorkspaceMode };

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

export type HudSettingsPresentation = 'modal' | 'screen';

export type HudSettingsFormProps = {
  onClose?: () => void;
  initialSettings?: Partial<HudSettings>;
  onChange?: (settings: HudSettings) => void;
  scanSource?: ScanSource;
  onScanSourceChange?: (source: ScanSource) => void;
  displayName?: string;
  onDisplayNameChange?: (name: string) => void;
  onResetOnboarding?: () => void;
  onSignOut?: () => void;
  onClearLocalWorkOrders?: () => void;
  onRestored?: () => void;
  presentation?: HudSettingsPresentation;
};

export type HudSettingsModalProps = HudSettingsFormProps & {
  visible: boolean;
  onClose: () => void;
};

const DISPLAY_MODES: { value: HudDisplayMode; label: string; hint: string }[] = [
  {
    value: 'mono-green',
    label: 'Mono Green',
    hint: 'Default AR HUD phosphor look for daylight bays',
  },
  {
    value: 'high-contrast-white',
    label: 'High-Contrast White',
    hint: 'Bright glyphs for glare, rain, and night lighting',
  },
];

const TEXT_SIZES: { value: HudTextSize; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'large', label: 'Large' },
];

const AUTO_DIM_OPTIONS: { value: HudAutoDimTimer; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: '15s', label: '15s' },
  { value: '30s', label: '30s' },
  { value: '60s', label: '60s' },
  { value: '2m', label: '2m' },
];

function mergeSettings(partial?: Partial<HudSettings>): HudSettings {
  const merged = { ...DEFAULT_HUD_SETTINGS, ...partial };
  return {
    ...merged,
    workspaceMode: normalizeWorkspaceMode(
      (partial as { workspaceMode?: unknown } | undefined)?.workspaceMode ??
        merged.workspaceMode,
    ),
    carriesBulkFluids: Boolean(merged.carriesBulkFluids),
    bulkFluidCompliance: normalizeBulkFluidCompliance(merged.bulkFluidCompliance),
  };
}

export function HudSettingsModal({
  visible,
  onClose,
  initialSettings,
  onChange,
  scanSource,
  onScanSourceChange,
  displayName,
  onDisplayNameChange,
  onResetOnboarding,
  onSignOut,
  onClearLocalWorkOrders,
  onRestored,
}: HudSettingsModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      {visible ? (
        <HudSettingsForm
          initialSettings={initialSettings}
          onClose={onClose}
          onChange={onChange}
          scanSource={scanSource}
          onScanSourceChange={onScanSourceChange}
          displayName={displayName}
          onDisplayNameChange={onDisplayNameChange}
          onResetOnboarding={onResetOnboarding}
          onSignOut={onSignOut}
          onClearLocalWorkOrders={onClearLocalWorkOrders}
          onRestored={onRestored}
          presentation="modal"
        />
      ) : null}
    </Modal>
  );
}

export function HudSettingsForm({
  initialSettings,
  onClose,
  onChange,
  scanSource,
  onScanSourceChange,
  displayName,
  onDisplayNameChange,
  onResetOnboarding,
  onSignOut,
  onClearLocalWorkOrders,
  onRestored,
  presentation = 'modal',
}: HudSettingsFormProps) {
  const [settings, setSettings] = useState<HudSettings>(() =>
    mergeSettings(initialSettings),
  );
  const [selectedScanSource, setSelectedScanSource] = useState<ScanSource>(
    scanSource ?? DEFAULT_SCAN_SOURCE,
  );
  const [nameDraft, setNameDraft] = useState(
    displayName?.trim() || DEFAULT_DISPLAY_NAME,
  );
  const nameDraftRef = useRef(nameDraft);
  const onDisplayNameChangeRef = useRef(onDisplayNameChange);

  useEffect(() => {
    nameDraftRef.current = nameDraft;
  }, [nameDraft]);

  useEffect(() => {
    onDisplayNameChangeRef.current = onDisplayNameChange;
  }, [onDisplayNameChange]);

  useEffect(() => {
    return () => {
      const next = nameDraftRef.current.trim() || DEFAULT_DISPLAY_NAME;
      onDisplayNameChangeRef.current?.(next);
    };
  }, []);

  const preview = useMemo(() => {
    const isGreen = settings.displayMode === 'mono-green';
    return {
      badge: isGreen ? 'MONO GREEN' : 'HIGH-CONTRAST WHITE',
      labelColor: isGreen ? '#10B981' : '#F9FAFB',
      valueColor: isGreen ? '#6EE7B7' : '#FFFFFF',
      screenBg: isGreen ? '#040906' : '#050505',
      screenBorder: isGreen ? '#0F2A1A' : '#374151',
      fontSize: settings.textSize === 'large' ? 18 : 14,
    };
  }, [settings.displayMode, settings.textSize]);

  const updateSettings = (patch: Partial<HudSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      onChange?.(next);
      return next;
    });
  };

  const updateScanSource = (source: ScanSource) => {
    setSelectedScanSource(source);
    onScanSourceChange?.(source);
  };

  const commitDisplayName = () => {
    const next = nameDraft.trim() || DEFAULT_DISPLAY_NAME;
    setNameDraft(next);
    onDisplayNameChange?.(next);
  };

  const handleClose = () => {
    commitDisplayName();
    onClose?.();
  };

  const handleResetOnboarding = () => {
    commitDisplayName();
    onResetOnboarding?.();
  };

  const handleSignOut = () => {
    commitDisplayName();
    onSignOut?.();
  };

  const handleClearLocalWorkOrders = () => {
    const title = 'Clear local work orders?';
    const message =
      'This deletes saved jobs on this device. Onboarding, workspace mode, and display name stay as they are.';
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) {
        onClearLocalWorkOrders?.();
      }
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear work orders',
        style: 'destructive',
        onPress: () => onClearLocalWorkOrders?.(),
      },
    ]);
  };

  const isScreen = presentation === 'screen';

  return (
    <View style={isScreen ? styles.screen : styles.backdrop}>
      {isScreen ? null : <Pressable style={styles.backdropHit} onPress={handleClose} />}
      <View style={isScreen ? styles.screenSheet : styles.sheet}>
          {isScreen ? null : <View style={styles.handle} />}

          {isScreen ? null : (
          <View style={styles.header}>
            <View>
              <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
              <Text style={styles.title}>AR Glasses Output</Text>
            </View>
            <Pressable
              onPress={handleClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close HUD settings"
            >
              <Text style={styles.closeLink}>Done</Text>
            </Pressable>
          </View>
          )}

          <ScrollView
            style={isScreen ? styles.screenScroll : undefined}
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {isScreen ? (
              <View>
                <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
                <Text style={styles.title}>Settings</Text>
              </View>
            ) : null}

            <Text style={styles.subtitle}>
              Configure how diagnostic steps render on the technician HUD, and
              choose which scan source Fleet Lens uses for VIN plates and work
              orders.
            </Text>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Workspace Mode</Text>
              <WorkspaceModePicker
                value={settings.workspaceMode}
                carriesBulkFluids={settings.carriesBulkFluids}
                onChange={(workspaceMode) => updateSettings({ workspaceMode })}
                onBulkFluidsChange={(carriesBulkFluids) =>
                  updateSettings({ carriesBulkFluids })
                }
              />
            </View>

            {asksBulkFluidsQuestion(settings.workspaceMode) ? (
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>Rig Compliance</Text>
                {settings.carriesBulkFluids ? (
                  <BulkFluidComplianceFields
                    value={settings.bulkFluidCompliance}
                    onChange={(bulkFluidCompliance) =>
                      updateSettings({ bulkFluidCompliance })
                    }
                  />
                ) : (
                  <Text style={styles.sectionHint}>
                    Turn on bulk oils & coolants above to record tank quantities,
                    inspection dates, and dump dates.
                  </Text>
                )}
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>
                {displayNameFieldLabel(settings.workspaceMode)}
              </Text>
              <TextInput
                style={styles.nameInput}
                value={nameDraft}
                onChangeText={setNameDraft}
                onBlur={commitDisplayName}
                placeholder="e.g. Mateo"
                placeholderTextColor="#6B7280"
                autoCapitalize="words"
                autoCorrect={false}
              />
              <Text style={styles.sectionHint}>
                Used on job logs, comments, quotes, and sign-offs.
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Scan Source</Text>
              <View style={styles.timerRow}>
                {SCAN_SOURCE_OPTIONS.map((option) => {
                  const selected = selectedScanSource === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      onPress={() => updateScanSource(option.id)}
                      style={[
                        styles.timerChip,
                        selected && styles.timerChipSelected,
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={option.label}
                    >
                      <Text
                        style={[
                          styles.timerChipLabel,
                          selected && styles.timerChipLabelSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.sectionHint}>
                {
                  SCAN_SOURCE_OPTIONS.find(
                    (option) => option.id === selectedScanSource,
                  )?.description
                }
              </Text>
            </View>

            <View
              style={[
                styles.previewBezel,
                { borderColor: preview.screenBorder },
              ]}
            >
              <Text style={[styles.previewBadge, { color: preview.labelColor }]}>
                AR HUD PREVIEW • {preview.badge}
              </Text>
              <View
                style={[
                  styles.previewScreen,
                  {
                    backgroundColor: preview.screenBg,
                    borderColor: preview.screenBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.previewLine,
                    { color: preview.labelColor, fontSize: preview.fontSize },
                  ]}
                >
                  STEP:{' '}
                  <Text style={{ color: preview.valueColor, fontWeight: '500' }}>
                    Check DPF diff. sensor tubes
                  </Text>
                </Text>
                <Text
                  style={[
                    styles.previewLine,
                    { color: preview.labelColor, fontSize: preview.fontSize },
                  ]}
                >
                  SPEC:{' '}
                  <Text style={{ color: preview.valueColor, fontWeight: '500' }}>
                    4.75-5.25V ref
                  </Text>
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Display mode</Text>
              <View style={styles.stack}>
                {DISPLAY_MODES.map((option) => {
                  const selected = settings.displayMode === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => updateSettings({ displayMode: option.value })}
                      style={[styles.choice, selected && styles.choiceSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <View style={styles.choiceText}>
                        <Text
                          style={[
                            styles.choiceLabel,
                            selected && styles.choiceLabelSelected,
                          ]}
                        >
                          {option.label}
                        </Text>
                        <Text style={styles.choiceHint}>{option.hint}</Text>
                      </View>
                      <View
                        style={[styles.radio, selected && styles.radioSelected]}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Text size</Text>
              <View style={styles.segmentRow}>
                {TEXT_SIZES.map((option) => {
                  const selected = settings.textSize === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => updateSettings({ textSize: option.value })}
                      style={[
                        styles.segment,
                        selected && styles.segmentSelected,
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.segmentLabel,
                          selected && styles.segmentLabelSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Auto-dim timer</Text>
              <Text style={styles.sectionHint}>
                Dim the HUD after idle time so the glasses do not wash out the
                bay lights.
              </Text>
              <View style={styles.timerRow}>
                {AUTO_DIM_OPTIONS.map((option) => {
                  const selected = settings.autoDimTimer === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      onPress={() =>
                        updateSettings({ autoDimTimer: option.value })
                      }
                      style={[styles.timerChip, selected && styles.timerChipSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.timerChipLabel,
                          selected && styles.timerChipLabelSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Rokid RV101</Text>
              <Text style={styles.sectionHint}>
                Mock Bluetooth pairing status for development. This does not
                scan or connect to real hardware.
              </Text>
              <View style={styles.btRow}>
                <View style={styles.btCopy}>
                  <Text style={styles.btTitle}>Rokid RV101 Bluetooth</Text>
                  <Text
                    style={[
                      styles.btStatus,
                      settings.rokidRv101Connected
                        ? styles.btStatusOn
                        : styles.btStatusOff,
                    ]}
                  >
                    {settings.rokidRv101Connected
                      ? 'Connected (mock)'
                      : 'Disconnected'}
                  </Text>
                </View>
                <Switch
                  value={settings.rokidRv101Connected}
                  onValueChange={(rokidRv101Connected) =>
                    updateSettings({ rokidRv101Connected })
                  }
                  trackColor={{ false: '#374151', true: '#2E4C38' }}
                  thumbColor={
                    settings.rokidRv101Connected ? '#34D399' : '#9CA3AF'
                  }
                  ios_backgroundColor="#374151"
                  accessibilityLabel="Toggle mock Rokid RV101 Bluetooth connection"
                />
              </View>
            </View>

            {onResetOnboarding || onSignOut ? (
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>Account</Text>
                {onResetOnboarding ? (
                  <>
                    <Text style={styles.sectionHint}>
                      Replay the workspace mode picker and display name setup. Saved
                      work orders stay on this device.
                    </Text>
                    <Pressable
                      onPress={handleResetOnboarding}
                      style={styles.resetBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Reset onboarding and switch mode"
                    >
                      <Text style={styles.resetBtnText}>
                        Reset Onboarding / Switch Mode
                      </Text>
                    </Pressable>
                  </>
                ) : null}
                {onSignOut ? (
                  <Pressable
                    onPress={handleSignOut}
                    style={styles.resetBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Sign out"
                  >
                    <Text style={styles.resetBtnText}>Sign Out</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {isScreen ? <DataBackupsSection onRestored={onRestored} /> : null}

            {onClearLocalWorkOrders ? (
              <View style={[styles.card, styles.dangerCard]}>
                <Text style={styles.sectionLabel}>Danger zone</Text>
                <Text style={styles.sectionHint}>
                  Permanently delete saved work orders on this device. This is
                  separate from resetting onboarding.
                </Text>
                <Pressable
                  onPress={handleClearLocalWorkOrders}
                  style={styles.dangerBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Clear local work orders"
                >
                  <Text style={styles.dangerBtnText}>Clear Local Work Orders</Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
      </View>
    </View>
  );
}

export default HudSettingsModal;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 8, 0.72)',
    justifyContent: 'flex-end',
  },
  backdropHit: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: '#0B0F14',
  },
  sheet: {
    backgroundColor: '#0B0F14',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: '#1F2937',
    maxHeight: '92%',
    paddingBottom: 20,
  },
  screenSheet: {
    flex: 1,
    backgroundColor: '#0B0F14',
    paddingTop: 8,
    paddingBottom: 20,
  },
  screenScroll: {
    flex: 1,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#374151',
    marginTop: 10,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  brand: {
    color: '#D4AF37',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  title: {
    color: '#F9FAFB',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 4,
  },
  closeLink: {
    color: '#D4AF37',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 14,
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 14,
    lineHeight: 20,
  },
  previewBezel: {
    backgroundColor: '#0A0D0B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  previewBadge: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 10,
  },
  previewScreen: {
    borderRadius: 8,
    padding: 14,
    gap: 8,
    borderWidth: 1,
  },
  previewLine: {
    fontFamily: 'Courier',
    fontWeight: '700',
  },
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
  sectionHint: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 18,
    marginTop: -4,
  },
  stack: {
    gap: 10,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0B0F14',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#374151',
    padding: 12,
  },
  choiceSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  choiceText: {
    flex: 1,
    gap: 4,
  },
  choiceLabel: {
    color: '#F3F4F6',
    fontSize: 15,
    fontWeight: '700',
  },
  choiceLabelSelected: {
    color: '#D4AF37',
  },
  choiceHint: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 16,
  },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#6B7280',
  },
  radioSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#D4AF37',
  },
  nameInput: {
    backgroundColor: '#0B0F14',
    color: '#F9FAFB',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#374151',
    minHeight: 52,
    fontSize: 18,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 10,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#0B0F14',
  },
  segmentSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#D4AF37',
  },
  segmentLabel: {
    color: '#F3F4F6',
    fontSize: 14,
    fontWeight: '700',
  },
  segmentLabelSelected: {
    color: '#0B0F14',
  },
  timerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timerChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#0B0F14',
  },
  timerChipSelected: {
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
  },
  timerChipLabel: {
    color: '#D1D5DB',
    fontSize: 13,
    fontWeight: '700',
  },
  timerChipLabelSelected: {
    color: '#6EE7B7',
  },
  btRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#0B0F14',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E3A28',
    padding: 12,
  },
  btCopy: {
    flex: 1,
    gap: 4,
  },
  btTitle: {
    color: '#F9FAFB',
    fontSize: 15,
    fontWeight: '700',
  },
  btStatus: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  btStatusOn: {
    color: '#34D399',
  },
  btStatusOff: {
    color: '#9CA3AF',
  },
  resetBtn: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  resetBtnText: {
    color: '#D4AF37',
    fontSize: 15,
    fontWeight: '800',
  },
  dangerCard: {
    borderColor: '#7F1D1D',
  },
  dangerBtn: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EF4444',
    backgroundColor: '#1C0B0B',
  },
  dangerBtnText: {
    color: '#FCA5A5',
    fontSize: 15,
    fontWeight: '800',
  },
});
