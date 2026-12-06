/**
 * Local reminders (no push server, nothing leaves the phone):
 * - a daily practice reminder at the hour picked in Settings (off until the student turns it on);
 * - class task reminders: a day before a task is due (or an hour before, if it is due sooner), for tasks not
 *   handed in yet. Scheduled when the student opens My classes, cancelled when they hand in.
 * Android 13+ asks for the notification permission the first time one is needed. Not available on the web.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { tr } from '@/i18n';

import { remindAt } from './remindAt';

const supported = Platform.OS === 'android' || Platform.OS === 'ios';
const PRACTICE_ID = 'practice-daily';
const DUE_PREFIX = 'due-';
const CHANNEL = 'reminders';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Asks once. Returns false if notifications are off (or can't be shown here). */
export async function ensurePermission(ask = true): Promise<boolean> {
  if (!supported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: tr('Reminders'), importance: AndroidImportance.DEFAULT });
  }
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!ask || !now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function setPracticeReminder(on: boolean, hour: number): Promise<boolean> {
  if (!supported) return false;
  await Notifications.cancelScheduledNotificationAsync(PRACTICE_ID).catch(() => {});
  if (!on) return true;
  if (!(await ensurePermission())) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: PRACTICE_ID,
    content: { title: tr('Time for some pseudocode'), body: tr('A short practice question keeps Paper 2 fresh. Your buddy has one ready.'), data: { url: '/practice' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0, channelId: CHANNEL },
  });
  return true;
}

export type DueTask = { id: string; title: string; due_at: string | null; done: boolean };


export async function syncDueReminders(tasks: DueTask[]): Promise<void> {
  if (!supported) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  const have = new Set(scheduled.map((n) => n.identifier).filter((id) => id.startsWith(DUE_PREFIX)));
  const want = new Map<string, { at: number; title: string; soon: boolean }>();
  const now = Date.now();
  for (const t of tasks) {
    if (t.done || !t.due_at) continue;
    const due = new Date(t.due_at).getTime();
    const at = remindAt(due, now);
    if (at) want.set(DUE_PREFIX + t.id, { at, title: t.title, soon: due - at < 2 * 36e5 });
  }
  for (const id of have) if (!want.has(id)) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  const toAdd = [...want].filter(([id]) => !have.has(id));
  if (!toAdd.length || !(await ensurePermission())) return;
  for (const [id, w] of toAdd) {
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title: tr(w.soon ? '"{title}" is due in an hour' : '"{title}" is due tomorrow', { title: w.title }), body: tr('Open it from My classes and hand it in.'), data: { url: '/classes' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(w.at), channelId: CHANNEL },
    }).catch(() => {});
  }
}

export async function cancelDueReminder(assignmentId: string) {
  if (supported) await Notifications.cancelScheduledNotificationAsync(DUE_PREFIX + assignmentId).catch(() => {});
}

export async function cancelAllDueReminders() {
  if (!supported) return;
  const all = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  for (const n of all) if (n.identifier.startsWith(DUE_PREFIX)) await Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {});
}
