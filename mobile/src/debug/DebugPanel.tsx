/**
 * The Debug view of the Code tab: Variables | Trace table | Disk. Phone version of the website's
 * debugger panel (js/app.js, `renderVars`, `renderTrace`, `renderDisk`).
 */
import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { Segmented } from '@/components/ui';
import type { DbgArray } from '@/engine/types';
import { useSettings } from '@/state/SettingsProvider';
import { MONO, type Palette } from '@/theme/colors';

import type { DebugState } from './types';
import { useT } from '@/i18n';

type Pane = 'vars' | 'trace' | 'disk';
const MAX_ROWS = 300; // trace rows shown (the newest), so long loops stay smooth
const COL_W = 74;
const LINE_W = 46;
const OUT_W = 140;

const HIGHLIGHT = 'rgba(246,195,67,0.28)';

export function DebugPanel({ s, onShowLine, onStart }: { s: DebugState; onShowLine: (line: number) => void; onStart: () => void }) {
  const { colors: c } = useSettings();
  const tx = useT();
  const [pane, setPane] = useState<Pane>('vars');
  const status = s.active ? (s.line ? tx('Paused on line {n}', { n: s.line }) : tx('Running…')) : s.finished ? tx('Finished') : tx('Not started');
  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.top, { borderBottomColor: c.line }]}>
        <Segmented
          style={{ flex: 1 }}
          value={pane}
          onChange={setPane}
          options={[
            { value: 'vars', label: tx('Variables') },
            { value: 'trace', label: `${tx('Trace')}${s.rows.length ? ` (${s.rows.length})` : ''}` },
            { value: 'disk', label: tx('Disk') },
          ]}
        />
      </View>
      <Text style={[styles.status, { color: c.muted }]} accessibilityLiveRegion="polite">{status}</Text>
      {pane === 'vars' && <Vars s={s} c={c} onStart={onStart} />}
      {pane === 'trace' && <Trace s={s} c={c} onShowLine={onShowLine} />}
      {pane === 'disk' && <Disk s={s} c={c} />}
    </View>
  );
}

function Empty({ c, children }: { c: Palette; children: React.ReactNode }) {
  return <Text style={[styles.empty, { color: c.text2 }]}>{children}</Text>;
}

function Vars({ s, c, onStart }: { s: DebugState; c: Palette; onStart: () => void }) {
  const tx = useT();
  const { view, prev } = s;
  const names = Object.keys(view.scal);
  const arrs = Object.keys(view.arrs);
  if (!names.length && !arrs.length) {
    return (
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
        <Empty c={c}>
          Step through your program one line at a time and watch every variable change.{'\n\n'}
          Tap a line number in the Code view to add a red breakpoint dot, and the debugger runs straight to it.
          The trace table fills in as you go, just like a Paper 2 trace table.
        </Empty>
        {!s.active && (
          <Pressable onPress={onStart} accessibilityRole="button" style={[styles.start, { backgroundColor: c.accentBtn }]}>
            <Text style={{ color: c.onAccent, fontWeight: '700', fontSize: 15 }}>{tx('🐞 Start debugging')}</Text>
          </Pressable>
        )}
      </ScrollView>
    );
  }
  const changed = (k: string, v: string) => !!prev && prev.scal[k] !== v && !(prev.scal[k] === undefined && v === '');
  return (
    <ScrollView contentContainerStyle={{ padding: 10, gap: 10 }}>
      {view.stack.length > 0 && (
        <Text style={{ color: c.text2, fontSize: 12.5 }}>{tx('In')} {[tx('Main program'), ...view.stack].join(' › ')}</Text>
      )}
      {names.length > 0 && (
        <View style={styles.scalWrap}>
          {names.map((k) => {
            const v = view.scal[k];
            const chg = changed(k, v);
            return (
              <View key={k} accessibilityLabel={`${k} is ${v === '' ? 'empty' : v}${chg ? ', just changed' : ''}`}
                style={[styles.varBox, { borderColor: chg ? '#f6c343' : c.line2, backgroundColor: chg ? HIGHLIGHT : c.panel }]}>
                <Text style={[styles.varName, { color: c.muted }]} numberOfLines={1}>{k}</Text>
                <Text style={[styles.varVal, { color: v === '' ? c.muted : c.text }]} numberOfLines={3}>{v === '' ? '–' : v}</Text>
              </View>
            );
          })}
        </View>
      )}
      {arrs.map((k) => <ArrayView key={k} name={k} a={view.arrs[k]} pa={prev?.arrs[k]} c={c} />)}
    </ScrollView>
  );
}

