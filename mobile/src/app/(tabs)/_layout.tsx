/** Bottom tabs: Code (editor), Examples, Programs (saved), Buddy (AI help), Account (sign in + settings). */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import React from 'react';

import { useTheme } from '@/state/SettingsProvider';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: IconName) => function TabIcon({ color, size }: { color: unknown; size: number }) {
  return <Ionicons name={name} color={color as string} size={size} />;
};

export default function TabsLayout() {
  const c = useTheme();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.panel, borderTopColor: c.line },
        headerStyle: { backgroundColor: c.panel },
        headerTintColor: c.text,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: c.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Code', headerShown: false, tabBarIcon: icon('code-slash') }} />
      <Tabs.Screen name="examples" options={{ title: 'Examples', tabBarIcon: icon('book-outline') }} />
      <Tabs.Screen name="programs" options={{ title: 'My programs', tabBarLabel: 'Programs', tabBarIcon: icon('folder-open-outline') }} />
      <Tabs.Screen name="buddy" options={{ title: 'Buddy', tabBarLabel: 'Buddy', tabBarIcon: icon('chatbubbles-outline') }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person-circle-outline') }} />
    </Tabs>
  );
}
