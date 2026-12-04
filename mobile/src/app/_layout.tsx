/**
 * Root layout: app-wide providers and the root Stack.
 * Order matters: Settings (theme) → Programs → Auth → Engine (hidden WebView).
 */
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect } from 'react';

import { EngineProvider } from '@/engine/EngineProvider';
import { AuthProvider } from '@/state/AuthProvider';
import { ProgramsProvider } from '@/state/ProgramsProvider';
import { SettingsProvider, useTheme } from '@/state/SettingsProvider';

function ThemedStack() {
  const c = useTheme();
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);
  return (
    <>
      <StatusBar style={c.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.panel },
          headerTintColor: c.text,
          headerTitleStyle: { color: c.text },
          contentStyle: { backgroundColor: c.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="reference" options={{ title: 'Syntax guide', presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SettingsProvider>
      <ProgramsProvider>
        <AuthProvider>
          <EngineProvider>
            <ThemedStack />
          </EngineProvider>
        </AuthProvider>
      </ProgramsProvider>
    </SettingsProvider>
  );
}
