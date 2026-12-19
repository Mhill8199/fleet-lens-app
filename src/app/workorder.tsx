import { router, useFocusEffect, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActiveTimerBanner } from '@/components/ActiveTimerBanner';
import { BuildSpecCard } from '@/components/BuildSpecCard';
import { CameraScannerModal } from '@/components/CameraScannerModal';
import { HudPreviewCard } from '@/components/HudPreviewCard';
import { CloseoutLineModal } from '@/components/CloseoutLineModal';
import { DriveTimeCard } from '@/components/DriveTimeCard';
import {
  DEFAULT_HUD_SETTINGS,
  type HudSettings,
} from '@/components/HudSettingsModal';
import { JobSummaryModal } from '@/components/JobSummaryModal';
import { ToolPhotoCheckCard } from '@/components/ToolPhotoCheckCard';
import { PartsRequestModal } from '@/components/PartsRequestModal';
import { PartsRequestNeededModal } from '@/components/PartsRequestNeededModal';
import type { TimeTagSelection } from '@/components/TimeTagSheet';
import { useResponsive } from '@/hooks/useResponsive';
import { lookupFault } from '@/data/demoFaults';
import { advanceDiagnosis, completeDiagnosis } from '@/services/diagnosis';
import {
  chassisVinFor,
  createLineItemId,
  engineSerialFor,
  loadHudSettings,
  loadJobStore,
  populatedUsageLabels,
  saveJobStore,
  vehicleLabelFor,
  type DiagnosticJob,
} from '@/services/localJobs';
import { printWorkOrderSummary } from '@/services/dataBackup';
import { loadDriveMiles, type DriveMilesRecord } from '@/services/driveTime';
import {
  displayNameBadgePrefix,
  showsDriveTimer,
  showsQuotesAndBilling,
  usesIndependentPartsLabels,
} from '@/services/workspaceMode';
import {
  canCloseLineItem,
  createAllocationId,
  createStagedPartId,
  unassignedInvoiceParts,
  type StagedInvoicePart,
} from '@/services/partsInvoice';
import {
  buildRequisitionPacket,
  listPartsRequests,
  partsRequestBadge,
  type PartsRequest,
  type RequisitionPacket,
} from '@/services/partsRequisition';
import {
  DEFAULT_SCAN_SOURCE,
  loadScanSource,
  saveScanSource,
  type ScanSource,
} from '@/services/scanPreferences';
import type { ParsedScanResult } from '@/utils/scanParser';
import {
  DEFAULT_TECH_IDENTITY,
  loadTechIdentity,
  type TechIdentity,
} from '@/services/techIdentity';
import {
  appendLineItemComment,
  COMMENT_REQUIRED_MESSAGE,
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

function jobLabelFor(job: DiagnosticJob): string {
  return vehicleLabelFor(job);
}

export default function WorkOrderScreen() {
  const { width, isTablet } = useResponsive();
  const [hydrated, setHydrated] = useState(false);
  const [jobs, setJobs] = useState<DiagnosticJob[]>([]);
  const [activeJobId, setActiveJobId] = useState('');
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [lineItemDraft, setLineItemDraft] = useState('');
  const [timeLogOpen, setTimeLogOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [techIdentity, setTechIdentity] = useState<TechIdentity>(DEFAULT_TECH_IDENTITY);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentOpenId, setCommentOpenId] = useState<string | null>(null);
  const [scanSource, setScanSource] = useState<ScanSource>(DEFAULT_SCAN_SOURCE);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [closeoutItemId, setCloseoutItemId] = useState<string | null>(null);
  const [partsRequests, setPartsRequests] = useState<PartsRequest[]>([]);
  const [partsPacket, setPartsPacket] = useState<RequisitionPacket | null>(null);
  const [pendingLineItem, setPendingLineItem] = useState<WorkOrderLineItem | null>(null);
  const [hudSettings, setHudSettings] = useState<HudSettings>(DEFAULT_HUD_SETTINGS);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [driveMiles, setDriveMiles] = useState<DriveMilesRecord | null>(null);
  const [prompt, setPrompt] = useState('');

  const activeJob = useMemo(
    () => jobs.find((job) => job.id === activeJobId) ?? jobs[0],
    [jobs, activeJobId],
  );

  const hydrate = useCallback(async () => {
    const [store, tracker, identity, preferredScanSource, requests, settings] =
      await Promise.all([
        loadJobStore(),
        loadTimeTrackerState(),
        loadTechIdentity(),
        loadScanSource(),
        listPartsRequests(),
        loadHudSettings(),
      ]);
    setHudSettings(settings);
    setDriveMiles(await loadDriveMiles(store.activeJobId));
    setPartsRequests(requests);
    setScanSource(preferredScanSource);
    setJobs(store.jobs);
    setActiveJobId(store.activeJobId);
    setTimeEntries(tracker.entries);
    setActiveEntry(tracker.activeEntry);
    setTechIdentity(identity);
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

  const applyTrackerState = (entries: TimeEntry[], nextActive: TimeEntry | null) => {
    setTimeEntries(entries);
    setActiveEntry(nextActive);
    setNowMs(Date.now());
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

  const clockedOnto = (lineItemId: string | null) =>
    Boolean(
      activeEntry &&
        activeJob &&
        activeEntry.jobId === activeJob.id &&
        (activeEntry.lineItemId ?? null) === lineItemId,
    );

  const handleJobOn = async (lineItem: WorkOrderLineItem | null) => {
    if (!activeJob) return;
    if (clockedOnto(lineItem?.id ?? null)) {
      await handleJobOff();
      return;
    }

    const tracker = await jobOn({
      jobId: activeJob.id,
      jobLabel: jobLabelFor(activeJob),
      lineItemId: lineItem?.id,
      lineItemLabel: lineItem?.title,
      systemTag: lineItem?.systemTag,
      laborStatus: 'repair',
      timeType: 'billable',
    });
    applyTrackerState(tracker.entries, tracker.activeEntry);

    if (lineItem && lineItem.status === 'open') {
      updateActiveJob({
        lineItems: activeJob.lineItems.map((item) =>
          item.id === lineItem.id ? { ...item, status: 'in_progress' } : item,
        ),
      });
    }
  };

  const handleAddLineItem = () => {
    if (!activeJob) return;
    const title = lineItemDraft.trim();
    if (!title) return;
    const next: WorkOrderLineItem = {
      id: createLineItemId(),
      title,
      status: 'open',
      comments: [],
      parts: [],
    };
    updateActiveJob({ lineItems: [...activeJob.lineItems, next] });
    setLineItemDraft('');
    setPendingLineItem(next);
  };

  const handlePostComment = (item: WorkOrderLineItem) => {
    if (!activeJob) return;
    const text = (commentDrafts[item.id] ?? '').trim();
    if (!text) return;

    try {
      const comments = appendLineItemComment(item.comments ?? [], {
        lineItemId: item.id,
        authorId: techIdentity.authorId,
        authorName: techIdentity.authorName,
        text,
      });
      updateActiveJob({
        lineItems: activeJob.lineItems.map((line) =>
          line.id === item.id ? { ...line, comments } : line,
        ),
      });
      setCommentDrafts((prev) => ({ ...prev, [item.id]: '' }));
      setCommentOpenId(null);
    } catch {
      Alert.alert('Comment required', 'Enter a technician comment before posting.');
    }
  };

  const handleCloseLineItem = (item: WorkOrderLineItem) => {
    setCloseoutItemId(item.id);
  };

  const openPartsRequest = (lineItem: WorkOrderLineItem | null) => {
    if (!activeJob) return;
    setPartsPacket(
      buildRequisitionPacket({
        job: activeJob,
        activeEntry,
        identity: techIdentity,
        lineItem,
      }),
    );
  };

  const handlePartsRequestSaved = async (
    request: PartsRequest,
    stoppedProgress: boolean,
  ) => {
    setPartsRequests((prev) => [request, ...prev.filter((item) => item.id !== request.id)]);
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

  const closeoutItem =
    activeJob?.lineItems.find((item) => item.id === closeoutItemId) ?? null;

  const handleInvoiceScan = (result: ParsedScanResult) => {
    if (!activeJob) return;
    const scannedAt = new Date().toISOString();
    const staged: StagedInvoicePart[] = (result.invoiceParts ?? []).map((part) => ({
      id: createStagedPartId(),
      description: part.description,
      partNumber: part.partNumber,
      quantity: part.quantity,
      vendor: result.vendor,
      invoiceNumber: result.invoiceNumber,
      unitCost: part.unitCost,
      unverified: false,
      coreReturned: false,
      scannedAt,
    }));
    if (staged.length === 0 && result.rawText.trim()) {
      staged.push({
        id: createStagedPartId(),
        description: result.rawText.trim().slice(0, 80),
        quantity: 1,
        vendor: result.vendor,
        invoiceNumber: result.invoiceNumber,
        unverified: true,
        coreReturned: false,
        scannedAt,
      });
    }
    updateActiveJob({ invoiceParts: [...(activeJob.invoiceParts ?? []), ...staged] });
    setScannerOpen(false);
  };

  const patchInvoicePart = (
    partId: string,
    patch: Partial<StagedInvoicePart>,
  ) => {
    if (!activeJob) return;
    updateActiveJob({
      invoiceParts: (activeJob.invoiceParts ?? []).map((part) =>
        part.id === partId ? { ...part, ...patch } : part,
      ),
    });
  };

  const handleAssignPart = (partId: string) => {
    if (!activeJob || !closeoutItem) return;
    const part = (activeJob.invoiceParts ?? []).find((entry) => entry.id === partId);
    if (!part) return;
    updateActiveJob({
      invoiceParts: (activeJob.invoiceParts ?? []).map((entry) =>
        entry.id === partId ? { ...entry, assignedLineItemId: closeoutItem.id } : entry,
      ),
      lineItems: activeJob.lineItems.map((line) =>
        line.id === closeoutItem.id
          ? {
              ...line,
              parts: [
                ...(line.parts ?? []),
                {
                  id: createAllocationId(),
                  stagedPartId: part.id,
                  description: part.description,
                  partNumber: part.partNumber,
                  quantity: part.quantity,
                  unverified: part.unverified,
                  coreReturned: part.coreReturned,
                },
              ],
            }
          : line,
      ),
    });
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

  const persistJobPatch = async (patch: Partial<DiagnosticJob>) => {
    if (!activeJob) return;
    const nextJobs = jobs.map((job) =>
      job.id === activeJob.id
        ? { ...job, ...patch, updatedAt: new Date().toISOString() }
        : job,
    );
    setJobs(nextJobs);
    await saveJobStore({ activeJobId, jobs: nextJobs });
  };

  const handleCloseWorkOrder = async () => {
    if (!activeJob) return;
    if (activeEntry?.jobId === activeJob.id) {
      const tracker = await jobOff();
      applyTrackerState(tracker.entries, tracker.activeEntry);
    }
    await persistJobPatch({
      status: 'closed',
      closedAt: new Date().toISOString(),
    });
    router.replace('/(tabs)' as Href);
  };

  const handleReopenWorkOrder = () => {
    void persistJobPatch({
      status: 'open',
      closedAt: undefined,
    });
  };

  const handlePrintSummary = async () => {
    if (!activeJob) return;
    try {
      await printWorkOrderSummary(activeJob.id);
    } catch (caught) {
      Alert.alert(
        'Print failed',
        caught instanceof Error ? caught.message : 'Could not print this work order.',
      );
    }
  };

  const handleConfirmCloseout = () => {
    if (!activeJob || !closeoutItem) return;
    const check = canCloseLineItem(closeoutItem, activeJob.invoiceParts ?? []);
    if (check.needsComment) {
      Alert.alert('Comment required', COMMENT_REQUIRED_MESSAGE);
      return;
    }
    if (check.hasUnassignedInvoiceParts) {
      Alert.alert(
        'Unassigned invoice parts',
        'Some staged invoice parts are still unassigned. Closing this line item anyway.',
      );
    }
    updateActiveJob({
      lineItems: activeJob.lineItems.map((line) =>
        line.id === closeoutItem.id ? { ...line, status: 'done' } : line,
      ),
    });
    setCloseoutItemId(null);
  };

  if (!hydrated || !activeJob) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loading}>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.subtitle}>Loading work order…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const recentEntries = [...timeEntries].reverse().slice(0, 12);
  const jobTotal = formatDuration(totalSecondsForJob(timeEntries, activeJob.id, nowMs));
  const leftPaneWidth = Math.min(Math.round(width * 0.38), 420);
  const vehicleClocked = clockedOnto(null);

  const matchedFault = activeJob.faultCode
    ? lookupFault(activeJob.faultCode)
    : undefined;

  const summaryCard = (
    <View style={styles.card}>
      <Text style={styles.brand}>
        {(activeJob.engineModel || 'ENGINE').toUpperCase()} • ESN{' '}
        {engineSerialFor(activeJob) || '—'}
      </Text>
      <Text style={styles.title}>{jobLabelFor(activeJob)}</Text>
      <Text style={styles.techBadge}>
        {displayNameBadgePrefix(hudSettings.workspaceMode)}: {techIdentity.authorName}
      </Text>
      <Text style={styles.jobChipMeta}>
        VIN {chassisVinFor(activeJob) || '—'}
        {populatedUsageLabels(activeJob).length
          ? `  •  ${populatedUsageLabels(activeJob).join('  •  ')}`
          : ''}
        {`  •  ${activeJob.status === 'closed' ? 'Closed' : 'Open'}`}
      </Text>
      {activeJob.complaint ? (
        <Text style={styles.subtitle}>{activeJob.complaint}</Text>
      ) : null}
      {activeJob.faultCode ? (
        <Text style={styles.jobChipMeta}>
          Fault {activeJob.faultCode}
          {matchedFault ? `  •  ${matchedFault.title}` : ''}
        </Text>
      ) : null}
      <HudPreviewCard
        step={activeJob.hudState.step}
        spec={activeJob.hudState.spec}
        nextHint={activeJob.hudState.next}
        largeText={isTablet}
      />
      <Text style={styles.subtitle}>
        Clock onto the whole vehicle or a line item. Job On clocks off the previous timer.
      </Text>
      <BuildSpecCard
        codes={activeJob.rpoCodes}
        spec={activeJob.buildSpec}
        photoUri={activeJob.buildStickerPhotoUri}
        capturedAt={activeJob.buildStickerCapturedAt}
      />
      <View style={styles.totalRow}>
        <Text style={styles.invoicePill}>
          {unassignedInvoiceParts(activeJob.invoiceParts ?? []).length} staged invoice parts
        </Text>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => setScannerOpen(true)}>
          <Text style={styles.secondaryBtnText}>Scan Parts Invoice</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.totalRow}>
        <Text style={styles.sectionTitle}>Vehicle total</Text>
        <Text style={styles.totalText}>{jobTotal}</Text>
      </View>
      {activeJob.lineItems.map((item) => (
        <View key={item.id} style={styles.totalRow}>
          <Text style={styles.jobChipMeta}>{item.title}</Text>
          <Text style={styles.jobChipMeta}>
            {formatDuration(
              totalSecondsForLineItem(timeEntries, activeJob.id, item.id, nowMs),
            )}
          </Text>
        </View>
      ))}
      {showsDriveTimer(hudSettings.workspaceMode) ? (
        <DriveTimeCard
          jobId={activeJob.id}
          activeEntry={activeEntry}
          onStartDrive={() => void handleStartDrive()}
          onStopDrive={() => void handleJobOff()}
          onMilesChange={setDriveMiles}
        />
      ) : null}
      <ToolPhotoCheckCard
        photoUri={activeJob.toolCheckPhotoUri}
        capturedAt={activeJob.toolCheckCapturedAt}
        onCaptured={(toolCheckPhotoUri, toolCheckCapturedAt) =>
          updateActiveJob({ toolCheckPhotoUri, toolCheckCapturedAt })
        }
      />
      {showsQuotesAndBilling(hudSettings.workspaceMode) ? (
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => setSummaryOpen(true)}>
          <Text style={styles.secondaryBtnText}>Quote / Billing Summary</Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity
        style={styles.secondaryBtn}
        onPress={() => void handlePrintSummary()}
        accessibilityRole="button"
        accessibilityLabel="Print or save PDF summary"
      >
        <Text style={styles.secondaryBtnText}>Print / Save PDF Summary</Text>
      </TouchableOpacity>
      {activeJob.status === 'closed' ? (
        <TouchableOpacity style={styles.secondaryBtn} onPress={handleReopenWorkOrder}>
          <Text style={styles.secondaryBtnText}>Reopen Work Order</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.closeLineBtn}
          onPress={() => void handleCloseWorkOrder()}
        >
          <Text style={styles.closeLineBtnText}>Close Work Order</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity onPress={() => router.push('/(tabs)' as Href)}>
        <Text style={styles.backLink}>← Back to Work Orders</Text>
      </TouchableOpacity>
    </View>
  );

  const lineItemsCard = (
    <View style={styles.card}>
      <View style={styles.jobListHeader}>
        <Text style={styles.sectionTitle}>Work order line items</Text>
        <Text style={styles.totalText}>{jobTotal}</Text>
      </View>

      <View style={[styles.lineChip, vehicleClocked && styles.lineChipSelected]}>
        <Text
          style={[styles.lineChipTitle, vehicleClocked && styles.lineChipTitleSelected]}
        >
          Whole vehicle
        </Text>
        <Text style={styles.jobChipMeta}>
          {formatDuration(totalSecondsForJob(timeEntries, activeJob.id, nowMs))} logged
        </Text>
        <TouchableOpacity
          style={[styles.jobOnBtn, vehicleClocked && styles.jobOnBtnActive]}
          onPress={() => void handleJobOn(null)}
          accessibilityRole="button"
          accessibilityLabel={vehicleClocked ? 'Job Off' : 'Job On whole vehicle'}
        >
          <Text style={styles.jobOnBtnText}>{vehicleClocked ? 'Job Off' : 'Job On'}</Text>
        </TouchableOpacity>
      </View>

      {activeJob.lineItems.map((item) => {
        const clocked = clockedOnto(item.id);
        const comments = item.comments ?? [];
        const commentOpen = commentOpenId === item.id;
        return (
          <View
            key={item.id}
            style={[styles.lineChip, clocked && styles.lineChipSelected]}
          >
            <View style={styles.lineHeaderRow}>
              <Text style={[styles.lineChipTitle, clocked && styles.lineChipTitleSelected]}>
                {item.title}
              </Text>
              {comments.length === 0 ? (
                <Text style={styles.commentRequiredBadge}>Comment required</Text>
              ) : (
                <Text style={styles.lockBadge}>Immutable record</Text>
              )}
            </View>
            <Text style={styles.jobChipMeta}>
              {item.status.replace('_', ' ')} •{' '}
              {formatDuration(
                totalSecondsForLineItem(timeEntries, activeJob.id, item.id, nowMs),
              )}
            </Text>
            <TouchableOpacity
              style={[styles.jobOnBtn, clocked && styles.jobOnBtnActive]}
              onPress={() => void handleJobOn(item)}
              accessibilityRole="button"
              accessibilityLabel={clocked ? 'Job Off' : `Job On ${item.title}`}
            >
              <Text style={styles.jobOnBtnText}>{clocked ? 'Job Off' : 'Job On'}</Text>
            </TouchableOpacity>
            {partsRequestBadge(
              partsRequests.filter(
                (request) =>
                  request.jobId === activeJob.id && request.lineItemId === item.id,
              ),
            ) ? (
              <Text style={styles.invoicePill}>
                {partsRequestBadge(
                  partsRequests.filter(
                    (request) =>
                      request.jobId === activeJob.id && request.lineItemId === item.id,
                  ),
                )}
              </Text>
            ) : null}
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => openPartsRequest(item)}
            >
              <Text style={styles.secondaryBtnText}>Parts Request</Text>
            </TouchableOpacity>

            <View style={styles.commentList}>
              {comments.length === 0 ? (
                <Text style={styles.jobChipMeta}>No technician comments yet.</Text>
              ) : (
                comments.map((comment) => (
                  <View key={comment.id} style={styles.commentRow}>
                    <Text style={styles.commentMeta}>
                      {comment.authorName} • {new Date(comment.createdAt).toLocaleString()} •
                      lock / Immutable record
                    </Text>
                    <Text style={styles.commentText}>{comment.text}</Text>
                  </View>
                ))
              )}
            </View>

            {item.status !== 'done' ? (
              <>
                {commentOpen ? (
                  <View style={styles.commentComposer}>
                    <TextInput
                      style={[styles.input, styles.multilineInput]}
                      value={commentDrafts[item.id] ?? ''}
                      onChangeText={(value) =>
                        setCommentDrafts((prev) => ({ ...prev, [item.id]: value }))
                      }
                      placeholder="Add an immutable technician comment"
                      placeholderTextColor="#6B7280"
                      multiline
                    />
                    <TouchableOpacity
                      style={styles.jobOnBtn}
                      onPress={() => handlePostComment(item)}
                    >
                      <Text style={styles.jobOnBtnText}>Post Comment</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={() => setCommentOpenId(item.id)}
                  >
                    <Text style={styles.secondaryBtnText}>Add Comment</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.closeLineBtn}
                  onPress={() => handleCloseLineItem(item)}
                >
                  <Text style={styles.closeLineBtnText}>Close Line Item</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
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
    </View>
  );

  const triageCard = (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Live triage</Text>
      {activeJob.logs.map((item) => (
        <View
          key={item.id}
          style={[
            styles.msgBubble,
            item.speaker === 'tech' ? styles.techBubble : styles.aiBubble,
          ]}
        >
          <Text style={styles.commentMeta}>
            {item.speaker === 'tech'
              ? techIdentity.authorName.toUpperCase()
              : 'FLEET LENS CO-PILOT'}
          </Text>
          <Text style={styles.commentText}>{item.text}</Text>
        </View>
      ))}
      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
          placeholder='Type reading or note (e.g. "5volts")'
          placeholderTextColor="#6B7280"
          value={prompt}
          onChangeText={setPrompt}
        />
        <TouchableOpacity
          style={styles.sendBtn}
          onPress={() => {
            const cleaned = prompt.trim();
            if (!cleaned) return;
            applyDiagnosis(cleaned);
          }}
        >
          <Text style={styles.sendBtnText}>Send</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        style={styles.secondaryBtn}
        onPress={() => applyDiagnosis(prompt.trim() || 'End diagnosis', true)}
      >
        <Text style={styles.secondaryBtnText}>End Diagnosis</Text>
      </TouchableOpacity>
    </View>
  );

  const timeLogCard = (
    <View style={styles.card}>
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

  const banner = (
    <ActiveTimerBanner
      activeEntry={activeEntry}
      onJobOff={() => void handleJobOff()}
      onUpdateTags={(next) => void handleUpdateTags(next)}
    />
  );

  const invoiceScanner = (
    <CameraScannerModal
      visible={scannerOpen}
      onClose={() => setScannerOpen(false)}
      onApply={handleInvoiceScan}
      scanSource={scanSource}
      onScanSourceChange={(source) => {
        setScanSource(source);
        void saveScanSource(source);
      }}
    />
  );

  const partsNeededModal = (
    <PartsRequestNeededModal
      visible={Boolean(pendingLineItem)}
      lineItemTitle={pendingLineItem?.title ?? ''}
      truckLabel={jobLabelFor(activeJob)}
      onYesPartsRequest={() => {
        if (pendingLineItem) openPartsRequest(pendingLineItem);
        setPendingLineItem(null);
      }}
      onJobOnNow={() => {
        if (pendingLineItem) void handleJobOn(pendingLineItem);
        setPendingLineItem(null);
      }}
      onJustAdd={() => setPendingLineItem(null)}
    />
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

  const closeoutModal = (
    <CloseoutLineModal
      visible={Boolean(closeoutItem)}
      item={closeoutItem}
      invoiceParts={activeJob.invoiceParts ?? []}
      identity={techIdentity}
      onClose={() => setCloseoutItemId(null)}
      onPostComment={(text) => {
        if (!closeoutItem) return;
        try {
          const comments = appendLineItemComment(closeoutItem.comments ?? [], {
            lineItemId: closeoutItem.id,
            authorId: techIdentity.authorId,
            authorName: techIdentity.authorName,
            text,
          });
          updateActiveJob({
            lineItems: activeJob.lineItems.map((line) =>
              line.id === closeoutItem.id ? { ...line, comments } : line,
            ),
          });
        } catch {
          Alert.alert('Comment required', COMMENT_REQUIRED_MESSAGE);
        }
      }}
      onAssignPart={handleAssignPart}
      onFlagUnverified={(partId) => patchInvoicePart(partId, { unverified: true })}
      onToggleCoreReturned={(partId) => {
        const part = (activeJob.invoiceParts ?? []).find((entry) => entry.id === partId);
        patchInvoicePart(partId, { coreReturned: !part?.coreReturned });
      }}
      onConfirmClose={handleConfirmCloseout}
    />
  );

  if (isTablet) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        {banner}
        <View style={styles.splitRow}>
          <ScrollView
            style={[styles.leftPane, { width: leftPaneWidth, maxWidth: 420 }]}
            contentContainerStyle={styles.paneScroll}
          >
            {summaryCard}
          </ScrollView>
          <ScrollView
            style={styles.rightPane}
            contentContainerStyle={styles.paneScroll}
            keyboardShouldPersistTaps="handled"
          >
            {lineItemsCard}
            {triageCard}
            {timeLogCard}
          </ScrollView>
        </View>
        {invoiceScanner}
        {closeoutModal}
        {partsRequestModal}
        {partsNeededModal}
        <JobSummaryModal
          visible={summaryOpen}
          job={activeJob}
          entries={timeEntries}
          requests={partsRequests}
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

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {banner}
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {summaryCard}
        {lineItemsCard}
        {triageCard}
        {timeLogCard}
      </ScrollView>
      {invoiceScanner}
      {closeoutModal}
      {partsRequestModal}
      {partsNeededModal}
      <JobSummaryModal
        visible={summaryOpen}
        job={activeJob}
        entries={timeEntries}
        requests={partsRequests}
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
  loading: { flex: 1, padding: 20, justifyContent: 'center', gap: 8 },
  scroll: { padding: 20, gap: 16, paddingBottom: 120 },
  splitRow: { flex: 1, flexDirection: 'row' },
  leftPane: {
    borderRightWidth: 1,
    borderRightColor: '#1F2937',
    backgroundColor: '#0B0F14',
  },
  rightPane: { flex: 1, backgroundColor: '#0B0F14' },
  paneScroll: { padding: 16, gap: 16, paddingBottom: 120 },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F9FAFB', fontSize: 24, fontWeight: '800' },
  techBadge: { color: '#9CA3AF', fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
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
  jobListHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  jobChipMeta: { color: '#9CA3AF', fontSize: 12 },
  lineChip: {
    backgroundColor: '#0B0F14',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 8,
  },
  lineChipSelected: {
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
  },
  lineChipTitle: { color: '#F9FAFB', fontSize: 15, fontWeight: '700' },
  lineChipTitleSelected: { color: '#6EE7B7' },
  totalText: { color: '#6EE7B7', fontSize: 16, fontWeight: '800' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  jobOnBtn: {
    backgroundColor: '#34D399',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  jobOnBtnActive: {
    backgroundColor: '#D4AF37',
  },
  jobOnBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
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
  backLink: { color: '#D4AF37', fontSize: 13, fontWeight: '600' },
  inputRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  sendBtn: {
    backgroundColor: '#D4AF37',
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 10,
  },
  sendBtnText: { color: '#0B0F14', fontWeight: '800' },
  lineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  commentRequiredBadge: {
    color: '#0B0F14',
    backgroundColor: '#F59E0B',
    fontSize: 11,
    fontWeight: '800',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  lockBadge: {
    color: '#6EE7B7',
    fontSize: 11,
    fontWeight: '800',
  },
  commentList: { gap: 8 },
  commentRow: {
    backgroundColor: '#131922',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 10,
    gap: 4,
  },
  commentMeta: { color: '#9CA3AF', fontSize: 11, fontWeight: '700' },
  commentText: { color: '#F3F4F6', fontSize: 14, lineHeight: 20 },
  commentComposer: { gap: 8 },
  multilineInput: { minHeight: 72, textAlignVertical: 'top', marginBottom: 0 },
  secondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#D4AF37', fontSize: 13, fontWeight: '700' },
  closeLineBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#34D399',
    paddingVertical: 10,
    alignItems: 'center',
  },
  closeLineBtnText: { color: '#6EE7B7', fontSize: 13, fontWeight: '800' },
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
  invoicePill: {
    color: '#0B0F14',
    backgroundColor: '#F59E0B',
    fontSize: 12,
    fontWeight: '800',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
