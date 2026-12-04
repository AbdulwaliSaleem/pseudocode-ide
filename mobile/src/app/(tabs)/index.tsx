/**
 * Code screen: the IDE. Three views like the website's phone layout: Code | Input | Output.
 * Running, checking and formatting go through useEngine() (the hidden WebView, see src/engine).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Pressable, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CodeEditor, type CodeEditorHandle } from '@/components/CodeEditor';
import { Console, type Segment } from '@/components/Console';
import { SymbolBar } from '@/components/SymbolBar';
import { Button, Segmented } from '@/components/ui';
import { useEngine } from '@/engine/EngineProvider';
import type { CheckResult } from '@/engine/types';
import { insertBus } from '@/lib/insertBus';
import { usePrograms } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';

type View3 = 'code' | 'input' | 'output';
const MAX_OUTPUT = 200_000; // characters kept on screen

const fmtMs = (ms: number) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(2)} s`);

export default function CodeScreen() {
  const { settings, update: updateSettings, colors: c } = useSettings();
  const { current, update, files, setFiles } = usePrograms();
  const engine = useEngine();
  const editor = useRef<CodeEditorHandle>(null);

  const [view, setView] = useState<View3>('code');
  const [segments, setSegments] = useState<Segment[]>([]);
  const [unseen, setUnseen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState('');
  const [problems, setProblems] = useState<CheckResult | null>(null);
  const [cursorLine, setCursorLine] = useState(1);
  const viewRef = useRef(view);
  useEffect(() => { viewRef.current = view; }, [view]);
  const { check, ready } = engine;

  const code = current?.code ?? '';
  const input = current?.input ?? '';

  // Live error checking, like the website's red underlines: re-check 600 ms after typing stops.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => { check(code, settings.strict).then((r) => r && setProblems(r)); }, 600);
    return () => clearTimeout(t);
  }, [code, settings.strict, ready, check]);

  // Snippets inserted from the syntax guide.
  useEffect(() => insertBus.subscribe((text) => { setView('code'); setTimeout(() => editor.current?.insert(text), 50); }), []);

  const append = useCallback((seg: Segment) => {
    setSegments((list) => {
      const last = list[list.length - 1];
      let next: Segment[];
      if (seg.kind === 'out' && last && last.kind === 'out') next = [...list.slice(0, -1), { kind: 'out', text: last.text + seg.text }];
      else next = [...list, seg];
      // Keep the screen responsive if a program prints a lot.
      const total = next.reduce((n, s) => n + (s.kind === 'out' ? s.text.length : 0), 0);
      if (total > MAX_OUTPUT) {
        const i = next.findIndex((s) => s.kind === 'out');
        if (i >= 0) { const s = next[i] as { kind: 'out'; text: string }; next[i] = { kind: 'out', text: '…' + s.text.slice(total - MAX_OUTPUT) }; }
      }
      return next;
    });
    if (viewRef.current !== 'output') setUnseen(true);
  }, []);

  const run = useCallback(async () => {
    if (!current) return;
    if (engine.running) { engine.stop(); return; }
    const stdin = input === '' ? [] : input.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
    setSegments([{ kind: 'sys', text: `▶ Running ${current.name}${stdin.length ? ` with ${stdin.length} input line${stdin.length > 1 ? 's' : ''}` : ''}`, tone: 'muted' }]);
    setView('output');
    setUnseen(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const r = await engine.run(
      { code, stdin, files, strict: settings.strict, interactive: settings.interactive },
      {
        onOutput: (text) => append({ kind: 'out', text }),
        onInputRequest: () => { setAsking(true); setView('output'); },
      }
    );
    setAsking(false);
    setAnswer('');
    if (r.ok) {
      append({ kind: 'sys', text: `✓ Finished in ${fmtMs(r.ms)}`, tone: 'ok' });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (r.phase === 'stopped') {
      append({ kind: 'sys', text: '■ Stopped', tone: 'muted' });
    } else {
      append({ kind: 'error', error: r.error ?? { message: 'Unknown error', line: 0 }, phase: r.phase });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
    if (r.files && JSON.stringify(r.files) !== JSON.stringify(files)) setFiles(r.files);
  }, [current, engine, input, code, files, settings.strict, settings.interactive, append, setFiles]);

  const sendAnswer = () => {
    append({ kind: 'in', text: answer });
    engine.sendInput(answer);
    setAnswer('');
    setAsking(false);
  };

  const format = async () => {
    const f = await engine.format(code);
    if (f != null && current) update(current.id, { code: f });
  };

  const showLine = (line: number) => { setView('code'); setTimeout(() => editor.current?.goToLine(line), 80); };

  if (!current) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} />;

  const err = problems?.errors[0];
  const warn = problems?.warnings?.[0];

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
          accessibilityLabel="Program name"
        />
        <Pressable onPress={() => router.push('/reference')} hitSlop={8} accessibilityLabel="Syntax guide" style={styles.iconBtn}>
          <Ionicons name="help-circle-outline" size={23} color={c.text2} />
        </Pressable>
        <Pressable onPress={format} hitSlop={8} accessibilityLabel="Format code" style={styles.iconBtn}>
          <Ionicons name="color-wand-outline" size={21} color={c.text2} />
        </Pressable>
        <Button
          label={engine.running ? 'Stop' : 'Run'}
          kind={engine.running ? 'danger' : 'accent'}
          icon={<Ionicons name={engine.running ? 'stop' : 'play'} size={16} color={engine.running ? c.err : c.onAccent} />}
          onPress={run}
          style={{ minWidth: 92 }}
        />
      </View>

      <Segmented
        style={styles.seg}
        value={view}
        onChange={(v) => { setView(v); if (v === 'output') setUnseen(false); }}
        options={[
          { value: 'code', label: 'Code' },
          { value: 'input', label: 'Input' },
          { value: 'output', label: asking ? 'Output •' : 'Output', dot: unseen || asking },
        ]}
      />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {view === 'code' && (
          <View style={[styles.panel, { borderColor: c.line }]}>
            <Pressable
              onPress={() => err && showLine(err.line)}
              style={[styles.problems, { backgroundColor: err ? c.errSoft : c.panel, borderBottomColor: c.line }]}
              accessibilityRole={err ? 'button' : undefined}>
              <View style={[styles.dot, { backgroundColor: err ? c.err : warn ? c.warn : c.ok }]} />
              <Text numberOfLines={2} style={{ flex: 1, color: err ? c.err : c.text2, fontSize: 12.5 }}>
                {err ? `Line ${err.line}: ${err.message}` : warn ? `Line ${warn.line}: ${warn.message}` : problems ? 'No problems' : 'Checking…'}
              </Text>
              <Text style={{ color: c.muted, fontSize: 12, fontFamily: MONO }}>Ln {cursorLine}</Text>
            </Pressable>
            <CodeEditor
              ref={editor}
              value={code}
              onChange={(v) => update(current.id, { code: v })}
              onCursorLine={setCursorLine}
              autoArrow={settings.autoArrow}
              placeholder="// Write your pseudocode here"
            />
            <SymbolBar onInsert={(t) => editor.current?.insert(t)} />
          </View>
        )}

        {view === 'input' && (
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
              accessibilityLabel="Program input"
              style={[styles.inputBox, { color: c.text, fontSize: settings.fontSize }]}
            />
            <View style={[styles.switchRow, { borderTopColor: c.line }]}>
              <Text style={{ color: c.text, flex: 1 }}>Ask me when the input runs out</Text>
              <Switch value={settings.interactive} onValueChange={(v) => updateSettings({ interactive: v })} trackColor={{ true: c.accent }} />
            </View>
          </View>
        )}

        {view === 'output' && (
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
                  placeholder="Type a value for INPUT"
                  placeholderTextColor={c.muted}
                  accessibilityLabel="Answer for INPUT"
                  style={[styles.askInput, { color: c.text, borderColor: c.accent, backgroundColor: c.codeBg }]}
                />
                <Button label="Send" kind="accent" onPress={sendAnswer} />
              </View>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { flex: 1, fontFamily: MONO, fontSize: 15, fontWeight: '600', paddingVertical: 6 },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  seg: { marginHorizontal: 10, marginTop: 8, marginBottom: 6 },
  panel: { flex: 1, marginHorizontal: 8, marginBottom: 8, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  problems: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hint: { fontSize: 13, paddingHorizontal: 14, paddingTop: 12 },
  inputBox: { flex: 1, fontFamily: MONO, padding: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  ask: { flexDirection: 'row', gap: 8, padding: 8, borderTopWidth: StyleSheet.hairlineWidth },
  askInput: { flex: 1, height: 40, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, fontFamily: MONO, fontSize: 15 },
});
