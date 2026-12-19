import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActiveTimerBanner } from '@/components/ActiveTimerBanner';
import { BuildSpecCard } from '@/components/BuildSpecCard';
import { useResponsive } from '@/hooks/useResponsive';
import { CameraScannerModal } from '@/components/CameraScannerModal';
import { HudPreviewCard } from '@/components/HudPreviewCard';
import { PartsRequestModal } from '@/components/PartsRequestModal';
import { PartsRequestNeededModal } from '@/components/PartsRequestNeededModal';
import { DriveTimeCard } from '@/components/DriveTimeCard';
import { JobSummaryModal } from '@/components/JobSummaryModal';
import {
  DEFAULT_HUD_SETTINGS,
  HudSettingsModal,
  type HudSettings,
} from '@/components/HudSettingsModal';
import { OnboardingFlow } from '@/components/OnboardingFlow';
import { lookupFault } from '@/data/demoFaults';
import { advanceDiagnosis, completeDiagnosis } from '@/services/diagnosis';
import {
  chassisVinFor,
  clearLocalJobStore,
  composeLockIdentity,
  composeVehicleYmm,
  createBlankJob,
  createLineItemId,
  engineSerialFor,
  vehicleLabelFor,
  loadHudSettings,
  loadJobStore,
  saveHudSettings,
  saveJobStore,
  type DiagnosticJob,
} from '@/services/localJobs';
import {
  DEFAULT_SCAN_SOURCE,
  loadScanSource,
  saveScanSource,
  type ScanSource,
} from '@/services/scanPreferences';
import {
  buildRequisitionPacket,
  listPartsRequests,
  type PartsRequest,
  type RequisitionPacket,
} from '@/services/partsRequisition';
import {
  isOnboardingComplete,
  markOnboardingComplete,
  resetOnboarding,
} from '@/services/onboarding';
import {
  DEFAULT_TECH_IDENTITY,
  loadTechIdentity,
  saveTechDisplayName,
  type TechIdentity,
} from '@/services/techIdentity';
import { loadDriveMiles, type DriveMilesRecord } from '@/services/driveTime';
import {
  buildSpecFromCodes,
  parseRpoCodes,
} from '@/services/rpoCodes';
import {
  showsDriveTimer,
  showsQuotesAndBilling,
  usesIndependentPartsLabels,
} from '@/services/workspaceMode';
import type { TimeTagSelection } from '@/components/TimeTagSheet';
import {
  formatDuration,
  jobOff,
  jobOn,
  loadTimeTrackerState,
  totalSecondsForJob,
  updateActiveEntryTags,
  type TimeEntry,
  type WorkOrderLineItem,
} from '@/services/timeTracker';
import type { ParsedScanResult } from '@/utils/scanParser';

function jobLabelFor(job: DiagnosticJob): string {
  return vehicleLabelFor(job);
}

