import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform } from 'react-native';

import { initialBrowserHref, isSupabaseConfigured, supabase } from '@/services/supabase';

const PASSWORD_RECOVERY_KEY = 'fleet-lens:password-recovery';

type AuthContextValue = {
  session: Session | null;
  loading: boolean;
  configured: boolean;
  error: string | null;
  passwordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  resetPassword: (email: string) => Promise<string | null>;
  updatePassword: (password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function parseAuthCallbackParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const collect = (raw: string) => {
    const search = new URLSearchParams(raw);
    search.forEach((value, key) => {
      params[key] = value;
    });
  };

  try {
    const hashIndex = url.indexOf('#');
    const queryIndex = url.indexOf('?');
    if (queryIndex >= 0) {
      const end = hashIndex >= 0 ? hashIndex : url.length;
      collect(url.slice(queryIndex + 1, end));
    }
    if (hashIndex >= 0) {
      collect(url.slice(hashIndex + 1));
    }
  } catch {
    // Ignore malformed callback URLs.
  }

  return params;
}

function urlLooksLikePasswordRecovery(url: string | null): boolean {
  if (!url) return false;
  if (url.toLowerCase().includes('reset-password')) return true;
  return parseAuthCallbackParams(url).type === 'recovery';
}

export function getPasswordResetRedirectTo(): string {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.location?.origin) {
        return `${window.location.origin}/reset-password`;
      }
    } catch {
      // Static export can deny window access.
    }
    return '/reset-password';
  }

  return Linking.createURL('reset-password');
}

async function readRecoveryMarker(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(PASSWORD_RECOVERY_KEY)) === '1';
  } catch {
    return false;
  }
}

async function writeRecoveryMarker(active: boolean): Promise<void> {
  try {
    if (active) {
      await AsyncStorage.setItem(PASSWORD_RECOVERY_KEY, '1');
    } else {
      await AsyncStorage.removeItem(PASSWORD_RECOVERY_KEY);
    }
  } catch {
    // Recovery routing still works for the current session if persistence fails.
  }
}

async function establishSessionFromUrl(url: string): Promise<{ recovery: boolean; error: string | null }> {
  const params = parseAuthCallbackParams(url);
  const recovery = params.type === 'recovery' || urlLooksLikePasswordRecovery(url);

  if (params.error || params.error_description || params.error_code) {
    return {
      recovery,
      error: params.error_description || params.error || params.error_code || 'Unable to complete password recovery.',
    };
  }

  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    return { recovery, error: error?.message ?? null };
  }

  if (params.token_hash && params.type === 'recovery') {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: params.token_hash,
      type: 'recovery',
    });
    return { recovery: true, error: error?.message ?? null };
  }

  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    return { recovery, error: error?.message ?? null };
  }

  return { recovery, error: null };
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [error, setError] = useState<string | null>(
    isSupabaseConfigured
      ? null
      : 'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
  );

  useEffect(() => {
    let cancelled = false;

    const markRecovery = (nextSession: Session | null) => {
      setPasswordRecovery(true);
      if (nextSession) setSession(nextSession);
      void writeRecoveryMarker(true);
      router.replace('/reset-password');
    };

    const clearRecovery = () => {
      setPasswordRecovery(false);
      void writeRecoveryMarker(false);
    };

    const hydrate = async () => {
      if (!isSupabaseConfigured) {
        if (!cancelled) {
          setSession(null);
          setPasswordRecovery(false);
          setLoading(false);
        }
        return;
      }

      try {
        const nativeUrl = Platform.OS === 'web' ? null : await Linking.getInitialURL();
        const launchUrl = initialBrowserHref ?? nativeUrl;
        const recoveringFromUrl = urlLooksLikePasswordRecovery(launchUrl);
        const persistedRecovery = await readRecoveryMarker();

        if (!cancelled && (recoveringFromUrl || persistedRecovery)) {
          setPasswordRecovery(true);
        }

        if (Platform.OS !== 'web' && nativeUrl) {
          const result = await establishSessionFromUrl(nativeUrl);
          if (cancelled) return;
          if (result.error) {
            setError(result.error);
          }
          if (result.recovery) {
            setPasswordRecovery(true);
            void writeRecoveryMarker(true);
          }
        }

        const { data, error: sessionError } = await supabase.auth.getSession();
        if (cancelled) return;
        if (sessionError) {
          setError(sessionError.message);
          setSession(null);
        } else {
          setSession(data.session);
          if (!data.session && !recoveringFromUrl) {
            setPasswordRecovery(false);
            void writeRecoveryMarker(false);
          } else if (data.session && (recoveringFromUrl || persistedRecovery)) {
            setPasswordRecovery(true);
            void writeRecoveryMarker(true);
          }
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Unable to restore the saved session.');
          setSession(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void hydrate();

    if (!isSupabaseConfigured) {
      return () => {
        cancelled = true;
      };
    }

    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        markRecovery(nextSession);
        return;
      }

      if (event === 'SIGNED_OUT') {
        clearRecovery();
      }
    });

    const linkingSubscription =
      Platform.OS === 'web'
        ? null
        : Linking.addEventListener('url', ({ url }) => {
            void (async () => {
              const result = await establishSessionFromUrl(url);
              if (cancelled) return;
              if (result.error) setError(result.error);
              if (result.recovery) {
                markRecovery(null);
              }
            })();
          });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
      linkingSubscription?.remove();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      loading,
      configured: isSupabaseConfigured,
      error,
      passwordRecovery,
      signIn: async (email, password) => {
        if (!isSupabaseConfigured) {
          return 'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.';
        }
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (!signInError) {
          setPasswordRecovery(false);
          void writeRecoveryMarker(false);
        }
        return signInError?.message ?? null;
      },
      signUp: async (email, password) => {
        if (!isSupabaseConfigured) {
          return 'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.';
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) return signUpError.message;
        if (!data.session) {
          return 'Account created. Check your email to confirm the address, then sign in.';
        }
        return null;
      },
      resetPassword: async (email) => {
        if (!isSupabaseConfigured) {
          return 'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.';
        }
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: getPasswordResetRedirectTo(),
        });
        return resetError?.message ?? null;
      },
      updatePassword: async (password) => {
        if (!isSupabaseConfigured) {
          return 'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.';
        }
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) return updateError.message;
        setPasswordRecovery(false);
        void writeRecoveryMarker(false);
        return null;
      },
      signOut: async () => {
        setPasswordRecovery(false);
        void writeRecoveryMarker(false);
        if (!isSupabaseConfigured) {
          setSession(null);
          return;
        }
        await supabase.auth.signOut();
        setSession(null);
      },
    }),
    [session, loading, error, passwordRecovery],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return value;
}
