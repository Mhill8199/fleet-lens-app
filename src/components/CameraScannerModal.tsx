import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DEFAULT_SCAN_SOURCE,
  SCAN_SOURCE_OPTIONS,
  type ScanSource,
} from '@/services/scanPreferences';
import { decodeRpoCodes, formatDecodedCode } from '@/services/rpoCodes';
import {
  parseScanText,
  SAMPLE_ESN_SCAN_TEXT,
  SAMPLE_RPO_STICKER_SCAN_TEXT,
  SAMPLE_VENDOR_INVOICE_SCAN_TEXT,
  SAMPLE_VIN_SCAN_TEXT,
  SAMPLE_WORK_ORDER_SCAN_TEXT,
  type ParsedScanResult,
  type ScanMode,
} from '@/utils/scanParser';

export type ScanPurpose = 'identity' | 'general' | 'build_sticker';

export type CameraScannerModalProps = {
  visible: boolean;
  onClose: () => void;
  onApply: (result: ParsedScanResult) => void;
  scanSource?: ScanSource;
  onScanSourceChange?: (source: ScanSource) => void;
  scanPurpose?: ScanPurpose;
};

const EMPTY_RESULT: ParsedScanResult = { rawText: '' };

function sampleTextFor(mode: ScanMode): string {
  if (mode === 'vin') return SAMPLE_VIN_SCAN_TEXT;
  if (mode === 'esn') return SAMPLE_ESN_SCAN_TEXT;
  if (mode === 'parts_invoice') return SAMPLE_VENDOR_INVOICE_SCAN_TEXT;
  if (mode === 'rpo_codes') return SAMPLE_RPO_STICKER_SCAN_TEXT;
  return SAMPLE_WORK_ORDER_SCAN_TEXT;
}

function statusForSource(source: ScanSource, purpose: ScanPurpose): string {
  if (source === 'smart_glasses') {
    return 'Toolbox Mode is waiting for a glasses capture.';
  }
  if (purpose === 'build_sticker') {
    if (source === 'photo_import') {
      return 'Pick an existing photo of the glove box, door jamb, or spare-tire-well build sticker.';
    }
    return 'Align the glove box, door jamb, or spare-tire-well build sticker inside the reticle.';
  }
  if (purpose === 'identity') {
    if (source === 'photo_import') {
      return 'Pick an existing photo of the VIN plate, engine serial plate, or dash mileage / hours.';
    }
    return 'Align the VIN plate, ESN plate, or dash mileage / hours inside the reticle.';
  }
  if (source === 'photo_import') {
    return 'Pick an existing photo of the VIN plate, work order, or parts invoice.';
  }
  return 'Align the VIN plate, work order, or parts invoice inside the reticle.';
}

export function CameraScannerModal({
  visible,
  onClose,
  onApply,
  scanSource,
  onScanSourceChange,
  scanPurpose = 'general',
}: CameraScannerModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      {visible ? (
        <CameraScannerSheet
          onClose={onClose}
          onApply={onApply}
          scanSource={scanSource}
          onScanSourceChange={onScanSourceChange}
          scanPurpose={scanPurpose}
        />
      ) : null}
    </Modal>
  );
}

