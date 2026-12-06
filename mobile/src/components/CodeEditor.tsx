/**
 * The phone code editor: syntax colours, line numbers, current-line and error-line marks, no line wrapping.
 *
 * How it works (read before changing): a TextInput with TRANSPARENT text sits exactly UNDER a coloured <Text> (touches pass through it)
 * (the "overlay") built from src/editor/highlight.ts. The TextInput handles typing, the caret and selection; the
 * overlay shows the colours. For the two to line up they must share font, size, line height and padding, and the
 * TextInput must not scroll or wrap by itself. So:
 *   - both live inside one horizontal ScrollView (no wrapping) inside one vertical ScrollView;
 *   - the TextInput is as wide as the longest line (+ slack) and as tall as all lines, with scrollEnabled={false};
 *   - we scroll the ScrollViews ourselves to keep the caret visible (ensureVisible).
 * If colours ever drift on some phone, Settings → "Syntax colours" off shows the plain editor (no overlay).
 *
 * Imperative API (ref): insert(text) with "|" marking the caret, goToLine(n), revealLine(n), focus().
 */
import React, { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent,
  type ScrollViewInstance, type TextInputInstance, type ViewInstance, type TextInputSelectionChangeEvent,
} from 'react-native';

import { tokenizeLine } from '@/editor/highlight';
import { useSettings } from '@/state/SettingsProvider';
import { MONO, type Palette } from '@/theme/colors';
import { useT } from '@/i18n';

export type CodeEditorHandle = {
  insert: (text: string) => void;
  goToLine: (line: number) => void;
  /** Scrolls a line into view without moving the caret or opening the keyboard (debugger). */
  revealLine: (line: number) => void;
  focus: () => void;
};

/** How a change happened: typing merges into one undo step; inserts are their own step. */
export type ChangeKind = 'type' | 'insert';

type Props = {
  value: string;
  onChange: (code: string, kind: ChangeKind) => void;
  onCursorLine?: (line: number) => void;
  /** Line with a compile/runtime error (1-based), marked red in the gutter. */
  errorLine?: number;
  placeholder?: string;
  /** Debugger: lines with a breakpoint (red dot in the gutter). Tapping a line number calls onToggleBreakpoint. */
  breakpoints?: number[];
  onToggleBreakpoint?: (line: number) => void;
  /** Debugger: the line it is paused on (yellow mark), scrolled into view. */
  debugLine?: number;
  /** Plain text (Markdown notes): no syntax colours and no automatic ←. */
  plain?: boolean;
};

type Sel = { start: number; end: number };

const PAD_X = 12;
const PAD_TOP = 10;
const PAD_BOTTOM = 80; // room to scroll the last line above the key row
const SLACK_CHARS = 12; // extra width so typing at the end of the longest line doesn't wrap before re-render

export const lineAt = (text: string, pos: number) => text.slice(0, pos).split('\n').length;
const colAt = (text: string, pos: number) => pos - (text.lastIndexOf('\n', pos - 1) + 1);

