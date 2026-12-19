import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useResponsive } from '@/hooks/useResponsive';
import {
  chassisVinFor,
  engineSerialFor,
  groupHistoryJobs,
  isOpenWorkOrder,
  loadJobStore,
  matchesWorkOrderSearch,
  populatedUsageLabels,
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

type HistoryGroupMode = 'quarter' | 'year';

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
  const [query, setQuery] = useState('');
  const [historyMode, setHistoryMode] = useState<HistoryGroupMode>('quarter');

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
      jobs.filter(
        (job) => !isOpenWorkOrder(job) && matchesWorkOrderSearch(job, query),
      ),
    [jobs, query],
  );
  const historyGroups = useMemo(
    () => groupHistoryJobs(historyJobs, historyMode),
    [historyJobs, historyMode],
  );

  const persistAndOpen = async (jobId: string) => {
    const store = await loadJobStore();
    if (!store.jobs.some((job) => job.id === jobId)) return;
    await saveJobStore({ activeJobId: jobId, jobs: store.jobs });
    setActiveJobId(jobId);
    router.push('/workorder');
  };

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loading}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.subtitle}>Loading work order history…</Text>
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
            <Text style={styles.title}>History</Text>
            <Text style={styles.subtitle}>
              Closed work orders grouped by quarter or year.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => router.push('/new-work-order')}
            accessibilityRole="button"
            accessibilityLabel="Create a new work order"
          >
            <Text style={styles.secondaryBtnText}>+ New Work Order</Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search unit, Year/Make/Model, VIN, ESN, or complaint"
          placeholderTextColor="#6B7280"
          autoCorrect={false}
        />

        <View style={styles.segmentRow}>
          <TouchableOpacity
            style={[styles.segmentBtn, historyMode === 'quarter' && styles.segmentBtnActive]}
            onPress={() => setHistoryMode('quarter')}
          >
            <Text
              style={[
                styles.segmentText,
                historyMode === 'quarter' && styles.segmentTextActive,
              ]}
            >
              Quarter
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, historyMode === 'year' && styles.segmentBtnActive]}
            onPress={() => setHistoryMode('year')}
          >
            <Text
              style={[
                styles.segmentText,
                historyMode === 'year' && styles.segmentTextActive,
              ]}
            >
              Year
            </Text>
          </TouchableOpacity>
        </View>

        {historyGroups.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>No closed work orders yet</Text>
            <Text style={styles.subtitle}>
              Close a work order from its detail view to file it in history.
            </Text>
          </View>
        ) : (
          historyGroups.map((group) => (
            <View key={group.key} style={styles.historyGroup}>
              <Text style={styles.sectionTitle}>{group.key}</Text>
              <View style={styles.jobList}>
                {group.jobs.map((job) => {
                  const selected = job.id === activeJobId;
                  const label = vehicleLabelFor(job);
                  const meta = jobMetaFor(job);
                  return (
                    <TouchableOpacity
                      key={job.id}
                      style={[styles.jobCard, selected && styles.jobCardSelected]}
                      onPress={() => void persistAndOpen(job.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Open work order for ${label}`}
                    >
                      <Text style={[styles.jobTitle, selected && styles.jobTitleSelected]}>
                        {label}
                      </Text>
                      <Text style={styles.jobMeta}>
                        {meta || 'No chassis locked yet'}
                        {selected ? '  •  Active' : ''}
                      </Text>
                      {populatedUsageLabels(job).length ? (
                        <Text style={styles.jobMeta}>
                          {populatedUsageLabels(job).join('  •  ')}
                        </Text>
                      ) : null}
                      {job.complaint ? (
                        <Text style={styles.jobComplaint} numberOfLines={2}>
                          {job.complaint}
                        </Text>
                      ) : null}
                      <Text style={styles.jobMeta}>
                        Closed
                        {`  •  ${formatDuration(totalSecondsForJob(timeEntries, job.id, nowMs))}`}
                      </Text>
                      <Text style={styles.jobMeta}>
                        Updated {formatUpdatedAt(job.closedAt || job.updatedAt)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))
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
    paddingBottom: 120,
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
  searchInput: {
    backgroundColor: '#131922',
    color: '#F9FAFB',
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#374151',
    fontSize: 16,
  },
  segmentRow: { flexDirection: 'row', gap: 10 },
  segmentBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#131922',
  },
  segmentBtnActive: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  segmentText: { color: '#9CA3AF', fontSize: 13, fontWeight: '700' },
  segmentTextActive: { color: '#D4AF37' },
  sectionTitle: { color: '#D1D5DB', fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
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
  historyGroup: { gap: 10 },
  jobCard: {
    backgroundColor: '#131922',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 6,
  },
  jobCardSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  jobTitle: { color: '#F9FAFB', fontSize: 16, fontWeight: '700' },
  jobTitleSelected: { color: '#D4AF37' },
  jobMeta: { color: '#9CA3AF', fontSize: 12, marginTop: 4 },
  jobComplaint: { color: '#D1D5DB', fontSize: 13, lineHeight: 18, marginTop: 6 },
  secondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryBtnText: { color: '#D4AF37', fontSize: 13, fontWeight: '700' },
});
