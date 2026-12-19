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

type AuthMode = 'sign-in' | 'sign-up' | 'forgot';

export default function SignInScreen() {
  const { configured, error: configError, signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const title =
    mode === 'sign-up' ? 'Create Account' : mode === 'forgot' ? 'Forgot Password' : 'Sign In';

  const handleSubmit = async () => {
    setMessage(null);
    if (!email.trim()) {
      setMessage('Enter your email address.');
      return;
    }
    if (mode !== 'forgot' && !password) {
      setMessage('Enter your password.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const result = await resetPassword(email);
        setMessage(result ?? 'Password reset email sent. Check your inbox.');
        return;
      }
      const result = mode === 'sign-up' ? await signUp(email, password) : await signIn(email, password);
      if (result) setMessage(result);
    } finally {
      setBusy(false);
    }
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
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>
            Sign in to open work orders, capture VIN and RPO data, and keep shop
            history on this device.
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
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="tech@shop.com"
              placeholderTextColor="#6B7280"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
            />

            {mode !== 'forgot' ? (
              <>
                <Text style={styles.label}>Password</Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Password"
                  placeholderTextColor="#6B7280"
                  secureTextEntry
                  textContentType={mode === 'sign-up' ? 'newPassword' : 'password'}
                />
              </>
            ) : null}

            {message ? <Text style={styles.message}>{message}</Text> : null}

            <TouchableOpacity
              style={[styles.primaryBtn, (busy || !configured) && styles.primaryBtnDisabled]}
              onPress={() => void handleSubmit()}
              disabled={busy || !configured}
              accessibilityRole="button"
              accessibilityLabel={title}
            >
              <Text style={styles.primaryBtnText}>{busy ? 'Please wait…' : title}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.switchRow}>
            {mode !== 'sign-in' ? (
              <TouchableOpacity onPress={() => { setMode('sign-in'); setMessage(null); }}>
                <Text style={styles.link}>Sign In</Text>
              </TouchableOpacity>
            ) : null}
            {mode !== 'sign-up' ? (
              <TouchableOpacity onPress={() => { setMode('sign-up'); setMessage(null); }}>
                <Text style={styles.link}>Create Account</Text>
              </TouchableOpacity>
            ) : null}
            {mode !== 'forgot' ? (
              <TouchableOpacity onPress={() => { setMode('forgot'); setMessage(null); }}>
                <Text style={styles.link}>Forgot Password</Text>
              </TouchableOpacity>
            ) : null}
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
});
