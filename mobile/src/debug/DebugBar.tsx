/** The debugger's buttons: Continue, Step, Step over, Step out, Stop. Shown on the Code and Debug views while debugging. */
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

type Cmd = 'run' | 'step' | 'over' | 'out';
const BTNS: { cmd: Cmd; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; a11y: string }[] = [
  { cmd: 'run', icon: 'play', label: 'Continue', a11y: 'Continue to the next breakpoint' },
  { cmd: 'step', icon: 'arrow-down', label: 'Step', a11y: 'Step: run one line, going into procedures' },
  { cmd: 'over', icon: 'arrow-redo', label: 'Over', a11y: 'Step over: run one line, without going into procedures' },
  { cmd: 'out', icon: 'arrow-up', label: 'Out', a11y: 'Step out of this procedure or function' },
];

export function DebugBar({ text, canStep, onCmd, onStop }: { text: string; canStep: boolean; onCmd: (c: Cmd) => void; onStop: () => void }) {
  const tx = useT();
  const c = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: c.panel2, borderColor: '#f6c343' }]}>
      <Text style={{ color: c.text, fontWeight: '700', fontSize: 13.5 }} numberOfLines={1} accessibilityLiveRegion="polite">🐞 {text}</Text>
      <View style={styles.row}>
        {BTNS.map((b) => (
          <Pressable key={b.cmd} disabled={!canStep} onPress={() => onCmd(b.cmd)} accessibilityRole="button" accessibilityLabel={tx(b.a11y)}
            style={({ pressed }) => [styles.btn, { borderColor: c.line2, backgroundColor: pressed ? c.panel : 'transparent', opacity: canStep ? 1 : 0.4 }]}>
            <Ionicons name={b.icon} size={18} color={c.accent} />
            <Text style={{ color: c.text, fontSize: 11.5, fontWeight: '600' }}>{tx(b.label)}</Text>
          </Pressable>
        ))}
        <Pressable onPress={onStop} accessibilityRole="button" accessibilityLabel={tx('Stop debugging')}
          style={[styles.btn, { borderColor: c.err }]}>
          <Ionicons name="stop" size={18} color={c.err} />
          <Text style={{ color: c.err, fontSize: 11.5, fontWeight: '600' }}>{tx('Stop')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderRadius: 12, padding: 8, gap: 6, marginHorizontal: 8, marginTop: 6 },
  row: { flexDirection: 'row', gap: 6 },
  btn: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
