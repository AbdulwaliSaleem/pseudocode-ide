/**
 * View JavaScript: the JavaScript the engine makes from the open program (engine.js compile), read-only.
 * Same as the website's "View JavaScript" (js/app.js `viewJs`). Useful for curious students; nothing to edit.
 */
import * as Clipboard from 'expo-clipboard';
import { useNavigation } from 'expo-router';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useEngine } from '@/engine/EngineProvider';
import type { EngineError } from '@/engine/types';
import { goToCodeLine } from '@/nav/pendingLine';
import { usePrograms } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';
import { useT } from '@/i18n';

export default function JavaScriptScreen() {
  const tx = useT();
  const { colors: c, settings } = useSettings();
  const navigation = useNavigation();
  const { compile, ready } = useEngine();
  const { current } = usePrograms();
  const [res, setRes] = useState<{ js?: string; error?: EngineError } | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const code = current?.code ?? '';

  useEffect(() => {
    if (!ready) return;
    let live = true;
    compile(code, settings.strict).then((r) => { if (live) setRes(r); });
    return () => { live = false; };
  }, [code, settings.strict, ready, compile]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: `JavaScript · ${current?.name ?? ''}`,
      headerRight: res?.js ? () => (
        <Pressable onPress={() => { Clipboard.setStringAsync(res.js ?? ''); setCopied(true); }} hitSlop={8} style={{ paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' }} accessibilityRole="button">
          <Text style={{ color: c.accent, fontWeight: '700' }}>{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
      ) : undefined,
    });
  }, [navigation, current?.name, res, copied, c.accent]);

  return (
    <View style={{ flex: 1, backgroundColor: c.codeBg }}>
      <Text style={[styles.note, { color: c.text2, backgroundColor: c.panel, borderBottomColor: c.line }]}>
        This is the JavaScript PseudoIDE turns your pseudocode into before running it. You don&apos;t need it for the exam: it is here if you are curious.
      </Text>
      {res === undefined && <ActivityIndicator style={{ marginTop: 30 }} color={c.accent} />}
      {res === null && <Text style={[styles.note, { color: c.err }]}>{tx('Couldn\'t compile right now. Stop any running program and try again.')}</Text>}
      {res?.error && (
        <Pressable onPress={() => { if (res.error?.line) goToCodeLine(res.error.line); }} style={[styles.err, { backgroundColor: c.errSoft }]} accessibilityRole="button">
          <Text style={{ color: c.err, fontWeight: '700' }}>{tx('Fix the errors first')}{res.error.line ? ` (${tx('line')} ${res.error.line})` : ''}</Text>
          <Text style={{ color: c.text }}>{res.error.message}</Text>
        </Pressable>
      )}
      {res?.js && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12 }}>
          <ScrollView horizontal>
            <Text selectable style={{ color: c.text, fontFamily: MONO, fontSize: 12.5, lineHeight: 19 }}>{res.js}</Text>
          </ScrollView>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 13, lineHeight: 19, padding: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  err: { margin: 12, padding: 12, borderRadius: 10, gap: 4 },
});
