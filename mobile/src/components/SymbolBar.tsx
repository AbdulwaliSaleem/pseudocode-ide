/**
 * The row of keys above the keyboard. Phone keyboards make ←, brackets and capitals slow to type,
 * so these insert them (and common Cambridge statements) in one tap.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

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

type Props = {
  onInsert: (text: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

export function SymbolBar({ onInsert, onUndo, onRedo, canUndo, canRedo }: Props) {
  const c = useTheme();
  const keyStyle = ({ pressed }: { pressed: boolean }) => [styles.key, { backgroundColor: pressed ? c.accentSoft : c.panel2, borderColor: c.line2 }];
  return (
    <View style={[styles.bar, { backgroundColor: c.panel, borderTopColor: c.line }]}>
      {/* Undo / redo stay put while the key row scrolls: phone keyboards have no undo. */}
      <View style={[styles.fixed, { borderRightColor: c.line }]}>
        <Pressable onPress={onUndo} disabled={!canUndo} accessibilityRole="button" accessibilityLabel="Undo"
          accessibilityState={{ disabled: !canUndo }} hitSlop={4} style={keyStyle}>
          <Ionicons name="arrow-undo" size={20} color={canUndo ? c.text : c.muted} />
        </Pressable>
        <Pressable onPress={onRedo} disabled={!canRedo} accessibilityRole="button" accessibilityLabel="Redo"
          accessibilityState={{ disabled: !canRedo }} hitSlop={4} style={keyStyle}>
          <Ionicons name="arrow-redo" size={20} color={canRedo ? c.text : c.muted} />
        </Pressable>
      </View>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        {SYMBOLS.map((s) => (
          <Pressable key={s.label} accessibilityRole="button" accessibilityLabel={`Insert ${s.label}`} onPress={() => onInsert(s.text)} style={keyStyle}>
            <Text style={[styles.keyText, { color: s.label.length > 2 ? c.syntax.kw : c.text }]}>{s.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1 },
  fixed: { flexDirection: 'row', gap: 6, paddingHorizontal: 6, paddingVertical: 6, borderRightWidth: StyleSheet.hairlineWidth },
  content: { paddingHorizontal: 6, paddingVertical: 6, gap: 6 },
  // 44×44 is the smallest comfortable touch target (Apple 44pt; Android asks 48dp including spacing).
  key: { minWidth: 44, height: 44, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: MONO, fontSize: 16, fontWeight: '600' },
});
