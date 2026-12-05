/** Read-only, syntax-coloured code (syntax guide, examples). Same colours as the editor. */
import React, { useMemo } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { tokenize } from '@/editor/highlight';
import { useTheme } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';

export function CodeText({ code, style }: { code: string; style?: StyleProp<TextStyle> }) {
  const c = useTheme();
  const lines = useMemo(() => tokenize(code), [code]);
  return (
    <Text selectable style={[styles.code, { color: c.syntax.id }, style]}>
      {lines.map((line, i) => (
        <Text key={i}>
          {line.map((t, j) => <Text key={j} style={{ color: c.syntax[t.kind] }}>{t.text}</Text>)}
          {i < lines.length - 1 ? '\n' : ''}
        </Text>
      ))}
    </Text>
  );
}

const styles = StyleSheet.create({ code: { fontFamily: MONO, fontSize: 13.5, lineHeight: 20 } });
