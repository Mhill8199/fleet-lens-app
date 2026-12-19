import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  asksBulkFluidsQuestion,
  type WorkspaceMode,
} from '@/services/workspaceMode';

export const WORKSPACE_MODE_CARDS: {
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
    title: 'Independent Shop',
    hint: 'Quotes, MPI/photos, Rate Card, CPA export',
  },
  {
    value: 'gearhead',
    title: 'Gearhead / DIY Build',
    hint: 'Voice build log, photos, part numbers & spend',
  },
];

export type WorkspaceModePickerProps = {
  value: WorkspaceMode;
  carriesBulkFluids: boolean;
  onChange: (mode: WorkspaceMode) => void;
  onBulkFluidsChange: (carriesBulkFluids: boolean) => void;
  complianceSection?: ReactNode;
};

export function WorkspaceModePicker({
  value,
  carriesBulkFluids,
  onChange,
  onBulkFluidsChange,
  complianceSection,
}: WorkspaceModePickerProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.modeGrid}>
        {WORKSPACE_MODE_CARDS.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              style={[styles.modeCard, selected && styles.modeCardSelected]}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.title}
            >
              <Text
                style={[styles.modeCardTitle, selected && styles.modeCardTitleSelected]}
              >
                {option.title}
              </Text>
              <Text style={styles.modeCardHint}>{option.hint}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.sectionHint}>
        Pick the profile that matches how you work. Large cards stay easy to tap
        with gloves on.
      </Text>
      {asksBulkFluidsQuestion(value) ? (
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
              const selected = carriesBulkFluids === option.value;
              return (
                <Pressable
                  key={option.label}
                  onPress={() => onBulkFluidsChange(option.value)}
                  style={[styles.segment, selected && styles.segmentSelected]}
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
          {carriesBulkFluids ? complianceSection : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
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
  sectionHint: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 18,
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
});
