/** All badges, earned and locked, with progress. Same list and rules as the website's Badges window. */
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BADGES } from '@/engine/generated/badges';
import { PERSONAS } from '@/engine/generated/personas';
import { badgeValue, useProgress, WEB_ONLY } from '@/state/ProgressProvider';
import { useAuth } from '@/state/AuthProvider';
import { useSettings } from '@/state/SettingsProvider';
import { THEMES } from '@/theme/colors';
import { READABLE } from '@/components/ui';

export default function BadgesScreen() {
  const { colors: c, update } = useSettings();
  const { progress } = useProgress();
  const { session } = useAuth();
  const got = BADGES.filter((b) => progress.badges[b.id]).length;

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.page, READABLE]}>
      <View style={[styles.head, { backgroundColor: c.panel, borderColor: c.line }]}>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>{`${got} of ${BADGES.length} earned`}</Text>
        <View style={[styles.bar, { backgroundColor: c.panel2 }]}>
          <View style={{ width: `${(got / BADGES.length) * 100}%`, height: '100%', backgroundColor: c.accent, borderRadius: 4 }} />
        </View>
        <Text style={{ color: c.text2, fontSize: 14, lineHeight: 20 }}>
          {session
            ? 'Your badges are saved to your account, so they match the website.'
            : 'Sign in on the Account tab to keep your badges and see the ones you earned on the website.'}
        </Text>
      </View>

      {BADGES.map((b) => {
        const when = progress.badges[b.id];
        const v = Math.min(badgeValue(progress, b), b.need);
        const reward = THEMES.find((t) => t.rare && t.unlock === b.id);
        const bud = reward && PERSONAS[reward.id];
        return (
          <View
            key={b.id}
            accessible
            accessibilityLabel={`${b.name}. ${b.desc}. ${when ? 'Earned' : `Not earned yet${b.need > 1 ? `, ${v} of ${b.need}` : ''}`}`}
            style={[styles.card, { backgroundColor: c.panel, borderColor: when ? c.accent : c.line, opacity: when ? 1 : 0.85 }]}>
            <Text style={[styles.icon, !when && { opacity: 0.4 }]}>{b.icon}</Text>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{b.name}</Text>
              <Text style={{ color: c.text2, fontSize: 14, lineHeight: 19 }}>{b.desc}</Text>
              {when ? (
                <Text style={{ color: c.ok, fontSize: 13, fontWeight: '600' }}>
                  {`Earned ${new Date(when).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`}
                </Text>
              ) : (
                <>
                  {b.need > 1 && (
                    <View style={[styles.bar, { backgroundColor: c.panel2, height: 6 }]}>
                      <View style={{ width: `${(v / b.need) * 100}%`, height: '100%', backgroundColor: c.accent, borderRadius: 3 }} />
                    </View>
                  )}
                  <Text style={{ color: c.muted, fontSize: 13 }}>
                    {(b.need > 1 ? `${v} / ${b.need}` : 'Not earned yet') + (WEB_ONLY.has(b.count) ? ' · earn it on the website' : '')}
                  </Text>
                </>
              )}
              {reward && (
                <Pressable
                  disabled={!when}
                  onPress={() => { update({ theme: reward.id }); router.back(); }}
                  accessibilityRole="button"
                  style={[styles.reward, { borderColor: when ? c.accent : c.line2 }]}>
                  <Text style={{ color: when ? c.accent : c.muted, fontWeight: '700', fontSize: 13.5 }}>
                    {`${when ? 'Use' : 'Unlocks'} the ${reward.name} theme${bud ? ` + ${bud.name}` : ''}`}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 12, gap: 10, paddingBottom: 30 },
  head: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  card: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: 14, padding: 14 },
  icon: { fontSize: 30, lineHeight: 38 },
  reward: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', marginTop: 4 },
});
