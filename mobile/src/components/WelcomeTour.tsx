/**
 * First-run welcome tour (7 short pages: the basics, then where to find the bigger features). Shown over the app until finished or skipped, then
 * settings.onboarded = true. "Show the welcome tour" in Account turns it back on.
 * Rendered by src/app/_layout.tsx as an overlay (not a route), so it can't race navigation on startup.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useRef, useState } from 'react';
import {
  Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
  type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CodeText } from '@/components/CodeText';
import { useSettings } from '@/state/SettingsProvider';
import { MONO, type Palette } from '@/theme/colors';
import { useT } from '@/i18n';

type Page = { title: string; body: string; art: (c: Palette, t: (s: string) => string) => React.ReactNode };

const Chip = ({ label, c, kw }: { label: string; c: Palette; kw?: boolean }) => (
  <View style={[styles.chip, { backgroundColor: c.panel2, borderColor: c.line2 }]}>
    <Text style={{ fontFamily: MONO, fontWeight: '600', fontSize: 15, color: kw ? c.syntax.kw : c.text }}>{label}</Text>
  </View>
);

const Feature = ({ c, icon, label }: { c: Palette; icon: React.ComponentProps<typeof Ionicons>['name']; label: string }) => (
  <View style={[styles.feature, { backgroundColor: c.panel2, borderColor: c.line2 }]}>
    <Ionicons name={icon} size={22} color={c.accent} />
    <Text style={{ color: c.text, fontWeight: '600', fontSize: 15 }}>{label}</Text>
  </View>
);

const PAGES: Page[] = [
  {
    title: 'Welcome to PseudoIDE',
    body: 'Write, run and fix Cambridge O Level (2210) and IGCSE (0478) pseudocode on your phone. It works offline too.',
    art: () => <Image source={require('../../assets/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors />,
  },
  {
    title: 'Type less',
    body: 'The key row above the keyboard adds ←, brackets and whole IF, FOR and WHILE blocks in one tap. Typing <- becomes ← by itself. Undo and redo are on the left.',
    art: (c) => (
      <View style={{ gap: 14, alignItems: 'center' }}>
        <View style={styles.row}>
          <View style={[styles.chip, { backgroundColor: c.panel2, borderColor: c.line2 }]}><Ionicons name="arrow-undo" size={18} color={c.text} /></View>
          <Chip label="←" c={c} /><Chip label=":" c={c} /><Chip label="IF" c={c} kw /><Chip label="FOR" c={c} kw />
        </View>
        <CodeText code={'FOR I ← 1 TO 5\n    OUTPUT I * I\nNEXT I'} style={[styles.code, { backgroundColor: c.codeBg, borderColor: c.line }]} />
      </View>
    ),
  },
  {
    title: 'Run it',
    body: 'Press Run to see the output. Put INPUT values in the Input tab, one per line, or type them while the program runs. Stuck in a loop? Press Stop.',
    art: (c, t) => (
      <View style={{ gap: 12, alignItems: 'center' }}>
        <View style={[styles.run, { backgroundColor: c.accentBtn }]}>
          <Ionicons name="play" size={18} color={c.onAccent} />
          <Text style={{ color: c.onAccent, fontWeight: '700', fontSize: 16 }}>{t('Run')}</Text>
        </View>
        <Text style={[styles.out, { color: c.text, backgroundColor: c.codeBg, borderColor: c.line }]}>{'1\n4\n9\n16\n25'}<Text style={{ color: c.ok }}>{'\n✓ Finished in 2 ms'}</Text></Text>
      </View>
    ),
  },
  {
    title: 'Fix mistakes fast',
    body: 'Errors tell you the line and what went wrong, in plain English. Tap "Show line" to jump there. Still stuck? Ask your buddy in the Buddy tab.',
    art: (c) => (
      <View style={[styles.err, { backgroundColor: c.errSoft, borderColor: c.err }]}>
        <Text style={{ color: c.err, fontWeight: '700', fontSize: 12.5, letterSpacing: 0.5 }}>RUNTIME ERROR · LINE 4</Text>
        <Text style={{ color: c.text, fontSize: 14.5 }}>Index 6 is out of range for array A[1:5]</Text>
        <Text style={{ color: c.accent, fontWeight: '700' }}>Show line 4 →</Text>
      </View>
    ),
  },
  {
    title: 'Programs and notes',
    body: 'Tap + to start a pseudocode program or a Markdown note. Everything you make is on the Programs tab. Press and hold one to select several and delete them together.',
    art: (c, t) => (
      <View style={{ gap: 8, width: 260 }}>
        <Feature c={c} icon="code-slash-outline" label={t('Pseudocode program')} />
        <Feature c={c} icon="document-text-outline" label={t('Markdown note')} />
        <Feature c={c} icon="checkmark-circle-outline" label={t('Select programs')} />
      </View>
    ),
  },
  {
    title: 'See how it works',
    body: 'Tap ⋯ on the Code tab for a flowchart of your program, the debugger with a trace table, and tests. In the Buddy tab, get practice questions and have your answers marked.',
    art: (c, t) => (
      <View style={{ gap: 8, width: 260 }}>
        <Feature c={c} icon="git-network-outline" label={t('Flowchart')} />
        <Feature c={c} icon="bug-outline" label={t('Debugger')} />
        <Feature c={c} icon="checkmark-done-outline" label={t('Tests')} />
        <Feature c={c} icon="bulb-outline" label={t('Practice question')} />
      </View>
    ),
  },
  {
    title: 'Your account',
    body: 'Sign in on the Account tab to back up your programs, join your class, earn badges and edit your profile. Teachers can set tasks and have the buddy mark a whole exam.',
    art: (c, t) => (
      <View style={{ gap: 8, width: 260 }}>
        <Feature c={c} icon="person-circle-outline" label={t('Edit profile')} />
        <Feature c={c} icon="people-outline" label={t('My classes')} />
        <Feature c={c} icon="school-outline" label={t('Mark an exam')} />
      </View>
    ),
  },
];

export function WelcomeTour({ onDone }: { onDone: () => void }) {
  const { colors: c, update, lang } = useSettings();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const t = useT();
  const scroll = useRef<ScrollViewInstance>(null);
  const last = page === PAGES.length - 1;

  const go = (i: number) => { scroll.current?.scrollTo({ x: i * width, animated: true }); setPage(i); };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} accessibilityViewIsModal>
      <View style={styles.top}>
        <View style={styles.langs} accessibilityRole="radiogroup" accessibilityLabel="Language / زبان">
          {(['en', 'ur'] as const).map((l) => (
            <Pressable key={l} onPress={() => update({ language: l })} accessibilityRole="radio" accessibilityState={{ checked: lang === l }}
              style={[styles.lang, { borderColor: lang === l ? c.accent : c.line2, backgroundColor: lang === l ? c.accentSoft : 'transparent' }]}>
              <Text style={{ color: lang === l ? c.accent : c.text2, fontWeight: '700', fontSize: 14 }}>{l === 'en' ? 'English' : 'اردو'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        {!last && (
          <Pressable onPress={onDone} hitSlop={12} accessibilityRole="button" style={styles.skip}>
            <Text style={{ color: c.text2, fontSize: 16, fontWeight: '600' }}>{t('Skip')}</Text>
          </Pressable>
        )}
      </View>
      <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} style={{ flex: 1 }}>
        {PAGES.map((p, i) => (
          <View key={i} style={[styles.page, { width }]} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}>
            <View style={styles.art}>{p.art(c, t)}</View>
            <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">{t(p.title)}</Text>
            <Text style={[styles.body, { color: c.text2 }]}>{t(p.body)}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.bottom}>
        <View style={styles.dots} accessibilityLabel={t('Page {n} of {total}', { n: page + 1, total: PAGES.length })}>
          {PAGES.map((_, i) => <View key={i} style={[styles.dot, { backgroundColor: i === page ? c.accent : c.line2, width: i === page ? 22 : 8 }]} />)}
        </View>
        <Pressable
          onPress={() => (last ? onDone() : go(page + 1))}
          accessibilityRole="button"
          style={({ pressed }) => [styles.next, { backgroundColor: c.accentBtn, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={{ color: c.onAccent, fontSize: 17, fontWeight: '700' }}>{last ? t('Start coding') : t('Next')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  feature: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, minHeight: 42 },
  top: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  langs: { flexDirection: 'row', gap: 6 },
  lang: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  skip: { minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  page: { paddingHorizontal: 28, justifyContent: 'center', gap: 14 },
  art: { minHeight: 220, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  logo: { width: 140, height: 140, borderRadius: 30 },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 16.5, lineHeight: 25, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  chip: { minWidth: 44, height: 44, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  code: { padding: 14, borderRadius: 12, borderWidth: 1, fontSize: 15, lineHeight: 23 },
  run: { flexDirection: 'row', gap: 8, alignItems: 'center', height: 48, paddingHorizontal: 22, borderRadius: 12 },
  out: { fontFamily: MONO, fontSize: 15, lineHeight: 22, padding: 14, borderRadius: 12, borderWidth: 1, minWidth: 200 },
  err: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 6, maxWidth: 320 },
  bottom: { paddingHorizontal: 24, paddingBottom: 16, gap: 18 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dot: { height: 8, borderRadius: 4 },
  next: { height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
