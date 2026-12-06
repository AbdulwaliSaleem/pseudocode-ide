/**
 * Programs tab: every program saved on this phone. Tap to open, bin to delete, + to start a new one.
 * Select (or a long press) turns on select mode: tick several programs, then delete them together.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useNavigation } from 'expo-router';
import React, { useLayoutEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { usePrograms, type Program } from '@/state/ProgramsProvider';
import { useTheme } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';
import { Button, READABLE } from '@/components/ui';
import { NewProgramSheet } from '@/components/NewProgramSheet';
import { tr, useT } from '@/i18n';

const preview = (code: string) =>
  code.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('//')) ?? tr('Empty program');

/** Alert.alert does nothing in the web build (used for testing), so ask with the browser there. */
function confirmThen(title: string, body: string, ok: string, cancel: string, run: () => void) {
  if (Platform.OS === 'web') { if (globalThis.confirm?.(`${title}\n\n${body}`)) run(); return; }
  Alert.alert(title, body, [{ text: cancel, style: 'cancel' }, { text: ok, style: 'destructive', onPress: run }]);
}

const when = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString();
};

export default function ProgramsScreen() {
  const t = useT();
  const c = useTheme();
  const { programs, current, open, remove, removeMany } = usePrograms();
  const navigation = useNavigation();
  const sorted = useMemo(() => [...programs].sort((a, b) => b.updatedAt - a.updatedAt), [programs]);
  /** Select mode: null when off, otherwise the ticked program ids. */
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [newSheet, setNewSheet] = useState(false);
  const selecting = picked !== null;
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s ?? []); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allPicked = selecting && picked.size === programs.length;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => selecting ? (
        <Pressable accessibilityRole="button" onPress={() => setPicked(null)} hitSlop={10} style={styles.headBtn}>
          <Text style={{ color: c.accent, fontWeight: '700', fontSize: 15 }}>{t('Done')}</Text>
        </Pressable>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" onPress={() => setPicked(new Set())} hitSlop={8} style={styles.headBtn} accessibilityLabel={t('Select programs')}>
            <Ionicons name="checkmark-circle-outline" size={25} color={c.accent} />
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setNewSheet(true)} hitSlop={8} style={styles.headBtn} accessibilityLabel={t('New program or note')}>
            <Ionicons name="add-circle-outline" size={26} color={c.accent} />
          </Pressable>
        </View>
      ),
    });
  }, [navigation, c.accent, t, selecting]);

  const confirmDelete = (p: Program) =>
    confirmThen(t('Delete program?'), t('"{name}" will be removed from this phone.', { name: p.name }), t('Delete'), t('Cancel'), () => remove(p.id));
  const deletePicked = () => {
    if (!picked?.size) return;
    const n = picked.size, ids = [...picked];
    confirmThen(n === 1 ? t('Delete program?') : t('Delete {n} programs?', { n }), t("They will be removed from this phone (and from your account's backup). This can't be undone."),
      t('Delete'), t('Cancel'), () => { removeMany(ids); setPicked(null); });
  };

  return (
    <>
    <NewProgramSheet visible={newSheet} onClose={() => setNewSheet(false)} onCreated={() => router.navigate('/')} />
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.list, READABLE]}
      data={sorted}
      keyExtractor={(p) => p.id}
      ListHeaderComponent={selecting ? (
        <View style={[styles.selBar, { backgroundColor: c.panel, borderColor: c.line }]}>
          <Text style={{ color: c.text, fontWeight: '700', flex: 1 }} accessibilityLiveRegion="polite">{t('{n} selected', { n: picked.size })}</Text>
          <Button small label={allPicked ? t('Select none') : t('Select all')} onPress={() => setPicked(allPicked ? new Set() : new Set(programs.map((p) => p.id)))} />
          <Button small kind="danger" label={t('Delete')} disabled={!picked.size} onPress={deletePicked}
            accessibilityLabel={t('Delete {n} selected programs', { n: picked.size })} icon={<Ionicons name="trash-outline" size={15} color={c.err} />} />
        </View>
      ) : (
        <Pressable
          onPress={() => setNewSheet(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.card, styles.newCard, { backgroundColor: pressed ? c.panel2 : c.panel, borderColor: c.accent }]}>
          <Ionicons name="add" size={22} color={c.accent} />
          <Text style={[styles.newText, { color: c.accent }]}>{t('New program or note')}</Text>
        </Pressable>
      )}
      renderItem={({ item }) => {
        const active = item.id === current?.id;
        const on = !!picked?.has(item.id);
        return (
          <Pressable accessibilityRole={selecting ? 'checkbox' : 'button'} accessibilityState={selecting ? { checked: on } : undefined}
            accessibilityLabel={selecting ? item.name : undefined} accessibilityHint={selecting ? undefined : t('Long press to select several')}
            onPress={() => { if (selecting) toggle(item.id); else { open(item.id); router.navigate('/'); } }}
            onLongPress={() => { if (!selecting) setPicked(new Set([item.id])); }}
            style={({ pressed }) => [styles.card, { backgroundColor: on ? c.accentSoft : pressed ? c.panel2 : c.panel, borderColor: on || (active && !selecting) ? c.accent : c.line }]}>
            {selecting && <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? c.accent : c.muted} />}
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>{item.name}</Text>
              <Text style={[styles.preview, { color: c.text2 }]} numberOfLines={1}>{preview(item.code)}</Text>
              <Text style={[styles.meta, { color: c.muted }]}>{active ? `${t('Open now')} · ` : ''}{when(item.updatedAt)}</Text>
            </View>
            {!selecting && (
              <Pressable accessibilityRole="button" onPress={() => confirmDelete(item)} hitSlop={10} accessibilityLabel={t('Delete {name}', { name: item.name })}>
                <Ionicons name="trash-outline" size={20} color={c.muted} />
              </Pressable>
            )}
          </Pressable>
        );
      }}
    />
    </>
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
  headBtn: { marginRight: 12, minHeight: 44, justifyContent: 'center' },
  selBar: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, padding: 10, minHeight: 52 },
});