export default function FleetLensHome() {
  const { width, isTablet } = useResponsive();
  const insets = useSafeAreaInsets();
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<'setup' | 'triage'>('setup');
  const [jobs, setJobs] = useState<DiagnosticJob[]>([]);
  const [activeJobId, setActiveJobId] = useState<string>('');
  const [prompt, setPrompt] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [stickerScannerOpen, setStickerScannerOpen] = useState(false);
  const [hudSettings, setHudSettings] = useState<HudSettings>(DEFAULT_HUD_SETTINGS);
  const [scanSource, setScanSource] = useState<ScanSource>(DEFAULT_SCAN_SOURCE);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [techIdentity, setTechIdentity] = useState<TechIdentity>(DEFAULT_TECH_IDENTITY);
  const [partsPacket, setPartsPacket] = useState<RequisitionPacket | null>(null);
  const [pendingLineItem, setPendingLineItem] = useState<WorkOrderLineItem | null>(null);
  const [lineItemDraft, setLineItemDraft] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [driveMiles, setDriveMiles] = useState<DriveMilesRecord | null>(null);
  const [listedRequests, setListedRequests] = useState<PartsRequest[]>([]);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const activeJob = useMemo(
    () => jobs.find((job) => job.id === activeJobId) ?? jobs[0],
    [jobs, activeJobId],
  );

  const matchedFault = activeJob?.faultCode
    ? lookupFault(activeJob.faultCode)
    : undefined;

  const hydrate = useCallback(async () => {
    const [store, settings, tracker, preferredScanSource, identity, requests, onboardingDone] =
      await Promise.all([
        loadJobStore(),
        loadHudSettings(),
        loadTimeTrackerState(),
        loadScanSource(),
        loadTechIdentity(),
        listPartsRequests(),
        isOnboardingComplete(),
      ]);
    setNeedsOnboarding(!onboardingDone);
    setListedRequests(requests);
    const miles = await loadDriveMiles(store.activeJobId);
    setDriveMiles(miles);
    setTechIdentity(identity);
    setJobs(store.jobs);
    setActiveJobId(store.activeJobId);
    setHudSettings(settings);
    setScanSource(preferredScanSource);
    setTimeEntries(tracker.entries);
    setActiveEntry(tracker.activeEntry);
    setHydrated(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void hydrate();
    }, [hydrate]),
  );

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
  };

  const handleSelectJob = (jobId: string) => {
    setActiveJobId(jobId);
    setMode('setup');
    setPrompt('');
  };

  const handleApplyScan = (result: ParsedScanResult) => {
    if (!activeJob) return;

    const year = result.year?.trim() || activeJob.year;
    const make = result.make?.trim() || activeJob.make;
    const model = result.model?.trim() || activeJob.model;
    const vin = result.vin?.trim() || chassisVinFor(activeJob);
    const esn = result.esn?.trim() || engineSerialFor(activeJob);
    const engineModel = result.engineModel?.trim() || activeJob.engineModel;
    const mileage = result.mileage?.trim() || activeJob.mileage;
    const complaint = result.complaint?.trim() || activeJob.complaint;

    updateActiveJob({
      year,
      make,
      model,
      vehicleYmm: composeVehicleYmm(year, make, model) || activeJob.vehicleYmm,
      vin,
      esn,
      esnVin: composeLockIdentity(vin, esn, activeJob.esnVin),
      engineModel,
      mileage,
      complaint,
    });
    setScannerOpen(false);
  };

  const applyRpoCodes = (
    codes: string[],
    rawText: string,
    photoUri?: string,
  ) => {
    if (!activeJob) return;
    const rpoCodes = parseRpoCodes(codes.join(' ') || rawText);
    updateActiveJob({
      rpoCodes,
      rpoRawText: rawText.trim() || rpoCodes.join(' '),
      buildSpec: buildSpecFromCodes(rpoCodes),
      ...(photoUri
        ? {
            buildStickerPhotoUri: photoUri,
            buildStickerCapturedAt: new Date().toISOString(),
          }
        : {}),
    });
  };

  const handleApplyStickerScan = (result: ParsedScanResult) => {
    applyRpoCodes(result.rpoCodes ?? [], result.rawText, result.photoUri);
    setStickerScannerOpen(false);
  };

  const applyDiagnosis = (techText: string, endNow = false) => {
    if (!activeJob) return;
    const result = endNow
      ? completeDiagnosis(activeJob, techText)
      : advanceDiagnosis(activeJob, techText);
    updateActiveJob({
      logs: result.logs,
      hudState: result.hudState,
      diagnosticStepIndex: result.diagnosticStepIndex,
      diagnosisComplete: result.diagnosisComplete,
      suggestedRepairTitle: result.suggestedRepairTitle,
    });
    setPrompt('');
  };

  const handleSend = () => {
    const cleaned = prompt.trim();
    if (!cleaned) return;
    applyDiagnosis(cleaned);
  };

  const handleEndDiagnosis = () => {
    applyDiagnosis(prompt.trim() || 'End diagnosis', true);
  };

  const addLineItemAndPrompt = (title: string) => {
    if (!activeJob) return;
    const cleaned = title.trim();
    if (!cleaned) return;
    const existing = activeJob.lineItems.find((item) => item.title === cleaned);
    const nextItem: WorkOrderLineItem = existing ?? {
      id: createLineItemId(),
      title: cleaned,
      status: 'open',
      comments: [],
      parts: [],
    };
    if (!existing) {
      updateActiveJob({ lineItems: [...activeJob.lineItems, nextItem] });
    }
    setPendingLineItem(nextItem);
    setLineItemDraft('');
  };

  const handleCreateRepairLineItem = () => {
    if (!activeJob) return;
    addLineItemAndPrompt(activeJob.suggestedRepairTitle?.trim() || 'Repair line item');
  };

  const handleAddWorkingLineItem = () => {
    addLineItemAndPrompt(lineItemDraft);
  };

  const handleStartDrive = async () => {
    if (!activeJob) return;
    const tracker = await jobOn({
      jobId: activeJob.id,
      jobLabel: jobLabelFor(activeJob),
      laborStatus: 'travel',
      timeType: 'travel',
    });
    applyTrackerState(tracker.entries, tracker.activeEntry);
  };

  const handleJobOnPending = async (item: WorkOrderLineItem) => {
    if (!activeJob) return;
    const tracker = await jobOn({
      jobId: activeJob.id,
      jobLabel: jobLabelFor(activeJob),
      lineItemId: item.id,
      lineItemLabel: item.title,
      laborStatus: 'repair',
      timeType: 'billable',
    });
    applyTrackerState(tracker.entries, tracker.activeEntry);
  };

  const handleHudSettingsChange = (settings: HudSettings) => {
    setHudSettings(settings);
    void saveHudSettings(settings);
  };

  const handleDisplayNameChange = async (name: string) => {
    const identity = await saveTechDisplayName(name);
    setTechIdentity(identity);
  };

  const handleOnboardingComplete = async (result: {
    settings: HudSettings;
    displayName: string;
  }) => {
    await saveHudSettings(result.settings);
    const identity = await saveTechDisplayName(result.displayName);
    await markOnboardingComplete();
    setHudSettings(result.settings);
    setTechIdentity(identity);
    setNeedsOnboarding(false);
  };

  const handleResetOnboarding = async () => {
    await resetOnboarding();
    setSettingsOpen(false);
    setNeedsOnboarding(true);
  };

  const handleClearLocalWorkOrders = async () => {
    const store = await clearLocalJobStore();
    setJobs(store.jobs);
    setActiveJobId(store.activeJobId);
    setMode('setup');
    setPrompt('');
    const miles = await loadDriveMiles(store.activeJobId);
    setDriveMiles(miles);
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

  const openPartsRequest = (lineItem?: WorkOrderLineItem | null) => {
    if (!activeJob) return;
    setPartsPacket(
      buildRequisitionPacket({
        job: activeJob,
        activeEntry,
        identity: techIdentity,
        lineItem: lineItem ?? undefined,
      }),
    );
  };

  const handlePartsRequestSaved = async (
    request: PartsRequest,
    stoppedProgress: boolean,
  ) => {
    setListedRequests((prev) => [request, ...prev.filter((item) => item.id !== request.id)]);
    setPartsPacket(null);
    if (!stoppedProgress || !activeEntry || !activeJob) return;
    const matchesJob = activeEntry.jobId === activeJob.id;
    const matchesLine =
      (activeEntry.lineItemId ?? null) === (request.lineItemId ?? null);
    if (matchesJob && matchesLine) {
      const tracker = await updateActiveEntryTags({ laborStatus: 'waiting_parts' });
      applyTrackerState(tracker.entries, tracker.activeEntry);
    }
  };

  const handleStartTriage = async () => {
    if (!activeJob) return;
    const tracker = await jobOn({
      jobId: activeJob.id,
      jobLabel: jobLabelFor(activeJob),
      laborStatus: 'diagnostics',
      timeType: 'billable',
    });
    applyTrackerState(tracker.entries, tracker.activeEntry);
    setMode('triage');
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

  if (needsOnboarding) {
    return (
      <OnboardingFlow
        onComplete={(result) => {
          void handleOnboardingComplete(result);
        }}
      />
    );
  }

  const leftPaneWidth = Math.min(Math.round(width * 0.38), 420);

  const openWorkOrderButton = (
    <TouchableOpacity
      style={styles.scanBtn}
      onPress={() => router.push('/workorder')}
      accessibilityRole="button"
      accessibilityLabel="Open Work Order"
    >
      <Text style={styles.scanBtnText}>Open Work Order</Text>
    </TouchableOpacity>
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
          const label = vehicleLabelFor(job);
          const meta = [job.engineModel, engineSerialFor(job) || chassisVinFor(job) || job.esnVin]
            .filter(Boolean)
            .join(' • ');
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
      <View style={styles.scanRow}>
        <TouchableOpacity
          style={[styles.scanBtn, styles.scanBtnFlex]}
          onPress={() => setScannerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Scan VIN or ESN"
        >
          <Text style={styles.scanBtnText}>Scan VIN / ESN</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.scanBtn, styles.scanBtnFlex]}
          onPress={() => setStickerScannerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Scan Data Sticker or RPO Codes"
        >
          <Text style={styles.scanBtnText}>Scan Data Sticker / RPO Codes</Text>
        </TouchableOpacity>
      </View>
      <BuildSpecCard
        key={activeJob.rpoCodes.join('|')}
        codes={activeJob.rpoCodes}
        spec={activeJob.buildSpec}
        photoUri={activeJob.buildStickerPhotoUri}
        capturedAt={activeJob.buildStickerCapturedAt}
        editable
        onSaveCodes={(codes, rawText) => applyRpoCodes(codes, rawText)}
      />
      <View style={styles.card}>
        <View style={styles.ymmRow}>
          <View style={styles.ymmField}>
            <Text style={styles.label}>Year</Text>
            <TextInput
              style={[styles.input, styles.glovedInput]}
              value={activeJob.year}
              onChangeText={(year) => updateVehiclePart({ year })}
              placeholder="2019"
              placeholderTextColor="#6B7280"
              keyboardType="numeric"
            />
          </View>
          <View style={styles.ymmField}>
            <Text style={styles.label}>Make</Text>
            <TextInput
              style={[styles.input, styles.glovedInput]}
              value={activeJob.make}
              onChangeText={(make) => updateVehiclePart({ make })}
              placeholder="Kenworth"
              placeholderTextColor="#6B7280"
            />
          </View>
          <View style={styles.ymmField}>
            <Text style={styles.label}>Model</Text>
            <TextInput
              style={[styles.input, styles.glovedInput]}
              value={activeJob.model}
              onChangeText={(model) => updateVehiclePart({ model })}
              placeholder="T880"
              placeholderTextColor="#6B7280"
            />
          </View>
        </View>

        <Text style={styles.label}>Mileage / Hours</Text>
        <TextInput
          style={styles.input}
          value={activeJob.mileage}
          onChangeText={(mileage) => updateActiveJob({ mileage })}
          placeholder="412887 miles or 12840 hours"
          placeholderTextColor="#6B7280"
          keyboardType="numeric"
        />

        <Text style={styles.label}>VIN</Text>
        <TextInput
          style={styles.input}
          value={chassisVinFor(activeJob)}
          onChangeText={(vin) =>
            updateActiveJob({
              vin,
              esnVin: composeLockIdentity(vin, engineSerialFor(activeJob), ''),
            })
          }
          placeholder="1XKAD49X1KJ211847"
          placeholderTextColor="#6B7280"
          autoCapitalize="characters"
        />

        <Text style={styles.label}>Engine Serial Number (ESN) — if available</Text>
        <TextInput
          style={styles.input}
          value={engineSerialFor(activeJob)}
          onChangeText={(esn) =>
            updateActiveJob({
              esn,
              esnVin: composeLockIdentity(chassisVinFor(activeJob), esn, ''),
            })
          }
          placeholder="80123456"
          placeholderTextColor="#6B7280"
          autoCapitalize="characters"
        />

        <Text style={styles.label}>Engine Model</Text>
        <TextInput
          style={styles.input}
          value={activeJob.engineModel}
          onChangeText={(engineModel) => updateActiveJob({ engineModel })}
          placeholder="Cummins X15"
          placeholderTextColor="#6B7280"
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
        {matchedFault ? (
          <Text style={styles.jobChipMeta}>
            Fault lookup: {matchedFault.code} • {matchedFault.title} • {matchedFault.spnFmi}
          </Text>
        ) : activeJob.faultCode.trim() ? (
          <Text style={styles.jobChipMeta}>No demo fault match for this code yet.</Text>
        ) : null}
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
              {item.speaker === 'tech'
                ? techIdentity.authorName.toUpperCase()
                : 'FLEET LENS CO-PILOT'}
            </Text>
            <Text style={styles.msgText}>{item.text}</Text>
          </View>
        ))}
      </View>

      <View style={styles.chipRow}>
        <TouchableOpacity
          style={styles.endDiagChip}
          onPress={handleEndDiagnosis}
          accessibilityRole="button"
          accessibilityLabel="End Diagnosis"
        >
          <Text style={styles.endDiagChipText}>End Diagnosis</Text>
        </TouchableOpacity>
        {activeJob.diagnosisComplete ? (
          <TouchableOpacity
            style={styles.repairChip}
            onPress={handleCreateRepairLineItem}
            accessibilityRole="button"
            accessibilityLabel="Create Repair Line Item"
          >
            <Text style={styles.repairChipText}>Create Repair Line Item</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
          value={lineItemDraft}
          onChangeText={setLineItemDraft}
          placeholder="Add line item (e.g. DPF regen)"
          placeholderTextColor="#6B7280"
        />
        <TouchableOpacity style={styles.sendBtn} onPress={handleAddWorkingLineItem}>
          <Text style={styles.sendBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
          placeholder='Type reading or note (e.g. "5volts")'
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
    <>
      <CameraScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onApply={handleApplyScan}
        scanSource={scanSource}
        onScanSourceChange={handleScanSourceChange}
        scanPurpose="identity"
      />
      <CameraScannerModal
        visible={stickerScannerOpen}
        onClose={() => setStickerScannerOpen(false)}
        onApply={handleApplyStickerScan}
        scanSource={scanSource}
        onScanSourceChange={handleScanSourceChange}
        scanPurpose="build_sticker"
      />
    </>
  );

  const partsRequestButton = (
    <TouchableOpacity
      style={styles.partsRequestBtn}
      onPress={() => openPartsRequest()}
      accessibilityRole="button"
      accessibilityLabel="Parts Request"
    >
      <Text style={styles.partsRequestBtnText}>
        {usesIndependentPartsLabels(hudSettings.workspaceMode)
          ? 'Parts to Buy / Order'
          : 'Parts Request'}
      </Text>
    </TouchableOpacity>
  );

  const partsRequestModal = (
    <PartsRequestModal
      visible={Boolean(partsPacket)}
      packet={partsPacket}
      soloMode={usesIndependentPartsLabels(hudSettings.workspaceMode)}
      onClose={() => setPartsPacket(null)}
      onSaved={(request, stoppedProgress) =>
        void handlePartsRequestSaved(request, stoppedProgress)
      }
    />
  );

  const partsNeededModal = (
    <PartsRequestNeededModal
      visible={Boolean(pendingLineItem && activeJob)}
      lineItemTitle={pendingLineItem?.title ?? ''}
      truckLabel={activeJob ? jobLabelFor(activeJob) : ''}
      onYesPartsRequest={() => {
        openPartsRequest(pendingLineItem);
        setPendingLineItem(null);
      }}
      onJobOnNow={() => {
        if (pendingLineItem) void handleJobOnPending(pendingLineItem);
        setPendingLineItem(null);
      }}
      onJustAdd={() => setPendingLineItem(null)}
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
      displayName={techIdentity.authorName}
      onDisplayNameChange={(name) => void handleDisplayNameChange(name)}
      onResetOnboarding={() => void handleResetOnboarding()}
      onClearLocalWorkOrders={() => void handleClearLocalWorkOrders()}
    />
  );

  const jobsTopChrome = (
    <>
      <View style={[styles.jobsHeaderRow, { paddingTop: Math.max(insets.top, 8) }]}>
        <View style={styles.jobsHeaderSpacer} />
        <TouchableOpacity
          onPress={() => setSettingsOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open HUD settings"
          style={styles.gearBtn}
          hitSlop={8}
        >
          <Text style={styles.gearIcon}>⚙</Text>
        </TouchableOpacity>
      </View>
      <ActiveTimerBanner
        activeEntry={activeEntry}
        onJobOff={() => void handleJobOff()}
        onUpdateTags={(next) => void handleUpdateTags(next)}
      />
    </>
  );

  if (isTablet) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
        {jobsTopChrome}
        <View style={styles.splitRow}>
          <ScrollView
            style={[styles.leftPane, { width: leftPaneWidth, maxWidth: 420 }]}
            contentContainerStyle={styles.paneScroll}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
            <Text style={styles.title}>Diagnostic Jobs</Text>
            <Text style={styles.subtitle}>
              Toolbox station layout: lock the chassis on the left, then work line
              items and triage on the right.
            </Text>
            {jobSetupSection}
            {openWorkOrderButton}
            {mode === 'setup' ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void handleStartTriage()}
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
                  {engineSerialFor(activeJob) || '—'}
                </Text>
                <Text style={styles.triageVehicle}>
                  {vehicleLabelFor(activeJob)}
                </Text>
              </View>
            </View>
            {hudCard}
            {activeJob && showsDriveTimer(hudSettings.workspaceMode) ? (
              <DriveTimeCard
                jobId={activeJob.id}
                activeEntry={activeEntry}
                onStartDrive={() => void handleStartDrive()}
                onStopDrive={() => void handleJobOff()}
                onMilesChange={setDriveMiles}
              />
            ) : null}
            {showsQuotesAndBilling(hudSettings.workspaceMode) ? (
              <TouchableOpacity style={styles.scanBtn} onPress={() => setSummaryOpen(true)}>
                <Text style={styles.scanBtnText}>Quote / Billing Summary</Text>
              </TouchableOpacity>
            ) : null}
            {mode === 'triage' ? partsRequestButton : null}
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
        {partsRequestModal}
        {partsNeededModal}
        <JobSummaryModal
          visible={summaryOpen}
          job={activeJob}
          entries={timeEntries}
          requests={listedRequests}
          settings={hudSettings}
          driveMiles={driveMiles}
          techName={techIdentity.authorName}
          onClose={() => setSummaryOpen(false)}
          onToolCheckCaptured={(toolCheckPhotoUri, toolCheckCapturedAt) =>
            updateActiveJob({ toolCheckPhotoUri, toolCheckCapturedAt })
          }
        />
      </SafeAreaView>
    );
  }

  if (mode === 'setup') {
    return (
      <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
        {jobsTopChrome}
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.title}>Diagnostic Jobs</Text>
          <Text style={styles.subtitle}>
            Create or switch jobs on this device, then scan or enter year, make, model,
            mileage / hours, and VIN. Add the ESN if it is available before starting
            hands-free triage.
          </Text>

          {savedJobsSection}
          {jobSetupSection}
          {openWorkOrderButton}

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => void handleStartTriage()}
          >
            <Text style={styles.primaryBtnText}>Start Live Triage →</Text>
          </TouchableOpacity>
        </ScrollView>
        {scannerModal}
        {settingsModal}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      {jobsTopChrome}
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.triageHeader}>
          <View style={styles.triageHeaderCopy}>
            <Text style={styles.brand}>
              {(activeJob.engineModel || 'ENGINE').toUpperCase()} • ESN{' '}
              {engineSerialFor(activeJob) || '—'}
            </Text>
            <Text style={styles.triageVehicle}>
              {vehicleLabelFor(activeJob)}
            </Text>
          </View>
          <View style={styles.triageActions}>
            <TouchableOpacity onPress={() => setMode('setup')}>
              <Text style={styles.backLink}>← Edit Job</Text>
            </TouchableOpacity>
          </View>
        </View>

        {hudCard}
        <TouchableOpacity
          style={styles.scanBtn}
          onPress={() => setStickerScannerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Scan Data Sticker or RPO Codes"
        >
          <Text style={styles.scanBtnText}>Scan Data Sticker / RPO Codes</Text>
        </TouchableOpacity>
        <BuildSpecCard
          key={activeJob.rpoCodes.join('|')}
          codes={activeJob.rpoCodes}
          spec={activeJob.buildSpec}
          photoUri={activeJob.buildStickerPhotoUri}
          capturedAt={activeJob.buildStickerCapturedAt}
          editable
          onSaveCodes={(codes, rawText) => applyRpoCodes(codes, rawText)}
        />
        {showsDriveTimer(hudSettings.workspaceMode) ? (
          <DriveTimeCard
            jobId={activeJob.id}
            activeEntry={activeEntry}
            onStartDrive={() => void handleStartDrive()}
            onStopDrive={() => void handleJobOff()}
            onMilesChange={setDriveMiles}
          />
        ) : null}
        {showsQuotesAndBilling(hudSettings.workspaceMode) ? (
          <TouchableOpacity style={styles.scanBtn} onPress={() => setSummaryOpen(true)}>
            <Text style={styles.scanBtnText}>Quote / Billing Summary</Text>
          </TouchableOpacity>
        ) : null}
        {partsRequestButton}
        {openWorkOrderButton}
        {triageNotesSection}
      </ScrollView>
      {scannerModal}
      {settingsModal}
      {partsRequestModal}
      {partsNeededModal}
      <JobSummaryModal
        visible={summaryOpen}
        job={activeJob}
        entries={timeEntries}
        requests={listedRequests}
        settings={hudSettings}
        driveMiles={driveMiles}
        techName={techIdentity.authorName}
        onClose={() => setSummaryOpen(false)}
        onToolCheckCaptured={(toolCheckPhotoUri, toolCheckCapturedAt) =>
          updateActiveJob({ toolCheckPhotoUri, toolCheckCapturedAt })
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  jobsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 4,
    minHeight: 52,
  },
  jobsHeaderSpacer: { flex: 1 },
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
  glovedInput: {
    minHeight: 52,
    fontSize: 18,
    paddingVertical: 14,
  },
  ymmRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  ymmField: { flexGrow: 1, flexBasis: 96, minWidth: 96 },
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
  scanRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  scanBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  scanBtnFlex: { flexGrow: 1, flexBasis: 160 },
  scanBtnText: { color: '#6EE7B7', fontSize: 15, fontWeight: '800', textAlign: 'center' },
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
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#131922',
  },
  gearIcon: { color: '#D4AF37', fontSize: 22, lineHeight: 24 },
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
  partsRequestBtn: {
    backgroundColor: '#1A241E',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#34D399',
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  partsRequestBtnText: { color: '#6EE7B7', fontSize: 16, fontWeight: '800' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  endDiagChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#16140C',
  },
  endDiagChipText: { color: '#D4AF37', fontSize: 13, fontWeight: '800' },
  repairChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#34D399',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#1A241E',
  },
  repairChipText: { color: '#6EE7B7', fontSize: 13, fontWeight: '800' },
});
