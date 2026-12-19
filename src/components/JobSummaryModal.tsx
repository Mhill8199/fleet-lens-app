import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { HudSettings } from '@/components/HudSettingsModal';
import {
  ToolPhotoCheckCard,
  toolCheckStatusLabel,
} from '@/components/ToolPhotoCheckCard';
import type { DriveMilesRecord } from '@/services/driveTime';
import type { DiagnosticJob } from '@/services/localJobs';
import { populatedUsageLabels, vehicleLabelFor } from '@/services/localJobs';
import { formatBuildSpecLines, hasBuildSpec } from '@/services/rpoCodes';
import type { PartsRequest } from '@/services/partsRequisition';
import {
  showsDriveTimer,
  showsQuotesAndBilling,
  usesIndependentPartsLabels,
} from '@/services/workspaceMode';
import {
  elapsedSeconds,
  formatDuration,
  type TimeEntry,
} from '@/services/timeTracker';

export type JobSummaryModalProps = {
  visible: boolean;
  job: DiagnosticJob | null;
  entries: TimeEntry[];
  requests: PartsRequest[];
  settings: HudSettings;
  driveMiles: DriveMilesRecord | null;
  techName?: string;
  onClose: () => void;
  onToolCheckCaptured?: (photoUri: string, capturedAt: string) => void;
};

function hoursFromSeconds(seconds: number): number {
  return seconds / 3600;
}

function money(value: number): string {
  return `$${value.toFixed(2)}`;
}

export function buildJobSummaryText(input: {
  job: DiagnosticJob;
  entries: TimeEntry[];
  requests: PartsRequest[];
  settings: HudSettings;
  driveMiles: DriveMilesRecord | null;
  techName?: string;
  nowMs?: number;
}): string {
  const nowMs = input.nowMs ?? Date.now();
  const jobEntries = input.entries.filter((entry) => entry.jobId === input.job.id);
  const diagnostics = jobEntries
    .filter((entry) => (entry.laborStatus ?? 'repair') === 'diagnostics')
    .reduce((sum, entry) => sum + elapsedSeconds(entry, nowMs), 0);
  const repair = jobEntries
    .filter((entry) => (entry.laborStatus ?? 'repair') === 'repair')
    .reduce((sum, entry) => sum + elapsedSeconds(entry, nowMs), 0);
  const waiting = jobEntries
    .filter((entry) => entry.laborStatus === 'waiting_parts')
    .reduce((sum, entry) => sum + elapsedSeconds(entry, nowMs), 0);
  const travel = jobEntries
    .filter((entry) => entry.laborStatus === 'travel')
    .reduce((sum, entry) => sum + elapsedSeconds(entry, nowMs), 0);
  const travelSeconds = input.driveMiles?.roundTrip ? travel * 2 : travel;
  const laborBillable =
    hoursFromSeconds(diagnostics + repair) * input.settings.hourlyRate;
  const travelBillable =
    hoursFromSeconds(travelSeconds) * input.settings.travelRate;
  const miles = input.driveMiles?.miles ?? 0;
  const independentParts = usesIndependentPartsLabels(input.settings.workspaceMode);
  const includeDrive = showsDriveTimer(input.settings.workspaceMode);
  const includeBilling = showsQuotesAndBilling(input.settings.workspaceMode);
  const assignedParts = input.job.lineItems.flatMap((item) => item.parts ?? []);
  const partsLines = [
    ...assignedParts.map((part) => `${part.quantity} × ${part.description}`),
    ...input.requests
      .filter((request) => request.jobId === input.job.id)
      .map((request) => `${request.quantity} × ${request.description}`),
  ];

  const signerLabel =
    input.settings.workspaceMode === 'gearhead' ? 'Builder' : 'Technician';
  const lines = [
    `Fleet Lens Job Summary`,
    vehicleLabelFor(input.job),
    `VIN/ESN: ${input.job.vin || input.job.esn || input.job.esnVin || '—'}`,
  ];
  const usage = populatedUsageLabels(input.job);
  if (usage.length) {
    lines.push(usage.join(' • '));
  }
  if (hasBuildSpec(input.job.buildSpec, input.job.rpoCodes)) {
    lines.push('', 'Build / Parts Spec');
    const specLines = formatBuildSpecLines(input.job.buildSpec);
    if (specLines.length) lines.push(...specLines);
    if (input.job.rpoCodes.length) {
      lines.push(`Data codes: ${input.job.rpoCodes.join(', ')}`);
    }
  }
  if (input.techName?.trim()) {
    lines.push(`${signerLabel}: ${input.techName.trim()}`);
  }
  lines.push(
    '',
    `Labor`,
    `Diagnostics: ${formatDuration(diagnostics)}`,
    `Repair: ${formatDuration(repair)}`,
  );

  if (includeBilling) {
    lines.push(
      `Billable labor: ${money(laborBillable)} @ ${money(input.settings.hourlyRate)}/hr`,
    );
  }

  lines.push(`Waiting on Parts (non-billable): ${formatDuration(waiting)}`);

  if (includeDrive) {
    lines.push(
      '',
      `Drive Time`,
      `Travel: ${formatDuration(travelSeconds)}${input.driveMiles?.roundTrip ? ' (round trip ×2)' : ''}`,
    );
    if (includeBilling) {
      lines.push(
        `Travel billable: ${money(travelBillable)} @ ${money(input.settings.travelRate)}/hr`,
      );
    }
    lines.push(miles ? `Miles: ${miles}` : 'Miles: —');
  }

  lines.push(
    '',
    independentParts ? 'Parts to Buy / Order' : 'Parts',
    partsLines.length ? partsLines.join('\n') : 'None',
  );

  if (includeBilling) {
    const total = includeDrive ? laborBillable + travelBillable : laborBillable;
    lines.push('', `Total: ${money(total)}`);
  }

  lines.push('', `Tool check: ${toolCheckStatusLabel(input.job.toolCheckPhotoUri)}`);
  if (input.job.toolCheckCapturedAt) {
    lines.push(`Verified ${new Date(input.job.toolCheckCapturedAt).toLocaleString()}`);
  }

  return lines.join('\n');
}

