/**
 * The practice question attached to the open program (Program.task): the question, "Mark my answer"
 * (runs the tests, then AI marking against the mark scheme), the model answer, and the last marking.
 * On the website these are a question tab and a "-marked.md" tab (js/app.js openPractice, gradeAnswer).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useNavigation } from 'expo-router';
import React, { useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Markdown } from '@/buddy/Markdown';
import { Button } from '@/components/ui';
import { goToCode } from '@/nav/pendingLine';
import { usePractice } from '@/practice/usePractice';
import { usePrograms } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';

export default function QuestionScreen() {
  const { colors: c } = useSettings();
  const navigation = useNavigation();
  const { current } = usePrograms();
  const { markPractice } = usePractice();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showModel, setShowModel] = useState(false);
  const task = current?.task;

  useLayoutEffect(() => { navigation.setOptions({ title: task ? 'Practice question' : 'Question' }); }, [navigation, task]);

  if (!current || !task) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, gap: 12 }}>
        <Text style={{ color: c.text2, lineHeight: 21 }}>This program has no practice question. Ask the buddy for one in the Buddy tab.</Text>
        <Button label="Open the Buddy tab" kind="accent" onPress={() => router.navigate('/buddy')} />
      </View>
    );
  }

  const mark = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await markPractice(current);
      AccessibilityInfo.announceForAccessibility(`You got ${r.score} out of ${r.outOf}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const testCount = current.tests?.length ?? 0;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 40 }}>
      <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.line }]}>
        <Markdown color={c.text} text={`# ${task.title}${task.marks ? ` (${task.marks} marks)` : ''}\n\n${task.question.trim()}`} />
      </View>
      <Text style={{ color: c.text2, fontSize: 13.5, lineHeight: 20 }}>
        Write your answer in <Text style={{ fontWeight: '700' }}>{current.name}</Text> on the Code tab.
        {testCount ? ` It has ${testCount} test${testCount === 1 ? '' : 's'} you can run from ⋯ → Tests.` : ''}
      </Text>
      <View style={styles.row}>
        <Button label="Write my answer" icon={<Ionicons name="code-slash" size={16} color={c.text} />} onPress={goToCode} style={{ flex: 1 }} />
        <Button label={busy ? 'Marking…' : 'Mark my answer'} kind="accent" busy={busy} disabled={!task.markScheme?.length}
          icon={<Ionicons name="ribbon-outline" size={16} color={c.onAccent} />} onPress={mark} style={{ flex: 1 }} />
      </View>
      {busy && <Text style={{ color: c.text2 }}>Running your answer on the tests, then marking it against the {task.msOfficial ? 'official ' : ''}mark scheme. This can take up to a minute.</Text>}
      {!!error && <Text style={{ color: c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{error}</Text>}
      {!!task.lastMark && (
        <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.accent }]}>
          <Markdown color={c.text} text={task.lastMark} />
        </View>
      )}
      {!!task.solution && (
        <View style={{ gap: 8 }}>
          <Button label={showModel ? 'Hide the model answer' : 'Show the model answer'} onPress={() => setShowModel((s) => !s)} />
          {showModel && (
            <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.line }]}>
              <Markdown color={c.text} text={`One possible answer. Yours can be different and still get full marks.\n\n\`\`\`pseudo\n${task.solution.trim()}\n\`\`\``} />
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14 },
  row: { flexDirection: 'row', gap: 10 },
});
