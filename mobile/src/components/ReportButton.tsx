/**
 * "Report": flags an AI answer (Google Play's AI-generated content policy) or another person's profile picture or bio
 * (user-generated content policy) without leaving the app. Saved in the `feedback` table (migration 005) with a
 * "[Report: …]" prefix, which only the owner can read. See docs/decisions.md and mobile/docs/STORE-RELEASE.md.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { ActionSheet } from '@/components/ActionSheet';
import { sendReport } from '@/lib/feedback';
import { useTheme } from '@/state/SettingsProvider';
import { useT } from '@/i18n';

export type ReportKind = 'ai' | 'profile';

export function ReportButton({ kind, content, label }: { kind: ReportKind; content: string; label?: string }) {
  const c = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const send = async (reason: string) => {
    setState('sending');
    try {
      await sendReport(`[Report: ${kind === 'ai' ? 'AI answer' : 'profile'}] ${reason}\n\n${content.slice(0, 3500)}`, '');
      setState('sent');
    } catch {
      setState('error');
    }
  };
  if (state === 'sent') return <Text style={{ color: c.muted, fontSize: 12 }} accessibilityLiveRegion="polite">{t('Reported. Thank you, we will look at it.')}</Text>;

  const reasons = kind === 'ai'
    ? [t('Offensive or harmful'), t('Wrong or misleading'), t('Something else')]
    : [t('Inappropriate picture'), t('Offensive bio or name'), t('Something else')];
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label ?? (kind === 'ai' ? t('Report this answer') : t('Report this profile'))}
        hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, alignSelf: 'flex-start' }} disabled={state === 'sending'}>
        <Ionicons name="flag-outline" size={13} color={state === 'error' ? c.err : c.muted} />
        <Text style={{ color: state === 'error' ? c.err : c.muted, fontSize: 12 }}>{state === 'error' ? t("Couldn't send. Tap to try again.") : t('Report')}</Text>
      </Pressable>
      <ActionSheet visible={open} onClose={() => setOpen(false)} title={kind === 'ai' ? t('Report this answer') : t('Report this profile')}
        actions={reasons.map((r) => ({ icon: 'flag-outline' as const, label: r, onPress: () => send(r) }))} />
    </>
  );
}
