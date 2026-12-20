import { Link, router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActiveTimerBanner } from '@/components/ActiveTimerBanner';
import { OnboardingFlow } from '@/components/OnboardingFlow';
import type { TimeTagSelection } from '@/components/TimeTagSheet';
import { type HudSettings } from '@/services/hudSettings';
import {
  chassisVinFor,
  engineSerialFor,
  groupHistoryJobs,
  isOpenWorkOrder,
  loadJobStore,
  matchesWorkOrderSearch,
  populatedUsageLabels,
  saveHudSettings,
  saveJobStore,
  vehicleLabelFor,
  type DiagnosticJob,
} from '@/services/localJobs';
import {
  isOnboardingComplete,
  markOnboardingComplete,
} from '@/services/onboarding';
import { saveTechDisplayName } from '@/services/techIdentity';
import {
  formatDuration,
  jobOff,
  loadTimeTrackerState,
  totalSecondsForJob,
  updateActiveEntryTags,
  type TimeEntry,
} from '@/services/timeTracker';

type DashboardPane = 'open' | 'history';
type HistoryGroupMode = 'quarter' | 'year';

function jobMetaFor(job: DiagnosticJob): string {
  return [job.engineModel, engineSerialFor(job) || chassisVinFor(job) || job.esnVin]
    .filter(Boolean)
    .join(' • ');
}

