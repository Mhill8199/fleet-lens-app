import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  LABOR_STATUS_LABELS,
  LABOR_STATUSES,
  SYSTEM_TAG_LABELS,
  SYSTEM_TAGS,
  TIME_TYPE_LABELS,
  TIME_TYPES,
  type LaborStatus,
  type SystemTag,
  type TimeType,
} from '@/services/timeTracker';

export type TimeTagSelection = {
  laborStatus: LaborStatus;
  systemTag?: SystemTag;
  timeType: TimeType;
};

export type TimeTagSheetProps = {
  visible: boolean;
  selection: TimeTagSelection;
  onChange: (next: TimeTagSelection) => void;
  onClose: () => void;
};

export function TimeTagSheet({
  visible,
  selection,
  onChange,
  onClose,
}: TimeTagSheetProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      {visible ? (
        <View style={styles.backdrop}>
          <Pressable style={styles.backdropHit} onPress={onClose} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View>
                <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
                <Text style={styles.title}>Time Tags</Text>
              </View>
            </View>

            <ScrollView
              contentContainerStyle={styles.scroll}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.subtitle}>
                Switch status, system, or billing type without stopping the clock.
              </Text>

              <View style={styles.group}>
                <Text style={styles.groupLabel}>Status</Text>
                <View style={styles.chipWrap}>
                  {LABOR_STATUSES.map((status) => {
                    const selected = selection.laborStatus === status;
                    return (
                      <Pressable
                        key={status}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => onChange({ ...selection, laborStatus: status })}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={LABOR_STATUS_LABELS[status]}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {LABOR_STATUS_LABELS[status]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.group}>
                <Text style={styles.groupLabel}>System</Text>
                <View style={styles.chipWrap}>
                  {SYSTEM_TAGS.map((tag) => {
                    const selected = selection.systemTag === tag;
                    return (
                      <Pressable
                        key={tag}
                        style={[styles.chip, selected && styles.chipSelectedEmerald]}
                        onPress={() =>
                          onChange({
                            ...selection,
                            systemTag: selected ? undefined : tag,
                          })
                        }
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={SYSTEM_TAG_LABELS[tag]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            selected && styles.chipTextSelectedEmerald,
                          ]}
                        >
                          {SYSTEM_TAG_LABELS[tag]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.group}>
                <Text style={styles.groupLabel}>Billing Type</Text>
                <View style={styles.chipWrap}>
                  {TIME_TYPES.map((timeType) => {
                    const selected = selection.timeType === timeType;
                    return (
                      <Pressable
                        key={timeType}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => onChange({ ...selection, timeType })}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={TIME_TYPE_LABELS[timeType]}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {TIME_TYPE_LABELS[timeType]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <Pressable
              style={styles.doneBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Done"
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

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
    maxHeight: '88%',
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
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 16,
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 14,
    lineHeight: 20,
  },
  group: {
    gap: 10,
  },
  groupLabel: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#131922',
    justifyContent: 'center',
  },
  chipSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  chipSelectedEmerald: {
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
  },
  chipText: {
    color: '#F3F4F6',
    fontSize: 15,
    fontWeight: '700',
  },
  chipTextSelected: {
    color: '#D4AF37',
  },
  chipTextSelectedEmerald: {
    color: '#6EE7B7',
  },
  doneBtn: {
    marginHorizontal: 20,
    marginTop: 8,
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    color: '#0B0F14',
    fontSize: 16,
    fontWeight: '800',
  },
});
