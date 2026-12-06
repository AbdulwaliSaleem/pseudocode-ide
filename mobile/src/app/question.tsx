/**
 * The practice question attached to the open program (Program.task): the question, "Mark my answer"
 * (runs the tests, then AI marking against the mark scheme), the model answer, and the last marking.
 * On the website these are a question tab and a "-marked.md" tab (js/app.js openPractice, gradeAnswer).
 */
import { ReportButton } from '@/components/ReportButton';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useNavigation } from 'expo-router';
import React, { useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Markdown } from '@/buddy/Markdown';
import { Button, READABLE } from '@/components/ui';
import { goToCode } from '@/nav/pendingLine';
import { usePractice } from '@/practice/usePractice';
import { useHandIn } from '@/classes/useHandIn';
import { LENGTHS, useExam } from '@/exam/ExamProvider';
import { usePrograms } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

export default function QuestionScreen() {
  const tx = useT();
  const { colors: c } = useSettings();
  const navigation = useNavigation();
  const { current } = usePrograms();
  const { markPractice } = usePractice();
  const handIn = useHandIn();
  const [handMsg, setHandMsg] = useState('');
  const { exam, busy: examBusy, submit } = useExam();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showModel, setShowModel] = useState(false);
  const task = current?.task;

  useLayoutEffect(() => { navigation.setOptions({ title: task?.exam ? tx('Exam') : task?.assignmentId ? tx('Class task') : task ? tx('Practice question') : tx('Question') }); }, [navigation, task, tx]);

  if (!current || !task) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, gap: 12 }}>
        <Text style={{ color: c.text2, lineHeight: 21 }}>{tx('This program has no practice question. Ask the buddy for one in the Buddy tab.')}</Text>
        <Button label={tx('Open the Buddy tab')} kind="accent" onPress={() => router.navigate('/buddy')} />
      </View>
    );
  }

  const mark = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await markPractice(current);
      AccessibilityInfo.announceForAccessibility(tx('You got {score} out of {outOf}', { score: r.score, outOf: r.outOf }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const doHandIn = async () => {
    setBusy(true);
    setError('');
    setHandMsg('');
    try {
      const r = await handIn(current, setHandMsg);
      setHandMsg(`Handed in · ${r.passed}/${r.total} tests passed${r.outOf ? ` · ${r.score}/${r.outOf} marks` : ''}. You can hand in again to update it.`);
    } catch (e) {
      setHandMsg('');
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const testCount = current.tests?.length ?? 0;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[{ padding: 14, gap: 14, paddingBottom: 40 }, READABLE]}>
      <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.line }]}>
        <Markdown color={c.text} text={`# ${task.title}${task.marks ? ` (${task.marks} marks)` : ''}\n\n${task.question.trim()}`} />
        {!task.assignmentId && <ReportButton kind="ai" content={`${task.title}\n${task.question}`} label={tx('Report this question')} />}
      </View>
      <Text style={{ color: c.text2, fontSize: 13.5, lineHeight: 20 }}>
        Write your answer in <Text style={{ fontWeight: '700' }}>{current.name}</Text> on the Code tab.
        {testCount ? ` It has ${testCount} test${testCount === 1 ? '' : 's'} you can run from ⋯ → Tests.` : ''}
      </Text>
      {task.exam && exam?.programId === current.id ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: c.text2, lineHeight: 20 }}>
            Exam mode: you can run your code, but the tests are hidden until you submit. Time allowed {LENGTHS[exam.size].mins} minutes,
            ends at {new Date(exam.endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
          </Text>
          <View style={styles.row}>
            <Button label={tx('Write my answer')} icon={<Ionicons name="code-slash" size={16} color={c.text} />} onPress={goToCode} style={{ flex: 1 }} />
            <Button label={examBusy ? 'Marking…' : 'Submit'} kind="accent" busy={examBusy} onPress={() => submit()} style={{ flex: 1 }} />
          </View>
          {examBusy && <Text style={{ color: c.text2 }}>{tx('Running your answer on the hidden tests, then marking it. This can take up to a minute.')}</Text>}
        </View>
      ) : (<>
      <View style={styles.row}>
        <Button label={tx('Write my answer')} icon={<Ionicons name="code-slash" size={16} color={c.text} />} onPress={goToCode} style={{ flex: 1 }} />
        {task.assignmentId ? (
          <Button label={busy ? 'Handing in…' : 'Hand in'} kind="accent" busy={busy} accessibilityLabel={tx('Hand in to your teacher')}
            icon={<Ionicons name="paper-plane-outline" size={16} color={c.onAccent} />} onPress={doHandIn} style={{ flex: 1 }} />
        ) : (
        <Button label={busy ? tx('Marking…') : tx('Mark my answer')} kind="accent" busy={busy} disabled={!task.markScheme?.length}
          icon={<Ionicons name="ribbon-outline" size={16} color={c.onAccent} />} onPress={mark} style={{ flex: 1 }} />
        )}
      </View>
      {!!handMsg && <Text style={{ color: busy ? c.text2 : c.ok, fontWeight: '600' }} accessibilityLiveRegion="polite">{handMsg}</Text>}
      {busy && !task.assignmentId && <Text style={{ color: c.text2 }} accessibilityLiveRegion="polite">{tx(task.msOfficial ? 'Running your answer on the tests, then marking it against the official mark scheme. This can take up to a minute.' : 'Running your answer on the tests, then marking it against the mark scheme. This can take up to a minute.')}</Text>}
      {!!error && <Text style={{ color: c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{error}</Text>}
      </>)}
      {!!task.lastMark && (
        <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.accent }]}>
          <Markdown color={c.text} text={task.lastMark} />
          <ReportButton kind="ai" content={task.lastMark} label={tx('Report this marking')} />
        </View>
      )}
      {!!task.solution && !task.exam && (
        <View style={{ gap: 8 }}>
          <Button label={showModel ? tx('Hide the model answer') : tx('Show the model answer')} onPress={() => setShowModel((s) => !s)} />
          {showModel && (
            <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.line }]}>
              <Markdown color={c.text} text={`${tx('One possible answer. Yours can be different and still get full marks.')}\n\n\`\`\`pseudo\n${task.solution.trim()}\n\`\`\``} />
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
