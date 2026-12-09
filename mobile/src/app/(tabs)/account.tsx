/** Account tab: sign in with the same account as the website, plus app settings and links. */
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { BADGES } from '@/engine/generated/badges';
import { useProgress } from '@/state/ProgressProvider';
import { PasswordInput } from '@/components/PasswordInput';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { NewPill } from '@/components/WhatsNew';
import { ThemePicker } from '@/components/ThemePicker';
import { Button, Card, READABLE, Toggle } from '@/components/ui';
import { PRIVACY_URL, SITE_URL } from '@/lib/config';
import { isPro, planOn, remainingOf, usePlan } from '@/plan/plan';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { useAuth } from '@/state/AuthProvider';
import { rateApp } from '@/lib/feedback';
import { setPracticeReminder } from '@/lib/reminders';
import { useProgramBackup, type BackupState } from '@/state/ProgramBackup';
import { useSettings, type Settings } from '@/state/SettingsProvider';
import { useRtlText, useT } from '@/i18n';

function backupLine(state: BackupState, at: number | null, t: (s: string, v?: Record<string, string>) => string): string {
  if (state === 'off') return t('Programs are only on this phone (backup is off in Settings below).');
  if (state === 'syncing') return t('Backing up your programs…');
  if (state === 'tooBig') return t('Your programs are too big to back up (over 3.5 MB). Delete some big ones or files.');
  if (state === 'tooMany') return t('The free plan backs up 10 programs. Delete some, or get PseudoIDE Pro to back up all of them. They are safe on this phone.');
  if (state === 'error') return t("Couldn't back up your programs. They are safe on this phone. Check your internet and tap Back up now.");
  const time = at ? new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  return time ? t('Your programs are backed up to your account (last at {time}), so they appear on any phone you sign in on.', { time })
    : t('Your programs are backed up to your account, so they appear on any phone you sign in on.');
}

