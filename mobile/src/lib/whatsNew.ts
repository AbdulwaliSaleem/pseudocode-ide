/**
 * "What's new": shown once to people who already finished the welcome tour, after an update that adds features
 * (src/components/WhatsNew.tsx). New users see the tour instead, which marks this as seen.
 * To announce the next batch: change WHATS_NEW_ID and the ITEMS, and the NEW_KEYS that should wear a "New" label.
 * The website has the same list in js/app.js `WhatsNew`.
 */
import type Ionicons from '@expo/vector-icons/Ionicons';
import type React from 'react';

export const WHATS_NEW_ID = '2026-12c';

/** Features that wear a small "New" label until they are opened once (settings.seenNew). */
export const NEW_KEYS = ['editProfile', 'markExam'] as const;
export type NewKey = (typeof NEW_KEYS)[number];

export type WhatsNewItem = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  /** Where "Show me" goes. */
  href: string;
  teacherOnly?: boolean;
  signedIn?: boolean;
};

export const ITEMS: WhatsNewItem[] = [
  { icon: 'person-circle-outline', title: 'Edit profile', body: 'Add a profile picture, a short bio, and change your name or username. Account tab → Edit profile.', href: '/profile', signedIn: true },
  { icon: 'document-text-outline', title: 'Programs or notes', body: 'Tap + to make a pseudocode program or a Markdown note for your revision.', href: '/programs' },
  { icon: 'checkmark-circle-outline', title: 'Delete several at once', body: 'On the Programs tab, tap the tick button or press and hold a program, then tick the ones to delete.', href: '/programs' },
  { icon: 'people-outline', title: 'See your classmates', body: 'In Classes, open Classmates under a class or tap your teacher to see their profile. Teachers can tap any student’s name.', href: '/classes', signedIn: true },
  { icon: 'settings-outline', title: 'Class settings', body: 'Teachers: open a class and tap Class settings to rename it, add a description, make a new join code or archive it. Tasks can now be edited or copied to another class.', href: '/classes', teacherOnly: true },
  { icon: 'sparkles-outline', title: 'Tasks written by AI', body: 'Teachers: when you set a class a new task, tap Write it with AI. Pick a topic and size, add your own idea, and the buddy writes the question, tests and mark scheme.', href: '/classes', teacherOnly: true },
  { icon: 'school-outline', title: 'Mark an exam', body: "Teachers: add a school exam's questions and a student's answers (photos are fine). The buddy marks every part, with your mark scheme or its own.", href: '/mark-exam', teacherOnly: true },
];
