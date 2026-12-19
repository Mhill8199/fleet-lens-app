import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActiveTimerBanner } from '@/components/ActiveTimerBanner';
import { useResponsive } from '@/hooks/useResponsive';
import { CameraScannerModal } from '@/components/CameraScannerModal';
import { HudPreviewCard } from '@/components/HudPreviewCard';
import {
  DEFAULT_HUD_SETTINGS,
  HudSettingsModal,
  type HudSettings,
} from '@/components/HudSettingsModal';
import {
  composeVehicleYmm,
  createBlankJob,
  createLineItemId,
  loadHudSettings,
  loadJobStore,
  saveHudSettings,
  saveJobStore,
  type DiagnosticJob,
  type LogEntry,
} from '@/services/localJobs';
import {
  DEFAULT_SCAN_SOURCE,
  loadScanSource,
  saveScanSource,
  type ScanSource,
} from '@/services/scanPreferences';
import type { TimeTagSelection } from '@/components/TimeTagSheet';
import {
  formatDuration,
  jobOff,
  jobOn,
  laborStatusLabel,
  loadTimeTrackerState,
  systemTagLabel,
  timeTypeLabel,
  totalSecondsForJob,
  totalSecondsForLineItem,
  updateActiveEntryTags,
  type TimeEntry,
  type WorkOrderLineItem,
} from '@/services/timeTracker';
import type { ParsedScanResult } from '@/utils/scanParser';

function jobLabelFor(job: DiagnosticJob): string {
  return job.vehicleYmm.trim() || 'Untitled job';
}

