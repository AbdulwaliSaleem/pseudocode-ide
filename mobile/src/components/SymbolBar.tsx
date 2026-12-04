/**
 * The row of keys above the keyboard. Phone keyboards make ←, brackets and capitals slow to type,
 * so these insert them (and common Cambridge statements) in one tap.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';

/** `|` marks where the cursor goes after inserting. */
export const SYMBOLS: { label: string; text: string }[] = [
  { label: '←', text: ' ← |' },
  { label: '⇥', text: '    |' },
  { label: '"', text: '"|"' },
  { label: ':', text: ' : |' },
  { label: '(', text: '(|)' },
  { label: '[', text: '[|]' },
  { label: '=', text: ' = |' },
  { label: '<>', text: ' <> |' },
  { label: '<', text: ' < |' },
  { label: '>', text: ' > |' },
  { label: '<=', text: ' <= |' },
  { label: '>=', text: ' >= |' },
  { label: '&', text: ' & |' },
  { label: ',', text: ', |' },
  { label: 'DECLARE', text: 'DECLARE | : INTEGER' },
  { label: 'INPUT', text: 'INPUT |' },
  { label: 'OUTPUT', text: 'OUTPUT |' },
  { label: 'IF', text: 'IF | THEN\n    \nENDIF' },
  { label: 'ELSE', text: 'ELSE\n    |' },
  { label: 'FOR', text: 'FOR I ← 1 TO |\n    \nNEXT I' },
  { label: 'WHILE', text: 'WHILE | DO\n    \nENDWHILE' },
  { label: 'REPEAT', text: 'REPEAT\n    |\nUNTIL ' },
  { label: 'CASE', text: 'CASE OF |\n    1 : \n    OTHERWISE \nENDCASE' },
  { label: 'PROCEDURE', text: 'PROCEDURE |()\n    \nENDPROCEDURE' },
  { label: 'FUNCTION', text: 'FUNCTION |() RETURNS INTEGER\n    \nENDFUNCTION' },
  { label: 'AND', text: ' AND |' },
  { label: 'OR', text: ' OR |' },
  { label: 'NOT', text: 'NOT |' },
  { label: 'MOD', text: ' MOD |' },
  { label: 'DIV', text: ' DIV |' },
  { label: 'TRUE', text: 'TRUE|' },
  { label: 'FALSE', text: 'FALSE|' },
];

export function SymbolBar({ onInsert }: { onInsert: (text: string) => void }) {
  const c = useTheme();
  return (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="always"
      showsHorizontalScrollIndicator={false}
      style={[styles.bar, { backgroundColor: c.panel, borderTopColor: c.line }]}
      contentContainerStyle={styles.content}>
      {SYMBOLS.map((s) => (
        <Pressable
          key={s.label}
          accessibilityLabel={`Insert ${s.label}`}
          onPress={() => onInsert(s.text)}
          style={({ pressed }) => [styles.key, { backgroundColor: pressed ? c.accentSoft : c.panel2, borderColor: c.line2 }]}>
          <Text style={[styles.keyText, { color: s.label.length > 2 ? c.keyword : c.text }]}>{s.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexGrow: 0, borderTopWidth: 1 },
  content: { paddingHorizontal: 6, paddingVertical: 6, gap: 6 },
  key: { minWidth: 38, height: 36, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: MONO, fontSize: 15, fontWeight: '600' },
});