export const CodeEditor = forwardRef<CodeEditorHandle, Props>(function CodeEditor(
  { value, onChange, onCursorLine, errorLine, placeholder, breakpoints, onToggleBreakpoint, debugLine, plain }, ref) {
  const { settings, colors: c } = useSettings();
  const t = useT();
  const { fontSize } = settings;
  const autoArrow = settings.autoArrow && !plain;
  const highlight = settings.highlight && !plain;
  const lh = Math.round(fontSize * 1.55);

  const input = useRef<TextInputInstance>(null);
  const vScroll = useRef<ScrollViewInstance>(null);
  const hScroll = useRef<ScrollViewInstance>(null);
  const gutterRef = useRef<ViewInstance>(null);
  const sel = useRef<Sel>({ start: 0, end: 0 });
  const scroll = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const valueRef = useRef(value);
  useLayoutEffect(() => { valueRef.current = value; }, [value]);

  // Only set while we move the caret ourselves; otherwise the TextInput owns its selection.
  const [forced, setForced] = useState<Sel | undefined>(undefined);
  const [cursorLine, setCursorLine] = useState(1);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [charW, setCharW] = useState(fontSize * 0.6);

  const lines = useMemo(() => value.split('\n'), [value]);
  const digits = Math.max(2, String(lines.length).length);
  const gutterW = Math.ceil(digits * charW * 0.85) + 18 + (onToggleBreakpoint ? 10 : 0);
  const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
  const contentW = Math.max(view.w, PAD_X * 2 + (longest + SLACK_CHARS) * charW);
  const contentH = Math.max(view.h, PAD_TOP + lines.length * lh + PAD_BOTTOM);

  /** Scrolls so the caret at `pos` is on screen (we turned off the TextInput's own scrolling). */
  const ensureVisible = useCallback((pos: number, text = valueRef.current) => {
    const s = scroll.current;
    if (!s.h) return;
    const top = PAD_TOP + (lineAt(text, pos) - 1) * lh;
    if (top < s.y + lh * 0.5) vScroll.current?.scrollTo({ y: Math.max(0, top - lh), animated: false });
    else if (top + lh > s.y + s.h - lh * 0.5) vScroll.current?.scrollTo({ y: top + 2 * lh - s.h, animated: false });
    const left = PAD_X + colAt(text, pos) * charW;
    if (left < s.x + charW * 2) hScroll.current?.scrollTo({ x: Math.max(0, left - charW * 6), animated: false });
    else if (left > s.x + s.w - charW * 3) hScroll.current?.scrollTo({ x: left - s.w + charW * 8, animated: false });
  }, [lh, charW]);

  const reportLine = useCallback((pos: number, text: string) => {
    const l = lineAt(text, pos);
    setCursorLine(l);
    onCursorLine?.(l);
  }, [onCursorLine]);

  const moveTo = useCallback((pos: number, text = valueRef.current) => {
    sel.current = { start: pos, end: pos };
    setForced({ start: pos, end: pos });
    reportLine(pos, text);
    requestAnimationFrame(() => ensureVisible(pos, text));
  }, [reportLine, ensureVisible]);

  const onSelectionChange = (e: TextInputSelectionChangeEvent) => {
    sel.current = e.nativeEvent.selection;
    if (forced) setForced(undefined);
    reportLine(sel.current.end, valueRef.current);
    ensureVisible(sel.current.end);
  };

  const onChangeText = (text: string) => {
    if (autoArrow && text.includes('<-')) {
      const idx = text.indexOf('<-');
      const next = text.split('<-').join('←');
      valueRef.current = next;
      onChange(next, 'insert');
      moveTo(idx + 1, next);
      return;
    }
    valueRef.current = text;
    onChange(text, 'type');
  };

  useImperativeHandle(ref, () => ({
    insert(snippet: string) {
      const v = valueRef.current;
      const { start, end } = sel.current;
      const cursor = snippet.indexOf('|');
      const clean = snippet.replace('|', '');
      // Multi-line snippets keep the indentation of the current line.
      const lineStart = v.lastIndexOf('\n', start - 1) + 1;
      const indent = (v.slice(lineStart).match(/^[ \t]*/) || [''])[0];
      const text = clean.replace(/\n/g, '\n' + indent);
      const extra = cursor < 0 ? 0 : (clean.slice(0, cursor).match(/\n/g) || []).length * indent.length;
      const next = v.slice(0, start) + text + v.slice(end);
      valueRef.current = next;
      onChange(next, 'insert');
      moveTo(start + (cursor < 0 ? text.length : cursor + extra), next);
      input.current?.focus();
    },
    goToLine(line: number) {
      const ls = valueRef.current.split('\n');
      let pos = 0;
      for (let i = 0; i < Math.min(line - 1, ls.length); i++) pos += ls[i].length + 1;
      moveTo(pos);
      input.current?.focus();
    },
    revealLine(line: number) {
      const s = scroll.current, top = PAD_TOP + (line - 1) * lh;
      if (top < s.y + lh || top + lh > s.y + s.h - lh) vScroll.current?.scrollTo({ y: Math.max(0, top - s.h / 3), animated: true });
    },
    focus() { input.current?.focus(); },
  }), [onChange, moveTo, lh]);

  const text = { fontFamily: MONO, fontSize, lineHeight: lh };
  const onV = (e: NativeSyntheticEvent<NativeScrollEvent>) => { scroll.current.y = e.nativeEvent.contentOffset.y; };
  const onH = (e: NativeSyntheticEvent<NativeScrollEvent>) => { scroll.current.x = e.nativeEvent.contentOffset.x; };
  const onVLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    const shrank = h < scroll.current.h;
    scroll.current.h = h;
    setView((v) => ({ ...v, h }));
    // The keyboard just opened (the editor got shorter): bring the line being typed back into view.
    if (shrank && input.current?.isFocused()) requestAnimationFrame(() => ensureVisible(sel.current.end));
  };
  const onHLayout = (e: LayoutChangeEvent) => { scroll.current.w = e.nativeEvent.layout.width; setView((v) => ({ ...v, w: e.nativeEvent.layout.width })); };

  return (
    <View style={[styles.wrap, { backgroundColor: c.codeBg }]}>
      {/* Measures one monospace character, so widths and caret scrolling are exact on every phone. */}
      <Text
        style={[text, styles.measure]}
        onTextLayout={(e) => { const w = e.nativeEvent.lines[0]?.width; if (w) setCharW(w / 40); }}
        accessible={false}>
        {'M'.repeat(40)}
      </Text>

      <ScrollView
        ref={vScroll}
        onScroll={onV}
        scrollEventThrottle={16}
        onLayout={onVLayout}
        keyboardShouldPersistTaps="handled"
        style={styles.fill}>
        <View style={{ flexDirection: 'row', minHeight: contentH }}>
          <Pressable
            disabled={!onToggleBreakpoint}
            ref={gutterRef}
            onPress={(e) => {
              // pageY minus the gutter's own top: works the same on Android, iOS and web (locationY does not).
              const py = e.nativeEvent.pageY;
              gutterRef.current?.measure((_x, _y, _w, _h, _px, top) => {
                const l = Math.floor((py - top - PAD_TOP) / lh) + 1;
                if (l >= 1 && l <= lines.length) onToggleBreakpoint?.(l);
              });
            }}
            accessible={false}
            style={[styles.gutter, { width: gutterW, borderRightColor: c.line, paddingTop: PAD_TOP }]}>
            {(breakpoints ?? []).map((l) => (
              <View key={l} pointerEvents="none" style={[styles.bp, { top: PAD_TOP + (l - 1) * lh + (lh - 10) / 2, backgroundColor: c.err }]} />
            ))}
            {/* pointerEvents none: taps land on the Pressable itself, so locationY is measured from its top. */}
            <View pointerEvents="none">
            <Text style={[text, { fontSize: fontSize * 0.85, textAlign: 'right', color: c.gutter }]}>
              {lines.map((_, i) => {
                const n = i + 1;
                const color = n === errorLine ? c.err : n === cursorLine ? c.text : undefined;
                return <Text key={i} style={color ? { color, fontWeight: '700' } : undefined}>{n + (i < lines.length - 1 ? '\n' : '')}</Text>;
              })}
            </Text>
            </View>
          </Pressable>

          <ScrollView
            ref={hScroll}
            horizontal
            nestedScrollEnabled
            onScroll={onH}
            scrollEventThrottle={16}
            onLayout={onHLayout}
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            style={styles.fill}>
            <View style={{ width: contentW, minHeight: contentH }}>
              <View
                pointerEvents="none"
                style={[styles.lineMark, { top: PAD_TOP + (cursorLine - 1) * lh, height: lh, backgroundColor: c.lineHighlight }]}
              />
              {debugLine ? (
                <View pointerEvents="none" style={[styles.lineMark, { top: PAD_TOP + (debugLine - 1) * lh, height: lh, backgroundColor: 'rgba(246,195,67,0.28)', borderLeftWidth: 3, borderLeftColor: '#f6c343' }]} />
              ) : null}
              {errorLine ? (
                <View pointerEvents="none" style={[styles.lineMark, { top: PAD_TOP + (errorLine - 1) * lh, height: lh, backgroundColor: c.errSoft }]} />
              ) : null}
              <TextInput
                ref={input}
                value={value}
                onChangeText={onChangeText}
                onSelectionChange={onSelectionChange}
                selection={forced}
                multiline
                scrollEnabled={false}
                textAlignVertical="top"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                spellCheck={false}
                smartInsertDelete={false}
                importantForAutofill="no"
                placeholder={placeholder}
                placeholderTextColor={c.muted}
                selectionColor={Platform.OS === 'ios' ? c.accent : c.accentSoft}
                cursorColor={c.accent}
                accessibilityLabel={t('Code editor')}
                accessibilityHint="Your pseudocode. Use the key row below for arrows and keywords."
                style={[
                  text,
                  styles.input,
                  { width: contentW, minHeight: contentH, color: highlight ? 'transparent' : c.text },
                ]}
              />
              {/* Coloured text is drawn ON TOP of the input (touches pass through). Under it, Android hid or dimmed
                  the colours (tested on a real phone, 2026-12-05), so never move it back below the TextInput. */}
              {highlight && (
                <View pointerEvents="none" style={styles.overlayBox} accessible={false} importantForAccessibility="no-hide-descendants">
                  <Text style={[text, styles.overlay, { color: c.syntax.id }]}>
                    {lines.map((line, i) => <ColouredLine key={i} line={line} last={i === lines.length - 1} colors={c} />)}
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
});

/**
 * One coloured line. Memoised on its text, so typing re-renders only the line that changed: this keeps long
 * programs smooth on cheap phones.
 */
const ColouredLine = React.memo(function ColouredLine({ line, last, colors }: { line: string; last: boolean; colors: Palette }) {
  const tokens = tokenizeLine(line);
  return (
    <Text>
      {tokens.map((t, j) => <Text key={j} style={{ color: colors.syntax[t.kind] }}>{t.text}</Text>)}
      {last ? '' : '\n'}
    </Text>
  );
});

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  fill: { flex: 1 },
  measure: { position: 'absolute', opacity: 0, left: -9999, top: 0 },
  gutter: { borderRightWidth: StyleSheet.hairlineWidth, paddingRight: 8 },
  bp: { position: 'absolute', left: 4, width: 10, height: 10, borderRadius: 5 },
  lineMark: { position: 'absolute', left: 0, right: 0 },
  // Overlay and input MUST share padding, font and line height (see the comment at the top).
  overlayBox: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  overlay: { paddingLeft: PAD_X, paddingTop: PAD_TOP, includeFontPadding: false },
  input: {
    paddingLeft: PAD_X, paddingRight: PAD_X, paddingTop: PAD_TOP, paddingBottom: PAD_BOTTOM,
    margin: 0, borderWidth: 0, includeFontPadding: false, backgroundColor: 'transparent',
  },
});
