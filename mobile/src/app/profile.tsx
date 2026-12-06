/**
 * Edit profile: picture, name, username and bio. Saves to the same Supabase profile the website uses, so the
 * changes show there too. The helpers are in src/lib/profile.ts (database part: migration 006).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { Button, Card, READABLE } from '@/components/ui';
import { BIO_MAX, changeUsername, pickAvatar, removeAvatar, saveProfile, uploadAvatar } from '@/lib/profile';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { useAuth } from '@/state/AuthProvider';
import { useSettings } from '@/state/SettingsProvider';
import { useRtlText, useT } from '@/i18n';

export default function ProfileScreen() {
  const { colors: c, settings, update } = useSettings();
  // Opening it once removes its "New" label (src/lib/whatsNew.ts).
  useEffect(() => { if (!settings.seenNew.includes('editProfile')) update({ seenNew: [...settings.seenNew, 'editProfile'] }); }, [settings.seenNew, update]);
  const t = useT();
  const rtl = useRtlText();
  const { session, profile, refreshProfile } = useAuth();
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const [first, setFirst] = useState(profile?.first_name ?? profile?.full_name?.split(' ')[0] ?? '');
  const [last, setLast] = useState(profile?.last_name ?? profile?.full_name?.split(' ').slice(1).join(' ') ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [busy, setBusy] = useState(false);
  const [picBusy, setPicBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);

  if (!session) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 14 }}>
        <Text style={{ color: c.text2 }}>{t('Sign in to edit your profile.')}</Text>
      </View>
    );
  }
  const uid = session.user.id;
  const field = [styles.field, { color: c.text, borderColor: c.line2, backgroundColor: c.panel }];
  const label = [styles.label, { color: c.text2 }];
  const name = `${first} ${last}`.trim() || username || '?';

  const picture = async (from: 'camera' | 'library' | 'remove') => {
    setMsg(null);
    setPicBusy(true);
    try {
      if (from === 'remove') await removeAvatar(uid);
      else {
        const b64 = await pickAvatar(from);
        if (b64) await uploadAvatar(uid, b64);
      }
      await refreshProfile();
    } catch (e) {
      setMsg({ t: (e as Error).message });
    }
    setPicBusy(false);
  };

  const save = async () => {
    setMsg(null);
    if (!first.trim()) { setMsg({ t: t('Please enter your first name.') }); return; }
    setBusy(true);
    try {
      if (username.trim().toLowerCase() !== (profile?.username ?? '')) setUsername(await changeUsername(username));
      await saveProfile(uid, { first, last, bio });
      await refreshProfile();
      setMsg({ t: t('Saved. Your profile on the website is updated too.'), ok: true });
      setTimeout(() => router.back(), 1200);
    } catch (e) {
      setMsg({ t: (e as Error).message });
    }
    setBusy(false);
  };

  const actions: SheetAction[] = [
    { icon: 'camera-outline', label: t('Take a photo'), onPress: () => picture('camera') },
    { icon: 'images-outline', label: t('Choose a photo'), onPress: () => picture('library') },
    ...(profile?.avatar_url ? [{ icon: 'trash-outline' as const, label: t('Remove picture'), onPress: () => picture('remove') }] : []),
  ];

  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <ScrollView contentContainerStyle={[{ padding: 14, gap: 10, paddingBottom: 40 }, READABLE]} keyboardShouldPersistTaps="handled">
        <Card style={{ alignItems: 'center' }}>
          <ProfileAvatar url={profile?.avatar_url} name={name} size={96} />
          <Button label={profile?.avatar_url ? t('Change picture') : t('Add a picture')} small busy={picBusy} onPress={() => setSheet(true)}
            icon={<Ionicons name="camera-outline" size={15} color={c.text} />} />
          <Text style={[{ color: c.muted, fontSize: 12.5, textAlign: 'center' }, rtl]}>
            {t('Your picture is shown on your profile and to your classes. Anyone with its link can see it.')}
          </Text>
        </Card>
        <Card>
          <Text style={label}>{t('First name')}</Text>
          <TextInput value={first} onChangeText={setFirst} style={field} maxLength={40} accessibilityLabel={t('First name')} autoComplete="given-name" />
          <Text style={label}>{t('Last name')}</Text>
          <TextInput value={last} onChangeText={setLast} style={field} maxLength={40} accessibilityLabel={t('Last name')} autoComplete="family-name" />
          <Text style={label}>{t('Username')}</Text>
          <TextInput value={username} onChangeText={(v) => setUsername(v.replace(/\s/g, '').toLowerCase())} style={field} maxLength={20}
            accessibilityLabel={t('Username')} autoCapitalize="none" autoCorrect={false} />
          <Text style={[{ color: c.muted, fontSize: 12.5 }, rtl]}>{t('You can sign in with your new username straight away.')}</Text>
          <Text style={label}>{t('Bio')}</Text>
          <TextInput value={bio} onChangeText={setBio} style={[field, { height: 96, paddingTop: 10 }]} multiline maxLength={BIO_MAX} textAlignVertical="top"
            accessibilityLabel={t('Bio')} placeholder={t('A line about you, like your school or favourite topic')} placeholderTextColor={c.muted} />
          <Text style={{ color: c.muted, fontSize: 12, alignSelf: 'flex-end' }}>{bio.length}/{BIO_MAX}</Text>
        </Card>
        {msg && <Text style={{ color: msg.ok ? c.ok : c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{msg.t}</Text>}
        <Button label={t('Save')} kind="accent" busy={busy} onPress={save} />
      </ScrollView>
      <ActionSheet visible={sheet} onClose={() => setSheet(false)} title={t('Profile picture')} actions={actions} />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', marginBottom: -4 },
  field: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
});