function CameraScannerSheet({
  onClose,
  onApply,
  scanSource,
  onScanSourceChange,
  scanPurpose = 'general',
}: Omit<CameraScannerModalProps, 'visible'>) {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [source, setSource] = useState<ScanSource>(
    scanSource ?? DEFAULT_SCAN_SOURCE,
  );
  const [mode, setMode] = useState<ScanMode>(
    scanPurpose === 'build_sticker' ? 'rpo_codes' : 'vin',
  );
  const [torchOn, setTorchOn] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [availableText, setAvailableText] = useState('');
  const [parsed, setParsed] = useState<ParsedScanResult | null>(null);
  const [audioConfirmation, setAudioConfirmation] = useState<string | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState(() =>
    statusForSource(scanSource ?? DEFAULT_SCAN_SOURCE, scanPurpose),
  );

  const review = parsed ?? EMPTY_RESULT;

  const applyParsedText = (text: string, nextMode: ScanMode = mode) => {
    const next = parseScanText(text, nextMode);
    setAvailableText(next.rawText);
    setParsed(next);
    setStatusMessage('Review the extracted fields, then apply them to the job.');
  };

  const handleSourceChange = (nextSource: ScanSource) => {
    setSource(nextSource);
    onScanSourceChange?.(nextSource);
    setPhotoUri(null);
    setCameraReady(false);
    setTorchOn(false);
    setAudioConfirmation(null);
    setStatusMessage(statusForSource(nextSource, scanPurpose));
  };

  const handleModeChange = (nextMode: ScanMode) => {
    setMode(nextMode);
    if (availableText) {
      applyParsedText(availableText, nextMode);
    }
  };

  const handleSimulateScan = () => {
    applyParsedText(sampleTextFor(mode), mode);
    setAudioConfirmation(null);
    setStatusMessage(
      'Simulated Expo Go scan complete. Edit any field before applying.',
    );
  };

  const handleSimulateGlassesCapture = () => {
    const sample = sampleTextFor(mode);
    applyParsedText(sample, mode);
    const confirmation =
      mode === 'vin'
        ? 'Glasses audio: VIN capture received. Plate text parsed for review.'
        : mode === 'esn'
          ? 'Glasses audio: ESN capture received. Engine plate text parsed for review.'
          : mode === 'parts_invoice'
            ? 'Glasses audio: Parts invoice capture received. Vendor lines parsed for review.'
            : mode === 'rpo_codes'
              ? 'Glasses audio: Build sticker capture received. RPO codes parsed for review.'
              : 'Glasses audio: Work order capture received. Ticket text parsed for review.';
    setAudioConfirmation(confirmation);
    setStatusMessage(
      'Simulated glasses capture complete. Edit any field before applying.',
    );
  };

  const handleImportedPhoto = (uri: string | null, simulated: boolean) => {
    if (uri) {
      setPhotoUri(uri);
    }

    if (availableText.trim()) {
      applyParsedText(availableText, mode);
      setStatusMessage(
        simulated
          ? 'Simulated photo import complete. Review the parsed fields.'
          : 'Photo imported. Parsed any available text for review.',
      );
      return;
    }

        setParsed({ rawText: '' });
        setStatusMessage(
          scanPurpose === 'build_sticker'
            ? simulated
              ? 'Simulated photo import. Expo Go cannot OCR the sticker, so use Simulate Scan or paste the codes below.'
              : 'Photo imported. Expo Go cannot OCR the sticker, so use Simulate Scan or paste the codes below.'
            : simulated
              ? 'Simulated photo import. Expo Go cannot OCR the image, so use Simulate Scan or type the plate text below.'
              : 'Photo imported. Expo Go cannot OCR the image, so use Simulate Scan or type the plate text below.',
        );
  };

  const handlePickPhoto = async () => {
    if (pickingPhoto) return;

    setPickingPhoto(true);
    try {
      const permissionResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        setStatusMessage(
          scanPurpose === 'build_sticker'
            ? 'Photo library access is needed to import a build sticker photo. Simulate Photo Import still works in Expo Go.'
            : scanPurpose === 'identity'
              ? 'Photo library access is needed to import a VIN or ESN plate photo. Simulate Photo Import still works in Expo Go.'
              : 'Photo library access is needed to import a VIN plate or work order photo. Simulate Photo Import still works in Expo Go.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });

      if (result.canceled || !result.assets[0]?.uri) {
        setStatusMessage('Photo import canceled. Pick another photo when ready.');
        return;
      }

      handleImportedPhoto(result.assets[0].uri, false);
    } catch {
      setStatusMessage(
        'Photo import failed. Use Simulate Photo Import to test parsing in Expo Go.',
      );
    } finally {
      setPickingPhoto(false);
    }
  };

  const handleSimulatePhotoImport = () => {
    handleImportedPhoto(null, true);
    applyParsedText(sampleTextFor(mode), mode);
    setStatusMessage(
      'Simulated Expo Go photo import complete. Edit any field before applying.',
    );
  };

  const handleCapture = async () => {
    if (!cameraRef.current || !cameraReady || capturing) return;

    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        shutterSound: false,
      });
      if (photo?.uri) {
        setPhotoUri(photo.uri);
      }

      if (availableText.trim()) {
        applyParsedText(availableText, mode);
        setStatusMessage(
          'Photo captured. Parsed any barcode or available text for review.',
        );
      } else {
        setParsed({ rawText: '' });
        setStatusMessage(
          scanPurpose === 'build_sticker'
            ? 'Photo captured. Expo Go cannot OCR the sticker, so use Simulate Scan or paste the codes below.'
            : 'Photo captured. Expo Go cannot OCR the image, so use Simulate Scan or type the plate text below.',
        );
      }
    } catch {
      setStatusMessage(
        'Camera capture failed. Use Simulate Scan to test parsing in Expo Go.',
      );
    } finally {
      setCapturing(false);
    }
  };

  const updateField = (key: keyof ParsedScanResult, value: string) => {
    setParsed((prev) => ({
      ...(prev ?? EMPTY_RESULT),
      [key]: value,
    }));
  };

  const handleApply = () => {
    const rawText = review.rawText || availableText;
    const parsedForApply =
      scanPurpose === 'build_sticker' && !(review.rpoCodes ?? []).length && rawText.trim()
        ? parseScanText(rawText, 'rpo_codes')
        : review;
    onApply({
      ...parsedForApply,
      rawText,
      ...(photoUri ? { photoUri } : {}),
    });
  };

  const permissionGranted = Boolean(permission?.granted);
  const isPhoneCamera = source === 'phone_camera';
  const isSmartGlasses = source === 'smart_glasses';
  const isPhotoImport = source === 'photo_import';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.title}>
            {scanPurpose === 'build_sticker'
              ? 'Scan Data Sticker / RPO Codes'
              : scanPurpose === 'identity'
                ? 'Scan VIN / ESN'
                : 'Scan VIN / Work Order / Invoice'}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close camera scanner"
        >
          <Text style={styles.closeLink}>Close</Text>
        </Pressable>
      </View>

      <View style={styles.sourceRow}>
        {SCAN_SOURCE_OPTIONS.map((option) => {
          const selected = source === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => handleSourceChange(option.id)}
              style={[styles.sourcePill, selected && styles.sourcePillSelected]}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Scan source ${option.label}`}
            >
              <Text
                style={[
                  styles.sourcePillText,
                  selected && styles.sourcePillTextSelected,
                ]}
              >
                {option.shortLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.modeRow}>
        {scanPurpose === 'build_sticker' ? (
          <ModeChip
            label="Build Sticker"
            selected={mode === 'rpo_codes'}
            onPress={() => handleModeChange('rpo_codes')}
          />
        ) : (
          <>
            <ModeChip
              label="VIN Plate"
              selected={mode === 'vin'}
              onPress={() => handleModeChange('vin')}
            />
            {scanPurpose === 'identity' ? (
              <ModeChip
                label="ESN Plate"
                selected={mode === 'esn'}
                onPress={() => handleModeChange('esn')}
              />
            ) : (
              <>
                <ModeChip
                  label="Work Order"
                  selected={mode === 'work_order'}
                  onPress={() => handleModeChange('work_order')}
                />
                <ModeChip
                  label="Parts Invoice"
                  selected={mode === 'parts_invoice'}
                  onPress={() => handleModeChange('parts_invoice')}
                />
              </>
            )}
          </>
        )}
        {isPhoneCamera ? (
          <Pressable
            style={[styles.torchBtn, torchOn && styles.torchBtnOn]}
            onPress={() => setTorchOn((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel="Toggle flashlight"
          >
            <Text style={[styles.torchBtnText, torchOn && styles.torchBtnTextOn]}>
              {torchOn ? 'Torch On' : 'Torch'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.previewWrap}>
        {isSmartGlasses ? (
          <View style={styles.glassesPanel}>
            <Text style={styles.glassesEyebrow}>TOOLBOX MODE</Text>
            <Text style={styles.glassesTitle}>Waiting for Glasses Capture</Text>
            <Text style={styles.glassesCopy}>
              {scanPurpose === 'build_sticker'
                ? 'Point the smart glasses at the glove box, door jamb, or spare-tire-well build sticker. Fleet Lens will parse the capture when the glasses send it.'
                : scanPurpose === 'identity'
                  ? 'Point the smart glasses at the VIN plate, ESN plate, or dash mileage / hours. Fleet Lens will parse the capture when the glasses send it.'
                  : 'Point the smart glasses at the VIN plate or work order. Fleet Lens will parse the capture when the glasses send it.'}
            </Text>
            {audioConfirmation ? (
              <Text style={styles.glassesAudio}>{audioConfirmation}</Text>
            ) : null}
          </View>
        ) : isPhotoImport ? (
          photoUri ? (
            <Image
              source={{ uri: photoUri }}
              style={styles.preview}
              contentFit="cover"
            />
          ) : (
            <View style={styles.importPanel}>
              <Text style={styles.importTitle}>Import a saved photo</Text>
              <Text style={styles.importCopy}>
                {scanPurpose === 'build_sticker'
                  ? 'Choose a glove box, door jamb, or spare-tire-well sticker photo already on this device. Paste or parse the codes in the same review flow.'
                  : scanPurpose === 'identity'
                    ? 'Choose a VIN plate, ESN plate, or dash photo already on this device. Parsed fields open in the same review flow.'
                    : 'Choose a VIN plate or work order photo already on this device. Parsed fields open in the same review flow.'}
              </Text>
            </View>
          )
        ) : !permission ? (
          <View style={styles.permissionBox}>
            <ActivityIndicator color="#D4AF37" />
            <Text style={styles.permissionText}>Checking camera permission…</Text>
          </View>
        ) : !permissionGranted ? (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionText}>
              {scanPurpose === 'build_sticker'
                ? 'Camera access is needed to photograph a glove box, door jamb, or spare-tire-well build sticker. Simulate Scan still works in Expo Go.'
                : scanPurpose === 'identity'
                  ? 'Camera access is needed to photograph a VIN plate, ESN plate, or dash mileage / hours. Simulate Scan still works in Expo Go.'
                  : 'Camera access is needed to photograph a VIN plate or work order. Simulate Scan still works in Expo Go.'}
            </Text>
            <Pressable style={styles.secondaryBtn} onPress={requestPermission}>
              <Text style={styles.secondaryBtnText}>Grant Camera Access</Text>
            </Pressable>
          </View>
        ) : photoUri ? (
          <Image source={{ uri: photoUri }} style={styles.preview} contentFit="cover" />
        ) : (
          <CameraView
            ref={cameraRef}
            style={styles.preview}
            facing="back"
            mode="picture"
            enableTorch={torchOn}
            barcodeScannerSettings={{
              barcodeTypes: ['code39', 'code128', 'pdf417', 'qr', 'datamatrix'],
            }}
            onCameraReady={() => setCameraReady(true)}
            onMountError={() => {
              setCameraReady(false);
              setStatusMessage(
                'Camera preview is unavailable. Use Simulate Scan in Expo Go.',
              );
            }}
            onBarcodeScanned={({ data }) => {
              if (!data || data === availableText) return;
              applyParsedText(data, mode);
              setStatusMessage('Barcode text captured. Review the parsed fields.');
            }}
          />
        )}

        {isPhoneCamera ? (
          <View pointerEvents="none" style={styles.reticle}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
          </View>
        ) : null}
      </View>

      <Text style={styles.status}>{statusMessage}</Text>

      {isPhoneCamera ? (
        <View style={styles.actionRow}>
          <Pressable
            style={[
              styles.captureBtn,
              (!permissionGranted || capturing) && styles.btnDisabled,
            ]}
            onPress={handleCapture}
            disabled={!permissionGranted || capturing}
          >
            <Text style={styles.captureBtnText}>
              {capturing ? 'Capturing…' : 'Capture Photo'}
            </Text>
          </Pressable>
          {photoUri ? (
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => {
                setPhotoUri(null);
                setCameraReady(false);
              }}
            >
              <Text style={styles.secondaryBtnText}>Retake</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {isPhotoImport ? (
        <View style={styles.actionRow}>
          <Pressable
            style={[styles.captureBtn, pickingPhoto && styles.btnDisabled]}
            onPress={() => void handlePickPhoto()}
            disabled={pickingPhoto}
          >
            <Text style={styles.captureBtnText}>
              {pickingPhoto ? 'Opening gallery…' : 'Pick Photo'}
            </Text>
          </Pressable>
          {photoUri ? (
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => {
                setPhotoUri(null);
                setStatusMessage(statusForSource('photo_import', scanPurpose));
              }}
            >
              <Text style={styles.secondaryBtnText}>Choose Another</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {isPhoneCamera ? (
        <Pressable style={styles.simulateBtn} onPress={handleSimulateScan}>
          <Text style={styles.simulateBtnText}>Simulate Scan (Expo Go)</Text>
        </Pressable>
      ) : null}

      {isSmartGlasses ? (
        <Pressable
          style={styles.simulateBtn}
          onPress={handleSimulateGlassesCapture}
        >
          <Text style={styles.simulateBtnText}>Simulate Glasses Capture</Text>
        </Pressable>
      ) : null}

      {isPhotoImport ? (
        <Pressable
          style={styles.simulateBtn}
          onPress={handleSimulatePhotoImport}
        >
          <Text style={styles.simulateBtnText}>
            Simulate Photo Import (Expo Go)
          </Text>
        </Pressable>
      ) : null}

      <ScrollView
        style={styles.reviewScroll}
        contentContainerStyle={styles.reviewContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.sectionTitle}>Parsed fields</Text>
        {scanPurpose === 'build_sticker' ? (
          <>
            <Text style={styles.label}>Decoded RPO / data codes</Text>
            {(review.rpoCodes ?? []).length === 0 ? (
              <Text style={styles.statusInline}>
                Paste sticker codes or simulate a scan. Unrecognized codes stay saved
                verbatim.
              </Text>
            ) : (
              decodeRpoCodes(review.rpoCodes ?? []).map((item) => (
                <Text key={item.code} style={styles.statusInline}>
                  {formatDecodedCode(item)}
                </Text>
              ))
            )}
          </>
        ) : (
          <>
        <Field
          label="Year"
          value={review.year ?? ''}
          onChangeText={(value) => updateField('year', value)}
        />
        <Field
          label="Make"
          value={review.make ?? ''}
          onChangeText={(value) => updateField('make', value)}
        />
        <Field
          label="Model"
          value={review.model ?? ''}
          onChangeText={(value) => updateField('model', value)}
        />
        <Field
          label="VIN"
          value={review.vin ?? ''}
          onChangeText={(value) => updateField('vin', value)}
          autoCapitalize="characters"
        />
        {mode !== 'parts_invoice' ? (
          <>
            <Field
              label="Engine Serial Number (ESN) — if available"
              value={review.esn ?? ''}
              onChangeText={(value) => updateField('esn', value)}
              autoCapitalize="characters"
            />
            <Field
              label="Engine Model"
              value={review.engineModel ?? ''}
              onChangeText={(value) => updateField('engineModel', value)}
            />
            <Field
              label="Mileage / Hours"
              value={review.mileage ?? ''}
              onChangeText={(value) => updateField('mileage', value)}
              keyboardType="numeric"
            />
          </>
        ) : null}
        {mode === 'work_order' ? (
          <Field
            label="Complaint"
            value={review.complaint ?? ''}
            onChangeText={(value) => updateField('complaint', value)}
            multiline
          />
        ) : null}
        {mode === 'parts_invoice' ? (
          <>
            <Field
              label="Vendor"
              value={review.vendor ?? ''}
              onChangeText={(value) => updateField('vendor', value)}
            />
            <Field
              label="Invoice Number"
              value={review.invoiceNumber ?? ''}
              onChangeText={(value) => updateField('invoiceNumber', value)}
            />
            <Text style={styles.label}>Staged invoice parts</Text>
            {(review.invoiceParts ?? []).length === 0 ? (
              <Text style={styles.statusInline}>
                Parse invoice text to stage vendor part lines.
              </Text>
            ) : (
              (review.invoiceParts ?? []).map((part, index) => (
                <Text key={`${part.partNumber ?? part.description}-${index}`} style={styles.statusInline}>
                  {part.quantity} × {part.partNumber ? `${part.partNumber} • ` : ''}
                  {part.description}
                  {typeof part.unitCost === 'number' ? ` • $${part.unitCost.toFixed(2)}` : ''}
                </Text>
              ))
            )}
          </>
        ) : null}
          </>
        )}

        <Text style={styles.label}>Available scan text</Text>
        <TextInput
          style={[styles.input, styles.rawInput]}
          value={availableText}
          onChangeText={setAvailableText}
          placeholder={
            scanPurpose === 'build_sticker'
              ? 'Paste RPO, axle, paint, or trim codes'
              : 'Barcode text, pasted OCR, or simulated scan text'
          }
          placeholderTextColor="#6B7280"
          multiline
        />
        <Pressable
          style={styles.secondaryBtn}
          onPress={() => {
            if (!availableText.trim()) return;
            applyParsedText(availableText, mode);
          }}
        >
          <Text style={styles.secondaryBtnText}>Parse Available Text</Text>
        </Pressable>

        <Pressable style={styles.primaryBtn} onPress={handleApply}>
          <Text style={styles.primaryBtnText}>Apply to Job</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function ModeChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.modeChip, selected && styles.modeChipSelected]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.modeChipText, selected && styles.modeChipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChangeText,
  autoCapitalize,
  keyboardType,
  multiline,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: 'default' | 'numeric';
  multiline?: boolean;
}) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.rawInput]}
        value={value}
        onChangeText={onChangeText}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        multiline={multiline}
        placeholderTextColor="#6B7280"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
  },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F9FAFB', fontSize: 22, fontWeight: '800', marginTop: 4 },
  closeLink: { color: '#D4AF37', fontSize: 15, fontWeight: '700', marginTop: 10 },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  sourcePill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#131922',
  },
  sourcePillSelected: {
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
  },
  sourcePillText: { color: '#9CA3AF', fontSize: 12, fontWeight: '700' },
  sourcePillTextSelected: { color: '#6EE7B7' },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  modeChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#131922',
  },
  modeChipSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#16140C',
  },
  modeChipText: { color: '#D1D5DB', fontSize: 13, fontWeight: '700' },
  modeChipTextSelected: { color: '#D4AF37' },
  torchBtn: {
    marginLeft: 'auto',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2E4C38',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#131922',
  },
  torchBtnOn: {
    backgroundColor: '#1A241E',
    borderColor: '#34D399',
  },
  torchBtnText: { color: '#9CA3AF', fontSize: 13, fontWeight: '700' },
  torchBtnTextOn: { color: '#6EE7B7' },
  previewWrap: {
    marginHorizontal: 20,
    height: 220,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#05070A',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  preview: { flex: 1 },
  permissionBox: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    gap: 12,
  },
  permissionText: { color: '#D1D5DB', fontSize: 14, lineHeight: 20 },
  glassesPanel: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#05070A',
  },
  glassesEyebrow: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  glassesTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '800',
  },
  glassesCopy: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 18,
  },
  glassesAudio: {
    color: '#6EE7B7',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 4,
  },
  importPanel: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    gap: 8,
  },
  importTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '800',
  },
  importCopy: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 18,
  },
  reticle: {
    ...StyleSheet.absoluteFill,
    margin: 22,
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#D4AF37',
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  status: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  statusInline: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 6,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  captureBtn: {
    flex: 1,
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  captureBtnText: { color: '#0B0F14', fontSize: 15, fontWeight: '800' },
  simulateBtn: {
    marginHorizontal: 20,
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#34D399',
    backgroundColor: '#1A241E',
    paddingVertical: 12,
    alignItems: 'center',
  },
  simulateBtnText: { color: '#6EE7B7', fontSize: 15, fontWeight: '800' },
  reviewScroll: { flex: 1, marginTop: 8 },
  reviewContent: { paddingHorizontal: 20, paddingBottom: 24, gap: 4 },
  sectionTitle: {
    color: '#D1D5DB',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  label: { color: '#D1D5DB', fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: '#131922',
    color: '#F9FAFB',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#374151',
    marginBottom: 10,
    fontSize: 15,
  },
  rawInput: { minHeight: 72, textAlignVertical: 'top' },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
  secondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#D4AF37', fontSize: 13, fontWeight: '700' },
  btnDisabled: { opacity: 0.5 },
});
