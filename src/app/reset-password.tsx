import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/services/auth';

export default function ResetPasswordScreen() {
  const { configured, error: configError, session, updatePassword, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async () => {
    setMessage(null);
    setSuccess(false);

    if (!session) {
      setMessage('This reset link is invalid or has expired. Request a new password reset email.');
      return;
    }
    if (!password) {
      setMessage('Enter a new password.');
      return;
    }
    if (password.length < 6) {
      setMessage('Use at least 6 characters for the new password.');
      return;
    }
    if (password !== confirmPassword) {
      setMessage('New password and confirm password must match.');
      return;
    }

    setBusy(true);
    try {
      const result = await updatePassword(password);
      if (result) {
        setMessage(result);
        return;
      }
      setSuccess(true);
      setMessage('Password updated. You can continue to Fleet Lens.');
      router.replace('/');
    } finally {
      setBusy(false);
    }
  };

  const handleBackToSignIn = async () => {
    await signOut();
    router.replace('/sign-in');
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
          <Text style={styles.title}>Reset Password</Text>
          <Text style={styles.subtitle}>
            Choose a new password for your Fleet Lens account. After it is saved,
            you can open work orders and shop history again.
          </Text>

          {!configured || configError ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorTitle}>Supabase is not configured</Text>
              <Text style={styles.errorText}>
                {configError ||
                  'Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then reload Fleet Lens.'}
              </Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>New Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="New password"
              placeholderTextColor="#6B7280"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              autoComplete="new-password"
            />

            <Text style={styles.label}>Confirm Password</Text>
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm password"
              placeholderTextColor="#6B7280"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              autoComplete="new-password"
            />

            {message ? (
              <Text style={success ? styles.success : styles.message}>{message}</Text>
            ) : null}

            {!session ? (
              <Text style={styles.message}>
                Open the latest reset link from your email, or request a new one
                from Forgot Password.
              </Text>
            ) : null}

            <TouchableOpacity
              style={[styles.primaryBtn, (busy || !configured || !session) && styles.primaryBtnDisabled]}
              onPress={() => void handleSubmit()}
              disabled={busy || !configured || !session}
              accessibilityRole="button"
              accessibilityLabel="Update Password"
            >
              <Text style={styles.primaryBtnText}>{busy ? 'Please wait…' : 'Update Password'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.switchRow}>
            <TouchableOpacity onPress={() => void handleBackToSignIn()}>
              <Text style={styles.link}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 16,
    paddingBottom: 48,
  },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F9FAFB', fontSize: 32, fontWeight: '800' },
  subtitle: { color: '#9CA3AF', fontSize: 15, lineHeight: 22 },
  card: {
    backgroundColor: '#131922',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 8,
  },
  label: { color: '#D1D5DB', fontSize: 12, fontWeight: '600' },
  input: {
    backgroundColor: '#0B0F14',
    color: '#F9FAFB',
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#374151',
    fontSize: 16,
    marginBottom: 8,
  },
  primaryBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: '#0B0F14', fontSize: 16, fontWeight: '800' },
  switchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  link: { color: '#D4AF37', fontSize: 14, fontWeight: '700' },
  errorCard: {
    backgroundColor: '#2A1515',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#7F1D1D',
    padding: 14,
    gap: 6,
  },
  errorTitle: { color: '#FECACA', fontSize: 14, fontWeight: '800' },
  errorText: { color: '#FCA5A5', fontSize: 13, lineHeight: 18 },
  message: { color: '#D4AF37', fontSize: 13, lineHeight: 18 },
  success: { color: '#34D399', fontSize: 13, lineHeight: 18 },
});