export function JobSummaryModal({
  visible,
  job,
  entries,
  requests,
  settings,
  driveMiles,
  techName,
  onClose,
  onToolCheckCaptured,
}: JobSummaryModalProps) {
  const summary = useMemo(() => {
    if (!job) return '';
    return buildJobSummaryText({
      job,
      entries,
      requests,
      settings,
      driveMiles,
      techName,
    });
  }, [job, entries, requests, settings, driveMiles, techName]);

  const handleShare = async () => {
    if (!summary) return;
    await Share.share({ message: summary, title: 'Job Summary' });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {visible && job ? (
        <View style={styles.backdrop}>
          <Pressable style={styles.backdropHit} onPress={onClose} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View>
                <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
                <Text style={styles.title}>Quote / Billing Summary</Text>
              </View>
              <Pressable onPress={onClose}>
                <Text style={styles.closeLink}>Close</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.scroll}>
              <Text style={styles.body}>{summary}</Text>
              {onToolCheckCaptured ? (
                <ToolPhotoCheckCard
                  photoUri={job.toolCheckPhotoUri}
                  capturedAt={job.toolCheckCapturedAt}
                  onCaptured={onToolCheckCaptured}
                />
              ) : null}
              <Pressable style={styles.primaryBtn} onPress={() => void handleShare()}>
                <Text style={styles.primaryBtnText}>Copy / Share Summary</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 8, 0.72)',
    justifyContent: 'flex-end',
  },
  backdropHit: { flex: 1 },
  sheet: {
    backgroundColor: '#0B0F14',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: '#1F2937',
    maxHeight: '92%',
    paddingBottom: 20,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#374151',
    marginTop: 10,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F9FAFB', fontSize: 22, fontWeight: '800', marginTop: 4 },
  closeLink: { color: '#D4AF37', fontSize: 15, fontWeight: '700', marginTop: 10 },
  scroll: { paddingHorizontal: 20, paddingBottom: 16, gap: 12 },
  body: { color: '#F3F4F6', fontSize: 14, lineHeight: 22 },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
});
