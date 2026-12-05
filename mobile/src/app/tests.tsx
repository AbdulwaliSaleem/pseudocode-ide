/**
 * Tests for the open program: Codeforces-style verdicts (Accepted, Wrong answer, Runtime error, Time limit), and
 * tests generated from the code that stay "Needs review" until the student checks them.
 * Phone version of the website's Tests tab (js/app.js "tests" and "generated tests"). Tests are kept on the program
 * (Program.tests); results only while this screen is open.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useNavigation } from 'expo-router';
import React, { useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui';
import { useEngine } from '@/engine/EngineProvider';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { goToCodeLine } from '@/nav/pendingLine';
import { usePrograms } from '@/state/ProgramsProvider';
import { useProgress } from '@/state/ProgressProvider';
import { useSettings } from '@/state/SettingsProvider';
import { judge, normOut, tid, VERDICT, type TestCase, type TestResult } from '@/tests/types';
import { MONO, type Palette } from '@/theme/colors';

const fmtMs = (ms: number) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(2)} s`);
const now = () => Date.now();
const RUN_MS = 6000;
const GEN_MS = 5000;

type CaseRun = { ok: boolean; phase?: string; error?: { message: string; line: number }; out: string; ms: number; tle: boolean; inputs: string[]; counts?: Record<string, number> | null; tooMuch?: boolean };

export default function TestsScreen() {
  const { colors: c, settings } = useSettings();
  const navigation = useNavigation();
  const engine = useEngine();
  const { current, update, files } = usePrograms();
  const { bump } = useProgress();
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const [results, setResults] = useState<Record<string, TestResult>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string>('');

  const tests = current?.tests ?? [];
  const code = current?.code ?? '';

  useLayoutEffect(() => { navigation.setOptions({ title: `Tests · ${current?.name ?? ''}` }); }, [navigation, current?.name]);

  if (!current) return null;
  const save = (next: TestCase[]) => update(current.id, { tests: next });
  const patch = (id: string, p: Partial<TestCase>) => save(tests.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const setResult = (id: string, r: TestResult | null) => setResults((m) => {
    const n = { ...m };
    if (r) n[id] = r; else delete n[id];
    return n;
  });

  /** Runs the program once, stopping it after `ms` (the engine's Stop restarts the runner). */
  const runCase = async (stdin: string[], ms: number, spec?: object): Promise<CaseRun> => {
    let out = '';
    let tle = false;
    const t0 = now();
    const timer = setTimeout(() => { tle = true; engine.stop(); }, ms);
    const r = await engine.run(
      { code, stdin, files, strict: settings.strict, interactive: false, spec },
      { onOutput: (t) => { out += t; }, onInputRequest: () => {} },
    );
    clearTimeout(timer);
    return {
      ok: r.ok, phase: r.ok ? undefined : r.phase, error: r.ok ? undefined : r.error, out, ms: r.ms ?? now() - t0,
      tle, inputs: r.inputs ?? [], counts: r.counts, tooMuch: r.tooMuch,
    };
  };

  const toResult = (m: CaseRun, expected: string | null): TestResult => {
    if (m.tle) return { verdict: 'tle', ms: m.ms, out: m.out };
    if (!m.ok) return { verdict: m.phase === 'compile' ? 'ce' : 're', message: m.error?.message ?? 'Error', line: m.error?.line, ms: m.ms, out: m.out };
    if (expected === null) return { verdict: 'ac', ms: m.ms, out: m.out, silent: !m.out.trim() };
    return judge(m.out, expected, m.ms);
  };

  const runOne = async (t: TestCase) => {
    setResult(t.id, { verdict: 'running' });
    const text = (t.input || '').replace(/\r\n/g, '\n');
    const m = await runCase(text === '' ? [] : text.replace(/\n$/, '').split('\n'), RUN_MS);
    const r = toResult(m, t.expected || '');
    setResult(t.id, r);
    return r;
  };

  const runAll = async () => {
    if (busy || !tests.length) return;
    if (engine.running) { Alert.alert('Stop the running program first'); return; }
    setBusy('run');
    setResults({});
    let ac = 0;
    let firstBad: TestCase | null = null;
    for (const t of tests) {
      const r = await runOne(t);
      if (r.verdict === 'ac') ac++;
      else if (!firstBad) firstBad = t;
      if (r.verdict === 'ce') { // the same compile error would repeat for every test
        setResults((m) => { const n = { ...m }; for (const u of tests) if (!n[u.id] || n[u.id].verdict === 'running') n[u.id] = { ...r }; return n; });
        break;
      }
    }
    setBusy('');
    if (firstBad) { const id = firstBad.id; setOpen((o) => ({ ...o, [id]: true })); }
    const msg = ac === tests.length ? `All ${ac} tests passed` : `${ac} of ${tests.length} tests passed`;
    AccessibilityInfo.announceForAccessibility(msg);
    Haptics.notificationAsync(ac === tests.length ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    if (ac === tests.length && tests.length >= 3) bump('allpass');
  };

  const runSingle = async (t: TestCase) => {
    if (busy || engine.running) return;
    setBusy('one');
    await runOne(t);
    setBusy('');
  };

  const generate = async () => {
    if (busy) return;
    if (engine.running) { Alert.alert('Stop the running program first'); return; }
    const chk = await engine.check(code, settings.strict);
    const err = chk?.errors[0];
    if (err) {
      Alert.alert('Fix the errors in your code first', `${err.line ? `Line ${err.line}: ` : ''}${err.message}`, [
        { text: 'OK' },
        ...(err.line ? [{ text: 'Show me', onPress: () => goToCodeLine(err.line) }] : []),
      ]);
      return;
    }
    const an = await engine.analyze(code);
    if (!an) { Alert.alert("Couldn't read your code", 'Try again in a moment.'); return; }
    if (an.analysis.usesRandom) {
      Alert.alert('No tests made', "Your program uses RANDOM, so its output changes every run. Tests can't check that.");
      return;
    }
    setBusy('Reading your code…');
    try {
      const first = { kind: 'typical', seed: 1, name: an.analysis.vars.length ? 'Typical values' : 'Run with no input' };
      const probe = await runCase([], GEN_MS, first);
      let specs: { name: string }[] = [first];
      if (an.analysis.vars.length) specs = (await engine.analyze(code, probe.counts ?? {}))?.plan ?? [first];
      const made = [{ spec: specs[0], m: probe }];
      for (let i = 1; i < specs.length; i++) {
        setBusy(`Generating ${i + 1} of ${specs.length}…`);
        made.push({ spec: specs[i], m: await runCase([], GEN_MS, specs[i]) });
      }
      // Replace earlier generated tests that were never reviewed; keep everything else.
      const keep = tests.filter((t) => !(t.auto && t.review));
      const removed = tests.length - keep.length;
      const next = [...keep];
      const newResults: Record<string, TestResult> = {};
      const seen = new Set(next.map((t) => normOut(t.input || '')));
      let added = 0, askedTooMuch = 0, problems = 0;
      for (const { spec, m } of made) {
        if (m.tooMuch) { askedTooMuch++; continue; }
        const input = m.inputs.join('\n');
        if (seen.has(normOut(input))) continue;
        seen.add(normOut(input));
        const r = toResult(m, null);
        const t: TestCase = { id: tid(), name: spec.name, input, expected: r.verdict === 'ac' ? m.out : '', auto: true, review: true };
        if (r.verdict !== 'ac') problems++;
        next.push(t);
        newResults[t.id] = r;
        added++;
      }
      save(next);
      setResults((old) => { const n: Record<string, TestResult> = {}; for (const t of keep) if (old[t.id]) n[t.id] = old[t.id]; return { ...n, ...newResults }; });
      let msg = added ? `Made ${added} test${added > 1 ? 's' : ''} from your code` : 'No new tests: these inputs are already covered';
      if (removed) msg += ` (replaced ${removed} unreviewed)`;
      if (problems) msg += `. ${problems} found a problem.`;
      else if (added) msg += '. Check each expected output, then tap Looks right.';
      if (askedTooMuch) msg += ` ${askedTooMuch} skipped: the program kept asking for input.`;
      Alert.alert(problems ? 'Tests made, with problems' : 'Tests made', msg);
    } finally {
      setBusy('');
    }
  };

  const addTest = () => {
    const t: TestCase = { id: tid(), name: `Test ${tests.length + 1}`, input: current.input ?? '', expected: '' };
    save([...tests, t]);
    setOpen((o) => ({ ...o, [t.id]: true }));
  };

  const remove = (t: TestCase) => Alert.alert(`Delete "${t.name}"?`, undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { save(tests.filter((x) => x.id !== t.id)); setResult(t.id, null); } },
  ]);

  const copyInput = (t: TestCase, i: number) => {
    update(current.id, { input: t.input || '' });
    Alert.alert('Input copied', `The input of test #${i + 1} is now in the Input box on the Code tab.`);
  };

  // Summary line, like the website's.
  const done = tests.map((t) => results[t.id]).filter((r) => r && r.verdict !== 'running');
  const toReview = tests.filter((t) => t.review).length;
  const ac = done.filter((r) => r.verdict === 'ac').length;
  const summary = busy && busy !== 'one'
    ? (busy === 'run' ? `Running ${Math.min(done.length + 1, tests.length)} of ${tests.length}…` : busy)
    : done.length
      ? `${ac === tests.length ? `All ${ac} passed ✓` : `${ac} of ${tests.length} passed`}${toReview ? ` · ${toReview} to review` : ''}`
      : '';
  const sumColor = !done.length || busy ? c.text2 : ac === tests.length ? (toReview ? c.accent2 : c.ok) : c.err;

  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <View style={[styles.bar, { borderBottomColor: c.line, backgroundColor: c.panel }]}>
        <View style={styles.btnRow}>
          <Button label="Run all" kind="accent" small busy={busy === 'run'} disabled={!!busy || !tests.length}
            icon={<Ionicons name="play" size={15} color={c.onAccent} />} onPress={runAll} style={{ flex: 1 }} />
          <Button label="Generate" small disabled={!!busy} busy={!!busy && busy !== 'run' && busy !== 'one'}
            accessibilityLabel="Generate tests from my code"
            icon={<Ionicons name="sparkles-outline" size={15} color={c.text} />} onPress={generate} style={{ flex: 1 }} />
          <Button label="Add" small disabled={!!busy} accessibilityLabel="Add a test"
            icon={<Ionicons name="add" size={16} color={c.text} />} onPress={addTest} style={{ flex: 1 }} />
        </View>
        {(summary !== '' || toReview > 0) && (
          <View style={styles.sumRow}>
            <Text style={{ flex: 1, color: sumColor, fontWeight: '700', fontSize: 13.5 }} accessibilityLiveRegion="polite">{summary}</Text>
            {toReview > 0 && !busy && (
              <Pressable onPress={() => save(tests.map((t) => ({ ...t, review: false })))} accessibilityRole="button" hitSlop={6}
                style={[styles.chip, { borderColor: c.ok }]}>
                <Text style={{ color: c.ok, fontWeight: '700', fontSize: 12.5 }}>✓ All look right</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: 10, gap: 10, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        {!tests.length && (
          <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel, padding: 16, gap: 10 }]}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>No tests yet</Text>
            <Text style={{ color: c.text2, lineHeight: 20 }}>
              Tap <Text style={{ fontWeight: '700' }}>Generate</Text> to make test cases from your code, or <Text style={{ fontWeight: '700' }}>Add</Text> to
              write your own input and the exact output you expect. Each test gets a verdict, like on a programming contest site.
            </Text>
            <Text style={{ color: c.text2, lineHeight: 20 }}>Try the Rainfall statistics example in the Examples tab: it comes with 10 tests.</Text>
          </View>
        )}
        {tests.map((t, i) => (
          <TestCard key={t.id} t={t} i={i} r={results[t.id]} c={c} fontSize={settings.fontSize} open={!!open[t.id]}
            disabled={!!busy}
            onToggle={() => setOpen((o) => ({ ...o, [t.id]: !o[t.id] }))}
            onPatch={(p) => { patch(t.id, p); if ('input' in p || 'expected' in p) setResult(t.id, null); }}
            onRun={() => runSingle(t)}
            onUse={() => copyInput(t, i)}
            onDelete={() => remove(t)}
            onLine={(l) => { goToCodeLine(l); router.back(); }}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function verdictInfo(r: TestResult | undefined, t: TestCase, c: Palette): { text: string; color: string } {
  if (t.review && (!r || r.verdict === 'ac')) return { text: `Needs review${r?.ms !== undefined ? ` · ${fmtMs(r.ms)}` : ''}`, color: c.accent2 };
  if (!r) return { text: 'Not run', color: c.muted };
  const extra = r.verdict === 're' && r.line ? ` · line ${r.line}` : r.ms !== undefined && r.verdict !== 'running' && r.verdict !== 'tle' ? ` · ${fmtMs(r.ms)}` : '';
  const color = r.verdict === 'ac' ? c.ok : r.verdict === 'running' ? c.text2 : r.verdict === 'tle' ? c.warn : c.err;
  return { text: VERDICT[r.verdict] + extra, color };
}

function TestCard({ t, i, r, c, fontSize, open, disabled, onToggle, onPatch, onRun, onUse, onDelete, onLine }: {
  t: TestCase; i: number; r?: TestResult; c: Palette; fontSize: number; open: boolean; disabled: boolean;
  onToggle: () => void; onPatch: (p: Partial<TestCase>) => void; onRun: () => void; onUse: () => void; onDelete: () => void; onLine: (l: number) => void;
}) {
  const v = verdictInfo(r, t, c);
  const [showOut, setShowOut] = useState(false);
  const box = [styles.box, { color: c.text, borderColor: c.line2, backgroundColor: c.codeBg, fontSize: Math.min(fontSize, 15) }];
  const outLines = r?.out !== undefined ? r.out.split('\n').length - (r.out.endsWith('\n') ? 1 : 0) : 0;
  return (
    <View style={[styles.card, { borderColor: r && r.verdict !== 'ac' && r.verdict !== 'running' ? c.err : c.line, backgroundColor: c.panel }]}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={`Test ${i + 1}, ${t.name}: ${v.text}. ${open ? 'Collapse' : 'Expand'}`} style={styles.head}>
        <Text style={{ color: c.muted, fontFamily: MONO, fontSize: 12.5 }}>#{i + 1}</Text>
        <Text style={{ flex: 1, color: c.text, fontWeight: '600' }} numberOfLines={1}>{t.name}</Text>
        {t.auto && <Text style={[styles.tag, { color: c.accent, borderColor: c.accent }]}>Auto</Text>}
        <Text style={{ color: v.color, fontWeight: '700', fontSize: 12.5 }} numberOfLines={1}>{v.text}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.muted} />
      </Pressable>

      {open && (
        <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
          <View style={styles.btnRow}>
            {t.review && (
              <Button small label="Looks right" accessibilityLabel="The expected output is right: lock it in"
                icon={<Ionicons name="checkmark" size={15} color={c.ok} />} onPress={() => onPatch({ review: false })} style={{ flex: 1.3 }} />
            )}
            <Button small label="Run" disabled={disabled} accessibilityLabel="Run this test" icon={<Ionicons name="play" size={14} color={c.text} />} onPress={onRun} style={{ flex: 1 }} />
            <Button small label="Use input" accessibilityLabel="Copy this input into the Input box" onPress={onUse} style={{ flex: 1.2 }} />
            <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel="Delete this test" style={[styles.iconBtn, { borderColor: c.line2 }]}>
              <Ionicons name="trash-outline" size={18} color={c.err} />
            </Pressable>
          </View>

          {r?.verdict === 'wa' && (
            <View style={[styles.diff, { backgroundColor: c.errSoft }]}>
              <Text style={{ color: c.text, fontWeight: '700' }}>First difference on output line {r.diffLine}</Text>
              <Text style={{ color: c.text2, fontSize: 12.5 }}>Expected:</Text>
              <Text style={[styles.code, { color: c.ok }]}>{r.expLine === null ? '(no more output)' : r.expLine || '(empty line)'}</Text>
              <Text style={{ color: c.text2, fontSize: 12.5 }}>Your program printed:</Text>
              <Text style={[styles.code, { color: c.err }]}>{r.gotLine === null ? '(nothing: the output ended)' : r.gotLine || '(empty line)'}</Text>
            </View>
          )}
          {(r?.verdict === 're' || r?.verdict === 'ce') && (
            <Pressable disabled={!r.line} onPress={() => r.line && onLine(r.line)} style={[styles.diff, { backgroundColor: c.errSoft }]}
              accessibilityRole={r.line ? 'link' : undefined}>
              <Text style={{ color: c.err, fontWeight: '700' }}>{VERDICT[r.verdict]}{r.line ? ` on line ${r.line}` : ''}</Text>
              <Text style={{ color: c.text }}>{r.message}</Text>
              {!!r.line && <Text style={{ color: c.accent, fontSize: 12.5 }}>Tap to see the line</Text>}
            </Pressable>
          )}
          {r?.verdict === 'tle' && (
            <View style={[styles.diff, { backgroundColor: c.errSoft }]}>
              <Text style={{ color: c.text, fontWeight: '700' }}>Stopped after {fmtMs(r.ms ?? 0)}</Text>
              <Text style={{ color: c.text2 }}>The program took too long. Is a loop never ending, or is it waiting for more input than the test gives?</Text>
            </View>
          )}
          {t.review && (
            <Text style={{ color: c.text2, fontSize: 13, lineHeight: 19 }}>
              {!r || r.verdict === 'ac'
                ? `${r?.silent ? 'Your program printed nothing for this input. Is an OUTPUT missing? ' : ''}This test was made from your code, so the expected output is what your program prints right now. Read it carefully: if it is right, tap Looks right. If it is wrong, fix the Expected output (that locks it in too) and then fix your code.`
                : 'This test was made from your code and found a problem above, so there is no expected output yet. Fix your code, run the test again, then check the output.'}
            </Text>
          )}

          <Text style={[styles.label, { color: c.text2 }]}>Name</Text>
          <TextInput value={t.name} onChangeText={(name) => onPatch({ name })} style={[box, { minHeight: 42 }]} accessibilityLabel="Test name" autoCorrect={false} />
          <Text style={[styles.label, { color: c.text2 }]}>Input (one value per line)</Text>
          <TextInput value={t.input} onChangeText={(input) => onPatch({ input })} multiline textAlignVertical="top" autoCapitalize="none" autoCorrect={false}
            style={box} accessibilityLabel="Test input" placeholder="One value per line" placeholderTextColor={c.muted} />
          <Text style={[styles.label, { color: c.text2 }]}>Expected output</Text>
          <TextInput value={t.expected} onChangeText={(expected) => onPatch({ expected, review: false })} multiline textAlignVertical="top" autoCapitalize="none" autoCorrect={false}
            style={box} accessibilityLabel="Expected output" placeholder="Exactly what the program should print" placeholderTextColor={c.muted} />

          {r?.out !== undefined && r.verdict !== 'running' && (
            <View>
              <Pressable onPress={() => setShowOut((s) => !s)} accessibilityRole="button" style={{ paddingVertical: 8 }}>
                <Text style={{ color: c.accent, fontWeight: '600' }}>{showOut ? '▾' : '▸'} Your output ({outLines} line{outLines === 1 ? '' : 's'})</Text>
              </Pressable>
              {showOut && <Text selectable style={[styles.code, { color: c.text, backgroundColor: c.codeBg, padding: 8, borderRadius: 8 }]}>{r.out}</Text>}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { padding: 10, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  btnRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  sumRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, minHeight: 34, justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 52 },
  tag: { fontSize: 11, fontWeight: '700', borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  iconBtn: { width: 44, height: 40, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  diff: { borderRadius: 10, padding: 10, gap: 3 },
  code: { fontFamily: MONO, fontSize: 13 },
  label: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  box: { minHeight: 80, borderWidth: 1, borderRadius: 10, padding: 10, fontFamily: MONO },
});
