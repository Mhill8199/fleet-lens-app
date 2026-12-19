import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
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
      </Stack>
    </ThemeProvider>
  );
}
