/**
 * Shown instead of a blank screen when a screen crashes (Expo Router ErrorBoundary, exported from
 * src/app/_layout.tsx). It must not depend on the app's providers, because they may be what crashed.
 */
import * as Updates from 'expo-updates';
import React, { useEffect } from 'react';
import { Image, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { reportError } from '@/lib/monitoring';
import { dark, light } from '@/theme/colors';

export function CrashScreen({ error, retry }: { error: Error; retry: () => void }) {
  const c = useColorScheme() === 'light' ? light : dark;
  useEffect(() => { reportError(error, { where: 'error-boundary' }); }, [error]);

  const restart = () => { Updates.reloadAsync().catch(() => retry()); };

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: c.bg }]}>
      <View style={styles.box}>
        <Image source={require('../../assets/icon.png')} style={styles.icon} accessibilityIgnoresInvertColors />
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">Something went wrong</Text>
        <Text style={[styles.body, { color: c.text2 }]}>
          Sorry, this screen hit a problem. Your programs are saved on this phone, so nothing is lost.
          {'\n'}We&apos;ve been told about it.
        </Text>
        <Pressable onPress={retry} accessibilityRole="button" style={[styles.btn, { backgroundColor: c.accentBtn }]}>
          <Text style={[styles.btnText, { color: c.onAccent }]}>Try again</Text>
        </Pressable>
        <Pressable onPress={restart} accessibilityRole="button" style={[styles.btn, { backgroundColor: c.panel2, borderColor: c.line2, borderWidth: 1 }]}>
          <Text style={[styles.btnText, { color: c.text }]}>Restart the app</Text>
        </Pressable>
        {__DEV__ && <Text selectable style={[styles.dev, { color: c.err }]}>{String(error?.stack || error)}</Text>}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center' },
  box: { padding: 28, gap: 14, alignItems: 'stretch' },
  icon: { width: 64, height: 64, borderRadius: 14, alignSelf: 'center' },
  title: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 15.5, lineHeight: 23, textAlign: 'center' },
  btn: { height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
  dev: { fontFamily: 'monospace', fontSize: 11, marginTop: 10 },
});
