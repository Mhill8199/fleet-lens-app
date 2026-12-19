import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  createPartsRequest,
  type PartsRequest,
  type PartsRequestUrgency,
  type RequisitionPacket,
} from '@/services/partsRequisition';
import { formatBuildSpecLines } from '@/services/rpoCodes';

export type PartsRequestModalProps = {
  visible: boolean;
  packet: RequisitionPacket | null;
  soloMode?: boolean;
  onClose: () => void;
  onSaved: (request: PartsRequest, stoppedProgress: boolean) => void;
};

export function PartsRequestModal({
  visible,
  packet,
  soloMode = false,
  onClose,
  onSaved,
}: PartsRequestModalProps) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {visible && packet ? (
        <PartsRequestSheet
          packet={packet}
          soloMode={soloMode}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}

function PartsRequestSheet({
  packet,
  soloMode,
  onClose,
  onSaved,
}: {
  packet: RequisitionPacket;
  soloMode: boolean;
  onClose: () => void;
  onSaved: (request: PartsRequest, stoppedProgress: boolean) => void;
}) {
  const [description, setDescription] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [urgency, setUrgency] = useState<PartsRequestUrgency>('routine');
  const [photoUri, setPhotoUri] = useState<string | undefined>();
  const [savedRequest, setSavedRequest] = useState<PartsRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleVoiceStub = () => {
    setDescription((prev) => prev.trim() || 'DPF differential pressure sensor');
  };

  const handlePickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setPhotoUri(result.assets[0].uri);
    }
  };

  const handleSend = async () => {
    try {
      const request = await createPartsRequest(packet, {
        description,
        partNumber,
        quantity: Number(quantity) || 1,
        urgency,
        photoUri,
      });
      setSavedRequest(request);
      setError(null);
    } catch {
      setError('Enter a part description before sending.');
    }
  };

  return (
    <View style={styles.backdrop}>
      <Pressable style={styles.backdropHit} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
            <Text style={styles.title}>
              {soloMode ? 'Parts to Buy / Order' : 'Parts Request'}
            </Text>
          </View>
          <Pressable onPress={onClose}>
            <Text style={styles.closeLink}>Close</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>Bundled Context</Text>
            <Text style={styles.contextLine}>
              {[packet.year, packet.make, packet.model].filter(Boolean).join(' ') ||
                packet.vehicleLabel}
            </Text>
            <Text style={styles.hint}>VIN last 8: {packet.vinLast8}</Text>
            {packet.mileage ? (
              <Text style={styles.hint}>{packet.mileage}</Text>
            ) : null}
            <Text style={styles.hint}>Active Line Item: {packet.lineItemTitle}</Text>
            <Text style={styles.hint}>System Tag: {packet.systemTagLabel || '—'}</Text>
            <Text style={styles.hint}>Requested By: {packet.requestedBy}</Text>
            <Text style={styles.hint}>
              {new Date(packet.requestedAt).toLocaleString()}
            </Text>
            {formatBuildSpecLines(packet.buildSpec).length > 0 ? (
              <>
                <Text style={styles.sectionLabel}>Build / Parts Spec</Text>
                {formatBuildSpecLines(packet.buildSpec).map((line) => (
                  <Text key={line} style={styles.hint}>
                    {line}
                  </Text>
                ))}
              </>
            ) : null}
            {packet.rpoCodes.length > 0 ? (
              <Text style={styles.hint}>Data codes: {packet.rpoCodes.join(', ')}</Text>
            ) : null}
          </View>

          {savedRequest ? (
            <View style={styles.card}>
              <Text style={styles.savedTitle}>
                {soloMode ? 'Saved to Parts List' : 'Parts Request Saved'}
              </Text>
              <Text style={styles.hint}>
                Have these parts stopped progress on this line item?
              </Text>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => onSaved(savedRequest, true)}
              >
                <Text style={styles.primaryBtnText}>Yes — Waiting on Parts</Text>
              </Pressable>
              <Pressable
                style={styles.secondaryBtn}
                onPress={() => onSaved(savedRequest, false)}
              >
                <Text style={styles.secondaryBtnText}>No — Keep Working</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>What do you need?</Text>
              <TextInput
                style={[styles.input, styles.multiline]}
                value={description}
                onChangeText={setDescription}
                placeholder="Describe the part"
                placeholderTextColor="#6B7280"
                multiline
              />
              <Pressable style={styles.secondaryBtn} onPress={handleVoiceStub}>
                <Text style={styles.secondaryBtnText}>Use Voice Stub</Text>
              </Pressable>
              <TextInput
                style={styles.input}
                value={partNumber}
                onChangeText={setPartNumber}
                placeholder="Optional part number"
                placeholderTextColor="#6B7280"
              />
              <TextInput
                style={styles.input}
                value={quantity}
                onChangeText={setQuantity}
                placeholder="Qty"
                placeholderTextColor="#6B7280"
                keyboardType="numeric"
              />
              <View style={styles.row}>
                <Pressable
                  style={[styles.chip, urgency === 'routine' && styles.chipSelected]}
                  onPress={() => setUrgency('routine')}
                >
                  <Text
                    style={[
                      styles.chipText,
                      urgency === 'routine' && styles.chipTextSelected,
                    ]}
                  >
                    Routine
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.chip, urgency === 'vor' && styles.chipSelected]}
                  onPress={() => setUrgency('vor')}
                >
                  <Text
                    style={[styles.chipText, urgency === 'vor' && styles.chipTextSelected]}
                  >
                    Down Truck / VOR
                  </Text>
                </Pressable>
              </View>
              <Pressable style={styles.secondaryBtn} onPress={() => void handlePickPhoto()}>
                <Text style={styles.secondaryBtnText}>
                  {photoUri ? 'Photo attached' : 'Optional photo'}
                </Text>
              </Pressable>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable style={styles.primaryBtn} onPress={() => void handleSend()}>
                <Text style={styles.primaryBtnText}>
                  {soloMode ? 'Parts to Buy / Order' : 'Send Parts Request'}
                </Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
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
  title: { color: '#F9FAFB', fontSize: 24, fontWeight: '800', marginTop: 4 },
  closeLink: { color: '#D4AF37', fontSize: 15, fontWeight: '700', marginTop: 10 },
  scroll: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  card: {
    backgroundColor: '#131922',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 8,
  },
  sectionLabel: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  contextLine: { color: '#F9FAFB', fontSize: 16, fontWeight: '800' },
  hint: { color: '#9CA3AF', fontSize: 13, lineHeight: 18 },
  savedTitle: { color: '#6EE7B7', fontSize: 18, fontWeight: '800' },
  input: {
    backgroundColor: '#0B0F14',
    color: '#F9FAFB',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#374151',
    fontSize: 15,
  },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chipSelected: { borderColor: '#D4AF37', backgroundColor: '#16140C' },
  chipText: { color: '#D1D5DB', fontSize: 13, fontWeight: '700' },
  chipTextSelected: { color: '#D4AF37' },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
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
  error: { color: '#F59E0B', fontSize: 13, fontWeight: '700' },
});
