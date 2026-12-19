import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import {
  DEFAULT_SCAN_SOURCE,
  SCAN_SOURCE_OPTIONS,
  type ScanSource,
} from '@/services/scanPreferences';
import {
  asksBulkFluidsQuestion,
  DEFAULT_WORKSPACE_MODE,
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
};

export type HudSettingsModalProps = {
  visible: boolean;
  onClose: () => void;
  initialSettings?: Partial<HudSettings>;
  onChange?: (settings: HudSettings) => void;
  scanSource?: ScanSource;
  onScanSourceChange?: (source: ScanSource) => void;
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

const WORKSPACE_MODE_CARDS: {
  value: WorkspaceMode;
  title: string;
  hint: string;
}[] = [
  {
    value: 'fleet',
    title: 'Fleet / Municipal',
    hint: 'Syncs with desktop portal, PM compliance',
  },
  {
    value: 'mobile',
    title: 'Independent Mobile',
    hint: 'Drive timer, quotes, fluids, rig compliance, CPA export',
  },
  {
    value: 'auto_shop',
    title: 'Independent Auto Shop',
    hint: 'Quotes, MPI/photos, Rate Card, CPA export',
  },
  {
    value: 'gearhead',
    title: 'Gearhead / DIY Build',
    hint: 'Voice build log, photos, part numbers & spend',
  },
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
  };
}

export function HudSettingsModal({
  visible,
  onClose,
  initialSettings,
  onChange,
  scanSource,
  onScanSourceChange,
}: HudSettingsModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      {visible ? (
        <HudSettingsSheet
          initialSettings={initialSettings}
          onClose={onClose}
          onChange={onChange}
          scanSource={scanSource}
          onScanSourceChange={onScanSourceChange}
        />
      ) : null}
    </Modal>
  );
}

function HudSettingsSheet({
  initialSettings,
  onClose,
  onChange,
  scanSource,
  onScanSourceChange,
}: Omit<HudSettingsModalProps, 'visible'>) {
  const [settings, setSettings] = useState<HudSettings>(() =>
    mergeSettings(initialSettings),
  );
  const [selectedScanSource, setSelectedScanSource] = useState<ScanSource>(
    scanSource ?? DEFAULT_SCAN_SOURCE,
  );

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

  return (
    <View style={styles.backdrop}>
      <Pressable style={styles.backdropHit} onPress={onClose} />
      <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View>
              <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
              <Text style={styles.title}>AR Glasses Output</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close HUD settings"
            >
              <Text style={styles.closeLink}>Done</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.subtitle}>
              Configure how diagnostic steps render on the technician HUD, and
              choose which scan source Fleet Lens uses for VIN plates and work
              orders.
            </Text>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Workspace Mode</Text>
              <View style={styles.modeGrid}>
                {WORKSPACE_MODE_CARDS.map((option) => {
                  const selected = settings.workspaceMode === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => updateSettings({ workspaceMode: option.value })}
                      style={[styles.modeCard, selected && styles.modeCardSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={option.title}
                    >
                      <Text
                        style={[
                          styles.modeCardTitle,
                          selected && styles.modeCardTitleSelected,
                        ]}
                      >
                        {option.title}
                      </Text>
                      <Text style={styles.modeCardHint}>{option.hint}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.sectionHint}>
                Pick the profile that matches how you work. Large cards stay easy
                to tap with gloves on.
              </Text>
              {asksBulkFluidsQuestion(settings.workspaceMode) ? (
                <View style={styles.bulkFluidsBlock}>
                  <Text style={styles.bulkFluidsQuestion}>
                    Do you carry bulk oils & coolants on your truck?
                  </Text>
                  <View style={styles.segmentRow}>
                    {(
                      [
                        { value: true, label: 'Yes' },
                        { value: false, label: 'No' },
                      ] as const
                    ).map((option) => {
                      const selected = settings.carriesBulkFluids === option.value;
                      return (
                        <Pressable
                          key={option.label}
                          onPress={() =>
                            updateSettings({ carriesBulkFluids: option.value })
                          }
                          style={[
                            styles.segment,
                            selected && styles.segmentSelected,
                          ]}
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
              ) : null}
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
  sheet: {
    backgroundColor: '#0B0F14',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: '#1F2937',
    maxHeight: '92%',
    paddingBottom: 20,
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
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  modeCard: {
    width: '48%',
    flexGrow: 1,
    minHeight: 108,
    backgroundColor: '#0B0F14',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#374151',
    padding: 14,
    gap: 8,
    justifyContent: 'center',
  },
  modeCardSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  modeCardTitle: {
    color: '#F3F4F6',
    fontSize: 15,
    fontWeight: '800',
  },
  modeCardTitleSelected: {
    color: '#D4AF37',
  },
  modeCardHint: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 16,
  },
  bulkFluidsBlock: {
    gap: 10,
    marginTop: 4,
  },
  bulkFluidsQuestion: {
    color: '#F3F4F6',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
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
});
