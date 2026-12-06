/**
 * Buddy tab: the compiler buddy from the website, as a chat. The character (name, way of talking) follows the
 * theme, like on the website (src/engine/generated/personas.ts, copied from js/buddy.js). Questions go to the
 * website's /api/buddy with the open program's code and its last run error (src/buddy/api.ts).
 */
import { ReportButton } from '@/components/ReportButton';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useNavigation } from 'expo-router';
import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type ScrollViewInstance,
} from 'react-native';

import { askBuddy, type ChatMsg } from '@/buddy/api';
import { track } from '@/lib/analytics';
import { getLastError } from '@/buddy/lastRun';
import { Markdown } from '@/buddy/Markdown';
import { BuddyAvatar, type Mood } from '@/buddy/BuddyAvatar';
import { isPaperQuery, pastPapers } from '@/buddy/papers';
import { usePractice } from '@/practice/usePractice';
import { useExam } from '@/exam/ExamProvider';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { PERSONAS } from '@/engine/generated/personas';
import { usePrograms } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

const QUICK = ["Why doesn't my code work?", 'Explain my code', 'Give me a hint', 'How do I use a FOR loop?'];

export default function BuddyScreen() {
  const { colors: c, themeId, lang } = useSettings();
  const t = useT();
  const { current } = usePrograms();
  const navigation = useNavigation();
  const persona = PERSONAS[themeId] ?? PERSONAS.midnight;
  const [helloIx] = useState(() => Math.floor(Math.random() * 2));
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const [keyboardBox, keyboardPad] = useKeyboardPad();

  useLayoutEffect(() => {
    navigation.setOptions({ title: persona.name, headerTitle: () => (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <BuddyAvatar size={30} />
        <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }} accessibilityRole="header">{persona.name}</Text>
      </View>
    ), headerRight: msgs.length ? () => (
      <Pressable accessibilityRole="button" onPress={() => setMsgs([])} hitSlop={10} style={{ marginRight: 14, minHeight: 44, justifyContent: 'center' }} accessibilityLabel={t('Clear the chat')}>
        <Ionicons name="refresh" size={22} color={c.text2} />
      </Pressable>
    ) : undefined });
  }, [navigation, persona.name, msgs.length, c.text2, c.text, t]);

  const { markPractice } = usePractice();
  const { exam } = useExam();
  const examBlock = () => say('buddy', t("It's exam time, so no help from me until you submit. You've got this!"));

  const say = (who: ChatMsg['who'], text: string) => setMsgs((m) => [...m, { who, text }]);

  // Extras from the website's buddy: past papers, practice questions, and marking the answer to one.
  const papers = () => { say('user', t('Past papers')); say('buddy', pastPapers('past papers')); };
  const markMine = async () => {
    if (busy || !current) return;
    say('user', t('Mark my answer'));
    if (exam) { examBlock(); return; }
    if (!current.task) { say('buddy', t('Open the program with your answer first, or tap **Practice question** to get a question.')); return; }
    setBusy(true);
    try {
      const r = await markPractice(current);
      const pct = r.outOf ? r.score / r.outOf : 0;
      say('buddy', `${pct >= 0.85 ? t('Excellent work!') : pct >= 0.5 ? t("Good effort, that's a solid answer.") : t("Let's improve it together.")} ${t('You got **{score} out of {outOf}**', { score: r.score, outOf: r.outOf })}${r.total ? ` ${t('and passed {passed} of {total} tests', { passed: r.passed, total: r.total })}` : ''}. ${t('Each marking point, with what to improve, is on the question screen.')}`);
      router.push('/question');
    } catch (e) {
      say('buddy', t((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const send = async (q: string) => {
    track('buddy_ask');
    const question = q.trim();
    if (!question || busy) return;
    const history = msgs;
    setMsgs((m) => [...m, { who: 'user', text: question }]);
    setText('');
    if (isPaperQuery(question)) { say('buddy', pastPapers(question)); return; }
    if (exam) { examBlock(); return; }
    setBusy(true);
    try {
      const answer = await askBuddy({ question: lang === 'ur' ? `${question}\n\n(Please answer in simple Urdu. Keep pseudocode, keywords and code in English.)` : question, code: current?.code ?? '', error: getLastError(current?.id), history, persona });
      setMsgs((m) => [...m, { who: 'buddy', text: answer }]);
    } catch (e) {
      setMsgs((m) => [...m, { who: 'buddy', text: t((e as Error).message) }]);
    } finally {
      setBusy(false);
    }
  };

  const hello = persona.hello[helloIx % persona.hello.length];
  // Thinking while it waits; a little sad after an error message; happy otherwise (like the website's moods).
  const lastBuddy = [...msgs].reverse().find((m) => m.who === 'buddy');
  const mood: Mood = busy ? 'think' : lastBuddy && /can't|couldn't|wrong|error|failed/i.test(lastBuddy.text.slice(0, 80)) ? 'sad' : 'happy';

  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
        onLayout={() => scroller.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled">
        <Bubble who="buddy">
          <Text style={[styles.p, { color: c.text }]}>{hello}</Text>
          <Text style={[styles.small, { color: c.text2 }]}>
            {current ? t("I'm your compiler buddy. Ask me about your code or any pseudocode for O Level (2210) and IGCSE (0478). I can see the program that's open now ({name}). Change the theme to meet my friends.", { name: current.name }) : t("I'm your compiler buddy. Ask me about your code or any pseudocode for O Level (2210) and IGCSE (0478). Change the theme to meet my friends.")}
          </Text>
        </Bubble>
        {msgs.map((m, i) => (
          <Bubble key={i} who={m.who} mood={i === msgs.length - 1 ? mood : 'happy'}>
            {m.who === 'buddy' ? <><Markdown text={m.text} color={c.text} /><ReportButton kind="ai" content={m.text} /></> : <Text selectable style={[styles.p, { color: c.onAccent }]}>{m.text}</Text>}
          </Bubble>
        ))}
        {busy && (
          <Bubble who="buddy" mood="think">
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <ActivityIndicator color={c.accent} />
              <Text style={{ color: c.text2 }}>{t('{name} is thinking…', { name: persona.name })}</Text>
            </View>
          </Bubble>
        )}
        {!msgs.length && (
          <View style={styles.quick}>
            {QUICK.map((q) => (
              <Pressable key={q} onPress={() => send(t(q))} style={[styles.chip, { borderColor: c.accent, backgroundColor: c.panel }]} accessibilityRole="button">
                <Text style={{ color: c.accent, fontSize: 14.5, fontWeight: '600' }}>{t(q)}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }} contentContainerStyle={styles.extras}>
        {exam && <Extra icon="timer-outline" label={t('Exam question')} onPress={() => router.push('/question')} />}
        {current?.task && !exam && <Extra icon="ribbon-outline" label={t('Mark my answer')} onPress={markMine} />}
        {current?.task && !exam && <Extra icon="document-text-outline" label={t('My question')} onPress={() => router.push('/question')} />}
        {!exam && <Extra icon="bulb-outline" label={t('Practice question')} onPress={() => router.push('/practice')} />}
        {!exam && <Extra icon="clipboard-outline" label={t('Use my question')} onPress={() => router.push({ pathname: '/practice', params: { mode: 'mine' } })} />}
        <Extra icon="library-outline" label={t('Past papers')} onPress={papers} />
      </ScrollView>
      <View style={[styles.bar, { borderTopColor: c.line, backgroundColor: c.panel }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('Ask {name} anything about pseudocode', { name: persona.name })}
          placeholderTextColor={c.muted}
          style={[styles.input, { color: c.text, backgroundColor: c.panel2, borderColor: c.line2 }]}
          multiline
          maxLength={600}
          accessibilityLabel={t('Your question')}
        />
        <Pressable
          onPress={() => send(text)}
          disabled={!text.trim() || busy}
          style={[styles.send, { backgroundColor: c.accentBtn, opacity: !text.trim() || busy ? 0.5 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel={t('Send')}>
          <Ionicons name="send" size={18} color={c.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

function Extra({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  const { colors: c } = useSettings();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.extra, { borderColor: c.line2, backgroundColor: c.panel2 }]}>
      <Ionicons name={icon} size={16} color={c.accent} />
      <Text style={{ color: c.text, fontSize: 13.5, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Bubble({ who, mood = 'happy', children }: { who: 'user' | 'buddy'; mood?: Mood; children: React.ReactNode }) {
  const { colors: c } = useSettings();
  const mine = who === 'user';
  return (
    <View style={[styles.row, mine && { justifyContent: 'flex-end' }]}>
      {!mine && <BuddyAvatar size={34} mood={mood} />}
      <View style={[styles.bubble, mine ? { backgroundColor: c.accentBtn } : { backgroundColor: c.panel, borderColor: c.line, borderWidth: 1 }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 10, paddingBottom: 20 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubble: { maxWidth: '86%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, gap: 6, flexShrink: 1 },
  p: { fontSize: 15.5, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, paddingLeft: 42 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  extras: { flexDirection: 'row', gap: 8, paddingHorizontal: 8, paddingVertical: 6 },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, minHeight: 38 },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 8, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 15.5, maxHeight: 120, minHeight: 44 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
