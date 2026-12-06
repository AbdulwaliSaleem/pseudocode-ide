/**
 * "What's new" sheet (src/lib/whatsNew.ts): shown once after an update, over the app, with a "Show me" button for
 * each new feature. Account → What's new opens it again.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ITEMS } from '@/lib/whatsNew';
import { useAuth } from '@/state/AuthProvider';
import { useTheme } from '@/state/SettingsProvider';
import { useRtlText, useT } from '@/i18n';

export function WhatsNew({ onDone }: { onDone: () => void }) {
  const c = useTheme();
  const t = useT();
  const rtl = useRtlText();
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();
  const items = ITEMS.filter((i) => (!i.teacherOnly || profile?.role === 'teacher') && (!i.signedIn || session));
  const go = (href: string) => { onDone(); router.push(href as Href); };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: c.panel, borderColor: c.line, marginBottom: insets.bottom + 12 }]} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>✨ {t("What's new")}</Text>
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 10 }}>
            {items.map((i) => (
              <View key={i.title} style={[styles.row, { borderColor: c.line, backgroundColor: c.panel2 }]}>
                <Ionicons name={i.icon} size={24} color={c.accent} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{t(i.title)}</Text>
                  <Text style={[{ color: c.text2, fontSize: 13, lineHeight: 18 }, rtl]}>{t(i.body)}</Text>
                  <Pressable onPress={() => go(i.href)} accessibilityRole="button" accessibilityLabel={t('Show me: {what}', { what: t(i.title) })} hitSlop={6} style={styles.show}>
                    <Text style={{ color: c.accent, fontWeight: '700' }}>{t('Show me')} →</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </ScrollView>
          <Pressable onPress={onDone} accessibilityRole="button" style={[styles.ok, { backgroundColor: c.accentBtn }]}>
            <Text style={{ color: c.onAccent, fontWeight: '700', fontSize: 16 }}>{t('Got it')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** A small "New" label for a feature until it is opened once. */
export function NewPill() {
  const c = useTheme();
  const t = useT();
  return (
    <View style={[styles.pill, { backgroundColor: c.accentBtn }]} accessibilityLabel={t('New')}>
      <Text style={{ color: c.onAccent, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 }}>{t('NEW')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end', padding: 12 },
  card: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  title: { fontSize: 20, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: 12, padding: 12 },
  show: { minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' },
  ok: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1.5 },
});
