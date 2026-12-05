/**
 * Keeps a screen's bottom part (input box, key row) above the on-screen keyboard.
 *
 * Why not KeyboardAvoidingView: the app is edge-to-edge on Android (Expo SDK 58), so the window doesn't shrink when
 * the keyboard opens, and KeyboardAvoidingView got the distance wrong under the tab bar (tested on a real phone:
 * the keyboard covered the Buddy box and the code being typed, 2026-12-05).
 * This hook measures where the screen's own box ends and where the keyboard starts (both in window pixels), and
 * returns exactly that overlap as bottom padding, so it is right with or without a tab bar or navigation bar.
 *
 *   const [keyboardBox, keyboardPad] = useKeyboardPad();
 *   <View ref={keyboardBox} style={{ flex: 1, paddingBottom: keyboardPad }}>…</View>
 * (Returned as a pair, not { ref, pad }: the React Compiler lint treats any `x.ref` read during render as a ref.)
 */
import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };

export function useKeyboardPad() {
  // A callback ref kept in state (not useRef), so passing it during render is fine for the React Compiler rules.
  const [node, setNode] = useState<Measurable | null>(null);
  const [pad, setPad] = useState(0);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => {
      const top = e.endCoordinates.screenY;
      node?.measureInWindow((_x, y, _w, h) => setPad(Math.max(0, Math.round(y + h - top))));
    });
    const hide = Keyboard.addListener(hideEvt, () => setPad(0));
    return () => { show.remove(); hide.remove(); };
  }, [node]);

  return [setNode as (n: unknown) => void, pad] as const;
}
