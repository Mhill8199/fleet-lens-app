import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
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

import { BuildSpecCard } from '@/components/BuildSpecCard';
import { CameraScannerModal } from '@/components/CameraScannerModal';
import { useResponsive } from '@/hooks/useResponsive';
import {
  composeLockIdentity,
  composeVehicleYmm,
  createBlankJob,
  loadJobStore,
  saveJobStore,
  vehicleLabelFor,
} from '@/services/localJobs';
import { buildSpecFromCodes, parseRpoCodes, type BuildSpec } from '@/services/rpoCodes';
import {
  DEFAULT_SCAN_SOURCE,
  loadScanSource,
  saveScanSource,
  type ScanSource,
} from '@/services/scanPreferences';
import { jobOn } from '@/services/timeTracker';
import type { ParsedScanResult } from '@/utils/scanParser';

export default function NewWorkOrderScreen() {
  const { width } = useResponsive();
  const compactUsage = width < 420;
  const [year, setYear] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [mileage, setMileage] = useState('');
  const [engineHours, setEngineHours] = useState('');
  const [ptoHours, setPtoHours] = useState('');
  const [vin, setVin] = useState('');
  const [esn, setEsn] = useState('');
  const [engineModel, setEngineModel] = useState('');
  const [complaint, setComplaint] = useState('');
  const [rpoCodes, setRpoCodes] = useState<string[]>([]);
  const [rpoRawText, setRpoRawText] = useState('');
  const [buildSpec, setBuildSpec] = useState<BuildSpec>(buildSpecFromCodes([]));
  const [stickerPhotoUri, setStickerPhotoUri] = useState<string | undefined>();
  const [stickerCapturedAt, setStickerCapturedAt] = useState<string | undefined>();
  const [scanSource, setScanSource] = useState<ScanSource>(DEFAULT_SCAN_SOURCE);
  const [vinScannerOpen, setVinScannerOpen] = useState(false);
  const [stickerScannerOpen, setStickerScannerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void loadScanSource().then(setScanSource);
  }, []);

  const handleScanSourceChange = (source: ScanSource) => {
    setScanSource(source);
    void saveScanSource(source);
  };

  const applyVinScan = (result: ParsedScanResult) => {
    if (result.year?.trim()) setYear(result.year.trim());
    if (result.make?.trim()) setMake(result.make.trim());
    if (result.model?.trim()) setModel(result.model.trim());
    if (result.vin?.trim()) setVin(result.vin.trim().toUpperCase());
    if (result.esn?.trim()) setEsn(result.esn.trim());
    if (result.engineModel?.trim()) setEngineModel(result.engineModel.trim());
    if (result.mileage?.trim()) {
      const scanned = result.mileage.trim();
      if (/\b(?:hrs?|hours|hour meter)\b/i.test(result.rawText) && !/\b(?:mi|miles|odometer|mileage)\b/i.test(result.rawText)) {
        setEngineHours(scanned.replace(/[^\d.]/g, '') || scanned);
      } else {
        setMileage(scanned.replace(/[^\d.]/g, '') || scanned);
      }
    }
    if (result.complaint?.trim() && !complaint.trim()) setComplaint(result.complaint.trim());
    setVinScannerOpen(false);
  };

  const applyRpoCodes = (codes: string[], rawText: string, photoUri?: string) => {
    const nextCodes = parseRpoCodes(codes.join(' ') || rawText);
    setRpoCodes(nextCodes);
    setRpoRawText(rawText.trim() || nextCodes.join(' '));
    setBuildSpec(buildSpecFromCodes(nextCodes));
    if (photoUri) {
      setStickerPhotoUri(photoUri);
      setStickerCapturedAt(new Date().toISOString());
    }
  };

  const handleCreate = async () => {
    const cleanedComplaint = complaint.trim();
    if (!cleanedComplaint) {
      Alert.alert('Complaint required', 'Enter the complaint or concern before starting the work order.');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const blank = createBlankJob();
      const nextVin = vin.trim().toUpperCase();
      const nextEsn = esn.trim();
      const job = {
        ...blank,
        year: year.trim(),
        make: make.trim(),
        model: model.trim(),
        vehicleYmm: composeVehicleYmm(year, make, model),
        vin: nextVin,
        esn: nextEsn,
        esnVin: composeLockIdentity(nextVin, nextEsn, ''),
        engineModel: engineModel.trim(),
        mileage: mileage.trim(),
        engineHours: engineHours.trim(),
        ptoHours: ptoHours.trim(),
        complaint: cleanedComplaint,
        rpoCodes,
        rpoRawText,
        buildSpec,
        buildStickerPhotoUri: stickerPhotoUri,
        buildStickerCapturedAt: stickerCapturedAt,
        status: 'open' as const,
        createdAt: now,
        updatedAt: now,
      };
      const store = await loadJobStore();
      await saveJobStore({
        activeJobId: job.id,
        jobs: [job, ...store.jobs.filter((item) => item.id !== job.id)],
      });
      await jobOn({
        jobId: job.id,
        jobLabel: vehicleLabelFor(job),
        laborStatus: 'diagnostics',
        timeType: 'billable',
      });
      router.replace('/workorder');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
        <Text style={styles.title}>New Work Order</Text>
        <Text style={styles.subtitle}>
          Capture the VIN and optional data sticker here, or enter the chassis by hand.
          This is the only intake screen for scan capture.
        </Text>

        <TouchableOpacity
          style={styles.scanBtn}
          onPress={() => setVinScannerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Take photo of VIN"
        >
          <Text style={styles.scanBtnText}>Take Photo of VIN</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.scanBtn}
          onPress={() => setStickerScannerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Take photo of RPO or data sticker"
        >
          <Text style={styles.scanBtnText}>Take Photo of RPO / Data Sticker</Text>
        </TouchableOpacity>
        <Text style={styles.hint}>RPO / data sticker capture is optional.</Text>

        {rpoCodes.length > 0 || stickerPhotoUri ? (
          <BuildSpecCard
            codes={rpoCodes}
            spec={buildSpec}
            photoUri={stickerPhotoUri}
            capturedAt={stickerCapturedAt}
            editable
            onSaveCodes={(codes, rawText) => applyRpoCodes(codes, rawText)}
          />
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Manual fallback</Text>
          <View style={styles.ymmRow}>
            <View style={styles.ymmField}>
              <Text style={styles.label}>Year</Text>
              <TextInput
                style={[styles.input, styles.glovedInput]}
                value={year}
                onChangeText={setYear}
                placeholder="2019"
                placeholderTextColor="#6B7280"
                keyboardType="numeric"
              />
            </View>
            <View style={styles.ymmField}>
              <Text style={styles.label}>Make</Text>
              <TextInput
                style={[styles.input, styles.glovedInput]}
                value={make}
                onChangeText={setMake}
                placeholder="Kenworth"
                placeholderTextColor="#6B7280"
              />
            </View>
            <View style={styles.ymmField}>
              <Text style={styles.label}>Model</Text>
              <TextInput
                style={[styles.input, styles.glovedInput]}
                value={model}
                onChangeText={setModel}
                placeholder="T880"
                placeholderTextColor="#6B7280"
              />
            </View>
          </View>

          <View style={[styles.usageRow, compactUsage && styles.usageRowNarrow]}>
            <View style={[styles.usageField, compactUsage && styles.usageFieldHalf]}>
              <Text style={styles.label}>Mileage</Text>
              <TextInput
                style={[styles.input, styles.glovedInput]}
                value={mileage}
                onChangeText={setMileage}
                placeholder="e.g., 412887"
                placeholderTextColor="#6B7280"
                keyboardType="numeric"
              />
              <Text style={styles.unitHint}>mi</Text>
            </View>
            <View style={[styles.usageField, compactUsage && styles.usageFieldHalf]}>
              <Text style={styles.label}>Engine Hours</Text>
              <TextInput
                style={[styles.input, styles.glovedInput]}
                value={engineHours}
                onChangeText={setEngineHours}
                placeholder="e.g., 12840"
                placeholderTextColor="#6B7280"
                keyboardType="numeric"
              />
              <Text style={styles.unitHint}>hrs</Text>
            </View>
            <View style={[styles.usageField, compactUsage && styles.usageFieldFull]}>
              <Text style={styles.label}>PTO Hours (optional)</Text>
              <TextInput
                style={[styles.input, styles.glovedInput]}
                value={ptoHours}
                onChangeText={setPtoHours}
                placeholder="e.g., 1420"
                placeholderTextColor="#6B7280"
                keyboardType="numeric"
              />
              <Text style={styles.unitHint}>hrs</Text>
            </View>
          </View>

          <Text style={styles.label}>VIN</Text>
          <TextInput
            style={[styles.input, styles.glovedInput]}
            value={vin}
            onChangeText={setVin}
            placeholder="1XKAD49X1KJ211847"
            placeholderTextColor="#6B7280"
            autoCapitalize="characters"
          />

          <Text style={styles.label}>Engine Serial Number (ESN) — optional</Text>
          <TextInput
            style={[styles.input, styles.glovedInput]}
            value={esn}
            onChangeText={setEsn}
            placeholder="80123456"
            placeholderTextColor="#6B7280"
            autoCapitalize="characters"
          />

          <Text style={styles.label}>Complaint / Concern</Text>
          <TextInput
            style={[styles.input, styles.multilineInput]}
            value={complaint}
            onChangeText={setComplaint}
            placeholder="Check engine lamp on. Loss of power on grade."
            placeholderTextColor="#6B7280"
            multiline
          />
        </View>

        <TouchableOpacity
          style={[styles.primaryBtn, saving && styles.primaryBtnDisabled]}
          onPress={() => void handleCreate()}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Create and start work order"
        >
          <Text style={styles.primaryBtnText}>
            {saving ? 'Starting…' : 'Create & Start Work Order'}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <CameraScannerModal
        visible={vinScannerOpen}
        onClose={() => setVinScannerOpen(false)}
        onApply={applyVinScan}
        scanSource={scanSource}
        onScanSourceChange={handleScanSourceChange}
        scanPurpose="identity"
      />
      <CameraScannerModal
        visible={stickerScannerOpen}
        onClose={() => setStickerScannerOpen(false)}
        onApply={(result) => {
          applyRpoCodes(result.rpoCodes ?? [], result.rawText, result.photoUri);
          setStickerScannerOpen(false);
        }}
        scanSource={scanSource}
        onScanSourceChange={handleScanSourceChange}
        scanPurpose="build_sticker"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  scroll: { padding: 20, gap: 14, paddingBottom: 120 },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F9FAFB', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#9CA3AF', fontSize: 14, lineHeight: 20 },
  hint: { color: '#9CA3AF', fontSize: 12 },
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
    marginBottom: 8,
    fontSize: 15,
  },
  glovedInput: { minHeight: 52, fontSize: 18, paddingVertical: 14 },
  ymmRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  ymmField: { flexGrow: 1, flexBasis: 96, minWidth: 96 },
  usageRow: { flexDirection: 'row', gap: 10 },
  usageRowNarrow: { flexWrap: 'wrap' },
  usageField: { flex: 1, minWidth: 96 },
  usageFieldHalf: { flexBasis: '47%', flexGrow: 1 },
  usageFieldFull: { flexBasis: '100%' },
  unitHint: { color: '#9CA3AF', fontSize: 12, marginTop: -4, marginBottom: 8 },
  multilineInput: { minHeight: 96, textAlignVertical: 'top' },
  scanBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanBtnText: { color: '#6EE7B7', fontSize: 15, fontWeight: '800', textAlign: 'center' },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    minHeight: 56,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: { opacity: 0.7 },
  primaryBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
});
