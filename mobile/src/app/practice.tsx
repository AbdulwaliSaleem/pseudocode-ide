/**
 * Make a practice question: an original one on a topic (short or 15 marks), or the student's own question pasted
 * in, with its mark scheme if they have it. Phone version of js/buddy.js `practiceForm` / `convertForm`.
 * The question opens as a new program with starter code and tests (src/practice/usePractice.ts).
 * Photos and PDFs of a question (website only for now) are not here yet.
 */
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Segmented } from '@/components/ui';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { requestTask } from '@/practice/api';
import { PRACTICE_TOPICS } from '@/practice/types';
import { usePractice } from '@/practice/usePractice';
import { useSettings } from '@/state/SettingsProvider';

export default function PracticeScreen() {
  const { colors: c } = useSettings();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'new' | 'mine'>(params.mode === 'mine' ? 'mine' : 'new');
  const [topic, setTopic] = useState('mixed');
  const [size, setSize] = useState<'short' | 'long'>('short');
  const [text, setText] = useState('');
  const [ms, setMs] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const { openPractice } = usePractice();

  const go = async () => {
    if (busy) return;
    if (mode === 'mine' && !text.trim()) { setError('Paste the question first.'); return; }
    setError('');
    setBusy(mode === 'mine' ? (ms.trim() ? 'Reading your question and mark scheme…' : 'Reading your question…')
      : size === 'long' ? 'Writing a 15-mark question… this can take up to a minute.' : 'Writing your question…');
    try {
      const task = await requestTask(mode === 'new' ? { mode: 'practice', topic, size } : { mode: 'convert', text: text.trim(), msText: ms.trim() });
      if (!task.starter && !task.solution) { setError(task.question || "I couldn't find a programming question in that."); return; }
      setBusy('Checking the tests with the model answer…');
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
      <ScrollView contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'new', label: 'New question' }, { value: 'mine', label: 'Use my question' }]} />
        {mode === 'new' ? (
          <>
            <Text style={[styles.h, { color: c.text }]}>Topic</Text>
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
            <Text style={[styles.h, { color: c.text }]}>Size</Text>
            <Segmented value={size} onChange={setSize} options={[{ value: 'short', label: 'Short (4–6 marks)' }, { value: 'long', label: 'Long (15 marks)' }]} />
            <Text style={{ color: c.text2, lineHeight: 20 }}>
              You get an original Paper 2 style question for O Level (2210) and IGCSE (0478), starter code, tests, and a mark scheme to mark your answer against.
            </Text>
          </>
        ) : (
          <>
            <Text style={[styles.h, { color: c.text }]}>The question</Text>
            <TextInput value={text} onChangeText={setText} multiline maxLength={10000} textAlignVertical="top" placeholder="Paste the question text here…"
              placeholderTextColor={c.muted} accessibilityLabel="The question" style={[styles.box, { color: c.text, borderColor: c.line2, backgroundColor: c.panel }]} />
            <Text style={[styles.h, { color: c.text }]}>Mark scheme (optional)</Text>
            <TextInput value={ms} onChangeText={setMs} multiline maxLength={10000} textAlignVertical="top" placeholder="Paste the mark scheme for this question…"
              placeholderTextColor={c.muted} accessibilityLabel="Mark scheme" style={[styles.box, { minHeight: 100, color: c.text, borderColor: c.line2, backgroundColor: c.panel }]} />
            <Text style={{ color: c.text2, lineHeight: 20 }}>With the official mark scheme, your answer is marked point by point against it.</Text>
          </>
        )}
        {!!error && <Text style={{ color: c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{error}</Text>}
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={c.accent} />
            <Text style={{ color: c.text2, flex: 1 }} accessibilityLiveRegion="polite">{busy}</Text>
          </View>
        ) : (
          <Button label={mode === 'new' ? 'Make the question' : 'Load it'} kind="accent" onPress={go} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  h: { fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, minHeight: 40, justifyContent: 'center' },
  box: { minHeight: 160, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
});
