/**
 * Files on the "disk": the text files programs read and write with OPENFILE / READFILE / WRITEFILE.
 * Phone version of the website's Files tab (js/app.js "files"). Shared by all programs, kept on the phone
 * (ProgramsProvider `files`). Each file can be opened, edited, renamed, shared as a .txt file, or deleted.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, READABLE } from '@/components/ui';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { usePrograms } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';
import { MONO } from '@/theme/colors';
import { useT } from '@/i18n';

export default function FilesScreen() {
  const tx = useT();
  const { colors: c, settings } = useSettings();
  const { files, setFiles } = usePrograms();
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // Names being typed: applied when the box loses focus, like the website.
  const [names, setNames] = useState<Record<string, string>>({});
  const list = Object.keys(files).sort();

  const newFile = () => {
    let i = 1;
    while (files[`Data${i === 1 ? '' : i}.txt`] !== undefined) i++;
    const name = `Data${i === 1 ? '' : i}.txt`;
    setFiles({ ...files, [name]: '' });
    setOpen((o) => ({ ...o, [name]: true }));
  };

  const rename = (from: string) => {
    const to = (names[from] ?? from).trim();
    setNames((n) => { const x = { ...n }; delete x[from]; return x; });
    if (!to || to === from) return;
    if (files[to] !== undefined) { Alert.alert(`A file called ${to} already exists`); return; }
    const next: Record<string, string> = {};
    for (const k of Object.keys(files)) next[k === from ? to : k] = files[k];
    setFiles(next);
    setOpen((o) => ({ ...o, [to]: !!o[from] }));
  };

  const remove = (name: string) => Alert.alert(tx('Delete {name}?', { name }), tx('Programs will no longer be able to read it.'), [
    { text: tx('Cancel'), style: 'cancel' },
    { text: tx('Delete'), style: 'destructive', onPress: () => { const next = { ...files }; delete next[name]; setFiles(next); } },
  ]);

  const share = async (name: string) => {
    if (Platform.OS === 'web') return;
    try {
      const f = new File(Paths.cache, name.replace(/[\\/:*?"<>|]/g, '_'));
      if (f.exists) f.delete();
      f.create();
      f.write(files[name]);
      await Sharing.shareAsync(f.uri, { mimeType: 'text/plain', dialogTitle: `Share ${name}` });
    } catch (e) {
      Alert.alert(tx("Couldn't share the file"), (e as Error).message);
    }
  };

  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <ScrollView contentContainerStyle={[{ padding: 10, gap: 10, paddingBottom: 30 }, READABLE]} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.text2, lineHeight: 20 }}>
          Text files your programs can use with OPENFILE, READFILE and WRITEFILE. Every program shares the same files.
        </Text>
        <Button label={tx('New file')} kind="accent" icon={<Ionicons name="add" size={18} color={c.onAccent} />} onPress={newFile} />
        {!list.length && (
          <Text style={[styles.empty, { color: c.text2, borderColor: c.line }]}>
            No files yet. Tap New file, or run a program that uses OPENFILE &quot;Data.txt&quot; FOR WRITE.
          </Text>
        )}
        {list.map((name) => {
          const content = files[name];
          const lines = content === '' ? 0 : content.replace(/\n$/, '').split('\n').length;
          const isOpen = !!open[name];
          return (
            <View key={name} style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Pressable onPress={() => setOpen((o) => ({ ...o, [name]: !o[name] }))} style={styles.head}
                accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={`${name}, ${lines} lines. ${isOpen ? 'Close' : 'Open'}`}>
                <Ionicons name="document-text-outline" size={20} color={c.accent} />
                <Text style={{ flex: 1, color: c.text, fontWeight: '600', fontFamily: MONO }} numberOfLines={1}>{name}</Text>
                <Text style={{ color: c.muted, fontSize: 12.5 }}>{lines} line{lines === 1 ? '' : 's'}</Text>
                <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={c.muted} />
              </Pressable>
              {isOpen && (
                <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput value={names[name] ?? name} onChangeText={(v) => setNames((n) => ({ ...n, [name]: v }))}
                      onBlur={() => rename(name)} onSubmitEditing={() => rename(name)} autoCapitalize="none" autoCorrect={false}
                      accessibilityLabel={tx('File name')} style={[styles.nameBox, { color: c.text, borderColor: c.line2, backgroundColor: c.codeBg }]} />
                    {Platform.OS !== 'web' && (
                      <Pressable onPress={() => share(name)} accessibilityRole="button" accessibilityLabel={`Share ${name}`} style={[styles.iconBtn, { borderColor: c.line2 }]}>
                        <Ionicons name="share-outline" size={18} color={c.accent} />
                      </Pressable>
                    )}
                    <Pressable onPress={() => remove(name)} accessibilityRole="button" accessibilityLabel={`Delete ${name}`} style={[styles.iconBtn, { borderColor: c.line2 }]}>
                      <Ionicons name="trash-outline" size={18} color={c.err} />
                    </Pressable>
                  </View>
                  <TextInput value={content} onChangeText={(v) => setFiles({ ...files, [name]: v })} multiline textAlignVertical="top"
                    autoCapitalize="none" autoCorrect={false} placeholder={tx('One record per line…')} placeholderTextColor={c.muted}
                    accessibilityLabel={tx('Contents of {name}', { name })}
                    style={[styles.body, { color: c.text, borderColor: c.line2, backgroundColor: c.codeBg, fontSize: Math.min(settings.fontSize, 15) }]} />
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, padding: 16, textAlign: 'center', lineHeight: 20 },
  card: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, minHeight: 52 },
  nameBox: { flex: 1, height: 42, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, fontFamily: MONO },
  iconBtn: { width: 44, height: 42, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  body: { minHeight: 140, borderWidth: 1, borderRadius: 10, padding: 10, fontFamily: MONO },
});
