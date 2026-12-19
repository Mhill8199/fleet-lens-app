import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export type ToolPhotoCheckCardProps = {
  photoUri?: string;
  capturedAt?: string;
  onCaptured: (photoUri: string, capturedAt: string) => void;
};

export function toolCheckStatusLabel(photoUri?: string): string {
  return photoUri ? 'Tool check photo attached' : 'Not taken';
}

function formatVerifiedAt(capturedAt?: string): string {
  if (!capturedAt) return '';
  const date = new Date(capturedAt);
  if (Number.isNaN(date.getTime())) return capturedAt;
  return date.toLocaleString();
}

async function captureToolPhoto(): Promise<string | null> {
  const camera = await ImagePicker.requestCameraPermissionsAsync();
  if (camera.granted) {
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      return result.assets[0].uri;
    }
    return null;
  }

  const library = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!library.granted) return null;
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.7,
  });
  if (!picked.canceled && picked.assets[0]?.uri) {
    return picked.assets[0].uri;
  }
  return null;
}

export function ToolPhotoCheckCard({
  photoUri,
  capturedAt,
  onCaptured,
}: ToolPhotoCheckCardProps) {
  const [busy, setBusy] = useState(false);
  const verifiedAt = formatVerifiedAt(capturedAt);

  const handleSnap = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const uri = await captureToolPhoto();
      if (uri) onCaptured(uri, new Date().toISOString());
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Tool Photo Check (Optional)</Text>
      <Text style={styles.hint}>
        Snap the tool box or laid-out tools before you leave. Skipping this does
        not block closeout.
      </Text>
      {photoUri ? (
        <View style={styles.captured}>
          <Image source={{ uri: photoUri }} style={styles.thumb} contentFit="cover" />
          <View style={styles.capturedCopy}>
            <Text style={styles.verified}>
              Verified {verifiedAt || 'just now'}
            </Text>
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => void handleSnap()}
              disabled={busy}
            >
              <Text style={styles.secondaryBtnText}>
                {busy ? 'Opening camera…' : 'Retake'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          style={styles.primaryBtn}
          onPress={() => void handleSnap()}
          disabled={busy}
        >
          <Text style={styles.primaryBtnText}>
            {busy ? 'Opening camera…' : 'Snap Tool Box / Laid-Out Tools'}
          </Text>
        </Pressable>
      )}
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
    gap: 10,
  },
  title: { color: '#D1D5DB', fontSize: 13, fontWeight: '700' },
  hint: { color: '#9CA3AF', fontSize: 13, lineHeight: 18 },
  captured: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 10,
    backgroundColor: '#0B0F14',
  },
  capturedCopy: { flex: 1, gap: 8 },
  verified: { color: '#6EE7B7', fontSize: 13, fontWeight: '700' },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#0B0F14', fontSize: 15, fontWeight: '800' },
  secondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#374151',
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#F3F4F6', fontWeight: '700' },
});
