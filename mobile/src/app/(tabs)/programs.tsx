/** Programs tab: every program saved on this phone. Tap to open, bin to delete, + to start a new one. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useNavigation } from 'expo-router';
import React, { useLayoutEffect, useMemo } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { usePrograms, type Program } from '@/state/ProgramsProvider';
import { useTheme } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';
import { READABLE } from '@/components/ui';

const preview = (code: string) =>
  code.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('//')) ?? 'Empty program';

const when = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString();
};

export default function ProgramsScreen() {
  const c = useTheme();
  const { programs, current, open, create, remove } = usePrograms();
  const navigation = useNavigation();
  const sorted = useMemo(() => [...programs].sort((a, b) => b.updatedAt - a.updatedAt), [programs]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={() => { create(); router.navigate('/'); }} hitSlop={10} style={{ marginRight: 14 }} accessibilityLabel="New program">
          <Ionicons name="add-circle-outline" size={26} color={c.accent} />
        </Pressable>
      ),
    });
  }, [navigation, c.accent, create]);

  const confirmDelete = (p: Program) =>
    Alert.alert('Delete program?', `"${p.name}" will be removed from this phone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(p.id) },
    ]);

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.list, READABLE]}
      data={sorted}
      keyExtractor={(p) => p.id}
      ListHeaderComponent={
        <Pressable
          onPress={() => { create(); router.navigate('/'); }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.card, styles.newCard, { backgroundColor: pressed ? c.panel2 : c.panel, borderColor: c.accent }]}>
          <Ionicons name="add" size={22} color={c.accent} />
          <Text style={[styles.newText, { color: c.accent }]}>New program</Text>
        </Pressable>
      }
      renderItem={({ item }) => {
        const active = item.id === current?.id;
        return (
          <Pressable
            onPress={() => { open(item.id); router.navigate('/'); }}
            style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.panel2 : c.panel, borderColor: active ? c.accent : c.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>{item.name}</Text>
              <Text style={[styles.preview, { color: c.text2 }]} numberOfLines={1}>{preview(item.code)}</Text>
              <Text style={[styles.meta, { color: c.muted }]}>{active ? 'Open now · ' : ''}{when(item.updatedAt)}</Text>
            </View>
            <Pressable onPress={() => confirmDelete(item)} hitSlop={10} accessibilityLabel={`Delete ${item.name}`}>
              <Ionicons name="trash-outline" size={20} color={c.muted} />
            </Pressable>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 14 },
  name: { fontFamily: MONO, fontSize: 15, fontWeight: '600' },
  preview: { fontFamily: MONO, fontSize: 12.5, marginTop: 4 },
  meta: { fontSize: 12, marginTop: 4 },
  newCard: { borderStyle: 'dashed', justifyContent: 'center', minHeight: 52 },
  newText: { fontSize: 15.5, fontWeight: '700' },
});
