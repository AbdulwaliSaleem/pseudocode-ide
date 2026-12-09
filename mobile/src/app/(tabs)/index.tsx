/**
 * Code screen: the IDE. Three views like the website's phone layout: Code | Input | Output.
 * Running, checking and formatting go through useEngine() (the hidden WebView, see src/engine).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Alert, BackHandler, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CodeEditor, type ChangeKind, type CodeEditorHandle } from '@/components/CodeEditor';
import { Console, type Segment } from '@/components/Console';
import { SymbolBar } from '@/components/SymbolBar';
import { Button, Segmented, Toggle } from '@/components/ui';
import { useEngine } from '@/engine/EngineProvider';
import type { CheckResult } from '@/engine/types';
import { History } from '@/editor/history';
import { insertBus } from '@/lib/insertBus';
import { allowNewProgram } from '@/plan/plan';
import { usePrograms } from '@/state/ProgramsProvider';
import { setLastError } from '@/buddy/lastRun';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { useProgress } from '@/state/ProgressProvider';
import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { NewProgramSheet } from '@/components/NewProgramSheet';
import { takePendingLine } from '@/nav/pendingLine';
import { useSettings } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';
import { track } from '@/lib/analytics';
import { shareUrl } from '@/lib/shareLink';
import { ExamBar } from '@/exam/ExamBar';
import { useExam } from '@/exam/ExamProvider';
import { DebugBar } from '@/debug/DebugBar';
import { DebugPanel } from '@/debug/DebugPanel';
import { Markdown } from '@/buddy/Markdown';
import { addRows, emptyDebug, type DebugState } from '@/debug/types';
import { useT } from '@/i18n';

type View3 = 'code' | 'input' | 'output' | 'debug';
// Output shown on screen is capped and batched: re-rendering a huge Text many times a second freezes cheap
// phones when a program prints in a loop. The engine itself stops a program after 2,000,000 characters.
const MAX_OUTPUT = 30_000; // characters kept on screen (the newest)
const OUTPUT_FLUSH_MS = 100;

const fmtMs = (ms: number) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(2)} s`);

export default function CodeScreen() {
  const t = useT();
  const { settings, update: updateSettings, colors: c } = useSettings();
  const { current, update, files, setFiles, create, programs } = usePrograms();
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const { run: noteRun, bump } = useProgress();
  const { exam } = useExam();
  const [menu, setMenu] = useState(false);
  const [newSheet, setNewSheet] = useState(false);
  const engine = useEngine();
  const editor = useRef<CodeEditorHandle>(null);

  const [view, setView] = useState<View3>('code');
  // Tablets and wide windows: code on the left, Input / Output / Debug on the right (`side`).
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const [side, setSide] = useState<Exclude<View3, 'code'>>('output');
  const show = useCallback((v: View3) => { setView(v); if (v !== 'code') setSide(v); }, []);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [unseen, setUnseen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState('');
  const [problems, setProblems] = useState<CheckResult | null>(null);
  const [cursorLine, setCursorLine] = useState(1);
  // Line of the last runtime error, marked in the editor until the code changes.
  const [runErrorLine, setRunErrorLine] = useState<number | undefined>(undefined);
  // Debugger: state of the current debug run, and breakpoints per program (kept while the app is open).
  const [dbg, setDbg] = useState<DebugState>(emptyDebug);
  const [bpMap, setBpMap] = useState<Record<string, number[]>>({});
  const viewRef = useRef(view);
  const outShown = useRef(false);
  useEffect(() => {
    viewRef.current = wide ? 'code' : view; // Back leaves the app when the code is always on screen
    outShown.current = wide ? side === 'output' : view === 'output';
  }, [view, wide, side]);
  const { check, ready } = engine;

  const code = current?.code ?? '';
  // Markdown notes (a program whose name ends in .md): no checking or running, and a Preview, like the website's .md tabs.
  const isMd = /\.md$/i.test(current?.name ?? '');
  const [preview, setPreview] = useState(false);
  const input = current?.input ?? '';

  // Undo/redo: one History per program, kept while the app is open.
  const histories = useRef(new Map<string, History>());
  const [hist, setHist] = useState({ canUndo: false, canRedo: false });
  const syncHist = (h: History | undefined) => setHist({ canUndo: !!h?.canUndo, canRedo: !!h?.canRedo });
  const currentId = current?.id;
  useEffect(() => {
    if (!currentId) return;
    let h = histories.current.get(currentId);
    if (!h) { h = new History(code); histories.current.set(currentId, h); }
    syncHist(h);
    // Only when switching programs; edits update the history themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);
  const changeCode = useCallback((next: string, kind: ChangeKind) => {
    if (!currentId) return;
    const h = histories.current.get(currentId);
    h?.record(next, Date.now(), kind === 'insert');
    update(currentId, { code: next });
    syncHist(h);
    setRunErrorLine(undefined);
  }, [currentId, update]);
  const step = (dir: 'undo' | 'redo') => {
    if (!currentId) return;
    const h = histories.current.get(currentId);
    const v = h ? (dir === 'undo' ? h.undo() : h.redo()) : null;
    if (v == null) return;
    update(currentId, { code: v });
    syncHist(h);
    Haptics.selectionAsync().catch(() => {});
  };

  // A line asked for by another screen (flowchart, debugger, tests…): show it when we come back.
  useFocusEffect(useCallback(() => {
    const l = takePendingLine();
    if (l) { show('code'); setTimeout(() => editor.current?.goToLine(l), 120); }
  }, [show]));

  // Android Back: from Input or Output, go back to Code instead of leaving the app.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (viewRef.current === 'code') return false;
      show('code');
      return true;
    });
    return () => sub.remove();
  }, [show]));

  // Live error checking, like the website's red underlines: re-check 600 ms after typing stops.
  useEffect(() => {
    if (!ready || isMd) return;
    const t = setTimeout(() => { check(code, settings.strict).then((r) => r && setProblems(r)); }, 600);
    return () => clearTimeout(t);
  }, [code, settings.strict, ready, check, isMd]);

  // Snippets inserted from the syntax guide.
  useEffect(() => insertBus.subscribe((text) => { show('code'); setTimeout(() => editor.current?.insert(text), 50); }), [show]);

  const append = useCallback((seg: Segment) => {
    setSegments((list) => {
      const last = list[list.length - 1];
      const next: Segment[] = seg.kind === 'out' && last && last.kind === 'out'
        ? [...list.slice(0, -1), { kind: 'out', text: last.text + seg.text }]
        : [...list, seg];
      // Drop the oldest output once there is more than MAX_OUTPUT on screen.
      let extra = next.reduce((n, s) => n + (s.kind === 'out' ? s.text.length : 0), 0) - MAX_OUTPUT;
      for (let i = 0; extra > 0 && i < next.length; i++) {
        const s = next[i];
        if (s.kind !== 'out') continue;
        const cut = Math.min(extra, s.text.length);
        next[i] = { kind: 'out', text: '…' + s.text.slice(cut + 1) };
        extra -= cut;
      }
      return next;
    });
    if (!outShown.current) setUnseen(true);
  }, []);

  // Program output is collected here and shown at most every OUTPUT_FLUSH_MS.
  const outBuf = useRef('');
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushOut = useCallback(() => {
    if (flushTimer.current) { clearTimeout(flushTimer.current); flushTimer.current = null; }
    const text = outBuf.current;
    outBuf.current = '';
    if (text) append({ kind: 'out', text });
  }, [append]);
  const queueOut = useCallback((text: string) => {
    outBuf.current += text;
    if (outBuf.current.length > MAX_OUTPUT * 2) outBuf.current = outBuf.current.slice(-MAX_OUTPUT);
    if (!flushTimer.current) flushTimer.current = setTimeout(flushOut, OUTPUT_FLUSH_MS);
  }, [flushOut]);

  const bps = useMemo(() => (currentId && bpMap[currentId]) || [], [bpMap, currentId]);
  const toggleBp = useCallback((line: number) => {
    if (!currentId) return;
    setBpMap((m) => {
      const list = m[currentId] ?? [];
      return { ...m, [currentId]: list.includes(line) ? list.filter((l) => l !== line) : [...list, line].sort((a, b) => a - b) };
    });
    Haptics.selectionAsync().catch(() => {});
  }, [currentId]);

  const run = useCallback(async (debug = false) => {
    if (!current) return;
    if (isMd && !engine.running) { Alert.alert(t('This is a note'), t("{name} is a Markdown note, so it can't be run. Open a pseudocode program to run it.", { name: current.name })); return; }
    if (engine.running) { engine.stop(); return; }
    const debugOpt = debug ? { mode: (bps.length ? 'run' : 'step') as 'run' | 'step', bps } : null;
    setDbg(debug ? { ...emptyDebug(), active: true, startFiles: files, files } : emptyDebug());
    const stdin = input === '' ? [] : input.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
    outBuf.current = '';
    setSegments([{ kind: 'sys', text: `▶ ${stdin.length ? t(stdin.length > 1 ? 'Running {name} with {n} input lines' : 'Running {name} with 1 input line', { name: current.name, n: stdin.length }) : t('Running {name}', { name: current.name })}`, tone: 'muted' }]);
    if (debug) show('debug'); else { show('output'); setUnseen(false); }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const r = await engine.run(
      { code, stdin, files, strict: settings.strict, interactive: settings.interactive, debug: debugOpt },
      {
        onOutput: queueOut,
        onPause: (p) => {
          flushOut();
          setDbg((s) => ({ ...s, ...addRows(s, p.rows), line: p.line, prev: s.view, view: { scal: p.scal, arrs: p.arrs, stack: p.stack }, files: p.files ?? s.files }));
          editor.current?.revealLine(p.line);
          AccessibilityInfo.announceForAccessibility(t('Paused on line {n}', { n: p.line }));
        },
        onInputRequest: () => { flushOut(); setAsking(true); show('output'); AccessibilityInfo.announceForAccessibility(t('The program is waiting for input')); },
      }
    );
    flushOut();
    setAsking(false);
    setAnswer('');
    if (debug) {
      setDbg((s) => {
        const d = r.dbg;
        const next: DebugState = { ...s, ...addRows(s, d?.rows), active: false, line: 0, finished: true, files: r.files ?? s.files };
        if (d?.last) { next.prev = s.view; next.view = { scal: d.last.scal, arrs: d.last.arrs, stack: [] }; }
        return next;
      });
    }
    if (r.ok) {
      setLastError(null);
      noteRun(true);
      append({ kind: 'sys', text: `✓ ${t('Finished in {time}', { time: fmtMs(r.ms) })}`, tone: 'ok' });
      AccessibilityInfo.announceForAccessibility(t('Program finished'));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (r.phase === 'stopped') {
      append({ kind: 'sys', text: `■ ${t('Stopped')}`, tone: 'muted' });
    } else {
      const e = r.error ?? { message: 'Unknown error', line: 0 };
      append({ kind: 'error', error: e, phase: r.phase });
      setRunErrorLine(e.line || undefined);
      setLastError({ message: e.message, line: e.line || undefined, programId: current.id });
      noteRun(false);
      AccessibilityInfo.announceForAccessibility(`Error${e.line ? ` on line ${e.line}` : ''}: ${e.message}`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
    if (r.files && JSON.stringify(r.files) !== JSON.stringify(files)) setFiles(r.files);
  }, [current, engine, input, code, files, settings.strict, settings.interactive, append, setFiles, queueOut, flushOut, noteRun, bps, isMd, show, t]);

  const dbgCmd = (cmd: 'run' | 'step' | 'over' | 'out') => {
    if (!dbg.active || !dbg.line) return;
    engine.debugCmd(cmd, bps);
    if (cmd !== 'run') bump('steps');
    setDbg((s) => ({ ...s, line: 0 }));
  };
  const startDebug = () => { if (!engine.running) run(true); };

  const sendAnswer = () => {
    append({ kind: 'in', text: answer });
    engine.sendInput(answer);
    setAnswer('');
    setAsking(false);
  };

  const format = async () => {
    const f = await engine.format(code);
    if (f != null && f !== code) changeCode(f, 'insert');
  };

  const shareProgram = () => {
    if (!current) return;
    const url = shareUrl({ code, input, name: current.name });
    track('share');
    Share.share({ message: `${current.name} on PseudoIDE: ${url}` }).catch(() => {});
  };

  const showLine = (line: number) => { show('code'); setTimeout(() => editor.current?.goToLine(line), 80); };

  if (!current) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} />;

  const err = isMd ? undefined : problems?.errors[0];
  // Real warnings first; style tips (info) only when there is nothing else to say.
  const warn = isMd ? undefined : problems?.warnings?.find((w) => !w.info) ?? problems?.warnings?.[0];

  /** The "More" menu (⋯ on the Code header). Same tools as the website's toolbar, phone-sized. */
  // Tools that only make sense for pseudocode are left out for Markdown notes.
  const moreActions: SheetAction[] = [
    ...(isMd ? [] : [
    { icon: 'bug-outline', label: t('Debug and trace table'), hint: t('Step through line by line and watch the variables'), onPress: startDebug },
    { icon: 'radio-button-on-outline', label: bps.includes(cursorLine) ? t('Remove the breakpoint on line {n}', { n: cursorLine }) : t('Breakpoint on line {n}', { n: cursorLine }), hint: t('The debugger pauses here. You can also tap a line number'), onPress: () => toggleBp(cursorLine) },
    { icon: 'checkmark-done-outline', label: `${t('Tests')}${current.tests?.length ? ` (${current.tests.length})` : ''}`, hint: t('Check the output for set inputs, or make tests from your code'), onPress: () => router.push('/tests') },
    { icon: 'git-network-outline', label: t('Flowchart'), hint: t('Draw this program with Cambridge symbols'), onPress: () => router.push('/flowchart') },
    ] as SheetAction[]),
    { icon: 'folder-open-outline', label: `${t('Files')}${Object.keys(files).length ? ` (${Object.keys(files).length})` : ''}`, hint: t('Text files for OPENFILE, READFILE and WRITEFILE'), onPress: () => router.push('/files') },
    { icon: 'share-social-outline', label: t('Share program'), hint: t('Send a link that opens it on the website'), onPress: shareProgram },
    ...(isMd ? [] : [
      { icon: 'color-wand-outline', label: t('Format code'), hint: t('Indent it the exam way'), onPress: format },
      { icon: 'logo-javascript', label: t('View JavaScript'), hint: t('See what your pseudocode turns into'), onPress: () => router.push('/javascript') },
    ] as SheetAction[]),
    { icon: 'timer-outline', label: exam ? t('Exam: open the question') : t('Exam mode'), hint: exam ? exam.title : t('A timed Paper 2 question, marked when you submit'), onPress: () => router.push(exam ? '/question' : '/exam') },
    { icon: 'document-text-outline', label: t('New note'), hint: t('A Markdown file for your own notes'), onPress: async () => { if (!(await allowNewProgram(programs.length))) return; create({ name: 'notes.md', code: '# My notes\n\n' }); setPreview(false); show('code'); } },
    { icon: 'help-circle-outline', label: t('Syntax guide'), hint: t('Every keyword, with examples to insert'), onPress: () => router.push('/reference') },
  ];

  const codePanel = (
    <View style={[styles.panel, { borderColor: c.line }]}>
      {current.task && (
        <Pressable onPress={() => router.push('/question')} accessibilityRole="button" accessibilityLabel={t('Practice question: {title}. Open the question', { title: current.task.title })}
          style={[styles.problems, { backgroundColor: c.accentSoft, borderBottomColor: c.line }]}>
          <Ionicons name="document-text-outline" size={16} color={c.accent} />
          <Text numberOfLines={1} style={{ flex: 1, color: c.text, fontSize: 13, fontWeight: '600' }}>{current.task.title}{current.task.marks ? ` (${current.task.marks} marks)` : ''}</Text>
          <Text style={{ color: c.accent, fontSize: 12.5, fontWeight: '700' }}>{current.task.assignmentId ? t('Class task · hand in') : current.task.lastMark ? t('Marked · view') : t('Question')}</Text>
        </Pressable>
      )}
      {isMd ? (
        <View style={[styles.problems, { backgroundColor: c.panel, borderBottomColor: c.line }]}>
          <Ionicons name="document-text-outline" size={15} color={c.accent2} />
          <Text style={{ flex: 1, color: c.text2, fontSize: 12.5 }}>{t('Markdown note')}</Text>
          <Segmented value={preview ? 'preview' : 'write'} onChange={(v) => setPreview(v === 'preview')} style={{ width: 170 }}
            options={[{ value: 'write', label: t('Write') }, { value: 'preview', label: t('Preview') }]} />
        </View>
      ) : (
      <Pressable
        onPress={() => { const l = err?.line || warn?.line; if (l) showLine(l); }}
        style={[styles.problems, { backgroundColor: err ? c.errSoft : c.panel, borderBottomColor: c.line }]}
        accessibilityRole={err || warn ? 'button' : undefined}>
        <View style={[styles.dot, { backgroundColor: err ? c.err : warn && !warn.info ? c.warn : warn ? c.accent2 : c.ok }]} />
        <Text numberOfLines={2} style={{ flex: 1, color: err ? c.err : c.text2, fontSize: 12.5 }}>
          {err ? `${t('Line')} ${err.line}: ${err.message}` : warn ? `${warn.info ? t('Tip') : t('Line')} ${warn.info ? `(${t('line')} ${warn.line})` : warn.line}: ${warn.msg}` : problems ? t('No problems') : t('Checking…')}
        </Text>
        <Text style={{ color: c.muted, fontSize: 12, fontFamily: MONO }}>Ln {cursorLine}</Text>
      </Pressable>
      )}
      {isMd && preview ? (
        <ScrollView style={{ flex: 1, backgroundColor: c.codeBg }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
          {code.trim() ? <Markdown text={code} color={c.text} /> : <Text style={{ color: c.muted }}>{t('Nothing to preview yet. Tap Write and add some notes.')}</Text>}
        </ScrollView>
      ) : (
      <CodeEditor
        ref={editor}
        value={code}
        onChange={changeCode}
        errorLine={err?.line || runErrorLine}
        breakpoints={bps}
        onToggleBreakpoint={isMd ? undefined : toggleBp}
        debugLine={dbg.active ? dbg.line || undefined : undefined}
        onCursorLine={setCursorLine}
        placeholder={isMd ? t('# My notes\n\nWrite in Markdown: # headings, - lists, **bold**') : t('// Write your pseudocode here')}
        plain={isMd}
      />
      )}
      <SymbolBar
        onInsert={(t) => editor.current?.insert(t)}
        onUndo={() => step('undo')}
        onRedo={() => step('redo')}
        canUndo={hist.canUndo}
        canRedo={hist.canRedo}
      />
    </View>
  );
  const inputPanel = (
    <View style={[styles.panel, { borderColor: c.line, backgroundColor: c.codeBg }]}>
      <Text style={[styles.hint, { color: c.text2 }]}>
        One value per line. Each INPUT reads the next line.
      </Text>
      <TextInput
        value={input}
        onChangeText={(v) => update(current.id, { input: v })}
        multiline
        textAlignVertical="top"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={'e.g.\nAda\n15'}
        placeholderTextColor={c.muted}
        accessibilityLabel={t('Program input')}
        style={[styles.inputBox, { color: c.text, fontSize: settings.fontSize }]}
      />
      <View style={[styles.switchRow, { borderTopColor: c.line }]}>
        <Text style={{ color: c.text, flex: 1 }}>{t('Ask me when the input runs out')}</Text>
        <Toggle value={settings.interactive} onValueChange={(v) => updateSettings({ interactive: v })} accessibilityLabel={t('Ask me when the input runs out')} />
      </View>
    </View>
  );
  const debugPanel = (
    <View style={[styles.panel, { borderColor: c.line }]}>
      <DebugPanel s={dbg} onShowLine={showLine} onStart={startDebug} />
    </View>
  );
  const outputPanel = (
    <View style={[styles.panel, { borderColor: c.line }]}>
      <Console
        segments={segments}
        onShowLine={showLine}
      />
      {asking && (
        <View style={[styles.ask, { borderTopColor: c.line, backgroundColor: c.panel }]}>
          <TextInput
            autoFocus
            value={answer}
            onChangeText={setAnswer}
            onSubmitEditing={sendAnswer}
            submitBehavior="submit"
            returnKeyType="send"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={t('Type a value for INPUT')}
            placeholderTextColor={c.muted}
            accessibilityLabel={t('Answer for INPUT')}
            style={[styles.askInput, { color: c.text, borderColor: c.accent, backgroundColor: c.codeBg }]}
          />
          <Button label={t('Send')} kind="accent" onPress={sendAnswer} />
        </View>
      )}
    </View>
  );

  const segBar = (
    <Segmented
      style={wide ? [styles.seg, { marginTop: 0, marginHorizontal: 8 }] : styles.seg}
      value={wide ? side : view}
      onChange={(v) => { show(v); if (v === 'output') setUnseen(false); }}
      options={[
        ...(wide ? [] : [{ value: 'code' as const, label: t('Code') }]),
        { value: 'input', label: t('Input') },
        { value: 'output', label: asking ? `${t('Output')} •` : t('Output'), dot: unseen || asking },
        { value: 'debug', label: t('Debug'), dot: dbg.active && dbg.line > 0 },
      ]}
    />
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}>
      {/* Header: name, format, run */}
      <View style={[styles.header, { borderBottomColor: c.line }]}>
        <TextInput
          value={current.name}
          onChangeText={(name) => update(current.id, { name })}
          style={[styles.name, { color: c.text }]}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={t('Program name')}
        />
        <Pressable accessibilityRole="button" onPress={() => setNewSheet(true)} hitSlop={8} accessibilityLabel={t('New program or note')} style={styles.iconBtn}>
          <Ionicons name="add-circle-outline" size={24} color={c.text2} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setMenu(true)} hitSlop={8} accessibilityLabel={t('More: flowchart, debugger, tests, files and more')} style={styles.iconBtn}>
          <Ionicons name="ellipsis-horizontal-circle-outline" size={25} color={c.text2} />
        </Pressable>
        <Button
          label={engine.running ? t('Stop') : t('Run')}
          kind={engine.running ? 'danger' : 'accent'}
          icon={<Ionicons name={engine.running ? 'stop' : 'play'} size={16} color={engine.running ? c.err : c.onAccent} />}
          onPress={() => run(false)}
          style={{ minWidth: 84, marginLeft: 4 }}
        />
      </View>

      <ExamBar />
      {!wide && segBar}

      {dbg.active && (wide || view === 'code' || view === 'debug') && (
        <DebugBar
          text={dbg.line ? `${t('Paused on line {n}', { n: dbg.line })}${dbg.view.stack.length ? ` (${dbg.view.stack[dbg.view.stack.length - 1]})` : ''}` : asking ? t('Waiting for input (see Output)') : t('Running…')}
          canStep={dbg.line > 0}
          onCmd={dbgCmd}
          onStop={() => engine.stop()}
        />
      )}

      {/* Keeps the code, key row and answer box above the keyboard (see src/lib/useKeyboardPad.ts). */}
      <View ref={keyboardBox} style={{ flex: 1, paddingBottom: keyboardPad }}>
        {wide ? (
          <View style={{ flex: 1, flexDirection: 'row', paddingTop: 8 }}>
            <View style={{ flex: 1.35 }}>{codePanel}</View>
            <View style={{ flex: 1 }}>
              {segBar}
              {side === 'input' ? inputPanel : side === 'debug' ? debugPanel : outputPanel}
            </View>
          </View>
        ) : view === 'code' ? codePanel : view === 'input' ? inputPanel : view === 'debug' ? debugPanel : outputPanel}
      </View>
      <ActionSheet visible={menu} onClose={() => setMenu(false)} title={current.name} actions={moreActions} />
      <NewProgramSheet visible={newSheet} onClose={() => setNewSheet(false)} onCreated={() => { setPreview(false); show('code'); }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { flex: 1, minWidth: 0, fontFamily: MONO, fontSize: 15, fontWeight: '600', paddingVertical: 6 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  seg: { marginHorizontal: 10, marginTop: 8, marginBottom: 6 },
  panel: { flex: 1, marginHorizontal: 8, marginBottom: 8, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  problems: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40, borderBottomWidth: StyleSheet.hairlineWidth },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hint: { fontSize: 13, paddingHorizontal: 14, paddingTop: 12 },
  inputBox: { flex: 1, fontFamily: MONO, padding: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  ask: { flexDirection: 'row', gap: 8, padding: 8, borderTopWidth: StyleSheet.hairlineWidth },
  askInput: { flex: 1, height: 46, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, fontFamily: MONO, fontSize: 15 },
});
