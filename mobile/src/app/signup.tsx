/**
 * Create an account inside the app (same fields and checks as the website's registration form in js/classroom.js).
 * Opened from the Account tab. If Supabase asks for email confirmation, we show "Check your email": the link in
 * that email opens the website to confirm, then the user signs in here.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import React, { useMemo, useState } from 'react';
import {
  FlatList, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';

import { PasswordInput } from '@/components/PasswordInput';
import { Button, Card, Segmented, READABLE } from '@/components/ui';
import { COUNTRIES } from '@/engine/generated/countries';
import { PRIVACY_URL } from '@/lib/config';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { useAuth, type SignUpFields } from '@/state/AuthProvider';
import { useTheme } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

export default function SignUpScreen() {
  const tx = useT();
  const c = useTheme();
  const { signUp } = useAuth();
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const [f, setF] = useState<SignUpFields>({ role: 'student', first: '', last: '', username: '', email: '', country: '', password: '' });
  const [confirm, setConfirm] = useState('');
  const [agree, setAgree] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [picking, setPicking] = useState(false);
  const set = (k: keyof SignUpFields) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  const submit = async () => {
    setMsg('');
    if (!f.first.trim() || !f.last.trim() || !f.username.trim() || !f.email.trim() || !f.country || !f.password) return setMsg(tx('Please fill in every field.'));
    if (!/^[a-z0-9_.]{3,20}$/.test(f.username.trim().toLowerCase())) return setMsg(tx('Usernames are 3 to 20 letters, numbers, dots or underscores.'));
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setMsg(tx("That email doesn't look right."));
    if (f.password.length < 6) return setMsg(tx('Use a password of at least 6 characters.'));
    if (f.password !== confirm) return setMsg(tx("The two passwords don't match."));
    if (!agree) return setMsg(tx('Please confirm you are 13 or older and agree to the privacy policy.'));
    setBusy(true);
    const r = await signUp(f);
    setBusy(false);
    if (r.error) return setMsg(r.error);
    if (r.needsConfirm) setSentTo(f.email.trim());
    else router.back();
  };

  const field = (label: string, value: string, onChange: (v: string) => void, props: TextInputProps = {}, password = false) => {
    const Input = password ? PasswordInput : TextInput;
    return (
    <View style={{ gap: 6, flex: 1 }}>
      <Text style={[styles.label, { color: c.text2 }]}>{label}</Text>
      <Input
        value={value}
        onChangeText={onChange}
        placeholderTextColor={c.muted}
        style={[styles.input, { color: c.text, backgroundColor: c.panel2, borderColor: c.line2 }]}
        accessibilityLabel={label}
        {...props}
      />
    </View>
    );
  };

  if (sentTo) {
    return (
      <View style={[styles.page, { backgroundColor: c.bg, flex: 1 }]}>
        <Card>
          <Ionicons name="mail-unread-outline" size={36} color={c.accent} />
          <Text style={[styles.h1, { color: c.text }]}>{tx('Check your email')}</Text>
          <Text style={{ color: c.text2, fontSize: 15.5, lineHeight: 23 }}>
            {tx('We sent a link to {email}. Open it to confirm your account (it opens our website), then come back here and sign in.', { email: sentTo })}
          </Text>
          <Button label={tx('Back to sign in')} kind="accent" onPress={() => router.back()} />
        </Card>
      </View>
    );
  }

  return (
    <View ref={keyboardBox} style={{ flex: 1, paddingBottom: keyboardPad }}>
      <ScrollView contentContainerStyle={[styles.page, READABLE]} keyboardShouldPersistTaps="handled">
        <Card>
          <Text style={[styles.label, { color: c.text2 }]}>{tx('I am a')}</Text>
          <Segmented
            value={f.role}
            onChange={(role) => setF((o) => ({ ...o, role }))}
            options={[{ value: 'student', label: 'Student' }, { value: 'teacher', label: 'Teacher' }]}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {field(tx('First name'), f.first, set('first'), { autoComplete: 'given-name', textContentType: 'givenName', maxLength: 40 })}
            {field(tx('Last name'), f.last, set('last'), { autoComplete: 'family-name', textContentType: 'familyName', maxLength: 40 })}
          </View>
          {field('Username', f.username, set('username'), { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'username-new', maxLength: 20, placeholder: 'letters, numbers, . or _' })}
          {field('Email', f.email, set('email'), { autoCapitalize: 'none', autoCorrect: false, keyboardType: 'email-address', autoComplete: 'email', textContentType: 'emailAddress' })}
          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: c.text2 }]}>{tx('Country')}</Text>
            <Pressable
              onPress={() => setPicking(true)}
              accessibilityRole="button"
              accessibilityLabel={`Country: ${f.country || 'not chosen'}`}
              style={[styles.input, styles.select, { backgroundColor: c.panel2, borderColor: c.line2 }]}>
              <Text style={{ color: f.country ? c.text : c.muted, fontSize: 16, flex: 1 }}>{f.country || tx('Choose your country')}</Text>
              <Ionicons name="chevron-down" size={18} color={c.text2} />
            </Pressable>
          </View>
          {field(tx('Password'), f.password, set('password'), { autoComplete: 'new-password', textContentType: 'newPassword', placeholder: tx('At least 6 characters') }, true)}
          {field(tx('Confirm password'), confirm, setConfirm, { autoComplete: 'new-password', textContentType: 'newPassword' }, true)}
          <View style={styles.agree}>
            <Switch value={agree} onValueChange={setAgree} trackColor={{ true: c.accent }} accessibilityLabel={tx('I am 13 or older and agree to the privacy policy')} />
            <Text style={{ color: c.text2, flex: 1, fontSize: 14.5, lineHeight: 20 }}>
              {"I'm 13 or older and I agree to the "}
              <Text style={{ color: c.accent, fontWeight: '600' }} onPress={() => Linking.openURL(PRIVACY_URL)}>{tx('privacy policy')}</Text>
              .
            </Text>
          </View>
          {!!msg && <Text style={{ color: c.err, fontSize: 15 }} accessibilityLiveRegion="polite">{msg}</Text>}
          <Button label={tx('Create account')} kind="accent" onPress={submit} busy={busy} />
          <Text style={{ color: c.muted, fontSize: 13 }}>{tx('The same account works on the website and in the app.')}</Text>
        </Card>
      </ScrollView>
      <CountryPicker visible={picking} onClose={() => setPicking(false)} onPick={(country) => { setF((o) => ({ ...o, country })); setPicking(false); }} />
    </View>
  );
}

function CountryPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (c: string) => void }) {
  const tx = useT();
  const c = useTheme();
  const [q, setQ] = useState('');
  const list = useMemo(() => COUNTRIES.filter((x) => x.toLowerCase().includes(q.trim().toLowerCase())), [q]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet">
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={[styles.pickHead, { borderBottomColor: c.line, backgroundColor: c.panel }]}>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={tx('Search countries')}
            placeholderTextColor={c.muted}
            autoFocus
            style={[styles.input, { flex: 1, color: c.text, backgroundColor: c.panel2, borderColor: c.line2 }]}
            accessibilityLabel={tx('Search countries')}
          />
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.close} accessibilityLabel={tx('Close')}>
            <Text style={{ color: c.accent, fontSize: 16, fontWeight: '600' }}>{tx('Close')}</Text>
          </Pressable>
        </View>
        <FlatList
          data={list}
          keyExtractor={(x) => x}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => onPick(item)} style={({ pressed }) => [styles.row, { borderBottomColor: c.line, backgroundColor: pressed ? c.panel2 : 'transparent' }]}>
              <Text style={{ color: c.text, fontSize: 16 }}>{item}</Text>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { padding: 12, gap: 12 },
  h1: { fontSize: 22, fontWeight: '800' },
  label: { fontSize: 14, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 48, fontSize: 16 },
  select: { flexDirection: 'row', alignItems: 'center' },
  agree: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pickHead: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  close: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  row: { paddingHorizontal: 16, minHeight: 50, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
});
