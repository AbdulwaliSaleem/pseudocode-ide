/**
 * Just enough Markdown for buddy answers: ``` code fences (coloured), `inline code`, **bold**, and line breaks.
 * The server asks the AI to use only these (see api/buddy.js systemPrompt).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CodeText } from '@/components/CodeText';
import { useTheme } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';

function Inline({ text, color }: { text: string; color: string }) {
  const c = useTheme();
  const parts = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g);
  return (
    <Text selectable style={[styles.p, { color }]}>
      {parts.map((p, i) =>
        p.startsWith('`') && p.endsWith('`') && p.length > 1 ? (
          <Text key={i} style={{ fontFamily: MONO, color: c.syntax.kw }}>{p.slice(1, -1)}</Text>
        ) : p.startsWith('**') && p.endsWith('**') && p.length > 3 ? (
          <Text key={i} style={{ fontWeight: '700' }}>{p.slice(2, -2)}</Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

export function Markdown({ text, color }: { text: string; color: string }) {
  const c = useTheme();
  const blocks = text.split(/```[a-zA-Z]*\n?/);
  return (
    <View style={{ gap: 8 }}>
      {blocks.map((b, i) => {
        const body = b.replace(/^\n+|\n+$/g, '');
        if (!body) return null;
        return i % 2 ? (
          <CodeText key={i} code={body} style={[styles.code, { backgroundColor: c.codeBg, borderColor: c.line }]} />
        ) : (
          <Inline key={i} text={body} color={color} />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  p: { fontSize: 15.5, lineHeight: 23 },
  code: { borderWidth: 1, borderRadius: 8, padding: 10 },
});
