/**
 * PseudoIDE Pro: what it gives, the monthly and yearly subscriptions with Google Play's prices in the user's
 * currency (never hard-coded), Buy, and Restore purchases. See src/plan/purchases.ts and ../docs/monetization.md.
 */
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, READABLE } from '@/components/ui';
import { useRtlText, useT } from '@/i18n';
import { creditsOf, isPro, planOn, refreshPlan, remainingOf, usePlan } from '@/plan/plan';
import { buy, proPackages, purchasesSupported, restore, setupPurchases, type ProPackage } from '@/plan/purchases';
import { useAuth } from '@/state/AuthProvider';
import { useTheme } from '@/state/SettingsProvider';

export default function ProScreen() {
  const t = useT();
  const rtl = useRtlText();
  const c = useTheme();
  const plan = usePlan();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const [pkgs, setPkgs] = useState<ProPackage[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    refreshPlan().catch(() => {});
    (async () => {
      if (!uid || !(await setupPurchases(uid))) { if (live) setPkgs([]); return; }
      const list = await proPackages().catch(() => []);
      if (live) setPkgs(list.sort((a) => (a.period === 'year' ? -1 : 1)));
    })();
    return () => { live = false; };
  }, [uid]);

  const on = planOn(plan), pro = on && isPro(plan);
  const until = plan?.pro_until ? new Date(plan.pro_until).toLocaleDateString() : '';
  const PERKS: [string, string, string][] = [
    ['🤖', t('Unlimited AI help'), t('Hints, "explain my error" and practice questions with no daily limit and no ads.')],
    ['📝', t('Practice exams any time'), t('As many timed exam questions as you like, marked against a mark scheme.')],
    ['🎨', t('Every theme and buddy'), t('All the themes and their buddies, kept for good.')],
    ['💾', t('Unlimited saved programs'), t('Keep as many programs as you want.')],
    ['🏫', t('For teachers'), t('Unlimited classes and students, any number of tasks a day, AI-written tasks and exam marking, and grade exports.')],
  ];

  async function onBuy(p: ProPackage) {
    setBusy(p.id);
    const r = await buy(p);
    setBusy(null);
    if (r === 'done') Alert.alert(t('Thank you!'), t("You've got PseudoIDE Pro. It can take a minute to switch on everywhere."));
    else if (r !== 'cancelled') Alert.alert(t('The purchase did not go through'), r);
  }
  async function onRestore() {
    setBusy('restore');
    const ok = await restore();
    setBusy(null);
    Alert.alert(ok ? t('Purchases restored') : t('Nothing to restore'), ok ? t('PseudoIDE Pro is back on this account.') : t('No PseudoIDE Pro subscription was found for this Google account.'));
  }

  return (
    <ScrollView contentContainerStyle={[styles.page, READABLE]}>
      <Text accessibilityRole="header" style={[styles.h1, { color: c.text }, rtl]}>⭐ PseudoIDE Pro</Text>
      <Text style={[styles.p, { color: c.text2 }, rtl]}>{t('For Cambridge O Level 2210 and IGCSE 0478 students and teachers.')}</Text>
      <Card>
        <Text style={[styles.p, { color: pro ? c.ok : c.text }, rtl]}>
          {!on ? t('Everything in PseudoIDE is free right now.')
            : pro ? (until ? t('You have PseudoIDE Pro until {date}. Thank you!', { date: until }) : t('You have PseudoIDE Pro. Thank you!'))
              : plan?.guest ? t('Sign in to get Pro or to watch ads for more.')
                : t('You are on the free plan. AI help left today: {n}', { n: String(remainingOf('ai_help', plan) ?? 0) }) + (creditsOf('ai_help', plan) ? ` (+${creditsOf('ai_help', plan)})` : '')}
        </Text>
      </Card>
      {PERKS.map(([i, title, body]) => (
        <View key={title} style={styles.perk}>
          <Text style={{ fontSize: 22 }}>{i}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[{ color: c.text, fontWeight: '700', fontSize: 15 }, rtl]}>{title}</Text>
            <Text style={[{ color: c.text2, fontSize: 13.5 }, rtl]}>{body}</Text>
          </View>
        </View>
      ))}
      <Text style={[styles.small, { color: c.muted }, rtl]}>{t('Always free: writing and running code, the editor, examples, the syntax guide and joining a class.')}</Text>

      {on && !pro && (
        !uid ? <Button label={t('Sign in')} kind="accent" onPress={() => router.push('/account')} />
          : pkgs === null ? <ActivityIndicator color={c.accent} />
            : !purchasesSupported() || pkgs.length === 0 ? <Text style={[styles.p, { color: c.text2 }, rtl]}>{t('Subscriptions are not available in this version of the app yet.')}</Text>
              : pkgs.map((p) => (
                <Button key={p.id} kind={p.period === 'year' ? 'accent' : 'plain'} busy={busy === p.id} disabled={!!busy}
                  label={p.period === 'year' ? t('Yearly: {price} a year', { price: p.price }) : p.period === 'month' ? t('Monthly: {price} a month', { price: p.price }) : `${p.title}: ${p.price}`}
                  onPress={() => onBuy(p)} />
              ))
      )}
      {on && !!uid && purchasesSupported() && <Button label={t('Restore purchases')} busy={busy === 'restore'} disabled={!!busy && busy !== 'restore'} onPress={onRestore} />}
      {on && <Text style={[styles.small, { color: c.muted }, rtl]}>{t('Prices are shown by Google Play in your own currency. Cancel any time in Google Play → Subscriptions. Pro also works on the website when you sign in with the same account.')}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  h1: { fontSize: 24, fontWeight: '800' },
  p: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 12.5, lineHeight: 18 },
  perk: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
});
