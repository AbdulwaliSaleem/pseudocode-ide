/** Small shared UI pieces styled from the theme. Prefer these over one-off styles in screens. */
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/state/SettingsProvider';

type BtnProps = {
  label: string;
  onPress: () => void;
  kind?: 'accent' | 'plain' | 'danger';
  icon?: React.ReactNode;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  accessibilityLabel?: string;
};

export function Button({ label, onPress, kind = 'plain', icon, disabled, busy, style, small, accessibilityLabel }: BtnProps) {
  const c = useTheme();
  const bg = kind === 'accent' ? c.accentBtn : kind === 'danger' ? c.errSoft : c.panel2;
  const fg = kind === 'accent' ? c.onAccent : kind === 'danger' ? c.err : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        small && styles.small,
        { backgroundColor: bg, borderColor: kind === 'plain' ? c.line2 : 'transparent', opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon}
      {!!label && <Text style={[styles.btnText, small && styles.smallText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Segmented<T extends string>({ value, options, onChange, style }: {
  value: T;
  options: { value: T; label: string; dot?: boolean }[];
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: c.panel, borderColor: c.line }, style]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, active && { backgroundColor: c.accentSoft }]}>
            <Text style={[styles.segText, { color: active ? c.text : c.muted }]}>{o.label}</Text>
            {o.dot && !active && <View style={[styles.dot, { backgroundColor: c.accent2 }]} />}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.line }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  // Touch targets: 44+ high (Apple 44pt, Android 48dp with the surrounding gap). See docs/ACCESSIBILITY.md.
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, paddingHorizontal: 16, borderRadius: 11, borderWidth: 1 },
  small: { height: 40, paddingHorizontal: 12, borderRadius: 9 },
  btnText: { fontSize: 15, fontWeight: '600' },
  smallText: { fontSize: 14 },
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 3, gap: 3 },
  segItem: { flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  segText: { fontSize: 13.5, fontWeight: '600' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
});

/** Keeps forms and lists a readable width on tablets (centred, at most 760 wide). Add to contentContainerStyle. */
export const READABLE = { width: '100%', maxWidth: 760, alignSelf: 'center' } as const;

/**
 * On/off switch in the theme's colours. The off track uses `muted`, so a switched-off option is easy to see in light
 * themes too (Android's default off track is almost white on a white card). Use this instead of a plain Switch.
 */
export function Toggle({ value, onValueChange, accessibilityLabel, accessibilityHint }: {
  value: boolean; onValueChange: (v: boolean) => void; accessibilityLabel: string; accessibilityHint?: string;
}) {
  const c = useTheme();
  return (
    <Switch value={value} onValueChange={onValueChange} accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}
      trackColor={{ false: c.muted, true: c.accent }} ios_backgroundColor={c.muted} thumbColor="#ffffff" />
  );
}
