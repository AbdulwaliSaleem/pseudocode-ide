/** Examples tab: the website's example programs (from js/examples.js). Tapping one opens it as a new program. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { EXAMPLES } from '@/engine/generated/examples';
import type { Example } from '@/engine/types';
import { usePrograms } from '@/state/ProgramsProvider';
import { tid } from '@/tests/types';
import { useTheme } from '@/state/SettingsProvider';
import { READABLE } from '@/components/ui';
import { useT } from '@/i18n';

export default function ExamplesScreen() {
  const t = useT();
  const c = useTheme();
  const { create } = usePrograms();

  const sections = useMemo(() => {
    const by = new Map<string, Example[]>();
    for (const e of EXAMPLES) by.set(e.group, [...(by.get(e.group) ?? []), e]);
    return [...by].map(([title, data]) => ({ title, data }));
  }, []);

  const open = (e: Example) => {
    create({
      name: `${e.id}.pseudo`, code: e.code, input: e.input ?? '',
      // Examples like Rainfall statistics come with tests, as on the website.
      tests: (e.tests ?? []).map((t, i) => ({ id: tid(), name: t.name || `Test ${i + 1}`, input: t.input, expected: t.expected })),
    });
    router.navigate('/');
  };

  return (
    <SectionList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.list, READABLE]}
      sections={sections}
      keyExtractor={(e) => e.id}
      ListHeaderComponent={
        <Pressable accessibilityRole="button" onPress={() => router.push('/reference')} style={[styles.card, styles.guide, { backgroundColor: c.accentSoft, borderColor: c.accent }]}>
          <Ionicons name="school-outline" size={22} color={c.accent} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: c.text }]}>{t('Syntax guide')}</Text>
            <Text style={[styles.desc, { color: c.text2 }]}>{t('Every Cambridge statement, with snippets to insert')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        </Pressable>
      }
      renderSectionHeader={({ section }) => <Text style={[styles.section, { color: c.muted }]}>{section.title}</Text>}
      renderItem={({ item }) => (
        <Pressable
          onPress={() => open(item)}
          accessibilityRole="button"
          accessibilityHint={t('Opens this example as a new program')}
          style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.panel2 : c.panel, borderColor: c.line }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: c.text }]}>{item.title}</Text>
            {!!item.desc && <Text style={[styles.desc, { color: c.text2 }]}>{item.desc}</Text>}
          </View>
          <Ionicons name="open-outline" size={18} color={c.muted} />
        </Pressable>
      )}
      stickySectionHeadersEnabled={false}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 8, paddingBottom: 32 },
  section: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 2, marginLeft: 4 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 14 },
  guide: { marginBottom: 4 },
  title: { fontSize: 15.5, fontWeight: '600' },
  desc: { fontSize: 13, marginTop: 2 },
});
