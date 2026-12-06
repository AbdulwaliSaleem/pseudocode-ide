/** Syntax guide (modal): the website's reference (js/examples.js REFERENCE) with Insert and Copy. */
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import React from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';

import { CodeText } from '@/components/CodeText';
import { Button, READABLE } from '@/components/ui';
import { REFERENCE } from '@/engine/generated/examples';
import { insertBus } from '@/lib/insertBus';
import { useTheme } from '@/state/SettingsProvider';

export default function ReferenceScreen() {
  const c = useTheme();
  const sections = REFERENCE.map((s) => ({ title: s.title, data: s.items }));
  return (
    <SectionList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.list, READABLE]}
      sections={sections}
      keyExtractor={(item, i) => item.label + i}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => <Text style={[styles.section, { color: c.muted }]}>{section.title}</Text>}
      renderItem={({ item }) => (
        <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.line }]}>
          <Text style={{ color: c.text, fontWeight: '600', fontSize: 14.5 }}>{item.label}</Text>
          <CodeText code={item.code} style={[styles.code, { backgroundColor: c.codeBg, borderColor: c.line }]} />
          {!!item.note && <Text style={{ color: c.text2, fontSize: 12.5 }}>{item.note}</Text>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small kind="accent" label="Insert" onPress={() => { router.back(); insertBus.emit(item.code); }} />
            <Button small label="Copy" onPress={() => Clipboard.setStringAsync(item.code)} />
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 8, paddingBottom: 40 },
  section: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginLeft: 4 },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  code: { padding: 10, borderRadius: 8, borderWidth: 1, overflow: 'hidden' },
});
