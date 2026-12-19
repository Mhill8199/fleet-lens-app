import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  createCustomFluidId,
  isIsoDate,
  sanitizeDateInput,
  sanitizeGallonInput,
  type BulkFluidCompliance,
  type BulkFluidTank,
} from '@/services/bulkFluids';

export type BulkFluidComplianceFieldsProps = {
  value: BulkFluidCompliance;
  onChange: (next: BulkFluidCompliance) => void;
};

function DateField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const invalid = value.length > 0 && !isIsoDate(value);
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={[styles.input, invalid && styles.inputInvalid]}
        value={value}
        onChangeText={(text) => onChange(sanitizeDateInput(text))}
        placeholder="YYYY-MM-DD"
        placeholderTextColor="#6B7280"
        keyboardType="numbers-and-punctuation"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={10}
        accessibilityLabel={label}
      />
      <Text style={styles.fieldHint}>
        {invalid ? 'Use YYYY-MM-DD, or leave blank.' : hint}
      </Text>
    </View>
  );
}

export function BulkFluidComplianceFields({
  value,
  onChange,
}: BulkFluidComplianceFieldsProps) {
  const [customName, setCustomName] = useState('');

  const updateTank = (id: string, patch: Partial<BulkFluidTank>) => {
    onChange({
      ...value,
      tanks: value.tanks.map((tank) =>
        tank.id === id ? { ...tank, ...patch } : tank,
      ),
    });
  };

  const addCustomFluid = () => {
    const name = customName.trim();
    if (!name) return;
    const exists = value.tanks.some(
      (tank) => tank.name.toLowerCase() === name.toLowerCase(),
    );
    if (exists) {
      setCustomName('');
      return;
    }
    onChange({
      ...value,
      tanks: [
        ...value.tanks,
        {
          id: createCustomFluidId(),
          name,
          carried: true,
          tankCapacityGal: '',
          currentGal: '',
          custom: true,
        },
      ],
    });
    setCustomName('');
  };

  const removeCustomFluid = (id: string) => {
    onChange({
      ...value,
      tanks: value.tanks.filter((tank) => tank.id !== id),
    });
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Bulk Fluid & Tank Compliance</Text>
      <Text style={styles.hint}>
        Optional. Toggle the fluids you carry and add tank numbers if you have
        them. You can continue without exact gallons or dates.
      </Text>

      <Text style={styles.sectionLabel}>Fluids & Quantities Carried</Text>
      <View style={styles.chipRow}>
        {value.tanks
          .filter((tank) => !tank.custom)
          .map((tank) => {
            const selected = tank.carried;
            return (
              <Pressable
                key={tank.id}
                onPress={() => updateTank(tank.id, { carried: !tank.carried })}
                style={[styles.chip, selected && styles.chipSelected]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={tank.name}
              >
                <Text
                  style={[styles.chipLabel, selected && styles.chipLabelSelected]}
                >
                  {tank.name}
                </Text>
              </Pressable>
            );
          })}
      </View>

      {value.tanks
        .filter((tank) => tank.carried)
        .map((tank) => (
          <View key={tank.id} style={styles.tankCard}>
            <View style={styles.tankHeader}>
              <Text style={styles.tankName}>{tank.name}</Text>
              {tank.custom ? (
                <Pressable
                  onPress={() => removeCustomFluid(tank.id)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${tank.name}`}
                >
                  <Text style={styles.removeLink}>Remove</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.qtyRow}>
              <View style={styles.qtyField}>
                <Text style={styles.fieldLabel}>Tank capacity (gal)</Text>
                <TextInput
                  style={styles.input}
                  value={tank.tankCapacityGal}
                  onChangeText={(text) =>
                    updateTank(tank.id, {
                      tankCapacityGal: sanitizeGallonInput(text),
                    })
                  }
                  placeholder="Optional"
                  placeholderTextColor="#6B7280"
                  keyboardType="decimal-pad"
                  accessibilityLabel={`${tank.name} tank capacity gallons`}
                />
              </View>
              <View style={styles.qtyField}>
                <Text style={styles.fieldLabel}>Current (gal)</Text>
                <TextInput
                  style={styles.input}
                  value={tank.currentGal}
                  onChangeText={(text) =>
                    updateTank(tank.id, {
                      currentGal: sanitizeGallonInput(text),
                    })
                  }
                  placeholder="Optional"
                  placeholderTextColor="#6B7280"
                  keyboardType="decimal-pad"
                  accessibilityLabel={`${tank.name} current gallons`}
                />
              </View>
            </View>
          </View>
        ))}

      <View style={styles.customRow}>
        <TextInput
          style={[styles.input, styles.customInput]}
          value={customName}
          onChangeText={setCustomName}
          placeholder="Custom fluid name"
          placeholderTextColor="#6B7280"
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={addCustomFluid}
          accessibilityLabel="Custom fluid name"
        />
        <Pressable
          onPress={addCustomFluid}
          style={styles.addBtn}
          accessibilityRole="button"
          accessibilityLabel="Add custom fluid"
        >
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      <DateField
        label="Last Tank Inspection Date"
        hint="Optional baseline for tank inspection."
        value={value.lastTankInspectionDate}
        onChange={(lastTankInspectionDate) =>
          onChange({ ...value, lastTankInspectionDate })
        }
      />
      <DateField
        label="Last Waste Oil / Coolant Dumping (Pump-Out) Date"
        hint="Optional disposal baseline for waste oil and coolant."
        value={value.lastDumpDate}
        onChange={(lastDumpDate) => onChange({ ...value, lastDumpDate })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
    marginTop: 4,
  },
  title: {
    color: '#D4AF37',
    fontSize: 15,
    fontWeight: '800',
  },
  hint: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 18,
  },
  sectionLabel: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#0B0F14',
    justifyContent: 'center',
  },
  chipSelected: {
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
  },
  chipLabel: {
    color: '#D1D5DB',
    fontSize: 13,
    fontWeight: '700',
  },
  chipLabelSelected: {
    color: '#6EE7B7',
  },
  tankCard: {
    backgroundColor: '#0B0F14',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E3A28',
    padding: 12,
    gap: 10,
  },
  tankHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  tankName: {
    color: '#F9FAFB',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  removeLink: {
    color: '#D4AF37',
    fontSize: 13,
    fontWeight: '700',
  },
  qtyRow: {
    flexDirection: 'row',
    gap: 10,
  },
  qtyField: {
    flex: 1,
    gap: 6,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '700',
  },
  fieldHint: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 16,
  },
  input: {
    backgroundColor: '#0B0F14',
    color: '#F9FAFB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#374151',
    minHeight: 52,
    fontSize: 16,
  },
  inputInvalid: {
    borderColor: '#D4AF37',
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  customInput: {
    flex: 1,
  },
  addBtn: {
    minHeight: 52,
    minWidth: 72,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#0B0F14',
    fontSize: 15,
    fontWeight: '800',
  },
});
