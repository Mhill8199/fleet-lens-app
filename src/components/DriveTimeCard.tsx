import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import {
  loadDriveMiles,
  saveDriveMiles,
  type DriveMilesRecord,
} from '@/services/driveTime';
import {
  elapsedSeconds,
  formatDuration,
  type TimeEntry,
} from '@/services/timeTracker';

export type DriveTimeCardProps = {
  jobId: string;
  activeEntry: TimeEntry | null;
  onStartDrive: () => void;
  onStopDrive: () => void;
  onMilesChange?: (record: DriveMilesRecord) => void;
};

export function DriveTimeCard({
  jobId,
  activeEntry,
  onStartDrive,
  onStopDrive,
  onMilesChange,
}: DriveTimeCardProps) {
  const driving = Boolean(
    activeEntry && activeEntry.jobId === jobId && activeEntry.laborStatus === 'travel',
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [milesDraft, setMilesDraft] = useState('');
  const [roundTrip, setRoundTrip] = useState(false);

  useEffect(() => {
    void loadDriveMiles(jobId).then((record) => {
      if (!record) return;
      setMilesDraft(record.miles ? String(record.miles) : '');
      setRoundTrip(record.roundTrip);
    });
  }, [jobId]);

  useEffect(() => {
    if (!driving) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [driving]);

  const live = driving && activeEntry ? formatDuration(elapsedSeconds(activeEntry, nowMs)) : '00:00:00';

  const persistMiles = async (nextRoundTrip = roundTrip) => {
    const record = await saveDriveMiles(jobId, Number(milesDraft) || 0, nextRoundTrip);
    onMilesChange?.(record);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Drive Time</Text>
      <Text style={styles.clock}>{live}</Text>
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.btn, driving && styles.btnActive]}
          onPress={driving ? onStopDrive : onStartDrive}
        >
          <Text style={styles.btnText}>{driving ? 'Stop Drive' : 'Start Drive'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.chip, roundTrip && styles.chipOn]}
          onPress={() => {
            const next = !roundTrip;
            setRoundTrip(next);
            void persistMiles(next);
          }}
        >
          <Text style={[styles.chipText, roundTrip && styles.chipTextOn]}>
            Round Trip ×2
          </Text>
        </TouchableOpacity>
      </View>
      <TextInput
        style={styles.input}
        value={milesDraft}
        onChangeText={setMilesDraft}
        onEndEditing={() => void persistMiles()}
        placeholder="Optional odometer miles"
        placeholderTextColor="#6B7280"
        keyboardType="numeric"
      />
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
    gap: 10,
  },
  title: { color: '#D1D5DB', fontSize: 13, fontWeight: '700' },
  clock: {
    color: '#6EE7B7',
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  btn: {
    backgroundColor: '#34D399',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  btnActive: { backgroundColor: '#D4AF37' },
  btnText: { color: '#0B0F14', fontWeight: '800' },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chipOn: { borderColor: '#D4AF37', backgroundColor: '#16140C' },
  chipText: { color: '#D1D5DB', fontWeight: '700' },
  chipTextOn: { color: '#D4AF37' },
  input: {
    backgroundColor: '#0B0F14',
    color: '#F9FAFB',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#374151',
  },
});
