/** The Output tab: program output, your typed answers, system lines and the error card. */
import React, { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import type { EngineError } from '@/engine/types';
import { useSettings } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';
import { useT } from '@/i18n';

export type Segment =
  | { kind: 'out'; text: string }
  | { kind: 'in'; text: string }
  | { kind: 'sys'; text: string; tone?: 'ok' | 'err' | 'muted' }
  | { kind: 'error'; error: EngineError; phase: string };

type IO = Extract<Segment, { kind: 'out' | 'in' }>;
function groups(segs: Segment[]): (IO[] | Exclude<Segment, IO>)[] {
  const res: (IO[] | Exclude<Segment, IO>)[] = [];
  for (const s of segs) {
    if (s.kind === 'out' || s.kind === 'in') {
      const last = res[res.length - 1];
      if (Array.isArray(last)) last.push(s); else res.push([s]);
    } else res.push(s);
  }
  return res;
}

export function Console({ segments, onShowLine, footer }: {
  segments: Segment[];
  onShowLine: (line: number) => void;
  footer?: React.ReactNode;
}) {
  const { colors: c, settings } = useSettings();
  const t = useT();
  const scroll = useRef<ScrollViewInstance>(null);
  const mono = { fontFamily: MONO, fontSize: settings.fontSize, lineHeight: Math.round(settings.fontSize * 1.5) };

  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1, backgroundColor: c.codeBg }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
      {segments.length === 0 && (
        <Text style={[styles.empty, { color: c.muted }]}>{t("Press Run to see your program's output here.")}</Text>
      )}
      {groups(segments).map((g, gi) => {
        if (Array.isArray(g)) {
          // Consecutive output and typed input share one Text so they flow like a terminal.
          return (
            <Text key={gi} selectable style={[mono, { color: c.text }]}>
              {g.map((s, i) => (s.kind === 'in'
                ? <Text key={i} style={{ color: c.accent2 }}>{s.text + '\n'}</Text>
                : <Text key={i}>{s.text}</Text>))}
            </Text>
          );
        }
        const s = g;
        if (s.kind === 'sys') {
          const color = s.tone === 'ok' ? c.ok : s.tone === 'err' ? c.err : c.muted;
          return <Text key={gi} style={[styles.sys, { color }]}>{s.text}</Text>;
        }
        if (s.kind !== 'error') return null;
        const e = s.error;
        return (
          <View key={gi} style={[styles.err, { backgroundColor: c.errSoft, borderColor: c.err }]}>
            <Text style={[styles.errTitle, { color: c.err }]}>
              {s.phase === 'compile' ? t("Didn't compile") : t('Runtime error')}{e.line ? ` · ${t('line')} ${e.line}` : ''}
            </Text>
            <Text style={{ color: c.text, fontSize: 14.5, lineHeight: 21 }}>{e.message}</Text>
            {!!e.trace?.length && (
              <Text style={{ color: c.text2, fontFamily: MONO, fontSize: 12 }}>
                {e.trace.map((f) => `${t('in')} ${f.name} (${t('line')} ${f.line})`).join('\n')}
              </Text>
            )}
            {!!e.line && (
              <Pressable onPress={() => onShowLine(e.line)} accessibilityRole="button">
                <Text style={{ color: c.accent, fontWeight: '700', marginTop: 2 }}>{t('Show line {n}', { n: e.line })} →</Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {footer}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 40, gap: 8 },
  empty: { fontSize: 14 },
  sys: { fontSize: 13, fontWeight: '600' },
  err: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 6 },
  errTitle: { fontWeight: '700', fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5 },
});
