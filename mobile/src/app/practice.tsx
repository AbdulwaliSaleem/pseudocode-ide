/**
 * Make a practice question: an original one on a topic (short or 15 marks), or the student's own question pasted
 * in, with its mark scheme if they have it. Phone version of js/buddy.js `practiceForm` / `convertForm`.
 * The question opens as a new program with starter code and tests (src/practice/usePractice.ts).
 * The question and mark scheme can also be a photo (camera or gallery) or a PDF (src/practice/pickFile.ts).
 */
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Segmented, READABLE } from '@/components/ui';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { requestTask } from '@/practice/api';
import { MAX_B64, pickDocument, pickPhoto, type Picked } from '@/practice/pickFile';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PRACTICE_TOPICS } from '@/practice/types';
import { usePractice } from '@/practice/usePractice';
import { useSettings } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

export default function PracticeScreen() {
  const tx = useT();
  const { colors: c } = useSettings();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'new' | 'mine'>(params.mode === 'mine' ? 'mine' : 'new');
  const [topic, setTopic] = useState('mixed');
  const [size, setSize] = useState<'short' | 'long'>('short');
  const [text, setText] = useState('');
  const [ms, setMs] = useState('');
  const [file, setFile] = useState<Picked | null>(null);
  const [msFile, setMsFile] = useState<Picked | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const { openPractice } = usePractice();

  const go = async () => {
    if (busy) return;
    if (mode === 'mine' && !text.trim() && !file) { setError(tx('Paste the question, or add a photo or PDF of it.')); return; }
    if (mode === 'mine' && (file?.data.length ?? 0) + (msFile?.data.length ?? 0) > MAX_B64) { setError(tx('The files are over 3 MB together. Try a photo instead of a PDF, or a single page.')); return; }
    setError('');
    setBusy(mode === 'mine' ? (ms.trim() || msFile ? tx('Reading your question and mark scheme…') : tx('Reading your question…'))
      : size === 'long' ? tx('Writing a 15-mark question… this can take up to a minute.') : tx('Writing your question…'));
    try {
      const task = await requestTask(mode === 'new' ? { mode: 'practice', topic, size } : { mode: 'convert', text: text.trim(), msText: ms.trim(), file: file && { mime: file.mime, data: file.data }, msFile: msFile && { mime: msFile.mime, data: msFile.data } });
      if (!task.starter && !task.solution) { setError(task.question || "I couldn't find a programming question in that."); return; }
      setBusy(tx('Checking the tests with the model answer…'));
      await openPractice(task);
      router.replace('/question');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <ScrollView contentContainerStyle={[{ padding: 14, gap: 14, paddingBottom: 30 }, READABLE]} keyboardShouldPersistTaps="handled">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'new', label: tx('New question') }, { value: 'mine', label: tx('Use my question') }]} />
        {mode === 'new' ? (
          <>
            <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{tx('Topic')}</Text>
            <View style={styles.chips}>
              {PRACTICE_TOPICS.map(([v, l]) => {
                const on = v === topic;
                return (
                  <Pressable key={v} onPress={() => setTopic(v)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={[styles.chip, { borderColor: on ? c.accent : c.line2, backgroundColor: on ? c.accentSoft : c.panel }]}>
                    <Text style={{ color: on ? c.accent : c.text, fontWeight: on ? '700' : '500' }}>{l}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{tx('Size')}</Text>
            <Segmented value={size} onChange={setSize} options={[{ value: 'short', label: tx('Short (4–6 marks)') }, { value: 'long', label: tx('Long (15 marks)') }]} />
            <Text style={{ color: c.text2, lineHeight: 20 }}>
              You get an original Paper 2 style question for O Level (2210) and IGCSE (0478), starter code, tests, and a mark scheme to mark your answer against.
            </Text>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{tx('The question')}</Text>
            <TextInput value={text} onChangeText={setText} multiline maxLength={10000} textAlignVertical="top" placeholder={tx('Paste the question text here, or add a photo or PDF below…')}
              placeholderTextColor={c.muted} accessibilityLabel={tx('The question')} style={[styles.box, { color: c.text, borderColor: c.line2, backgroundColor: c.panel }]} />
            <Attach c={c} what="question" value={file} onChange={setFile} onError={setError} />
            <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{tx('Mark scheme (optional)')}</Text>
            <TextInput value={ms} onChangeText={setMs} multiline maxLength={10000} textAlignVertical="top" placeholder={tx('Paste the mark scheme for this question…')}
              placeholderTextColor={c.muted} accessibilityLabel={tx('Mark scheme')} style={[styles.box, { minHeight: 100, color: c.text, borderColor: c.line2, backgroundColor: c.panel }]} />
            <Attach c={c} what="mark scheme" value={msFile} onChange={setMsFile} onError={setError} />
            <Text style={{ color: c.text2, lineHeight: 20 }}>{tx('With the official mark scheme, your answer is marked point by point against it.')}</Text>
          </>
        )}
        {!!error && <Text style={{ color: c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{error}</Text>}
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={c.accent} />
            <Text style={{ color: c.text2, flex: 1 }} accessibilityLiveRegion="polite">{busy}</Text>
          </View>
        ) : (
          <Button label={mode === 'new' ? tx('Make the question') : tx('Load it')} kind="accent" onPress={go} />
        )}
      </ScrollView>
    </View>
  );
}

/** Take a photo, pick one, or pick a PDF; shows what is attached with a button to remove it. */
function Attach({ c, what, value, onChange, onError }: {
  c: ReturnType<typeof useSettings>['colors']; what: string; value: Picked | null; onChange: (p: Picked | null) => void; onError: (m: string) => void;
}) {
  const tx = useT();
  const [busy, setBusy] = useState(false);
  const pick = async (fn: () => Promise<Picked | null>) => {
    setBusy(true);
    onError('');
    try { const p = await fn(); if (p) onChange(p); } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  };
  if (value) {
    return (
      <View style={[styles.attached, { borderColor: c.accent, backgroundColor: c.accentSoft }]}>
        <Ionicons name={value.mime === 'application/pdf' ? 'document-outline' : 'image-outline'} size={18} color={c.accent} />
        <Text style={{ flex: 1, color: c.text }} numberOfLines={1}>{value.name} · {Math.max(1, Math.round((value.data.length * 3) / 4 / 1024))} KB</Text>
        <Pressable onPress={() => onChange(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tx(what === 'question' ? 'Remove the question file' : 'Remove the mark scheme file')} style={{ minWidth: 44, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={20} color={c.text2} />
        </Pressable>
      </View>
    );
  }
  const btn = (icon: React.ComponentProps<typeof Ionicons>['name'], label: string, a11y: string, fn: () => Promise<Picked | null>) => (
    <Pressable onPress={() => pick(fn)} disabled={busy} accessibilityRole="button" accessibilityLabel={a11y}
      style={[styles.attachBtn, { borderColor: c.line2, backgroundColor: c.panel, opacity: busy ? 0.5 : 1 }]}>
      <Ionicons name={icon} size={18} color={c.accent} />
      <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {btn('camera-outline', tx('Take photo'), tx(what === 'question' ? 'Take a photo of the question' : 'Take a photo of the mark scheme'), () => pickPhoto('camera'))}
      {btn('image-outline', tx('Photo'), tx(what === 'question' ? 'Choose a photo of the question' : 'Choose a photo of the mark scheme'), () => pickPhoto('library'))}
      {btn('document-outline', 'PDF', tx(what === 'question' ? 'Choose a PDF of the question' : 'Choose a PDF of the mark scheme'), pickDocument)}
    </View>
  );
}

const styles = StyleSheet.create({
  attached: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingLeft: 10, minHeight: 44 },
  attachBtn: { flex: 1, minHeight: 52, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 2 },
  h: { fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, minHeight: 40, justifyContent: 'center' },
  box: { minHeight: 160, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
});