export default function WorkOrdersDashboard() {
  const insets = useSafeAreaInsets();
  const [hydrated, setHydrated] = useState(false);
  const [jobs, setJobs] = useState<DiagnosticJob[]>([]);
  const [activeJobId, setActiveJobId] = useState('');
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [query, setQuery] = useState('');
  const [pane, setPane] = useState<DashboardPane>('open');
  const [historyMode, setHistoryMode] = useState<HistoryGroupMode>('quarter');

  const hydrate = useCallback(async () => {
    const [store, tracker, onboardingDone] = await Promise.all([
      loadJobStore(),
      loadTimeTrackerState(),
      isOnboardingComplete(),
    ]);
    setNeedsOnboarding(!onboardingDone);
    setJobs(store.jobs);
    setActiveJobId(store.activeJobId);
    setTimeEntries(tracker.entries);
    setActiveEntry(tracker.activeEntry);
    setNowMs(Date.now());
    setHydrated(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void hydrate();
    }, [hydrate]),
  );

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const filteredJobs = useMemo(
    () => jobs.filter((job) => matchesWorkOrderSearch(job, query)),
    [jobs, query],
  );
  const openJobs = useMemo(
    () => filteredJobs.filter((job) => isOpenWorkOrder(job)),
    [filteredJobs],
  );
  const historyJobs = useMemo(
    () => filteredJobs.filter((job) => !isOpenWorkOrder(job)),
    [filteredJobs],
  );
  const historyGroups = useMemo(
    () => groupHistoryJobs(historyJobs, historyMode),
    [historyJobs, historyMode],
  );

  const openWorkOrder = async (jobId: string) => {
    const store = await loadJobStore();
    if (!store.jobs.some((job) => job.id === jobId)) return;
    await saveJobStore({ activeJobId: jobId, jobs: store.jobs });
    setActiveJobId(jobId);
    router.push('/workorder');
  };

  const handleOnboardingComplete = async (result: {
    settings: HudSettings;
    displayName: string;
  }) => {
    await saveHudSettings(result.settings);
    await saveTechDisplayName(result.displayName);
    await markOnboardingComplete();
    setNeedsOnboarding(false);
  };

  const handleJobOff = async () => {
    const tracker = await jobOff();
    setTimeEntries(tracker.entries);
    setActiveEntry(tracker.activeEntry);
    setNowMs(Date.now());
  };

  const handleUpdateTags = async (next: TimeTagSelection) => {
    const tracker = await updateActiveEntryTags({
      laborStatus: next.laborStatus,
      systemTag: next.systemTag ?? null,
      timeType: next.timeType,
    });
    setTimeEntries(tracker.entries);
    setActiveEntry(tracker.activeEntry);
    setNowMs(Date.now());
  };

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loading}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.subtitle}>Loading work orders…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (needsOnboarding) {
    return (
      <OnboardingFlow
        onComplete={(result) => {
          void handleOnboardingComplete(result);
        }}
      />
    );
  }

  const renderJobCard = (job: DiagnosticJob, closed: boolean) => {
    const selected = job.id === activeJobId;
    const label = vehicleLabelFor(job);
    const elapsed = formatDuration(totalSecondsForJob(timeEntries, job.id, nowMs));
    const clocked = activeEntry?.jobId === job.id;
    return (
      <TouchableOpacity
        key={job.id}
        style={[styles.jobCard, selected && styles.jobCardSelected]}
        onPress={() => void openWorkOrder(job.id)}
        accessibilityRole="button"
        accessibilityLabel={`Open work order ${label}`}
      >
        <Text style={[styles.jobTitle, selected && styles.jobTitleSelected]}>{label}</Text>
        <Text style={styles.jobMeta}>{jobMetaFor(job) || 'No chassis locked yet'}</Text>
        {populatedUsageLabels(job).length ? (
          <Text style={styles.jobMeta}>{populatedUsageLabels(job).join('  •  ')}</Text>
        ) : null}
        {job.complaint ? (
          <Text style={styles.jobComplaint} numberOfLines={2}>
            {job.complaint}
          </Text>
        ) : null}
        <Text style={styles.jobMeta}>
          {closed ? 'Closed' : clocked ? 'In progress' : 'Open'}
          {`  •  ${elapsed}`}
          {selected ? '  •  Active' : ''}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <View
        style={[
          styles.headerRow,
          {
            paddingTop:
              Platform.OS === 'web' ? 88 : Math.max(insets.top, 8),
          },
        ]}
      >
        <View style={styles.headerCopy}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.title}>Work Orders</Text>
        </View>
        <Link href="/settings" asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            style={styles.gearBtn}
            hitSlop={8}
          >
            <Text style={styles.gearIcon}>⚙</Text>
          </Pressable>
        </Link>
      </View>

      <ActiveTimerBanner
        activeEntry={activeEntry}
        onJobOff={() => void handleJobOff()}
        onUpdateTags={(next) => void handleUpdateTags(next)}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search unit, Year/Make/Model, VIN, ESN, or complaint"
          placeholderTextColor="#6B7280"
          autoCorrect={false}
        />

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.push('/new-work-order')}
          accessibilityRole="button"
          accessibilityLabel="New Work Order"
        >
          <Text style={styles.primaryBtnText}>+ New Work Order</Text>
        </TouchableOpacity>

        <View style={styles.segmentRow}>
          <TouchableOpacity
            style={[styles.segmentBtn, pane === 'open' && styles.segmentBtnActive]}
            onPress={() => setPane('open')}
          >
            <Text style={[styles.segmentText, pane === 'open' && styles.segmentTextActive]}>
              Open Work Orders
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, pane === 'history' && styles.segmentBtnActive]}
            onPress={() => setPane('history')}
          >
            <Text style={[styles.segmentText, pane === 'history' && styles.segmentTextActive]}>
              History
            </Text>
          </TouchableOpacity>
        </View>

        {pane === 'open' ? (
          openJobs.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.jobTitle}>No open work orders</Text>
              <Text style={styles.subtitle}>
                Start a new work order to capture the VIN and complaint.
              </Text>
            </View>
          ) : (
            <View style={styles.jobList}>
              {openJobs.map((job) => renderJobCard(job, false))}
            </View>
          )
        ) : (
          <>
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
              <View style={styles.emptyCard}>
                <Text style={styles.jobTitle}>No closed work orders</Text>
                <Text style={styles.subtitle}>
                  Closed jobs group here by quarter or year.
                </Text>
              </View>
            ) : (
              historyGroups.map((group) => (
                <View key={group.key} style={styles.historyGroup}>
                  <Text style={styles.sectionTitle}>{group.key}</Text>
                  <View style={styles.jobList}>
                    {group.jobs.map((job) => renderJobCard(job, true))}
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  loading: { flex: 1, padding: 20, justifyContent: 'center', gap: 8 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 12,
    zIndex: 20,
  },
  headerCopy: { flex: 1, gap: 2 },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F9FAFB', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#9CA3AF', fontSize: 14, lineHeight: 20 },
  gearBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#131922',
    zIndex: 30,
    cursor: 'pointer',
  },
  gearIcon: { color: '#D4AF37', fontSize: 22, lineHeight: 24 },
  scroll: { padding: 20, gap: 14, paddingBottom: 120 },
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
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    minHeight: 56,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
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
    paddingHorizontal: 10,
  },
  segmentBtnActive: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  segmentText: { color: '#9CA3AF', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  segmentTextActive: { color: '#D4AF37' },
  sectionTitle: { color: '#D1D5DB', fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
  jobList: { gap: 10 },
  historyGroup: { gap: 10 },
  emptyCard: {
    backgroundColor: '#131922',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 8,
  },
  jobCard: {
    backgroundColor: '#131922',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 6,
    minHeight: 88,
  },
  jobCardSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  jobTitle: { color: '#F9FAFB', fontSize: 16, fontWeight: '700' },
  jobTitleSelected: { color: '#D4AF37' },
  jobMeta: { color: '#9CA3AF', fontSize: 12 },
  jobComplaint: { color: '#D1D5DB', fontSize: 13, lineHeight: 18 },
});
