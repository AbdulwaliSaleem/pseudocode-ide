/**
 * Flowchart of the open program, drawn by the website's js/flowchart.js (Cambridge symbols, one chart per
 * routine) inside a WebView. Pinch or use the buttons to zoom; tap a shape to jump to its line; Share sends a PNG.
 * Earns the "Flow artist" badge, like the website.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { File, Paths } from 'expo-file-system';
import { useNavigation } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { HtmlView, type HtmlViewHandle } from '@/components/HtmlView';
import { flowchartHtml } from '@/flowchart/html';
import { goToCodeLine } from '@/nav/pendingLine';
import { usePrograms } from '@/state/ProgramsProvider';
import { useProgress } from '@/state/ProgressProvider';
import { useTheme } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

export default function FlowchartScreen() {
  const tx = useT();
  const c = useTheme();
  const navigation = useNavigation();
  const { current } = usePrograms();
  const { bump } = useProgress();
  const view = useRef<HtmlViewHandle>(null);
  const [error, setError] = useState<{ message: string; line: number } | null>(null);
  const [ready, setReady] = useState(false);
  const code = current?.code ?? '';
  const name = (current?.name ?? 'program').replace(/\.[^.]+$/, '');
  const html = useMemo(() => flowchartHtml(code, c), [code, c]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: `Flowchart · ${current?.name ?? ''}`,
      headerRight: ready ? () => (
        <Pressable accessibilityRole="button" onPress={() => view.current?.injectJavaScript('makePng()')} hitSlop={8} style={styles.headBtn} accessibilityLabel={tx('Share the flowchart as a picture')}>
          <Ionicons name="share-outline" size={22} color={c.accent} />
        </Pressable>
      ) : undefined,
    });
  }, [navigation, current?.name, ready, c.accent, tx]);

  useEffect(() => { if (ready) bump('flows'); }, [ready, bump]);

  const onMessage = async (data: string) => {
    let m: { type: string; message?: string; line?: number; data?: string };
    try { m = JSON.parse(data); } catch { return; }
    if (m.type === 'ok') setReady(true);
    else if (m.type === 'error') setError({ message: m.message ?? 'Error', line: m.line ?? 0 });
    else if (m.type === 'line' && m.line) goToCodeLine(m.line);
    else if (m.type === 'png' && m.data) {
      try {
        if (Platform.OS === 'web') return;
        const f = new File(Paths.cache, `${name}-flowchart.png`);
        if (f.exists) f.delete();
        f.create();
        f.write(m.data.replace(/^data:image\/png;base64,/, ''), { encoding: 'base64' });
        await Sharing.shareAsync(f.uri, { mimeType: 'image/png', dialogTitle: tx('Share flowchart') });
      } catch (e) {
        Alert.alert(tx("Couldn't share the flowchart"), (e as Error).message);
      }
    }
  };

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <Ionicons name="git-network-outline" size={40} color={c.muted} />
        <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{tx('Fix the errors first')}</Text>
        <Text style={{ color: c.text2, textAlign: 'center', fontSize: 15, lineHeight: 22 }}>
          {`${error.line ? `Line ${error.line}: ` : ''}${error.message}`}
        </Text>
        {!!error.line && <Button label={tx('Show line {n}', { n: error.line })} kind="accent" onPress={() => goToCodeLine(error.line)} />}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <HtmlView ref={view} html={html} onMessage={onMessage} backgroundColor={c.bg} />
      <View style={[styles.tools, { backgroundColor: c.panel, borderTopColor: c.line }]}>
        <Text style={{ color: c.muted, fontSize: 13, flex: 1 }}>{tx('Pinch to zoom · tap a shape to see its line')}</Text>
        <Pressable accessibilityRole="button" onPress={() => view.current?.injectJavaScript('zoomBy(0.8)')} style={[styles.tool, { borderColor: c.line2 }]} accessibilityLabel={tx('Zoom out')}>
          <Ionicons name="remove" size={20} color={c.text} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => view.current?.injectJavaScript('fit()')} style={[styles.tool, { borderColor: c.line2 }]} accessibilityLabel={tx('Fit to screen')}>
          <Ionicons name="scan-outline" size={19} color={c.text} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => view.current?.injectJavaScript('zoomBy(1.25)')} style={[styles.tool, { borderColor: c.line2 }]} accessibilityLabel={tx('Zoom in')}>
          <Ionicons name="add" size={20} color={c.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  h: { fontSize: 20, fontWeight: '800' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  tool: { width: 44, height: 44, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
});
