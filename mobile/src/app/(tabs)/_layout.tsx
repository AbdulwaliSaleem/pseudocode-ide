/** Bottom tabs: Code (editor), Examples, Programs (saved), Buddy (AI help), Account (sign in + settings). */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import React from 'react';

import { useSettings } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: IconName) => function TabIcon({ color, size }: { color: unknown; size: number }) {
  return <Ionicons name={name} color={color as string} size={size} />;
};

export default function TabsLayout() {
  const { colors: c, lang } = useSettings();
  const t = useT();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.panel, borderTopColor: c.line },
        // Urdu letters reach further below the line than English, so give them room.
        tabBarLabelStyle: lang === 'ur' ? { fontSize: 11, lineHeight: 16, marginTop: -5 } : undefined,
        tabBarIconStyle: lang === 'ur' ? { marginTop: -3 } : undefined,
        headerStyle: { backgroundColor: c.panel },
        headerTintColor: c.text,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: c.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: t('Code'), headerShown: false, tabBarIcon: icon('code-slash') }} />
      <Tabs.Screen name="examples" options={{ title: t('Examples'), tabBarIcon: icon('book-outline') }} />
      <Tabs.Screen name="programs" options={{ title: t('My programs'), tabBarLabel: t('Programs'), tabBarIcon: icon('folder-open-outline') }} />
      <Tabs.Screen name="buddy" options={{ title: t('Buddy'), tabBarLabel: t('Buddy'), tabBarIcon: icon('chatbubbles-outline') }} />
      <Tabs.Screen name="account" options={{ title: t('Account'), tabBarIcon: icon('person-circle-outline') }} />
    </Tabs>
  );
}
