import React, { useMemo, useState } from 'react';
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
  canCloseLineItem,
  unassignedInvoiceParts,
  type StagedInvoicePart,
} from '@/services/partsInvoice';
import type { TechIdentity } from '@/services/techIdentity';
import {
  COMMENT_REQUIRED_MESSAGE,
  type WorkOrderLineItem,
} from '@/services/timeTracker';

export type CloseoutLineModalProps = {
  visible: boolean;
  item: WorkOrderLineItem | null;
  invoiceParts: StagedInvoicePart[];
  identity: TechIdentity;
  onClose: () => void;
  onPostComment: (text: string) => void;
  onAssignPart: (partId: string) => void;
  onFlagUnverified: (partId: string) => void;
  onToggleCoreReturned: (partId: string) => void;
  onConfirmClose: () => void;
};

export function CloseoutLineModal({
  visible,
  item,
  invoiceParts,
  identity,
  onClose,
  onPostComment,
  onAssignPart,
  onFlagUnverified,
  onToggleCoreReturned,
  onConfirmClose,
}: CloseoutLineModalProps) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {visible && item ? (
        <CloseoutSheet
          item={item}
          invoiceParts={invoiceParts}
          identity={identity}
          onClose={onClose}
          onPostComment={onPostComment}
          onAssignPart={onAssignPart}
          onFlagUnverified={onFlagUnverified}
          onToggleCoreReturned={onToggleCoreReturned}
          onConfirmClose={onConfirmClose}
        />
      ) : null}
    </Modal>
  );
}

function CloseoutSheet({
  item,
  invoiceParts,
  identity,
  onClose,
  onPostComment,
  onAssignPart,
  onFlagUnverified,
  onToggleCoreReturned,
  onConfirmClose,
}: Omit<CloseoutLineModalProps, 'visible' | 'item'> & { item: WorkOrderLineItem }) {
  const [step, setStep] = useState<1 | 2>(item.comments.length > 0 ? 2 : 1);
  const [draft, setDraft] = useState('');
  const previewAt = useMemo(() => new Date().toLocaleString(), []);
  const check = canCloseLineItem(item, invoiceParts);
  const unassigned = unassignedInvoiceParts(invoiceParts);
  const assignedHere = invoiceParts.filter(
    (part) => part.assignedLineItemId === item.id,
  );

  const handlePost = () => {
    const text = draft.trim();
    if (!text) return;
    onPostComment(text);
    setDraft('');
    setStep(2);
  };

  const handleVoiceStub = () => {
    setDraft((prev) =>
      prev.trim()
        ? prev
        : 'Voice note: repair complete, verified leak-down and road test.',
    );
  };

  return (
    <View style={styles.backdrop}>
      <Pressable style={styles.backdropHit} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
            <Text style={styles.title}>Close Line Item</Text>
          </View>
          <Pressable onPress={onClose}>
            <Text style={styles.closeLink}>Cancel</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.subtitle}>{item.title}</Text>
          <Text style={styles.stepLabel}>
            Step {step} of 2 • {step === 1 ? 'Immutable comment' : 'Assign invoice parts'}
          </Text>

          {step === 1 ? (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Technician comment</Text>
              <Text style={styles.preview}>
                {identity.authorName} • {previewAt}
              </Text>
              <TextInput
                style={[styles.input, styles.multiline]}
                value={draft}
                onChangeText={setDraft}
                placeholder="Required before this line item can close"
                placeholderTextColor="#6B7280"
                multiline
              />
              <Pressable style={styles.secondaryBtn} onPress={handleVoiceStub}>
                <Text style={styles.secondaryBtnText}>Use Voice Stub</Text>
              </Pressable>
              <Pressable style={styles.primaryBtn} onPress={handlePost}>
                <Text style={styles.primaryBtnText}>Post Comment</Text>
              </Pressable>
              {check.needsComment ? (
                <Text style={styles.warning}>{COMMENT_REQUIRED_MESSAGE}</Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Unassigned invoice parts</Text>
              {unassigned.length === 0 ? (
                <Text style={styles.hint}>No unassigned invoice parts remain.</Text>
              ) : (
                unassigned.map((part) => (
                  <View key={part.id} style={styles.partRow}>
                    <Text style={styles.partTitle}>
                      {part.quantity} × {part.description}
                    </Text>
                    <Text style={styles.hint}>
                      {part.partNumber || 'No part number'}
                      {part.unverified ? ' • Unverified' : ''}
                      {part.coreReturned ? ' • Core returned' : ''}
                    </Text>
                    <View style={styles.row}>
                      <Pressable
                        style={styles.secondaryBtn}
                        onPress={() => onAssignPart(part.id)}
                      >
                        <Text style={styles.secondaryBtnText}>Assign to line</Text>
                      </Pressable>
                      <Pressable
                        style={styles.secondaryBtn}
                        onPress={() => onFlagUnverified(part.id)}
                      >
                        <Text style={styles.secondaryBtnText}>Flag Unverified Part</Text>
                      </Pressable>
                      <Pressable
                        style={styles.secondaryBtn}
                        onPress={() => onToggleCoreReturned(part.id)}
                      >
                        <Text style={styles.secondaryBtnText}>Core Returned</Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}

              {assignedHere.length > 0 ? (
                <>
                  <Text style={styles.sectionLabel}>Assigned to this line</Text>
                  {assignedHere.map((part) => (
                    <Text key={part.id} style={styles.hint}>
                      {part.quantity} × {part.description}
                    </Text>
                  ))}
                </>
              ) : null}

              {check.hasUnassignedInvoiceParts ? (
                <Text style={styles.warning}>
                  Unassigned invoice parts remain. You can still close this line item.
                </Text>
              ) : null}

              <Pressable
                style={[styles.primaryBtn, check.needsComment && styles.btnDisabled]}
                onPress={onConfirmClose}
                disabled={check.needsComment}
              >
                <Text style={styles.primaryBtnText}>Close Line Item</Text>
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
  subtitle: { color: '#F9FAFB', fontSize: 16, fontWeight: '700' },
  stepLabel: { color: '#9CA3AF', fontSize: 13 },
  card: {
    backgroundColor: '#131922',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
  },
  sectionLabel: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  preview: { color: '#6EE7B7', fontSize: 12, fontWeight: '700' },
  hint: { color: '#9CA3AF', fontSize: 13, lineHeight: 18 },
  warning: { color: '#F59E0B', fontSize: 13, fontWeight: '700' },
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
  partRow: { gap: 8, paddingVertical: 6 },
  partTitle: { color: '#F9FAFB', fontSize: 14, fontWeight: '700' },
  row: { gap: 8 },
  btnDisabled: { opacity: 0.5 },
});