export default function AccountScreen() {
  const plan = usePlan();
  const { settings, update, colors: c } = useSettings();
  const { available, session, profile, signIn, signOut, deleteAccount, retry, resetPassword } = useAuth();
  const backup = useProgramBackup();
  const t = useT();
  const rtl = useRtlText();
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const { progress } = useProgress();
  const earnedCount = BADGES.filter((b) => progress.badges[b.id]).length;

  // Two steps on purpose: deleting can't be undone, and a teacher's classes go with it.
  const confirmDelete = () => {
    const teacher = profile?.role === 'teacher';
    Alert.alert(
      t('Delete your account?'),
      t('This deletes your account, class memberships, hand-ins, badge progress and the backup of your programs straight away.') +
        (teacher ? ' ' + t('The classes you created, with their tasks and hand-ins, are deleted too.') : '') +
        ' ' + t("It can't be undone. Programs saved on this phone stay."),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'), style: 'destructive', onPress: () =>
            Alert.alert(t('Are you sure?'), t('Delete {who} for good?', { who: profile?.email || session?.user.email || t('this account') }), [
              { text: t('Keep my account'), style: 'cancel' },
              { text: t('Delete for good'), style: 'destructive', onPress: async () => {
                const err = await deleteAccount();
                Alert.alert(err ? t('Could not delete your account') : t('Account deleted'), err ? t(err) : t('Your account and its data have been deleted.'));
              } },
            ]),
        },
      ]);
  };
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [resetMsg, setResetMsg] = useState('');
  // Forgot password: uses the email typed in the sign-in box. The emailed link opens the website to pick a new password.
  const forgot = async () => {
    setMsg(null);
    const email = login.trim();
    if (!email.includes('@')) { setResetMsg(t('Type your email (not your username) in the box above, then tap Forgot password? again.')); return; }
    setResetMsg(t('Sending…'));
    const err = await resetPassword(email);
    setResetMsg(err ? t(err) : t("If there's an account for {email}, we've emailed a link. Open it to choose a new password, then sign in here.", { email }));
  };
  const [busy, setBusy] = useState(false);

  const doSignIn = async () => {
    if (!login.trim() || !password) { setMsg(t('Enter your email or username and your password.')); return; }
    setBusy(true); setMsg(null);
    const err = await signIn(login, password);
    setBusy(false);
    if (err) setMsg(t(err)); else { setPassword(''); setLogin(''); }
  };

  const field = [styles.field, { color: c.text, borderColor: c.line2, backgroundColor: c.codeBg }];
  const label = [styles.label, { color: c.text2 }];

  const toggle = (key: keyof Settings, title: string, sub: string) => (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 15 }}>{t(title)}</Text>
        <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 2 }}>{t(sub)}</Text>
      </View>
      <Toggle value={!!settings[key]} onValueChange={(v) => update({ [key]: v })} accessibilityLabel={t(title)} accessibilityHint={t(sub)} />
    </View>
  );

  const setReminder = async (on: boolean, hour = settings.reminderHour) => {
    update({ practiceReminder: on, reminderHour: hour });
    const ok = await setPracticeReminder(on, hour).catch(() => false);
    if (on && !ok) {
      update({ practiceReminder: false });
      Alert.alert(t('Notifications are off'), t('To get reminders, allow notifications for PseudoIDE in your phone settings.'));
    }
  };
  const hours = [16, 18, 20];
  const hourLabel = (h: number) => t('{h} pm', { h: h > 12 ? h - 12 : h });

  return (
    <View ref={keyboardBox} style={{ flex: 1, paddingBottom: keyboardPad }}>
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.page, READABLE]} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={[styles.h, { color: c.muted }]}>{t('Account')}</Text>
        <Card>
          {available === null && <Text style={{ color: c.text2 }}>{t('Connecting…')}</Text>}
          {available === false && (
            <>
              <Text style={{ color: c.text2 }}>{t("Accounts aren't reachable right now. Check your internet connection. You can still write and run code.")}</Text>
              <Button label={t('Try again')} onPress={retry} small />
            </>
          )}
          {available && session && (
            <>
              <View style={styles.row}>
                <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel={t('Profile picture')} accessibilityHint={t('Edit profile')}>
                  <ProfileAvatar url={profile?.avatar_url} name={profile?.full_name || profile?.username || session.user.email || '?'} size={56} />
                </Pressable>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>{profile?.full_name || session.user.email}</Text>
                  <Text style={{ color: c.text2 }}>
                    {profile?.username ? `@${profile.username} · ` : ''}{profile?.role === 'teacher' ? t('Teacher') : t('Student')}
                  </Text>
                </View>
              </View>
              {!!profile?.bio && <Text style={[{ color: c.text2, lineHeight: 20 }, rtl]}>{profile.bio}</Text>}
              <Text style={{ color: backup.state === 'error' || backup.state === 'tooBig' || backup.state === 'tooMany' ? c.err : c.muted, fontSize: 13 }} accessibilityLiveRegion="polite">
                {backupLine(backup.state, backup.at, t)}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {settings.backup && <Button label={t('Back up now')} onPress={backup.syncNow} small busy={backup.state === 'syncing'}
                  icon={<Ionicons name="cloud-upload-outline" size={15} color={c.text} />} />}
                <View style={styles.row}>
                  <Button label={t('Edit profile')} onPress={() => router.push('/profile')} small
                    icon={<Ionicons name="person-circle-outline" size={15} color={c.text} />} />
                  {!settings.seenNew.includes('editProfile') && <NewPill />}
                </View>
                <Button label={t('Sign out')} onPress={signOut} small />
              </View>
              <Pressable onPress={confirmDelete} accessibilityRole="button" style={styles.link}>
                <Text style={{ color: c.err, fontWeight: '600' }}>{t('Delete my account')}</Text>
              </Pressable>
            </>
          )}
          {available && !session && (
            <>
              <Text style={{ color: c.text2 }}>{t('Sign in with your PseudoIDE account (the same one as the website).')}</Text>
              <Text style={label}>{t('Email or username')}</Text>
              <TextInput value={login} onChangeText={setLogin} style={field} accessibilityLabel={t('Email or username')} autoCapitalize="none" autoCorrect={false}
                autoComplete="username" textContentType="username" placeholder="you@example.com" placeholderTextColor={c.muted} />
              <Text style={label}>{t('Password')}</Text>
              <PasswordInput value={password} onChangeText={setPassword} style={field} accessibilityLabel={t('Password')} autoComplete="current-password"
                textContentType="password" onSubmitEditing={doSignIn} returnKeyType="go" placeholder={t('Password')} placeholderTextColor={c.muted} />
              {!!msg && <Text style={{ color: c.err }} accessibilityLiveRegion="polite">{msg}</Text>}
              <Button label={t('Sign in')} kind="accent" onPress={doSignIn} busy={busy} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Pressable onPress={() => router.push('/signup')} style={styles.link} accessibilityRole="button">
                  <Text style={{ color: c.accent, fontWeight: '600' }}>{t('Create an account')}</Text>
                </Pressable>
                <Pressable onPress={forgot} style={styles.link} accessibilityRole="button">
                  <Text style={{ color: c.accent, fontWeight: '600' }}>{t('Forgot password?')}</Text>
                </Pressable>
              </View>
              {!!resetMsg && <Text style={{ color: c.text2 }} accessibilityLiveRegion="polite">{resetMsg}</Text>}
            </>
          )}
        </Card>

        <Text accessibilityRole="header" style={[styles.h, { color: c.muted }]}>{t('Classes')}</Text>
        <Pressable onPress={() => router.push('/classes')} accessibilityRole="button">
          <Card>
            <View style={styles.row}>
              <Text style={{ fontSize: 26 }}>🏫</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{t('My classes')}</Text>
                <Text style={{ color: c.text2, fontSize: 13.5 }}>{profile?.role === 'teacher' ? t('Create classes, set tasks and see results') : t('Join a class and hand in tasks from your teacher')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={c.text2} />
            </View>
          </Card>
        </Pressable>

        {planOn(plan) && (
          <Pressable onPress={() => router.push('/pro')} accessibilityRole="button">
            <Card>
              <View style={styles.row}>
                <Text style={{ fontSize: 26 }}>⭐</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{isPro(plan) ? t('You have PseudoIDE Pro') : t('Get PseudoIDE Pro')}</Text>
                  <Text style={{ color: c.text2, fontSize: 13.5 }}>{isPro(plan) ? t('Thank you! Manage or restore your subscription') : t('No limits and no ads. AI help left today: {n}', { n: String(remainingOf('ai_help', plan) ?? 0) })}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={c.text2} />
              </View>
            </Card>
          </Pressable>
        )}

        <Text accessibilityRole="header" style={[styles.h, { color: c.muted }]}>{t('Badges')}</Text>
        <Pressable onPress={() => router.push('/badges')} accessibilityRole="button" accessibilityLabel={t('{n} of {total} badges earned', { n: earnedCount, total: BADGES.length })}>
          <Card>
            <View style={styles.row}>
              <Text style={{ fontSize: 26 }}>🏅</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{t('{n} of {total} badges earned', { n: earnedCount, total: BADGES.length })}</Text>
                <Text style={{ color: c.text2, fontSize: 13.5 }}>{t('Some unlock rare themes with their own buddy')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={c.text2} />
            </View>
          </Card>
        </Pressable>

        <Text accessibilityRole="header" style={[styles.h, { color: c.muted }]}>{t('Settings')}</Text>
        <Card>
          <Text style={{ color: c.text, fontSize: 15 }}>{t('Language')}</Text>
          <View style={[styles.row, { flexWrap: 'wrap' }]} accessibilityRole="radiogroup" accessibilityLabel={t('Language')}>
            {([['system', t('Same as phone')], ['en', 'English'], ['ur', 'اردو']] as const).map(([v, label]) => (
              <Button key={v} small label={label} kind={settings.language === v ? 'accent' : undefined} onPress={() => update({ language: v })} />
            ))}
          </View>
          <Text style={{ color: c.text, fontSize: 15 }}>{t('Theme')}</Text>
          <ThemePicker />
          <View style={styles.row}>
            <Text style={{ color: c.text, fontSize: 15, flex: 1 }}>{t('Code size')}</Text>
            <Button label="A−" small onPress={() => update({ fontSize: Math.max(11, settings.fontSize - 1) })} accessibilityLabel={t('Smaller code')} />
            <Text style={{ color: c.text, width: 34, textAlign: 'center' }}>{settings.fontSize}</Text>
            <Button label="A+" small onPress={() => update({ fontSize: Math.min(22, settings.fontSize + 1) })} accessibilityLabel={t('Bigger code')} />
          </View>
          {toggle('highlight', 'Syntax colours', 'Colour keywords, strings and numbers in the editor')}
          {toggle('autoArrow', 'Turn <- into ←', 'As you type, like the website')}
          {toggle('interactive', 'Ask for input while running', 'When the Input box runs out')}
          {toggle('strict', 'Strict mode', 'Every variable must be DECLAREd')}
          {toggle('backup', 'Back up programs', 'When signed in, keep a copy of your programs in your account')}
          {Platform.OS !== 'web' && (
            <>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 15 }}>{t('Daily practice reminder')}</Text>
                  <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 2 }}>{t('A nudge to try a practice question')}</Text>
                </View>
                <Toggle value={settings.practiceReminder} onValueChange={(v) => setReminder(v)}
                  accessibilityLabel={t('Daily practice reminder')} />
              </View>
              {settings.practiceReminder && (
                <View style={[styles.row, { flexWrap: 'wrap' }]} accessibilityRole="radiogroup" accessibilityLabel={t('Reminder time')}>
                  {hours.map((h) => (
                    <Button key={h} small label={hourLabel(h)} kind={settings.reminderHour === h ? 'accent' : undefined}
                      onPress={() => setReminder(true, h)} accessibilityLabel={t('Remind me at {time}', { time: hourLabel(h) })} />
                  ))}
                </View>
              )}
              {toggle('dueReminders', 'Class task reminders', 'A day before a task from your teacher is due')}
            </>
          )}
          {toggle('analytics', 'Share anonymous usage counts', 'Which features get used (like Run or Flowchart). No code, no name, no account')}
        </Card>

        <Text accessibilityRole="header" style={[styles.h, { color: c.muted }]}>{t('About')}</Text>
        <Card>
          <Text style={{ color: c.text2 }}>
            {`PseudoIDE ${Constants.expoConfig?.version ?? ''} · `}{t('Cambridge O Level 2210 and IGCSE 0478 pseudocode.')}{' '}
            {session && settings.backup ? t('Programs are saved on this phone and backed up to your account.') : t('Programs are saved on this phone.')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label={t('Open the website')} small onPress={() => Linking.openURL(SITE_URL)} />
            <Button label={t('Privacy policy')} small onPress={() => Linking.openURL(PRIVACY_URL)} />
            <Button label={t('Welcome tour')} small onPress={() => update({ onboarded: false })} />
            <Button label={t("What's new")} small onPress={() => update({ whatsNewSeen: '' })} icon={<Ionicons name="sparkles-outline" size={15} color={c.text} />} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label={t('Report a problem')} small icon={<Ionicons name="bug-outline" size={15} color={c.text} />} onPress={() => router.push('/report')} />
            <Button label={t('Rate the app')} small icon={<Ionicons name="star-outline" size={15} color={c.text} />} onPress={rateApp} />
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 14, gap: 8, paddingBottom: 40 },
  h: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 10, marginLeft: 4 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: -4 },
  field: { height: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { minHeight: 44, justifyContent: 'center' },
});
