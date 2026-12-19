import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useResponsive } from '@/hooks/useResponsive';
import {
  chassisVinFor,
  createBlankJob,
  engineSerialFor,
  loadJobStore,
  saveJobStore,
  vehicleLabelFor,
  type DiagnosticJob,
} from '@/services/localJobs';
import {
  formatDuration,
  loadTimeTrackerState,
  totalSecondsForJob,
  type TimeEntry,
} from '@/services/timeTracker';

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Updated time unknown';
  return date.toLocaleString();
}

function jobMetaFor(job: DiagnosticJob): string {
  return [job.engineModel, engineSerialFor(job) || chassisVinFor(job) || job.esnVin]
    .filter(Boolean)
    .join(' • ');
}

export default function SavedJobsHistoryScreen() {
  const { isTablet } = useResponsive();
  const [hydrated, setHydrated] = useState(false);
  const [jobs, setJobs] = useState<DiagnosticJob[]>([]);
  const [activeJobId, setActiveJobId] = useState('');
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hydrate = useCallback(async () => {
    const [store, tracker] = await Promise.all([loadJobStore(), loadTimeTrackerState()]);
    setJobs(store.jobs);
    setActiveJobId(store.activeJobId);
    setTimeEntries(tracker.entries);
    setNowMs(Date.now());
    setHydrated(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void hydrate();
    }, [hydrate]),
  );

  const historyJobs = useMemo(
    () =>
      [...jobs].sort((left, right) => {
        const leftTime = Date.parse(left.updatedAt);
        const rightTime = Date.parse(right.updatedAt);
        return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
      }),
    [jobs],
  );

  const persistAndOpen = async (
    jobId: string,
    destination: '/(tabs)' | '/workorder',
  ) => {
    const store = await loadJobStore();
    if (!store.jobs.some((job) => job.id === jobId)) return;
    await saveJobStore({ activeJobId: jobId, jobs: store.jobs });
    setActiveJobId(jobId);
    router.navigate(destination);
  };

  const handleCreateJob = async () => {
    const store = await loadJobStore();
    const next = createBlankJob();
    await saveJobStore({ activeJobId: next.id, jobs: [next, ...store.jobs] });
    router.navigate('/(tabs)');
  };

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loading}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.subtitle}>Loading saved diagnostic jobs…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, isTablet && styles.scrollTablet]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>Saved Jobs</Text>
            <Text style={styles.subtitle}>
              History of diagnostic jobs stored on this device. Open a job to continue
              triage, or jump straight to the work order.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => void handleCreateJob()}
            accessibilityRole="button"
            accessibilityLabel="Create a new job"
          >
            <Text style={styles.secondaryBtnText}>+ New Job</Text>
          </TouchableOpacity>
        </View>

        {historyJobs.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>No saved jobs yet</Text>
            <Text style={styles.subtitle}>
              Create a job from this history list or from the Jobs tab to start a
              diagnostic record.
            </Text>
          </View>
        ) : (
          <View style={styles.jobList}>
            {historyJobs.map((job) => {
              const selected = job.id === activeJobId;
              const label = vehicleLabelFor(job);
              const meta = jobMetaFor(job);
              const openLines = job.lineItems.filter((item) => item.status !== 'done').length;
              return (
                <View
                  key={job.id}
                  style={[styles.jobCard, selected && styles.jobCardSelected]}
                >
                  <TouchableOpacity
                    onPress={() => void persistAndOpen(job.id, '/(tabs)')}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${label}`}
                  >
                    <Text style={[styles.jobTitle, selected && styles.jobTitleSelected]}>
                      {label}
                    </Text>
                    <Text style={styles.jobMeta}>
                      {meta || 'No chassis locked yet'}
                      {selected ? '  •  Active' : ''}
                    </Text>
                    {job.faultCode ? (
                      <Text style={styles.jobMeta}>Fault {job.faultCode}</Text>
                    ) : null}
                    {job.complaint ? (
                      <Text style={styles.jobComplaint} numberOfLines={2}>
                        {job.complaint}
                      </Text>
                    ) : null}
                    <Text style={styles.jobMeta}>
                      {job.diagnosisComplete ? 'Diagnosis complete' : 'Diagnosis in progress'}
                      {`  •  ${job.lineItems.length} line item${job.lineItems.length === 1 ? '' : 's'}`}
                      {openLines > 0 ? `  •  ${openLines} open` : ''}
                      {`  •  ${formatDuration(totalSecondsForJob(timeEntries, job.id, nowMs))}`}
                    </Text>
                    <Text style={styles.jobMeta}>Updated {formatUpdatedAt(job.updatedAt)}</Text>
                  </TouchableOpacity>
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() => void persistAndOpen(job.id, '/(tabs)')}
                      accessibilityRole="button"
                      accessibilityLabel={`Continue ${label} on Jobs`}
                    >
                      <Text style={styles.secondaryBtnText}>Open Job</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.workOrderBtn}
                      onPress={() => void persistAndOpen(job.id, '/workorder')}
                      accessibilityRole="button"
                      accessibilityLabel={`Open work order for ${label}`}
                    >
                      <Text style={styles.workOrderBtnText}>Work Order</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  loading: { flex: 1, padding: 20, justifyContent: 'center', gap: 8 },
  scroll: {
    padding: 20,
    gap: 16,
    paddingBottom: 32,
    paddingTop: Platform.OS === 'web' ? 88 : 20,
  },
  scrollTablet: { maxWidth: 800, width: '100%', alignSelf: 'center' },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  headerCopy: { flex: 1, gap: 8 },
  title: { color: '#F9FAFB', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#9CA3AF', fontSize: 14, lineHeight: 20 },
  card: {
    backgroundColor: '#131922',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
  },
  cardTitle: { color: '#F9FAFB', fontSize: 16, fontWeight: '700' },
  jobList: { gap: 10 },
  jobCard: {
    backgroundColor: '#131922',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 12,
  },
  jobCardSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  jobTitle: { color: '#F9FAFB', fontSize: 16, fontWeight: '700' },
  jobTitleSelected: { color: '#D4AF37' },
  jobMeta: { color: '#9CA3AF', fontSize: 12, marginTop: 4 },
  jobComplaint: { color: '#D1D5DB', fontSize: 13, lineHeight: 18, marginTop: 6 },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  secondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryBtnText: { color: '#D4AF37', fontSize: 13, fontWeight: '700' },
  workOrderBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  workOrderBtnText: { color: '#6EE7B7', fontSize: 13, fontWeight: '700' },
});
