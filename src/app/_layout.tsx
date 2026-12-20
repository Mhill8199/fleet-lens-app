import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider, useAuth } from '@/services/auth';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <AnimatedSplashOverlay />
        <RootNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { session, loading, passwordRecovery } = useAuth();

  useEffect(() => {
    if (!loading) {
      void SplashScreen.hideAsync();
    }
  }, [loading]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <Text style={styles.brand}>SOLIS NOIR • FLEET LENS</Text>
        <ActivityIndicator color="#D4AF37" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#0B0F14' },
        headerStyle: { backgroundColor: '#0B0F14' },
        headerTintColor: '#D4AF37',
        headerTitleStyle: { color: '#F9FAFB', fontWeight: '800' },
        headerShadowVisible: false,
      }}
    >
      <Stack.Protected
        guard={Boolean(session) && !passwordRecovery}
        redirectTo={passwordRecovery ? 'reset-password' : 'sign-in'}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="workorder"
          options={{
            headerShown: true,
            title: 'Work Order',
            headerBackTitle: 'Work Orders',
          }}
        />
        <Stack.Screen
          name="new-work-order"
          options={{
            headerShown: true,
            title: 'New Work Order',
            headerBackTitle: 'Work Orders',
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            headerShown: true,
            title: 'Settings',
            headerBackTitle: 'Work Orders',
          }}
        />
      </Stack.Protected>
      <Stack.Protected guard={passwordRecovery}>
        <Stack.Screen name="reset-password" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!session && !passwordRecovery}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: '#0B0F14',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  brand: { color: '#D4AF37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
});
