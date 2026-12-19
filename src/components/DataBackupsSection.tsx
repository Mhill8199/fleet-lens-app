import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  availableTaxYears,
  exportFullBackup,
  exportTaxSummary,
  printWorkOrderSummary,
  readBackupFromPicker,
  restoreBackup,
  type FleetLensBackup,
  type RestoreMode,
  type TaxPeriodFilter,
  type TaxPeriodMode,
} from '@/services/dataBackup';
import {
  loadJobStore,
  vehicleLabelFor,
  type DiagnosticJob,
} from '@/services/localJobs';

type DataBackupsSectionProps = {
  onRestored?: () => void;
};

const PERIOD_OPTIONS: { value: TaxPeriodMode; label: string }[] = [
  { value: 'all', label: 'All Time' },
  { value: 'year', label: 'Tax Year' },
  { value: 'quarter', label: 'Quarter' },
];

const QUARTERS: (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];

export function DataBackupsSection({ onRestored }: DataBackupsSectionProps) {
  const now = useMemo(() => new Date(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [jobs, setJobs] = useState<DiagnosticJob[]>([]);
  const [period, setPeriod] = useState<TaxPeriodFilter>({
    mode: 'all',
    year: now.getFullYear(),
    quarter: (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4,
  });
  const [printJobId, setPrintJobId] = useState('');
  const [pendingBackup, setPendingBackup] = useState<FleetLensBackup | null>(null);

  const refreshJobs = useCallback(async () => {
    const store = await loadJobStore();
    setJobs(store.jobs);
    setPrintJobId((current) => current || store.jobs[0]?.id || '');
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshJobs();
    }, [refreshJobs]),
  );

  const years = useMemo(() => availableTaxYears(jobs), [jobs]);

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError('');
    setStatus('');
    try {
      await work();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };

  const handleExportBackup = () =>
    run('backup', async () => {
      const filename = await exportFullBackup();
      setStatus(`Saved ${filename}`);
    });

  const handlePickRestore = () =>
    run('restore-pick', async () => {
      const backup = await readBackupFromPicker();
      if (!backup) return;
      setPendingBackup(backup);
      setStatus(
        `Backup from ${new Date(backup.exportedAt).toLocaleString()} • ${backup.workOrders.length} work order${backup.workOrders.length === 1 ? '' : 's'}`,
      );
    });

  const handleConfirmRestore = (mode: RestoreMode) =>
    run('restore', async () => {
      if (!pendingBackup) return;
      await restoreBackup(pendingBackup, mode);
      setPendingBackup(null);
      await refreshJobs();
      onRestored?.();
      setStatus(
        mode === 'merge'
          ? 'Backup merged with local records.'
          : 'Local records replaced from backup.',
      );
    });

  const handleExportCsv = () =>
    run('csv', async () => {
      const filename = await exportTaxSummary(period);
      setStatus(`Saved ${filename}`);
    });

  const handlePrint = () =>
    run('print', async () => {
      if (!printJobId) {
        throw new Error('Choose a work order to print.');
      }
      await printWorkOrderSummary(printJobId);
      setStatus('Print summary ready.');
    });

  return (
    <View style={styles.card}>
      <Text style={styles.sectionLabel}>Data & Backups</Text>
      <Text style={styles.sectionHint}>
        Export a full JSON backup, a tax CSV, or a printable work order summary.
        Restore can merge newer records or replace what is on this device.
      </Text>

      <Pressable
        onPress={() => void handleExportBackup()}
        style={styles.primaryBtn}
        disabled={Boolean(busy)}
        accessibilityRole="button"
        accessibilityLabel="Export full backup JSON"
      >
        <Text style={styles.primaryBtnText}>Export Full Backup (JSON)</Text>
      </Pressable>

      <Pressable
        onPress={() => void handlePickRestore()}
        style={styles.secondaryBtn}
        disabled={Boolean(busy)}
        accessibilityRole="button"
        accessibilityLabel="Restore from backup JSON"
      >
        <Text style={styles.secondaryBtnText}>Restore from Backup (JSON)</Text>
      </Pressable>

      {pendingBackup ? (
        <View style={styles.confirmBox}>
          <Text style={styles.confirmTitle}>Restore this backup?</Text>
          <Text style={styles.sectionHint}>
            Merge keeps local records and updates matching IDs when the backup
            copy is newer. Replace overwrites work orders, logs, and workspace
            settings on this device.
          </Text>
          <Pressable
            onPress={() => void handleConfirmRestore('merge')}
            style={styles.secondaryBtn}
            disabled={Boolean(busy)}
            accessibilityRole="button"
            accessibilityLabel="Merge backup with local records"
          >
            <Text style={styles.secondaryBtnText}>Merge with local records</Text>
          </Pressable>
          <Pressable
            onPress={() => void handleConfirmRestore('replace')}
            style={styles.dangerBtn}
            disabled={Boolean(busy)}
            accessibilityRole="button"
            accessibilityLabel="Replace local records from backup"
          >
            <Text style={styles.dangerBtnText}>Replace local records</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setPendingBackup(null);
              setStatus('');
            }}
            style={styles.ghostBtn}
            accessibilityRole="button"
            accessibilityLabel="Cancel restore"
          >
            <Text style={styles.ghostBtnText}>Cancel</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={styles.subLabel}>Export Tax Summary (CSV)</Text>
      <View style={styles.chipRow}>
        {PERIOD_OPTIONS.map((option) => {
          const selected = period.mode === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => setPeriod((prev) => ({ ...prev, mode: option.value }))}
              style={[styles.chip, selected && styles.chipSelected]}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {period.mode !== 'all' ? (
        <View style={styles.chipRow}>
          {years.map((year) => {
            const selected = period.year === year;
            return (
              <Pressable
                key={year}
                onPress={() => setPeriod((prev) => ({ ...prev, year }))}
                style={[styles.chip, selected && styles.chipSelected]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                  {year}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {period.mode === 'quarter' ? (
        <View style={styles.chipRow}>
          {QUARTERS.map((quarter) => {
            const selected = period.quarter === quarter;
            return (
              <Pressable
                key={quarter}
                onPress={() => setPeriod((prev) => ({ ...prev, quarter }))}
                style={[styles.chip, selected && styles.chipSelected]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                  Q{quarter}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <Pressable
        onPress={() => void handleExportCsv()}
        style={styles.primaryBtn}
        disabled={Boolean(busy)}
        accessibilityRole="button"
        accessibilityLabel="Export tax summary CSV"
      >
        <Text style={styles.primaryBtnText}>Export Tax Summary (CSV)</Text>
      </Pressable>

      <Text style={styles.subLabel}>Print / Save PDF Summary</Text>
      {jobs.length === 0 ? (
        <Text style={styles.sectionHint}>No work orders on this device yet.</Text>
      ) : (
        <View style={styles.jobList}>
          {jobs.map((job) => {
            const selected = printJobId === job.id;
            return (
              <Pressable
                key={job.id}
                onPress={() => setPrintJobId(job.id)}
                style={[styles.jobChoice, selected && styles.jobChoiceSelected]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.jobChoiceLabel, selected && styles.jobChoiceLabelSelected]}>
                  {vehicleLabelFor(job)}
                </Text>
                <Text style={styles.jobChoiceMeta}>{job.id}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Pressable
        onPress={() => void handlePrint()}
        style={styles.secondaryBtn}
        disabled={Boolean(busy) || !printJobId}
        accessibilityRole="button"
        accessibilityLabel="Print or save PDF summary"
      >
        <Text style={styles.secondaryBtnText}>Print / Save PDF Summary</Text>
      </Pressable>

      {busy ? <ActivityIndicator color="#D4AF37" /> : null}
      {status ? <Text style={styles.status}>{status}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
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
    gap: 12,
  },
  sectionLabel: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  subLabel: {
    color: '#D4AF37',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 4,
  },
  sectionHint: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 18,
  },
  primaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#D4AF37',
  },
  primaryBtnText: {
    color: '#0B0F14',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
  },
  secondaryBtnText: {
    color: '#6EE7B7',
    fontSize: 15,
    fontWeight: '800',
  },
  dangerBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EF4444',
    backgroundColor: '#1C0B0B',
  },
  dangerBtnText: {
    color: '#FCA5A5',
    fontSize: 15,
    fontWeight: '800',
  },
  ghostBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: 12,
  },
  ghostBtnText: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '700',
  },
  confirmBox: {
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  confirmTitle: {
    color: '#D4AF37',
    fontSize: 15,
    fontWeight: '800',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#0B0F14',
    justifyContent: 'center',
  },
  chipSelected: {
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
  },
  chipLabel: {
    color: '#D1D5DB',
    fontSize: 13,
    fontWeight: '700',
  },
  chipLabelSelected: {
    color: '#6EE7B7',
  },
  jobList: {
    gap: 8,
  },
  jobChoice: {
    padding: 12,
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#0B0F14',
    gap: 4,
  },
  jobChoiceSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  jobChoiceLabel: {
    color: '#F3F4F6',
    fontSize: 15,
    fontWeight: '700',
  },
  jobChoiceLabelSelected: {
    color: '#D4AF37',
  },
  jobChoiceMeta: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  status: {
    color: '#6EE7B7',
    fontSize: 13,
    fontWeight: '700',
  },
  error: {
    color: '#FCA5A5',
    fontSize: 13,
    fontWeight: '700',
  },
});
