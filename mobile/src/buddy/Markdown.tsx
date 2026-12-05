/**
 * Markdown for buddy answers, practice questions, marked answers and .md notes: ``` code fences (coloured),
 * # headings, - and 1. lists, | tables |, ---, `inline code`, **bold**, *italic* and [links](https://…).
 * Small on purpose: only what the website's buddy and marking produce (js/buddy.js, js/app.js gradeAnswer)
 * and what students write in notes.
 */
import React from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CodeText } from '@/components/CodeText';
import { useTheme } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';

// No lookbehind (older Hermes engines lack it), and no _underscore_ italics, so names like Max_Mark stay intact.
const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\)|\*[^*\s][^*\n]*\*)/g;

function Inline({ text, color, style }: { text: string; color: string; style?: object }) {
  const c = useTheme();
  const parts = text.split(INLINE);
  return (
    <Text selectable style={[styles.p, { color }, style]}>
      {parts.map((p, i) => {
        if (!p) return null;
        if (p.length > 1 && p.startsWith('`') && p.endsWith('`')) return <Text key={i} style={{ fontFamily: MONO, color: c.syntax.kw }}>{p.slice(1, -1)}</Text>;
        if (p.length > 3 && p.startsWith('**') && p.endsWith('**')) return <Text key={i} style={{ fontWeight: '700' }}>{p.slice(2, -2)}</Text>;
        const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(p);
        if (link) {
          const url = link[2];
          const safe = /^https?:\/\//i.test(url);
          return (
            <Text key={i} accessibilityRole={safe ? 'link' : undefined} onPress={safe ? () => Linking.openURL(url).catch(() => {}) : undefined}
              style={safe ? { color: c.accent, textDecorationLine: 'underline' } : undefined}>{link[1]}</Text>
          );
        }
        if (p.length > 2 && p.startsWith('*') && p.endsWith('*')) return <Text key={i} style={{ fontStyle: 'italic' }}>{p.slice(1, -1)}</Text>;
        return p;
      })}
    </Text>
  );
}

type Block =
  | { k: 'h'; level: number; text: string }
  | { k: 'p'; text: string }
  | { k: 'li'; mark: string; text: string }
  | { k: 'table'; rows: string[][] }
  | { k: 'hr' };

/** Splits plain Markdown (no code fences) into blocks. Exported for tests. */
export function parseBlocks(src: string): Block[] {
  const out: Block[] = [];
  const lines = src.split('\n');
  let para: string[] = [];
  const endPara = () => { if (para.length) { out.push({ k: 'p', text: para.join('\n') }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    let m: RegExpExecArray | null;
    if (!t) { endPara(); continue; }
    if ((m = /^(#{1,4})\s+(.*)$/.exec(t))) { endPara(); out.push({ k: 'h', level: m[1].length, text: m[2] }); continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { endPara(); out.push({ k: 'hr' }); continue; }
    if (t.startsWith('|')) {
      endPara();
      const rows: string[][] = [];
      for (; i < lines.length && lines[i].trim().startsWith('|'); i++) {
        const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
        if (cells.every((x) => /^:?-{2,}:?$/.test(x))) continue; // the |---| line
        rows.push(cells);
      }
      i--;
      if (rows.length) out.push({ k: 'table', rows });
      continue;
    }
    if ((m = /^([-*•]|\d+[.)])\s+(.*)$/.exec(t))) { endPara(); out.push({ k: 'li', mark: /^\d/.test(m[1]) ? m[1].replace(')', '.') : '•', text: m[2] }); continue; }
    para.push(t);
  }
  endPara();
  return out;
}

function Blocks({ text, color }: { text: string; color: string }) {
  const c = useTheme();
  return (
    <>
      {parseBlocks(text).map((b, i) => {
        if (b.k === 'h') return <Inline key={i} text={b.text} color={color} style={{ fontWeight: '800', fontSize: b.level === 1 ? 21 : b.level === 2 ? 18 : 16, lineHeight: b.level === 1 ? 28 : 24, marginTop: i ? 6 : 0 }} />;
        if (b.k === 'hr') return <View key={i} style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line2, marginVertical: 4 }} />;
        if (b.k === 'li') {
          return (
            <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 }}>
              <Text style={[styles.p, { color: c.text2, minWidth: 14 }]}>{b.mark}</Text>
              <View style={{ flex: 1 }}><Inline text={b.text} color={color} /></View>
            </View>
          );
        }
        if (b.k === 'table') {
          const n = Math.max(...b.rows.map((r) => r.length));
          // Each column as wide as its longest cell needs, within limits, so short columns (marks) stay narrow.
          const widths = Array.from({ length: n }, (_, ci) => Math.min(230, Math.max(64, 24 + 8.6 * Math.max(...b.rows.map((r) => (r[ci] ?? '').replace(/\*\*|`/g, '').length)))));
          return (
            <ScrollView key={i} horizontal style={{ marginVertical: 2 }}>
              <View style={[styles.table, { borderColor: c.line2 }]}>
                {b.rows.map((r, ri) => (
                  <View key={ri} style={[styles.tr, { borderColor: c.line2, backgroundColor: ri === 0 ? c.panel2 : 'transparent' }]}>
                    {Array.from({ length: n }, (_, ci) => (
                      <View key={ci} style={[styles.td, { borderColor: c.line2, width: widths[ci] }]}>
                        <Inline text={r[ci] ?? ''} color={color} style={{ fontSize: 13.5, lineHeight: 19, fontWeight: ri === 0 ? '700' : '400' }} />
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }
        return <Inline key={i} text={b.text} color={color} />;
      })}
    </>
  );
}

export function Markdown({ text, color }: { text: string; color: string }) {
  const c = useTheme();
  const chunks = text.split(/```[a-zA-Z]*\n?/);
  return (
    <View style={{ gap: 8 }}>
      {chunks.map((b, i) => {
        const body = b.replace(/^\n+|\n+$/g, '');
        if (!body) return null;
        return i % 2 ? (
          <CodeText key={i} code={body} style={[styles.code, { backgroundColor: c.codeBg, borderColor: c.line }]} />
        ) : (
          <Blocks key={i} text={body} color={color} />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  p: { fontSize: 15.5, lineHeight: 23 },
  code: { borderWidth: 1, borderRadius: 8, padding: 10 },
  table: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  td: { padding: 6, borderRightWidth: StyleSheet.hairlineWidth },
});
