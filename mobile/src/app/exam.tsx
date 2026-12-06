/** Start an exam (exam mode): pick a topic and a length. Phone version of the website's exam modal (index.html #examModal). */
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, READABLE } from '@/components/ui';
import { LENGTHS, useExam, type ExamSize } from '@/exam/ExamProvider';
import { PRACTICE_TOPICS } from '@/practice/types';
import { useSettings } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

export default function ExamStartScreen() {
  const tx = useT();
  const { colors: c } = useSettings();
  const { exam, start } = useExam();
  const [topic, setTopic] = useState('mixed');
  const [size, setSize] = useState<ExamSize>('short');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const go = async () => {
    if (busy) return;
    setError('');
    setBusy(size === 'long' ? tx('Writing your exam question… this can take up to a minute.') : tx('Writing your exam question…'));
    try {
      await start(topic, size);
      router.replace('/question');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  if (exam) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, gap: 12 }}>
        <Text style={{ color: c.text, lineHeight: 21 }}>{tx('An exam is already running: {title}. Submit or quit it first.', { title: exam.title })}</Text>
        <Button label={tx('Open the question')} kind="accent" onPress={() => router.replace('/question')} />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[{ padding: 14, gap: 14, paddingBottom: 30 }, READABLE]}>
      <Text style={{ color: c.text2, lineHeight: 21 }}>
        A new Paper 2 style question for O Level (2210) and IGCSE (0478), against the clock. You can run your code, but the tests stay hidden
        and the buddy can&apos;t help until you submit. Then your answer is run on the tests and marked against a mark scheme.
      </Text>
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
      <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{tx('Length')}</Text>
      {(Object.keys(LENGTHS) as ExamSize[]).map((k) => {
        const on = k === size;
        return (
          <Pressable key={k} onPress={() => setSize(k)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={[styles.len, { borderColor: on ? c.accent : c.line2, backgroundColor: on ? c.accentSoft : c.panel }]}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 15.5 }}>{LENGTHS[k].label}</Text>
            <Text style={{ color: c.text2 }}>{LENGTHS[k].sub}</Text>
          </Pressable>
        );
      })}
      {!!error && <Text style={{ color: c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{error}</Text>}
      {busy ? (
        <View style={styles.busy}>
          <ActivityIndicator color={c.accent} />
          <Text style={{ color: c.text2, flex: 1 }} accessibilityLiveRegion="polite">{busy}</Text>
        </View>
      ) : (
        <Button label={tx('Start the exam')} kind="accent" onPress={go} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h: { fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, minHeight: 40, justifyContent: 'center' },
  len: { borderWidth: 1.5, borderRadius: 12, padding: 12, gap: 2 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
});
