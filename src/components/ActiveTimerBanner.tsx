import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import {
  elapsedSeconds,
  formatDuration,
  type TimeEntry,
} from '@/services/timeTracker';

export type ActiveTimerBannerProps = {
  activeEntry: TimeEntry | null;
  onJobOff: () => void;
};

export function ActiveTimerBanner({
  activeEntry,
  onJobOff,
}: ActiveTimerBannerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!activeEntry) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeEntry]);

  const active = Boolean(activeEntry);
  const duration = activeEntry
    ? formatDuration(elapsedSeconds(activeEntry, nowMs))
    : '00:00:00';

  return (
    <View style={[styles.banner, active ? styles.bannerActive : styles.bannerIdle]}>
      <View style={styles.copy}>
        {activeEntry ? (
          <>
            <Text style={styles.kicker}>CLOCKED ON</Text>
            <Text style={styles.jobLabel} numberOfLines={1}>
              {activeEntry.jobLabel}
              {activeEntry.lineItemLabel ? ` • ${activeEntry.lineItemLabel}` : ''}
            </Text>
          </>
        ) : (
          <Text style={styles.idleText}>Not clocked onto a job</Text>
        )}
      </View>

      <Text style={[styles.clock, active ? styles.clockActive : styles.clockIdle]}>
        {duration}
      </Text>

      {activeEntry ? (
        <TouchableOpacity
          style={styles.jobOffBtn}
          onPress={onJobOff}
          accessibilityRole="button"
          accessibilityLabel="Job Off"
        >
          <Text style={styles.jobOffText}>Job Off</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bannerActive: {
    backgroundColor: '#10261C',
    borderColor: '#34D399',
  },
  bannerIdle: {
    backgroundColor: '#111827',
    borderColor: '#1F2937',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  kicker: {
    color: '#6EE7B7',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  jobLabel: {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: '700',
  },
  idleText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  clock: {
    fontVariant: ['tabular-nums'],
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  clockActive: {
    color: '#6EE7B7',
  },
  clockIdle: {
    color: '#64748B',
  },
  jobOffBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 40,
    justifyContent: 'center',
  },
  jobOffText: {
    color: '#0B0F14',
    fontSize: 13,
    fontWeight: '800',
  },
});