export default function FleetLensHome() {
  const { width, isTablet } = useResponsive();
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<'setup' | 'triage'>('setup');
  const [jobs, setJobs] = useState<DiagnosticJob[]>([]);
  const [activeJobId, setActiveJobId] = useState<string>('');
  const [prompt, setPrompt] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [hudSettings, setHudSettings] = useState<HudSettings>(DEFAULT_HUD_SETTINGS);
  const [scanSource, setScanSource] = useState<ScanSource>(DEFAULT_SCAN_SOURCE);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [selectedLineItemId, setSelectedLineItemId] = useState<string | null>(null);
  const [lineItemDraft, setLineItemDraft] = useState('');
  const [timeLogOpen, setTimeLogOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeJob = useMemo(
    () => jobs.find((job) => job.id === activeJobId) ?? jobs[0],
    [jobs, activeJobId],
  );

  const selectedLineItem = useMemo(
    () =>
      activeJob?.lineItems.find((item) => item.id === selectedLineItemId) ?? null,
    [activeJob, selectedLineItemId],
  );

  const clockedOntoSelection = Boolean(
    activeEntry &&
      activeJob &&
      activeEntry.jobId === activeJob.id &&
      (activeEntry.lineItemId ?? null) === (selectedLineItem?.id ?? null),
  );

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [store, settings, tracker, preferredScanSource] = await Promise.all([
        loadJobStore(),
        loadHudSettings(),
        loadTimeTrackerState(),
        loadScanSource(),
      ]);
      if (cancelled) return;
      setJobs(store.jobs);
      setActiveJobId(store.activeJobId);
      setHudSettings(settings);
      setScanSource(preferredScanSource);
      setTimeEntries(tracker.entries);
      setActiveEntry(tracker.activeEntry);
      setHydrated(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !activeJobId || jobs.length === 0) return;
    void saveJobStore({ activeJobId, jobs });
  }, [hydrated, activeJobId, jobs]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const updateActiveJob = (patch: Partial<DiagnosticJob>) => {
    setJobs((prev) =>
      prev.map((job) =>
        job.id === activeJobId
          ? { ...job, ...patch, updatedAt: new Date().toISOString() }
          : job,
      ),
    );
  };

  const updateVehiclePart = (
    patch: Partial<Pick<DiagnosticJob, 'year' | 'make' | 'model'>>,
  ) => {
    if (!activeJob) return;
    const year = patch.year ?? activeJob.year;
    const make = patch.make ?? activeJob.make;
    const model = patch.model ?? activeJob.model;
    updateActiveJob({
      ...patch,
      vehicleYmm: composeVehicleYmm(year, make, model),
    });
  };

  const handleCreateJob = () => {
    const next = createBlankJob();
    setJobs((prev) => [next, ...prev]);
    setActiveJobId(next.id);
    setMode('setup');
    setPrompt('');
    setSelectedLineItemId(null);
    setLineItemDraft('');
  };

  const handleSelectJob = (jobId: string) => {
    setActiveJobId(jobId);
    setMode('setup');
    setPrompt('');
    setSelectedLineItemId(null);
    setLineItemDraft('');
  };

  const handleApplyScan = (result: ParsedScanResult) => {
    if (!activeJob) return;

    const year = result.year?.trim() || activeJob.year;
    const make = result.make?.trim() || activeJob.make;
    const model = result.model?.trim() || activeJob.model;
    const vin = result.vin?.trim() || activeJob.esnVin;
    const mileage = result.mileage?.trim() || activeJob.mileage;
    const complaint = result.complaint?.trim() || activeJob.complaint;

    updateActiveJob({
      year,
      make,
      model,
      vehicleYmm: composeVehicleYmm(year, make, model) || activeJob.vehicleYmm,
      esnVin: vin,
      mileage,
      complaint,
    });
    setScannerOpen(false);
  };

  const handleSend = () => {
    if (!activeJob) return;
    const cleaned = prompt.trim();
    if (!cleaned) return;

    const userMsg: LogEntry = {
      id: Date.now().toString(),
      speaker: 'tech',
      text: cleaned,
    };

    const reply: LogEntry = {
      id: (Date.now() + 1).toString(),
      speaker: 'ai',
      text: 'Logged. Next test: measure Pin 1 to Pin 3 voltage at the differential pressure sensor connector with key ON, engine OFF.',
    };

    updateActiveJob({
      logs: [...activeJob.logs, userMsg, reply],
      hudState: {
        step: 'Test Pin 1-3 voltage (KOEO)',
        spec: 'Target: 4.75V - 5.25V DC',
        next: 'Report voltage reading',
      },
    });
    setPrompt('');
  };

  const handleHudSettingsChange = (settings: HudSettings) => {
    setHudSettings(settings);
    void saveHudSettings(settings);
  };

  const handleScanSourceChange = (source: ScanSource) => {
    setScanSource(source);
    void saveScanSource(source);
  };

  const applyTrackerState = (entries: TimeEntry[], nextActive: TimeEntry | null) => {
    setTimeEntries(entries);
    setActiveEntry(nextActive);
    setNowMs(Date.now());
  };

  const handleJobOn = async () => {
    if (!activeJob) return;
    const tracker = await jobOn({
      jobId: activeJob.id,
      jobLabel: jobLabelFor(activeJob),
      lineItemId: selectedLineItem?.id,
      lineItemLabel: selectedLineItem?.title,
      systemTag: selectedLineItem?.systemTag,
    });
    applyTrackerState(tracker.entries, tracker.activeEntry);

    if (selectedLineItem && selectedLineItem.status === 'open') {
      updateActiveJob({
        lineItems: activeJob.lineItems.map((item) =>
          item.id === selectedLineItem.id ? { ...item, status: 'in_progress' } : item,
        ),
      });
    }
  };

  const handleJobOff = async () => {
    const tracker = await jobOff();
    applyTrackerState(tracker.entries, tracker.activeEntry);
  };

  const handleUpdateTags = async (next: TimeTagSelection) => {
    const tracker = await updateActiveEntryTags({
      laborStatus: next.laborStatus,
      systemTag: next.systemTag ?? null,
      timeType: next.timeType,
    });
    applyTrackerState(tracker.entries, tracker.activeEntry);
  };

  const handleJobToggle = () => {
    if (clockedOntoSelection) {
      void handleJobOff();
      return;
    }
    void handleJobOn();
  };

  const handleAddLineItem = () => {
    if (!activeJob) return;
    const title = lineItemDraft.trim();
    if (!title) return;
    const next: WorkOrderLineItem = {
      id: createLineItemId(),
      title,
      status: 'open',
    };
    updateActiveJob({ lineItems: [...activeJob.lineItems, next] });
    setSelectedLineItemId(next.id);
    setLineItemDraft('');
  };

  if (!hydrated || !activeJob) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loading}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.subtitle}>Loading saved diagnostic jobs…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const recentEntries = [...timeEntries].reverse().slice(0, 12);
  const jobTotal = formatDuration(totalSecondsForJob(timeEntries, activeJob.id, nowMs));
  const leftPaneWidth = Math.min(Math.round(width * 0.38), 420);

  const timeTrackingCard = (
    <View style={styles.card}>
      <View style={styles.jobListHeader}>
        <Text style={styles.sectionTitle}>Job time</Text>
        <Text style={styles.totalText}>{jobTotal}</Text>
      </View>
      <Text style={styles.subtitle}>
        Clock onto the whole vehicle, or pick a work order line item first.
      </Text>

      <TouchableOpacity
        style={[
          styles.lineChip,
          !selectedLineItemId && styles.lineChipSelected,
        ]}
        onPress={() => setSelectedLineItemId(null)}
      >
        <Text
          style={[
            styles.lineChipTitle,
            !selectedLineItemId && styles.lineChipTitleSelected,
          ]}
        >
          Whole vehicle
        </Text>
        <Text style={styles.jobChipMeta}>
          {formatDuration(totalSecondsForJob(timeEntries, activeJob.id, nowMs))} logged
        </Text>
      </TouchableOpacity>

      {activeJob.lineItems.map((item) => {
        const selected = item.id === selectedLineItemId;
        return (
          <TouchableOpacity
            key={item.id}
            style={[styles.lineChip, selected && styles.lineChipSelected]}
            onPress={() => setSelectedLineItemId(item.id)}
          >
            <Text style={[styles.lineChipTitle, selected && styles.lineChipTitleSelected]}>
              {item.title}
            </Text>
            <Text style={styles.jobChipMeta}>
              {item.status.replace('_', ' ')} •{' '}
              {formatDuration(
                totalSecondsForLineItem(timeEntries, activeJob.id, item.id, nowMs),
              )}
            </Text>
          </TouchableOpacity>
        );
      })}

      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
          value={lineItemDraft}
          onChangeText={setLineItemDraft}
          placeholder="Add line item (e.g. DPF regen)"
          placeholderTextColor="#6B7280"
        />
        <TouchableOpacity style={styles.sendBtn} onPress={handleAddLineItem}>
          <Text style={styles.sendBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.jobOnBtn, clockedOntoSelection && styles.jobOnBtnActive]}
        onPress={handleJobToggle}
        accessibilityRole="button"
        accessibilityLabel={clockedOntoSelection ? 'Job Off' : 'Job On'}
      >
        <Text
          style={[
            styles.jobOnBtnText,
            clockedOntoSelection && styles.jobOnBtnTextActive,
          ]}
        >
          {clockedOntoSelection ? 'Job Off' : 'Job On'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.logToggle}
        onPress={() => setTimeLogOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityLabel="Toggle recent time log"
      >
        <Text style={styles.logToggleText}>
          {timeLogOpen ? 'Hide recent time log' : 'Show recent time log'}
        </Text>
      </TouchableOpacity>

      {timeLogOpen ? (
        <View style={styles.timeLog}>
          {recentEntries.length === 0 ? (
            <Text style={styles.jobChipMeta}>No time entries yet.</Text>
          ) : (
            recentEntries.map((entry) => (
              <View key={entry.id} style={styles.timeLogRow}>
                <Text style={styles.timeLogTitle}>
                  {entry.jobLabel}
                  {entry.lineItemLabel ? ` • ${entry.lineItemLabel}` : ''}
                </Text>
                <Text style={styles.jobChipMeta}>
                  {entry.endedAt
                    ? formatDuration(entry.durationSeconds ?? 0)
                    : `${formatDuration(
                        Math.max(
                          0,
                          Math.floor((nowMs - Date.parse(entry.startedAt)) / 1000),
                        ),
                      )} running`}
                </Text>
                <View style={styles.tagBadgeRow}>
                  <Text style={styles.tagBadge}>{laborStatusLabel(entry.laborStatus)}</Text>
                  {systemTagLabel(entry.systemTag) ? (
                    <Text style={styles.tagBadge}>{systemTagLabel(entry.systemTag)}</Text>
                  ) : null}
                  <Text style={styles.tagBadge}>{timeTypeLabel(entry.timeType)}</Text>
                </View>
              </View>
            ))
          )}
        </View>
      ) : null}
    </View>
  );

  const savedJobsSection = (
    <>
      <View style={styles.jobListHeader}>
        <Text style={styles.sectionTitle}>Saved jobs</Text>
        <TouchableOpacity style={styles.secondaryBtn} onPress={handleCreateJob}>
          <Text style={styles.secondaryBtnText}>+ New Job</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.jobList}>
        {jobs.map((job) => {
          const selected = job.id === activeJob.id;
          const label = job.vehicleYmm.trim() || 'Untitled job';
          const meta = [job.engineModel, job.esnVin].filter(Boolean).join(' • ');
          return (
            <TouchableOpacity
              key={job.id}
              style={[styles.jobChip, selected && styles.jobChipSelected]}
              onPress={() => handleSelectJob(job.id)}
            >
              <Text style={[styles.jobChipTitle, selected && styles.jobChipTitleSelected]}>
                {label}
              </Text>
              <Text style={styles.jobChipMeta}>
                {meta || 'No chassis locked yet'}
                {selected ? '  •  Active' : ''}
                {`  •  ${formatDuration(totalSecondsForJob(timeEntries, job.id, nowMs))}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );

  const jobSetupSection = (
    <>
      <Text style={styles.titleSmall}>
        {mode === 'triage' ? 'Active job' : 'Edit active job'}
      </Text>
      <TouchableOpacity
        style={styles.scanBtn}
        onPress={() => setScannerOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Scan VIN or work order"
      >
        <Text style={styles.scanBtnText}>Scan VIN / Work Order</Text>
      </TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.label}>Year</Text>
        <TextInput
          style={styles.input}
          value={activeJob.year}
          onChangeText={(year) => updateVehiclePart({ year })}
          placeholder="2019"
          placeholderTextColor="#6B7280"
          keyboardType="numeric"
        />

        <Text style={styles.label}>Make</Text>
        <TextInput
          style={styles.input}
          value={activeJob.make}
          onChangeText={(make) => updateVehiclePart({ make })}
          placeholder="Kenworth"
          placeholderTextColor="#6B7280"
        />

        <Text style={styles.label}>Model</Text>
        <TextInput
          style={styles.input}
          value={activeJob.model}
          onChangeText={(model) => updateVehiclePart({ model })}
          placeholder="T880"
          placeholderTextColor="#6B7280"
        />

        <Text style={styles.label}>Vehicle (Year / Make / Model)</Text>
        <TextInput
          style={styles.input}
          value={activeJob.vehicleYmm}
          onChangeText={(vehicleYmm) => updateActiveJob({ vehicleYmm })}
          placeholder="2019 Kenworth T880"
          placeholderTextColor="#6B7280"
        />

        <Text style={styles.label}>Engine Model</Text>
        <TextInput
          style={styles.input}
          value={activeJob.engineModel}
          onChangeText={(engineModel) => updateActiveJob({ engineModel })}
          placeholder="Cummins X15"
          placeholderTextColor="#6B7280"
        />

        <Text style={styles.label}>ESN / VIN</Text>
        <TextInput
          style={styles.input}
          value={activeJob.esnVin}
          onChangeText={(esnVin) => updateActiveJob({ esnVin })}
          placeholder="80123456"
          placeholderTextColor="#6B7280"
        />

        <Text style={styles.label}>Mileage</Text>
        <TextInput
          style={styles.input}
          value={activeJob.mileage}
          onChangeText={(mileage) => updateActiveJob({ mileage })}
          placeholder="412887"
          placeholderTextColor="#6B7280"
          keyboardType="numeric"
        />

        <Text style={styles.label}>Complaint / Concern</Text>
        <TextInput
          style={[styles.input, styles.multilineInput]}
          value={activeJob.complaint}
          onChangeText={(complaint) => updateActiveJob({ complaint })}
          placeholder="Check engine lamp on. Loss of power on grade."
          placeholderTextColor="#6B7280"
          multiline
        />

        <Text style={styles.label}>Active Fault Codes (J1939 / OBD-II)</Text>
        <TextInput
          style={styles.input}
          value={activeJob.faultCode}
          onChangeText={(faultCode) => updateActiveJob({ faultCode })}
          placeholder="1922 / SPN 3251 FMI 0"
          placeholderTextColor="#6B7280"
        />
      </View>
    </>
  );

  const triageNotesSection = (
    <>
      <View style={styles.logBox}>
        {activeJob.logs.map((item) => (
          <View
            key={item.id}
            style={[
              styles.msgBubble,
              item.speaker === 'tech' ? styles.techBubble : styles.aiBubble,
            ]}
          >
            <Text style={styles.msgSpeaker}>
              {item.speaker === 'tech' ? 'TECH' : 'FLEET LENS CO-PILOT'}
            </Text>
            <Text style={styles.msgText}>{item.text}</Text>
          </View>
        ))}
      </View>

      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
          placeholder='Type reading or note (e.g. "Tubes are clear")'
          placeholderTextColor="#6B7280"
          value={prompt}
          onChangeText={setPrompt}
        />
        <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
          <Text style={styles.sendBtnText}>Send</Text>
        </TouchableOpacity>
      </View>
    </>
  );

  const hudCard = (
    <HudPreviewCard
      step={activeJob.hudState.step}
      spec={activeJob.hudState.spec}
      nextHint={activeJob.hudState.next}
      largeText={isTablet}
    />
  );

  const scannerModal = (
    <CameraScannerModal
      visible={scannerOpen}
      onClose={() => setScannerOpen(false)}
      onApply={handleApplyScan}
      scanSource={scanSource}
      onScanSourceChange={handleScanSourceChange}
    />
  );

  const settingsModal = (
    <HudSettingsModal
      visible={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      initialSettings={hudSettings}
      onChange={handleHudSettingsChange}
      scanSource={scanSource}
      onScanSourceChange={handleScanSourceChange}
    />
  );

  if (isTablet) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.splitRow}>
          <ScrollView
            style={[styles.leftPane, { width: leftPaneWidth, maxWidth: 420 }]}
            contentContainerStyle={styles.paneScroll}
            keyboardShouldPersistTaps="handled"
          >
            <ActiveTimerBanner
              activeEntry={activeEntry}
              onJobOff={() => void handleJobOff()}
              onUpdateTags={(next) => void handleUpdateTags(next)}
            />
            <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
            <Text style={styles.title}>Diagnostic Jobs</Text>
            <Text style={styles.subtitle}>
              Toolbox station layout: lock the chassis on the left, then work line
              items and triage on the right.
            </Text>
            {jobSetupSection}
            {mode === 'setup' ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => setMode('triage')}
              >
                <Text style={styles.primaryBtnText}>Start Live Triage →</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={() => setMode('setup')}>
                <Text style={styles.backLink}>← Job Setup</Text>
              </TouchableOpacity>
            )}
            {savedJobsSection}
          </ScrollView>

          <ScrollView
            style={styles.rightPane}
            contentContainerStyle={styles.paneScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.triageHeader}>
              <View style={styles.triageHeaderCopy}>
                <Text style={styles.brand}>
                  {(activeJob.engineModel || 'ENGINE').toUpperCase()} • ESN{' '}
                  {activeJob.esnVin || '—'}
                </Text>
                <Text style={styles.triageVehicle}>
                  {activeJob.vehicleYmm || 'Untitled job'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSettingsOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Open HUD settings"
                style={styles.gearBtn}
              >
                <Text style={styles.gearIcon}>⚙</Text>
              </TouchableOpacity>
            </View>
            {timeTrackingCard}
            {hudCard}
            {mode === 'triage' ? (
              triageNotesSection
            ) : (
              <Text style={styles.subtitle}>
                Start live triage to log readings and co-pilot notes on this pane.
              </Text>
            )}
          </ScrollView>
        </View>
        {scannerModal}
        {settingsModal}
      </SafeAreaView>
    );
  }

  if (mode === 'setup') {
    return (
      <SafeAreaView style={styles.container}>
        <ActiveTimerBanner
          activeEntry={activeEntry}
          onJobOff={() => void handleJobOff()}
          onUpdateTags={(next) => void handleUpdateTags(next)}
        />
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.title}>Diagnostic Jobs</Text>
          <Text style={styles.subtitle}>
            Create or switch jobs on this device, then lock the session to an exact chassis
            and ESN before starting hands-free triage.
          </Text>

          {savedJobsSection}
          {timeTrackingCard}
          {jobSetupSection}

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => setMode('triage')}
          >
            <Text style={styles.primaryBtnText}>Start Live Triage →</Text>
          </TouchableOpacity>
        </ScrollView>
        {scannerModal}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ActiveTimerBanner
        activeEntry={activeEntry}
        onJobOff={() => void handleJobOff()}
        onUpdateTags={(next) => void handleUpdateTags(next)}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.triageHeader}>
          <View style={styles.triageHeaderCopy}>
            <Text style={styles.brand}>
              {(activeJob.engineModel || 'ENGINE').toUpperCase()} • ESN {activeJob.esnVin || '—'}
            </Text>
            <Text style={styles.triageVehicle}>
              {activeJob.vehicleYmm || 'Untitled job'}
            </Text>
          </View>
          <View style={styles.triageActions}>
            <TouchableOpacity
              onPress={() => setSettingsOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Open HUD settings"
              style={styles.gearBtn}
            >
              <Text style={styles.gearIcon}>⚙</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMode('setup')}>
              <Text style={styles.backLink}>← Edit Job</Text>
            </TouchableOpacity>
          </View>
        </View>

        {hudCard}
        {timeTrackingCard}
        {triageNotesSection}
      </ScrollView>
      {settingsModal}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  loading: { flex: 1, padding: 20, justifyContent: 'center', gap: 8 },
  scroll: { padding: 20, gap: 16 },
  splitRow: { flex: 1, flexDirection: 'row' },
  leftPane: {
    borderRightWidth: 1,
    borderRightColor: '#1F2937',
    backgroundColor: '#0B0F14',
  },
  rightPane: { flex: 1, backgroundColor: '#0B0F14' },
  paneScroll: { padding: 16, gap: 16, paddingBottom: 32 },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F9FAFB', fontSize: 28, fontWeight: '800' },
  titleSmall: { color: '#F9FAFB', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#9CA3AF', fontSize: 14, lineHeight: 20 },
  sectionTitle: { color: '#D1D5DB', fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
  card: {
    backgroundColor: '#131922',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
  },
  label: { color: '#D1D5DB', fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: '#0B0F14',
    color: '#F9FAFB',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#374151',
    marginBottom: 14,
    fontSize: 15,
  },
  multilineInput: { minHeight: 84, textAlignVertical: 'top' },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
  secondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryBtnText: { color: '#D4AF37', fontSize: 13, fontWeight: '700' },
  scanBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
    paddingVertical: 14,
    alignItems: 'center',
  },
  scanBtnText: { color: '#6EE7B7', fontSize: 15, fontWeight: '800' },
  jobListHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  jobList: { gap: 10 },
  jobChip: {
    backgroundColor: '#131922',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 4,
  },
  jobChipSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  jobChipTitle: { color: '#F9FAFB', fontSize: 16, fontWeight: '700' },
  jobChipTitleSelected: { color: '#D4AF37' },
  jobChipMeta: { color: '#9CA3AF', fontSize: 12 },
  lineChip: {
    backgroundColor: '#0B0F14',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 4,
  },
  lineChipSelected: {
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
  },
  lineChipTitle: { color: '#F9FAFB', fontSize: 15, fontWeight: '700' },
  lineChipTitleSelected: { color: '#6EE7B7' },
  totalText: { color: '#6EE7B7', fontSize: 16, fontWeight: '800' },
  jobOnBtn: {
    backgroundColor: '#34D399',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  jobOnBtnActive: {
    backgroundColor: '#D4AF37',
  },
  jobOnBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
  jobOnBtnTextActive: { color: '#0B0F14' },
  logToggle: { paddingVertical: 4 },
  logToggleText: { color: '#D4AF37', fontSize: 13, fontWeight: '700' },
  timeLog: { gap: 8 },
  timeLogRow: {
    backgroundColor: '#0B0F14',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 10,
    gap: 4,
  },
  timeLogTitle: { color: '#F3F4F6', fontSize: 13, fontWeight: '700' },
  tagBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagBadge: {
    color: '#9CA3AF',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#131922',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  triageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  triageHeaderCopy: { flex: 1 },
  triageActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  triageVehicle: { color: '#F9FAFB', fontSize: 20, fontWeight: '700' },
  gearBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#131922',
  },
  gearIcon: { color: '#D4AF37', fontSize: 18, lineHeight: 20 },
  backLink: { color: '#D4AF37', fontSize: 13, fontWeight: '600' },
  logBox: { gap: 10 },
  msgBubble: { padding: 12, borderRadius: 10, borderWidth: 1 },
  aiBubble: {
    backgroundColor: '#131922',
    borderColor: '#1F2937',
  },
  techBubble: {
    backgroundColor: '#1A241E',
    borderColor: '#2E4C38',
    alignSelf: 'flex-end',
    maxWidth: '90%',
  },
  msgSpeaker: { color: '#9CA3AF', fontSize: 10, fontWeight: '700', marginBottom: 4 },
  msgText: { color: '#F3F4F6', fontSize: 14, lineHeight: 20 },
  inputRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  sendBtn: {
    backgroundColor: '#D4AF37',
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 10,
  },
  sendBtnText: { color: '#0B0F14', fontWeight: '800' },
});
