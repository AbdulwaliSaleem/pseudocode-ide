/** The buddy's drawn character for the current theme (the website's SVG avatars, see generated/avatars.ts). */
import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { AVATARS } from '@/engine/generated/avatars';
import { useSettings } from '@/state/SettingsProvider';

export type Mood = 'happy' | 'sad' | 'think';

export function BuddyAvatar({ size = 34, mood = 'happy' }: { size?: number; mood?: Mood }) {
  const { themeId } = useSettings();
  const a = AVATARS[themeId] ?? AVATARS.midnight;
  return (
    <View style={{ width: size, height: size }} accessible={false} importantForAccessibility="no-hide-descendants">
      <SvgXml xml={a[mood]} width={size} height={size} />
    </View>
  );
}