function ArrayView({ name, a, pa, c }: { name: string; a: DbgArray; pa?: DbgArray; c: Palette }) {
  const bounds = a.lo.map((l, i) => `${l}:${a.hi[i]}`).join(', ');
  const box = (i: number, label: string | number) => {
    const chg = !!pa && pa.data[i] !== a.data[i];
    return (
      <View key={i} style={[styles.cell, { borderColor: chg ? '#f6c343' : c.line2, backgroundColor: chg ? HIGHLIGHT : c.codeBg }]}>
        {label !== '' && <Text style={{ color: c.muted, fontSize: 10, fontFamily: MONO }}>{label}</Text>}
        <Text style={{ color: c.text, fontFamily: MONO, fontSize: 13 }} numberOfLines={2}>{a.data[i] ?? ''}</Text>
      </View>
    );
  };
  let body: React.ReactNode;
  if (a.lo.length === 1) {
    body = <View style={styles.row}>{a.data.map((_, i) => box(i, a.lo[0] + i))}</View>;
  } else {
    const nc = a.hi[1] - a.lo[1] + 1;
    const nr = Math.ceil(a.data.length / nc);
    body = (
      <View>
        <View style={styles.row}>
          <View style={styles.head} />
          {Array.from({ length: nc }, (_, j) => <Text key={j} style={[styles.head, { color: c.muted }]}>{a.lo[1] + j}</Text>)}
        </View>
        {Array.from({ length: nr }, (_, r) => (
          <View key={r} style={styles.row}>
            <Text style={[styles.head, { color: c.muted }]}>{a.lo[0] + r}</Text>
            {Array.from({ length: nc }, (_, j) => box(r * nc + j, ''))}
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={[styles.arr, { borderColor: c.line, backgroundColor: c.panel }]}>
      <Text style={{ color: c.text, fontSize: 13, marginBottom: 6 }}>
        <Text style={{ fontWeight: '700' }}>{name}</Text> ARRAY[{bounds}] OF {a.type}
        {a.size > a.data.length ? <Text style={{ color: c.muted }}>{`  (first ${a.data.length} of ${a.size} shown)`}</Text> : null}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator>{body}</ScrollView>
    </View>
  );
}

function Trace({ s, c, onShowLine }: { s: DebugState; c: Palette; onShowLine: (line: number) => void }) {
  const tx = useT();
  const vRef = useRef<ScrollViewInstance>(null);
  if (!s.rows.length) {
    return (
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <Empty c={c}>
          The trace table fills in as your program runs: a new row each time a variable changes or something is output,
          just like a Paper 2 trace table. Start debugging from the ⋯ menu, then Step.
        </Empty>
      </ScrollView>
    );
  }
  const shown = s.rows.length > MAX_ROWS ? s.rows.slice(-MAX_ROWS) : s.rows;
  const hasOut = s.rows.some((r) => r.out);
  const cellStyle = [styles.td, { borderColor: c.line }];
  return (
    <View style={{ flex: 1 }}>
      {s.rows.length > MAX_ROWS && <Text style={[styles.status, { color: c.muted }]}>{tx('Showing the last {n} of {total} rows', { n: MAX_ROWS, total: s.rows.length })}</Text>}
      <ScrollView horizontal style={{ flex: 1 }}>
        <View>
          <View style={[styles.tr, { backgroundColor: c.panel2 }]}>
            <Text style={[cellStyle, styles.th, { width: LINE_W, color: c.text2 }]}>{tx('Line')}</Text>
            {s.cols.map((k) => <Text key={k} numberOfLines={1} style={[cellStyle, styles.th, { width: COL_W, color: c.text }]}>{k}</Text>)}
            {hasOut && <Text style={[cellStyle, styles.th, { width: OUT_W, color: c.text }]}>OUTPUT</Text>}
          </View>
          <ScrollView ref={vRef} style={{ flex: 1 }} onContentSizeChange={() => vRef.current?.scrollToEnd({ animated: false })}>
            {shown.map((r, i) => (
              <View key={i} style={[styles.tr, r.err && { backgroundColor: c.errSoft }]}>
                <Pressable onPress={() => r.line > 0 && onShowLine(r.line)} accessibilityRole="link" accessibilityLabel={tx('Line {n}, show in code', { n: r.line })}
                  style={[cellStyle, { width: LINE_W, justifyContent: 'center' }]}>
                  <Text style={{ color: c.accent, fontFamily: MONO, fontSize: 12.5, textDecorationLine: 'underline' }}>{r.line > 0 ? r.line : ''}</Text>
                </Pressable>
                {s.cols.map((k) => (
                  <Text key={k} numberOfLines={2} style={[cellStyle, styles.tdText, { width: COL_W, color: c.text }]}>
                    {k in r.ch ? (r.ch[k] === '' ? '–' : r.ch[k]) : ''}
                  </Text>
                ))}
                {hasOut && <Text numberOfLines={4} style={[cellStyle, styles.tdText, { width: OUT_W, color: r.err ? c.err : c.accent2 }]}>{(r.out ?? '').replace(/\n$/, '')}</Text>}
              </View>
            ))}
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}

function Disk({ s, c }: { s: DebugState; c: Palette }) {
  const tx = useT();
  const names = Object.keys(s.files);
  if (!names.length) {
    return (
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <Empty c={c}>{tx('No files on the disk yet. A program can make one with OPENFILE "Data.txt" FOR WRITE.')}</Empty>
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 10, gap: 10 }}>
      {names.map((n) => {
        const now = String(s.files[n]).replace(/\n$/, '').split('\n');
        const was = s.startFiles[n] === undefined ? null : String(s.startFiles[n]).replace(/\n$/, '').split('\n');
        const tag = was === null ? 'new' : now.join('\n') !== was.join('\n') ? 'changed' : '';
        return (
          <View key={n} style={[styles.arr, { borderColor: c.line, backgroundColor: c.panel }]}>
            <Text style={{ color: c.text, fontWeight: '700', marginBottom: 4 }}>
              📄 {n}{tag ? <Text style={{ color: '#b7791f' }}>{`  ${tag}`}</Text> : null}
              <Text style={{ color: c.muted, fontWeight: '400' }}>{`  ${now.length} line${now.length === 1 ? '' : 's'}`}</Text>
            </Text>
            {now.slice(0, 300).map((l, i) => {
              const chg = !was || was[i] !== l;
              return (
                <Text key={i} style={{ fontFamily: MONO, fontSize: 12.5, color: c.text, backgroundColor: chg ? HIGHLIGHT : 'transparent' }}>
                  <Text style={{ color: c.muted }}>{String(i + 1).padStart(3, ' ')}  </Text>{l}
                </Text>
              );
            })}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', padding: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  status: { fontSize: 12, paddingHorizontal: 12, paddingVertical: 4 },
  empty: { fontSize: 14, lineHeight: 21 },
  start: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  scalWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  varBox: { minWidth: 96, maxWidth: '100%', borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  varName: { fontSize: 11.5, fontFamily: MONO },
  varVal: { fontSize: 15, fontFamily: MONO, fontWeight: '600' },
  arr: { borderWidth: 1, borderRadius: 12, padding: 10 },
  row: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  cell: { minWidth: 46, minHeight: 40, borderWidth: 1, borderRadius: 6, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  head: { width: 30, fontSize: 11, textAlign: 'center', textAlignVertical: 'center', fontFamily: MONO },
  tr: { flexDirection: 'row', minHeight: 36 },
  td: { borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 6, paddingVertical: 6 },
  th: { fontWeight: '700', fontSize: 12.5, fontFamily: MONO },
  tdText: { fontFamily: MONO, fontSize: 12.5 },
});
