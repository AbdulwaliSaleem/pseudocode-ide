/**
 * Root layout: app-wide providers and the root Stack.
 * Order matters: Settings (theme) → Programs → Auth → Engine (hidden WebView).
 */
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect } from 'react';

import { CrashScreen } from '@/components/CrashScreen';
import { BadgeBanner } from '@/components/BadgeBanner';
import { WelcomeTour } from '@/components/WelcomeTour';
import { WhatsNew } from '@/components/WhatsNew';
import { WHATS_NEW_ID } from '@/lib/whatsNew';
import { EngineProvider } from '@/engine/EngineProvider';
import { ExamProvider } from '@/exam/ExamProvider';
import { LimitSheet } from '@/plan/LimitSheet';
import { initMonitoring, wrapRoot } from '@/lib/monitoring';
import { AuthProvider } from '@/state/AuthProvider';
import { useNotificationTaps } from '@/lib/useNotificationTaps';
import { ProgramBackupProvider } from '@/state/ProgramBackup';
import { ProgramsProvider } from '@/state/ProgramsProvider';
import { ProgressProvider } from '@/state/ProgressProvider';
import { SettingsProvider, useSettings } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

initMonitoring();

/** Expo Router shows this instead of a crashed screen (and reports the error). */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return <CrashScreen error={error} retry={() => { retry(); }} />;
}

function ThemedStack() {
  const { colors: c, settings, loaded, update } = useSettings();
  useNotificationTaps(loaded);
  const t = useT();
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
        <Stack.Screen name="reference" options={{ title: t('Syntax guide'), presentation: 'modal' }} />
        <Stack.Screen name="signup" options={{ title: t('Create an account'), presentation: 'modal' }} />
        <Stack.Screen name="badges" options={{ title: t('Badges'), presentation: 'modal' }} />
        <Stack.Screen name="flowchart" options={{ title: t('Flowchart') }} />
        <Stack.Screen name="tests" options={{ title: t('Tests') }} />
        <Stack.Screen name="files" options={{ title: t('Files') }} />
        <Stack.Screen name="javascript" options={{ title: t('JavaScript') }} />
        <Stack.Screen name="question" options={{ title: t('Practice question') }} />
        <Stack.Screen name="practice" options={{ title: t('Practice question'), presentation: 'modal' }} />
        <Stack.Screen name="exam" options={{ title: t('Exam mode'), presentation: 'modal' }} />
        <Stack.Screen name="classes" options={{ title: t('My classes') }} />
        <Stack.Screen name="report" options={{ title: t('Report a problem'), presentation: 'modal' }} />
        <Stack.Screen name="profile" options={{ title: t('Edit profile') }} />
        <Stack.Screen name="mark-exam" options={{ title: t('Mark an exam') }} />
        <Stack.Screen name="person" options={{ title: t('Profile') }} />
        <Stack.Screen name="pro" options={{ title: t('PseudoIDE Pro') }} />
      </Stack>
      <BadgeBanner />
      <LimitSheet />
      {loaded && !settings.onboarded && <WelcomeTour onDone={() => update({ onboarded: true, whatsNewSeen: WHATS_NEW_ID })} />}
      {loaded && settings.onboarded && settings.whatsNewSeen !== WHATS_NEW_ID && <WhatsNew onDone={() => update({ whatsNewSeen: WHATS_NEW_ID })} />}
    </>
  );
}

function RootLayout() {
  return (
    <SettingsProvider>
      <ProgramsProvider>
        <AuthProvider>
          <ProgramBackupProvider>
            <ProgressProvider>
              <EngineProvider>
                <ExamProvider>
                  <ThemedStack />
                </ExamProvider>
              </EngineProvider>
            </ProgressProvider>
          </ProgramBackupProvider>
        </AuthProvider>
      </ProgramsProvider>
    </SettingsProvider>
  );
}

export default wrapRoot(RootLayout);
