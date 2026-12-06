/** Report a problem: a short message (and optional contact) saved for the developer. See src/lib/feedback.ts. */
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { peekLastError } from '@/buddy/lastRun';
import { Button, READABLE } from '@/components/ui';
import { appVersion, platformInfo, sendReport } from '@/lib/feedback';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { useSettings } from '@/state/SettingsProvider';
import { useRtlText, useT } from '@/i18n';

export default function ReportScreen() {
  const { colors: c } = useSettings();
  const t = useT();
  const rtl = useRtlText();
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const [text, setText] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const box = { borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15, color: c.text, borderColor: c.line2, backgroundColor: c.panel };

  const send = async () => {
    if (!text.trim()) { setMsg({ t: t('Write what went wrong first.') }); return; }
    setBusy(true);
    try {
      const e = peekLastError();
      await sendReport(e ? `${text}\n\n[last error: ${e.message}${e.line ? ` (line ${e.line})` : ''}]` : text, contact);
      setMsg({ t: t('Thank you! Your report was sent.'), ok: true });
      setText('');
      setTimeout(() => router.back(), 1200);
    } catch (err) {
      setMsg({ t: t((err as Error).message) });
    }
    setBusy(false);
  };

  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <ScrollView contentContainerStyle={[{ padding: 14, gap: 12 }, READABLE]} keyboardShouldPersistTaps="handled">
        <Text style={[{ color: c.text2, lineHeight: 21 }, rtl]}>
          {t("Tell us what went wrong or what could be better. If it's about a program, say what you did and what you expected.")}
        </Text>
        <TextInput value={text} onChangeText={setText} multiline maxLength={3500} textAlignVertical="top" accessibilityLabel={t('What went wrong')}
          placeholder={t('What happened?')} placeholderTextColor={c.muted} style={[box, { minHeight: 160 }]} />
        <TextInput value={contact} onChangeText={setContact} maxLength={200} autoCapitalize="none" autoCorrect={false} accessibilityLabel={t('Your email, optional')}
          placeholder={t("Your email, if you'd like a reply (optional)")} placeholderTextColor={c.muted} style={box} />
        <Text style={[{ color: c.muted, fontSize: 12.5, lineHeight: 18 }, rtl]}>
          {t('We also send the app version ({v}), your phone type ({p}) and your last error message, if any. Nothing else.', { v: appVersion(), p: platformInfo() })}
        </Text>
        {msg && <Text style={{ color: msg.ok ? c.ok : c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{msg.t}</Text>}
        <Button label={t('Send')} kind="accent" busy={busy} onPress={send} />
      </ScrollView>
    </View>
  );
}
