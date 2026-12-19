import { Image } from 'expo-image';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import {
  decodeRpoCodes,
  formatDecodedCode,
  hasBuildSpec,
  parseRpoCodes,
  type BuildSpec,
} from '@/services/rpoCodes';

export type BuildSpecCardProps = {
  codes: string[];
  spec: BuildSpec;
  photoUri?: string;
  capturedAt?: string;
  editable?: boolean;
  onSaveCodes?: (codes: string[], rawText: string) => void;
};

const HIGHLIGHTS: { key: keyof BuildSpec; label: string }[] = [
  { key: 'axleGearRatio', label: 'Axle / Gear Ratio' },
  { key: 'lockerDiffType', label: 'Locker / Differential Type' },
  { key: 'transmission', label: 'Transmission' },
  { key: 'transferCase', label: 'Transfer Case' },
  { key: 'brakeSuspensionPackage', label: 'Brake / Suspension Package' },
];

export function BuildSpecCard({
  codes,
  spec,
  photoUri,
  capturedAt,
  editable = false,
  onSaveCodes,
}: BuildSpecCardProps) {
  const [draft, setDraft] = useState(codes.join(' '));

  const decoded = decodeRpoCodes(codes);
  const showCard = hasBuildSpec(spec, codes) || Boolean(photoUri) || editable;

  if (!showCard) return null;

  const handleSave = () => {
    if (!onSaveCodes) return;
    onSaveCodes(parseRpoCodes(draft), draft);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Build / Parts Spec</Text>
      <Text style={styles.hint}>
        Glove box, door jamb, or spare-tire-well codes. Unrecognized codes stay saved
        as typed.
      </Text>

      {HIGHLIGHTS.map((row) => (
        <View key={row.key} style={styles.highlightRow}>
          <Text style={styles.highlightLabel}>{row.label}</Text>
          <Text style={styles.highlightValue}>{spec[row.key] || '—'}</Text>
        </View>
      ))}

      {decoded.length > 0 ? (
        <View style={styles.codeWrap}>
          {decoded.map((item) => (
            <Text
              key={item.code}
              style={[styles.codeChip, item.recognized && styles.codeChipKnown]}
            >
              {formatDecodedCode(item)}
            </Text>
          ))}
        </View>
      ) : (
        <Text style={styles.hint}>No data codes saved yet.</Text>
      )}

      {photoUri ? (
        <View style={styles.photoBlock}>
          <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" />
          {capturedAt ? (
            <Text style={styles.hint}>
              Sticker photo {new Date(capturedAt).toLocaleString()}
            </Text>
          ) : null}
        </View>
      ) : null}

      {editable ? (
        <>
          <Text style={styles.label}>Enter or paste codes</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={draft}
            onChangeText={setDraft}
            placeholder="GU6 GT4 G80 Z71 DMC"
            placeholderTextColor="#6B7280"
            autoCapitalize="characters"
            multiline
          />
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleSave}
            accessibilityRole="button"
            accessibilityLabel="Decode and save RPO codes"
          >
            <Text style={styles.saveBtnText}>Decode & Save Codes</Text>
          </TouchableOpacity>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#131922',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 8,
  },
  sectionTitle: { color: '#D1D5DB', fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
  hint: { color: '#9CA3AF', fontSize: 12, lineHeight: 18 },
  highlightRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  highlightLabel: { color: '#9CA3AF', fontSize: 12, fontWeight: '700', flex: 1 },
  highlightValue: { color: '#F9FAFB', fontSize: 13, fontWeight: '700', flex: 1, textAlign: 'right' },
  codeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  codeChip: {
    color: '#D1D5DB',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#0B0F14',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#374151',
  },
  codeChipKnown: {
    color: '#6EE7B7',
    borderColor: '#2E4C38',
    backgroundColor: '#1A241E',
  },
  photoBlock: { gap: 6 },
  photo: {
    width: '100%',
    height: 140,
    borderRadius: 10,
    backgroundColor: '#05070A',
  },
  label: { color: '#D1D5DB', fontSize: 12, fontWeight: '600', marginTop: 4 },
  input: {
    backgroundColor: '#0B0F14',
    color: '#F9FAFB',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#374151',
    fontSize: 15,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  saveBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingVertical: 10,
    alignItems: 'center',
  },
  saveBtnText: { color: '#D4AF37', fontSize: 13, fontWeight: '700' },
});
