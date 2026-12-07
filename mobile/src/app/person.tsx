/**
 * Another person's profile: picture, name, username, bio, teacher or student, and the classes you share. Opened by
 * tapping a name in Classes (a task's results, a class's students, a student's teacher and classmates). Only people
 * you share a class with can be seen, and never their email (public_profile(), migration 007 section 4).
 */
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { publicProfile, type PublicProfile } from '@/classes/api';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { ReportButton } from '@/components/ReportButton';
import { Card, READABLE } from '@/components/ui';
import { useAuth } from '@/state/AuthProvider';
import { useSettings } from '@/state/SettingsProvider';
import { useRtlText, useT } from '@/i18n';

export default function PersonScreen() {
  const { colors: c } = useSettings();
  const t = useT();
  const rtl = useRtlText();
  const { session } = useAuth();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [p, setP] = useState<PublicProfile | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    if (id) publicProfile(String(id)).then((r) => { if (live) setP(r); }, (e) => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [id]);

  const shown = p?.full_name || p?.username || (name ? String(name) : '') || t('Student');
  const mine = !!session && p?.id === session.user.id;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[{ padding: 16, gap: 14 }, READABLE]}>
      {p === undefined && !error && <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />}
      {!!error && <Text style={{ color: c.err, fontWeight: '600' }}>{t('Something went wrong: {error}', { error })}</Text>}
      {p === null && <Text style={{ color: c.text2, lineHeight: 20 }}>{t('You can only see the profiles of people in your classes.')}</Text>}
      {p && (
        <>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <ProfileAvatar url={p.avatar_url} name={shown} size={96} />
            <Text accessibilityRole="header" style={{ color: c.text, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{shown}</Text>
            {!!p.username && <Text style={{ color: c.muted }}>@{p.username}</Text>}
            <Text style={{ color: p.role === 'teacher' ? c.accent : c.text2, fontWeight: '700', fontSize: 12.5 }}>{p.role === 'teacher' ? t('Teacher') : t('Student')}</Text>
          </View>
          <Card>
            <Text style={{ color: c.text2, fontSize: 12.5, fontWeight: '700' }}>{t('Bio')}</Text>
            <Text style={[{ color: p.bio ? c.text : c.muted, lineHeight: 21 }, rtl]}>{p.bio || t('No bio yet.')}</Text>
          </Card>
          {!!p.classes?.length && (
            <Card>
              <Text style={{ color: c.text2, fontSize: 12.5, fontWeight: '700' }}>{mine ? t('Your classes') : t('Classes you share')}</Text>
              <Text style={{ color: c.text, lineHeight: 21 }}>{p.classes.join(' · ')}</Text>
            </Card>
          )}
          {!mine && <ReportButton kind="profile" content={`${p.role} ${p.id}: ${shown} @${p.username ?? ''}\n${p.bio ?? ''}\n${p.avatar_url ?? ''}`} />}
        </>
      )}
    </ScrollView>
  );
}
