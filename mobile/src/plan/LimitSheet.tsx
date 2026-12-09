/**
 * "You've used today's free X. Watch a short ad for 1 more, or get Pro." Opened by askLimit() in plan.ts.
 * Mounted once in the root layout (inside ExamProvider): during an exam the ad button is never shown.
 * Also keeps the plan fresh when the user signs in or out, and sets up purchases for the signed-in user.
 */
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { useExam } from '@/exam/ExamProvider';
import { useRtlText, useT } from '@/i18n';
import { useAuth } from '@/state/AuthProvider';
import { useSettings, useTheme } from '@/state/SettingsProvider';
import { THEMES } from '@/theme/colors';

import { adsSupported, showRewarded } from './ads';
import { AD_FEATURES, DAILY, limitOf, planOn, refreshPlan, themeAllowed, useLimitAsk, usePlan } from './plan';
import { setupPurchases } from './purchases';

export function LimitSheet() {
  const t = useT();
  const rtl = useRtlText();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const ask = useLimitAsk();
  const { exam } = useExam();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    refreshPlan().catch(() => {});
    if (uid) setupPurchases(uid).catch(() => {});
  }, [uid]);

  // A theme unlocked by an ad lasts 24 hours; after that (or when Pro ends) go back to the free "match my phone".
  const plan = usePlan();
  const { settings, update } = useSettings();
  useEffect(() => {
    const th = THEMES.find((x) => x.id === settings.theme);
    if (th && planOn(plan) && !themeAllowed(th.id, !!th.rare, plan)) update({ theme: 'system' });
  }, [plan, settings.theme, update]);

  if (!ask) return null;
  const f = ask.feature;
  const isTheme = f === 'theme';
  const canAd = (AD_FEATURES.includes(ask.adFeature) || /^(theme|skin):/.test(ask.adFeature)) && adsSupported() && !!uid && !exam;
  const NAMES: Record<string, string> = {
    ai_help: t('AI help'), ai_task: t('AI-written tasks'), exam: t('practice exam'), mark_exam: t('exam marking'),
  };
  const text = isTheme ? ask.message ?? ''
    : DAILY.includes(f) ? (limitOf(f) === 0 ? t('Each use of {name} needs a short ad, or PseudoIDE Pro.', { name: NAMES[f] }) : t("You've used today's free {name}.", { name: NAMES[f] }))
      : f === 'class_create' ? t('The free plan has 1 class.')
        : f === 'task_create' ? t('The free plan sets 1 task a day for each class.')
          : f === 'export' ? t('Exporting grades is part of PseudoIDE Pro.')
            : ask.message || t("You've reached a limit of the free plan.");
  const close = (v: 'ad' | 'pro' | null) => { setMsg(''); setBusy(false); ask.resolve(v); };

  async function watch() {
    if (!uid) return;
    setBusy(true); setMsg('');
    const ok = await showRewarded(ask!.adFeature, uid);
    setBusy(false);
    if (ok) close('ad');
    else setMsg(t("The ad didn't finish, so there's no reward this time."));
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => close(null)} statusBarTranslucent>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Not now')} style={styles.backdrop} onPress={() => !busy && close(null)}>
        <Pressable style={[styles.sheet, { backgroundColor: c.panel, borderColor: c.line, paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
          <Text accessibilityRole="header" style={[styles.title, { color: c.text }, rtl]}>{isTheme ? t('Pro theme') : canAd ? t('Want one more?') : t('Free plan limit')}</Text>
          <Text style={[styles.body, { color: c.text2 }, rtl]}>
            {text} {isTheme ? '' : canAd ? t('Watch a short ad for 1 more, or get Pro.') : t('Get Pro for no limits and no ads.')}
          </Text>
          {DAILY.includes(f) && <Text style={[styles.small, { color: c.muted }, rtl]}>{t('Free uses come back every day at midnight UTC.')}</Text>}
          {!!msg && <Text style={[styles.small, { color: c.err }, rtl]} accessibilityLiveRegion="polite">{msg}</Text>}
          <View style={styles.row}>
            {canAd && <Button label={t('Watch an ad')} onPress={watch} busy={busy} style={{ flex: 1 }} />}
            <Button label={t('Get Pro')} kind="accent" disabled={busy} onPress={() => { close('pro'); router.push('/pro'); }} style={{ flex: 1 }} />
          </View>
          <Button label={t('Not now')} disabled={busy} onPress={() => close(null)} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, padding: 18, gap: 10 },
  title: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13 },
  row: { flexDirection: 'row', gap: 10, marginTop: 6 },
});
