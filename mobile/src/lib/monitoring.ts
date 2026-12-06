/**
 * Crash and error reporting (Sentry). See docs/MONITORING.md.
 *
 * - Off unless a DSN is set (EXPO_PUBLIC_SENTRY_DSN at build time, or `extra.sentryDsn` in app.json; the DSN is a
 *   public client key, so app.json is fine), and always off in development (Expo Go), so nothing is sent while coding.
 * - Privacy (matches privacy.html and docs/DATA-SAFETY.md): no IP address or user details (sendDefaultPii: false),
 *   no screen recordings, and the user's code, input and output are never attached. Breadcrumbs from the console
 *   are dropped because programs' output could appear there.
 */
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import type React from 'react';
import * as Updates from 'expo-updates';

const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN || (Constants.expoConfig?.extra?.sentryDsn as string | undefined) || '';
export const monitoringEnabled = !!DSN && !__DEV__;

export function initMonitoring() {
  if (!monitoringEnabled) return;
  Sentry.init({
    dsn: DSN,
    sendDefaultPii: false,
    tracesSampleRate: 0.05,
    enableAutoSessionTracking: true, // crash-free sessions rate
    attachScreenshot: false,
    attachViewHierarchy: false,
    beforeBreadcrumb: (b) => (b.category === 'console' ? null : b),
  });
  // Tag reports with the over-the-air update they came from (see docs/UPDATES.md).
  const scope = Sentry.getGlobalScope();
  scope.setTag('expo-update-id', Updates.updateId ?? 'embedded');
  scope.setTag('expo-channel', Updates.channel ?? 'none');
}

/** Report a handled error (for example from the crash screen). Never pass user code in `extra`. */
export function reportError(error: unknown, extra?: Record<string, string | number | boolean>) {
  if (!monitoringEnabled) { if (__DEV__) console.warn('[reportError]', error); return; }
  Sentry.captureException(error, extra ? { extra } : undefined);
}

export const wrapRoot = (C: React.ComponentType<Record<string, unknown>>) => (monitoringEnabled ? Sentry.wrap(C) : C);
