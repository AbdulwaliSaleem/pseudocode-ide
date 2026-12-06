/** The running exam's bar on the Code tab: clock, question, Submit, quit. Like the website's #examBar. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSettings } from '@/state/SettingsProvider';

import { fmtClock, useExam } from './ExamProvider';
import { useT } from '@/i18n';

export function ExamBar() {
  const tx = useT();
  const { colors: c } = useSettings();
  const { exam, busy, submit, quit } = useExam();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!exam) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [exam]);
  if (!exam) return null;
  const left = exam.endsAt - now;
  const tone = left < 60000 ? c.err : left < 5 * 60000 ? c.warn : c.accent;

  const askSubmit = () => Alert.alert(tx('Submit your answer?'), tx('It will be run on the hidden tests and marked. You can\'t change it after.'), [
    { text: tx('Not yet'), style: 'cancel' },
    { text: tx('Submit'), onPress: () => submit() },
  ]);
  const askQuit = () => Alert.alert(tx('Quit the exam?'), tx('It ends without marking. The question and your answer stay as a practice question.'), [
    { text: tx('Keep going'), style: 'cancel' },
    { text: tx('Quit'), style: 'destructive', onPress: quit },
  ]);

  return (
    <View style={[styles.bar, { borderColor: tone, backgroundColor: c.panel }]}>
      <Pressable onPress={() => router.push('/question')} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }} accessibilityRole="button"
        accessibilityLabel={tx('Exam: {title}. {time} left. Open the question', { title: exam.title, time: fmtClock(left) })}>
        <Text style={{ color: tone, fontWeight: '800', fontSize: 16, fontVariant: ['tabular-nums'] }}>⏱ {fmtClock(left)}</Text>
        <Text style={{ color: c.text2, fontSize: 12.5 }} numberOfLines={1}>{exam.title} · tap for the question</Text>
      </Pressable>
      <Pressable onPress={askSubmit} disabled={busy} accessibilityRole="button" style={[styles.submit, { backgroundColor: c.accentBtn, opacity: busy ? 0.6 : 1 }]}>
        <Text style={{ color: c.onAccent, fontWeight: '700' }}>{busy ? 'Marking…' : 'Submit'}</Text>
      </Pressable>
      <Pressable onPress={askQuit} disabled={busy} accessibilityRole="button" accessibilityLabel={tx('Quit the exam')} style={styles.quit} hitSlop={6}>
        <Ionicons name="close" size={22} color={c.text2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, paddingLeft: 12, paddingRight: 4, marginHorizontal: 8, marginTop: 6 },
  submit: { minHeight: 40, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' },
  quit: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});
