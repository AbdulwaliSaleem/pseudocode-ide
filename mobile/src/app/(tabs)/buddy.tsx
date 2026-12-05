/**
 * Buddy tab: the compiler buddy from the website, as a chat. The character (name, way of talking) follows the
 * theme, like on the website (src/engine/generated/personas.ts, copied from js/buddy.js). Questions go to the
 * website's /api/buddy with the open program's code and its last run error (src/buddy/api.ts).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from 'expo-router';
import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type ScrollViewInstance,
} from 'react-native';

import { askBuddy, type ChatMsg } from '@/buddy/api';
import { getLastError } from '@/buddy/lastRun';
import { Markdown } from '@/buddy/Markdown';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { PERSONAS } from '@/engine/generated/personas';
import { usePrograms } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';

/** One emoji per buddy kind (the website draws SVG characters; these stand in for them). */
const FACE: Record<string, string> = {
  owl: '🦉', sun: '🌞', rook: '♜', knight: '🛡️', fox: '🦊', octopus: '🐙', robot: '🤖', penguin: '🐧', flame: '🔥',
  cat: '🐱', ink: '🖋️', sprout: '🌱', jelly: '🪼', floppy: '💾', dragon: '🐉', bolt: '⚡',
};

const QUICK = ["Why doesn't my code work?", 'Explain my code', 'Give me a hint', 'How do I use a FOR loop?'];

export default function BuddyScreen() {
  const { colors: c, themeId } = useSettings();
  const { current } = usePrograms();
  const navigation = useNavigation();
  const persona = PERSONAS[themeId] ?? PERSONAS.midnight;
  const face = FACE[persona.kind] ?? '🦉';
  const [helloIx] = useState(() => Math.floor(Math.random() * 2));
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const [keyboardBox, keyboardPad] = useKeyboardPad();

  useLayoutEffect(() => {
    navigation.setOptions({ title: `${face} ${persona.name}`, headerRight: msgs.length ? () => (
      <Pressable onPress={() => setMsgs([])} hitSlop={10} style={{ marginRight: 14, minHeight: 44, justifyContent: 'center' }} accessibilityLabel="Clear the chat">
        <Ionicons name="refresh" size={22} color={c.text2} />
      </Pressable>
    ) : undefined });
  }, [navigation, face, persona.name, msgs.length, c.text2]);

  const send = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    const history = msgs;
    setMsgs((m) => [...m, { who: 'user', text: question }]);
    setText('');
    setBusy(true);
    try {
      const answer = await askBuddy({ question, code: current?.code ?? '', error: getLastError(current?.id), history, persona });
      setMsgs((m) => [...m, { who: 'buddy', text: answer }]);
    } catch (e) {
      setMsgs((m) => [...m, { who: 'buddy', text: (e as Error).message }]);
    } finally {
      setBusy(false);
    }
  };

  const hello = persona.hello[helloIx % persona.hello.length];

  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
        onLayout={() => scroller.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled">
        <Bubble who="buddy" face={face}>
          <Text style={[styles.p, { color: c.text }]}>{hello}</Text>
          <Text style={[styles.small, { color: c.text2 }]}>
            {`I'm your compiler buddy. Ask me about your code or any pseudocode for O Level (2210) and IGCSE (0478). I can see the program that's open now${current ? ` (${current.name})` : ''}. Change the theme to meet my friends.`}
          </Text>
        </Bubble>
        {msgs.map((m, i) => (
          <Bubble key={i} who={m.who} face={face}>
            {m.who === 'buddy' ? <Markdown text={m.text} color={c.text} /> : <Text selectable style={[styles.p, { color: c.onAccent }]}>{m.text}</Text>}
          </Bubble>
        ))}
        {busy && (
          <Bubble who="buddy" face={face}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <ActivityIndicator color={c.accent} />
              <Text style={{ color: c.text2 }}>{persona.name} is thinking…</Text>
            </View>
          </Bubble>
        )}
        {!msgs.length && (
          <View style={styles.quick}>
            {QUICK.map((q) => (
              <Pressable key={q} onPress={() => send(q)} style={[styles.chip, { borderColor: c.accent, backgroundColor: c.panel }]} accessibilityRole="button">
                <Text style={{ color: c.accent, fontSize: 14.5, fontWeight: '600' }}>{q}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
      <View style={[styles.bar, { borderTopColor: c.line, backgroundColor: c.panel }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={`Ask ${persona.name} anything about pseudocode`}
          placeholderTextColor={c.muted}
          style={[styles.input, { color: c.text, backgroundColor: c.panel2, borderColor: c.line2 }]}
          multiline
          maxLength={600}
          accessibilityLabel="Your question"
        />
        <Pressable
          onPress={() => send(text)}
          disabled={!text.trim() || busy}
          style={[styles.send, { backgroundColor: c.accentBtn, opacity: !text.trim() || busy ? 0.5 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Send">
          <Ionicons name="send" size={18} color={c.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

function Bubble({ who, face, children }: { who: 'user' | 'buddy'; face: string; children: React.ReactNode }) {
  const { colors: c } = useSettings();
  const mine = who === 'user';
  return (
    <View style={[styles.row, mine && { justifyContent: 'flex-end' }]}>
      {!mine && <Text style={styles.face} accessible={false}>{face}</Text>}
      <View style={[styles.bubble, mine ? { backgroundColor: c.accentBtn } : { backgroundColor: c.panel, borderColor: c.line, borderWidth: 1 }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 10, paddingBottom: 20 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  face: { fontSize: 26, lineHeight: 34 },
  bubble: { maxWidth: '86%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, gap: 6, flexShrink: 1 },
  p: { fontSize: 15.5, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, paddingLeft: 42 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 8, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 15.5, maxHeight: 120, minHeight: 44 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
