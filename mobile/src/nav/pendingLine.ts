/**
 * Lets another screen (flowchart, debugger, tests…) ask the Code tab to jump to a line. The other screen calls
 * `goToCodeLine(n)` and navigates back; the Code tab takes the line when it gets focus (useFocusEffect).
 */
import { router } from 'expo-router';

let pending: number | null = null;
export function goToCodeLine(line: number) {
  pending = line;
  goToCode();
}
/** Back to the Code tab from a screen on top of the tabs (navigate alone can open a second copy of the tabs). */
export function goToCode() {
  if (router.canDismiss()) router.dismissAll();
  else if (router.canGoBack()) router.back();
  router.navigate('/');
}
export function takePendingLine(): number | null { const l = pending; pending = null; return l; }
