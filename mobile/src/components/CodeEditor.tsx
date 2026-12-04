/**
 * The code editor: a monospace multi-line TextInput (no syntax colouring yet, see docs/ROADMAP.md).
 *
 * - Turns "<-" into "←" as you type (setting: autoArrow).
 * - insert(text) puts text at the cursor; a "|" in the text marks where the cursor ends up.
 * - goToLine(n) moves the cursor to the start of line n (used by "Show line" on errors).
 * - Reports the cursor's line number so the screen can show "Ln 12".
 */
import React, { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, type TextInputSelectionChangeEvent, type TextInputInstance } from 'react-native';

import { useSettings } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';

export type CodeEditorHandle = {
  insert: (text: string) => void;
  goToLine: (line: number) => void;
  focus: () => void;
};

type Props = {
  value: string;
  onChange: (code: string) => void;
  onCursorLine?: (line: number) => void;
  placeholder?: string;
  autoArrow?: boolean;
};

type Sel = { start: number; end: number };

export const lineAt = (text: string, pos: number) => text.slice(0, pos).split('\n').length;

export const CodeEditor = forwardRef<CodeEditorHandle, Props>(function CodeEditor(
  { value, onChange, onCursorLine, placeholder, autoArrow = true }, ref) {
  const { settings, colors: c } = useSettings();
  const input = useRef<TextInputInstance>(null);
  const sel = useRef<Sel>({ start: value.length, end: value.length });
  // Only set while we move the cursor ourselves; otherwise the TextInput owns its selection.
  const [forced, setForced] = useState<Sel | undefined>(undefined);
  const valueRef = useRef(value);
  useLayoutEffect(() => { valueRef.current = value; }, [value]);

  const moveTo = useCallback((pos: number) => {
    sel.current = { start: pos, end: pos };
    setForced({ start: pos, end: pos });
    onCursorLine?.(lineAt(valueRef.current, pos));
  }, [onCursorLine]);

  const onSelectionChange = (e: TextInputSelectionChangeEvent) => {
    sel.current = e.nativeEvent.selection;
    if (forced) setForced(undefined);
    onCursorLine?.(lineAt(valueRef.current, sel.current.start));
  };

  const onChangeText = (text: string) => {
    if (autoArrow && text.includes('<-')) {
      const idx = text.indexOf('<-');
      const next = text.split('<-').join('←');
      onChange(next);
      moveTo(idx + 1);
      return;
    }
    onChange(text);
  };

  useImperativeHandle(ref, () => ({
    insert(snippet: string) {
      const v = valueRef.current;
      const { start, end } = sel.current;
      const cursor = snippet.indexOf('|');
      const clean = snippet.replace('|', '');
      // Keep the indentation of the current line for multi-line snippets.
      const lineStart = v.lastIndexOf('\n', start - 1) + 1;
      const indent = (v.slice(lineStart).match(/^[ \t]*/) || [''])[0];
      const text = clean.replace(/\n/g, '\n' + indent);
      const extra = cursor < 0 ? 0 : (clean.slice(0, cursor).match(/\n/g) || []).length * indent.length;
      const next = v.slice(0, start) + text + v.slice(end);
      onChange(next);
      valueRef.current = next;
      moveTo(start + (cursor < 0 ? text.length : cursor + extra));
      input.current?.focus();
    },
    goToLine(line: number) {
      const lines = valueRef.current.split('\n');
      let pos = 0;
      for (let i = 0; i < Math.min(line - 1, lines.length); i++) pos += lines[i].length + 1;
      moveTo(pos);
      input.current?.focus();
    },
    focus() { input.current?.focus(); },
  }), [onChange, moveTo]);

  return (
    <TextInput
      ref={input}
      value={value}
      onChangeText={onChangeText}
      onSelectionChange={onSelectionChange}
      selection={forced}
      multiline
      scrollEnabled
      textAlignVertical="top"
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      spellCheck={false}
      smartInsertDelete={false}
      keyboardType={undefined}
      placeholder={placeholder}
      placeholderTextColor={c.muted}
      accessibilityLabel="Code editor"
      style={[styles.editor, { color: c.text, backgroundColor: c.codeBg, fontSize: settings.fontSize, lineHeight: Math.round(settings.fontSize * 1.55) }]}
    />
  );
});

const styles = StyleSheet.create({
  editor: { flex: 1, fontFamily: MONO, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 40 },
});
