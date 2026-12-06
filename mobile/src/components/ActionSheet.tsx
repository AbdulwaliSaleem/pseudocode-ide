/**
 * A simple bottom sheet with a list of actions (the Code tab's "More" menu). Big rows (52 px) with an icon and a
 * short hint, closes on tap outside or Android Back.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

export type SheetAction = { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; hint?: string; onPress: () => void };

export function ActionSheet({ visible, onClose, title, actions }: { visible: boolean; onClose: () => void; title: string; actions: SheetAction[] }) {
  const t = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityRole="button" style={styles.backdrop} onPress={onClose} accessibilityLabel={t('Close menu')}>
        <Pressable style={[styles.sheet, { backgroundColor: c.panel, borderColor: c.line, paddingBottom: insets.bottom + 8 }]} onPress={() => {}}>
          <View style={[styles.grip, { backgroundColor: c.line2 }]} />
          <Text style={[styles.title, { color: c.muted }]}>{title}</Text>
          <ScrollView style={{ maxHeight: 520 }}>
            {actions.map((a) => (
              <Pressable
                key={a.label}
                onPress={() => { onClose(); a.onPress(); }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.panel2 }]}>
                <Ionicons name={a.icon} size={22} color={c.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{a.label}</Text>
                  {!!a.hint && <Text style={{ color: c.text2, fontSize: 13 }}>{a.hint}</Text>}
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, paddingTop: 8 },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 6 },
  title: { fontSize: 13, fontWeight: '700', paddingHorizontal: 18, paddingVertical: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, minHeight: 56, paddingVertical: 8 },
});
