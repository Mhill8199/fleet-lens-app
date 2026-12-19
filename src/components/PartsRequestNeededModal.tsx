import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

export type PartsRequestNeededModalProps = {
  visible: boolean;
  lineItemTitle: string;
  truckLabel: string;
  onYesPartsRequest: () => void;
  onJobOnNow: () => void;
  onJustAdd: () => void;
};

export function PartsRequestNeededModal({
  visible,
  lineItemTitle,
  truckLabel,
  onYesPartsRequest,
  onJobOnNow,
  onJustAdd,
}: PartsRequestNeededModalProps) {
  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onJustAdd}>
      {visible ? (
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
            <Text style={styles.title}>Parts Request Needed?</Text>
            <Text style={styles.copy}>{lineItemTitle}</Text>
            <Text style={styles.meta}>{truckLabel}</Text>
            <Pressable style={styles.primaryBtn} onPress={onYesPartsRequest}>
              <Text style={styles.primaryBtnText}>Yes — Parts Request</Text>
            </Pressable>
            <Pressable style={styles.secondaryBtn} onPress={onJobOnNow}>
              <Text style={styles.secondaryBtnText}>No — Job On Now</Text>
            </Pressable>
            <Pressable style={styles.ghostBtn} onPress={onJustAdd}>
              <Text style={styles.ghostBtnText}>{"Just Add (Don't Clock On)"}</Text>
            </Pressable>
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
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#131922',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 20,
    gap: 12,
  },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F9FAFB', fontSize: 22, fontWeight: '800' },
  copy: { color: '#F9FAFB', fontSize: 16, fontWeight: '700' },
  meta: { color: '#9CA3AF', fontSize: 13 },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#34D399',
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1A241E',
  },
  secondaryBtnText: { color: '#6EE7B7', fontSize: 16, fontWeight: '800' },
  ghostBtn: { alignItems: 'center', paddingVertical: 8 },
  ghostBtnText: { color: '#D4AF37', fontSize: 14, fontWeight: '700' },
});
