/** "Badge earned" banner at the top of the screen (the website shows a toast). Tap to open the Badges screen. */
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { THEMES } from '@/theme/colors';
import { useProgress } from '@/state/ProgressProvider';
import { useTheme } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

export function BadgeBanner() {
  const c = useTheme();
  const t = useT();
  const { earned, dismiss } = useProgress();
  const insets = useSafeAreaInsets();
  const reward = earned && THEMES.find((t) => t.rare && t.unlock === earned.id);
  const text = earned ? `${earned.icon} ${t('Badge earned')}: ${earned.name}${reward ? ` · ${t('the {name} theme is unlocked', { name: reward.name })}` : ''}` : '';

  useEffect(() => {
    if (!earned) return;
    AccessibilityInfo.announceForAccessibility(text);
    const timer = setTimeout(dismiss, 4500);
    return () => clearTimeout(timer);
  }, [earned, dismiss, text]);

  if (!earned) return null;
  return (
    <Pressable
      onPress={() => { dismiss(); router.push('/badges'); }}
      accessibilityRole="button"
      accessibilityHint={t('Opens your badges')}
      style={[styles.wrap, { top: insets.top + 8, backgroundColor: c.panel2, borderColor: c.accent }]}>
      <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', flex: 1 }}>{text}</Text>
      <Text style={{ color: c.accent, fontWeight: '700' }}>{t('See badges')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute', left: 12, right: 12, zIndex: 50, flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 52, paddingVertical: 10,
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
});
