/** A round profile picture, or the person's initials on the theme accent when they have no picture. */
import React from 'react';
import { Image, Text, View } from 'react-native';

import { useTheme } from '@/state/SettingsProvider';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function ProfileAvatar({ url, name, size = 56 }: { url?: string | null; name: string; size?: number }) {
  const c = useTheme();
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (url) return <Image source={{ uri: url }} style={[round, { backgroundColor: c.panel2 }]} resizeMode="cover" accessibilityIgnoresInvertColors accessible={false} />;
  return (
    <View style={[round, { backgroundColor: c.accentBtn, alignItems: 'center', justifyContent: 'center' }]} accessible={false}>
      <Text style={{ color: c.onAccent, fontWeight: '800', fontSize: size * 0.38 }}>{initials(name)}</Text>
    </View>
  );
}
