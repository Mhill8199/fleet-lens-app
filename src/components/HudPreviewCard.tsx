import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface HudPreviewCardProps {
  step: string;
  spec: string;
  nextHint: string;
  source?: string;
  largeText?: boolean;
}

export function HudPreviewCard({
  step,
  spec,
  nextHint,
  source = 'QuickServe Online (Demo)',
  largeText = false,
}: HudPreviewCardProps) {
  return (
    <View style={styles.bezel}>
      <View style={styles.hudHeader}>
        <Text style={styles.hudBadge}>AR HUD PREVIEW • MONO GREEN</Text>
        <Text style={styles.hudSource}>{source}</Text>
      </View>

      <View style={styles.screen}>
        <Text style={[styles.lineLabel, largeText && styles.lineLabelLarge]}>
          STEP: <Text style={styles.lineValue}>{step}</Text>
        </Text>
        <Text style={[styles.lineLabel, largeText && styles.lineLabelLarge]}>
          SPEC: <Text style={styles.lineValue}>{spec}</Text>
        </Text>
        <Text style={[styles.lineLabel, largeText && styles.lineLabelLarge]}>
          NEXT: <Text style={styles.lineValue}>{nextHint}</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bezel: {
    backgroundColor: '#0A0D0B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E3A28',
  },
  hudHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  hudBadge: {
    color: '#34D399',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  hudSource: {
    color: '#6B7280',
    fontSize: 10,
  },
  screen: {
    backgroundColor: '#040906',
    borderRadius: 8,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#0F2A1A',
  },
  lineLabel: {
    color: '#10B981',
    fontFamily: 'Courier',
    fontSize: 14,
    fontWeight: '700',
  },
  lineLabelLarge: {
    fontSize: 16,
    lineHeight: 22,
  },
  lineValue: {
    color: '#6EE7B7',
    fontWeight: '500',
  },
});