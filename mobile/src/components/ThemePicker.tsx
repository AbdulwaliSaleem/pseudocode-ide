/**
 * Theme picker for the Account tab: "Match my phone" plus every website theme (src/theme/colors.ts THEMES),
 * each shown as a small code preview in its own colours.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useProgress } from '@/state/ProgressProvider';
import { useSettings } from '@/state/SettingsProvider';
import { MONO, THEMES, type Palette } from '@/theme/colors';
import { useT } from '@/i18n';

const Preview = ({ p }: { p: Palette }) => (
  <Text style={[styles.code, { color: p.syntax.id }]} numberOfLines={1}>
    <Text style={{ color: p.syntax.kw }}>IF </Text>X <Text style={{ color: p.syntax.op }}>{'> '}</Text>
    <Text style={{ color: p.syntax.num }}>9</Text>
    <Text style={{ color: p.syntax.kw }}> THEN</Text>
  </Text>
);

export function ThemePicker() {
  const tx = useT();
  const { settings, update, colors: c } = useSettings();
  const { unlocked, lockHint } = useProgress();
  const selected = settings.theme === 'dark' ? 'midnight' : settings.theme === 'light' ? 'daylight' : settings.theme;

  return (
    <View style={{ gap: 8 }}>
      <Pressable
        onPress={() => update({ theme: 'system' })}
        accessibilityRole="radio"
        accessibilityState={{ selected: selected === 'system' }}
        style={[styles.auto, { borderColor: selected === 'system' ? c.accent : c.line, backgroundColor: c.panel2 }]}>
        <Ionicons name="phone-portrait-outline" size={18} color={c.text2} />
        <Text style={{ color: c.text, fontSize: 15, flex: 1 }}>{tx('Match my phone (Midnight or Daylight)')}</Text>
        {selected === 'system' && <Ionicons name="checkmark-circle" size={20} color={c.accent} />}
      </Pressable>
      <View style={styles.grid}>
        {THEMES.map((t) => {
          const on = selected === t.id;
          const locked = !unlocked(t.id);
          const p = t.palette;
          return (
            <Pressable
              key={t.id}
              onPress={() => locked
                ? Alert.alert(`🔒 ${t.name} is a rare theme`, lockHint(t.id), [{ text: tx('OK') }, { text: tx('See badges'), onPress: () => router.push('/badges') }])
                : update({ theme: t.id })}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${tx('{name} theme', { name: t.name })}, ${tx(t.mode)}. ${locked ? tx('Locked.') + ' ' + lockHint(t.id) : t.tag}`}
              style={[styles.tile, { backgroundColor: p.codeBg, borderColor: on ? c.accent : p.line2, borderWidth: on ? 2 : 1 }]}>
              <View style={locked ? { opacity: 0.45 } : undefined}><Preview p={p} /></View>
              <View style={styles.nameRow}>
                <Text style={{ color: p.text, fontWeight: '700', fontSize: 13.5, flex: 1 }} numberOfLines={1}>{t.name}</Text>
                {on && <Ionicons name="checkmark-circle" size={17} color={p.accent} />}
                {locked && <Ionicons name="lock-closed" size={15} color={p.text2} />}
                {t.rare && !locked && <Text style={{ color: p.accent, fontSize: 11, fontWeight: '800' }}>RARE</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  auto: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 48 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48.5%', borderRadius: 10, padding: 10, gap: 6, minHeight: 64 },
  code: { fontFamily: MONO, fontSize: 13 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
