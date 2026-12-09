/**
 * Classes (classroom), phone version of the website's Classroom window (js/classroom.js).
 * Students: join with a code, see each class's tasks, start one (it opens as a new program with the question and
 * tests), and hand it in from the Code tab or the question screen. Teachers: create classes, share the code, set
 * tasks from the open program, see who handed in with their test results and marks, and open their code.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router, useNavigation } from 'expo-router';
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  classDetail, classPeople, createAssignment, createClass, deleteAssignment, deleteClass, joinClass, leaveClass, newJoinCode, removeStudent,
  studentHome, submissionsFor, teacherClasses, updateAssignment, updateClass, when, type Assignment, type ClassRow, type Member, type PublicProfile, type Submission,
} from '@/classes/api';
import { ActionSheet } from '@/components/ActionSheet';
import { Button, READABLE, Segmented } from '@/components/ui';
import { NewPill } from '@/components/WhatsNew';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { ReportButton } from '@/components/ReportButton';
import { cancelAllDueReminders, syncDueReminders } from '@/lib/reminders';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { goToCode } from '@/nav/pendingLine';
import { requestTask } from '@/practice/api';
import { PRACTICE_TOPICS, slugName } from '@/practice/types';
import { useEngine } from '@/engine/EngineProvider';
import { runCase, splitInput } from '@/engine/runCase';
import { useAuth } from '@/state/AuthProvider';
import { usePrograms } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';
import { tid } from '@/tests/types';
import { MONO, type Palette } from '@/theme/colors';
import { useT } from '@/i18n';

/** Another person's public profile (src/app/person.tsx). */
const openPerson = (id: string, name: string) => router.push({ pathname: '/person', params: { id, name } });

type Screen = { v: 'home' } | { v: 'class'; cls: ClassRow } | { v: 'settings'; cls: ClassRow } | { v: 'new'; cls: ClassRow; edit?: Assignment }
  | { v: 'assign'; cls: ClassRow; a: Assignment; members: Member[] };

export default function ClassesScreen() {
  const tx = useT();
  const { colors: c } = useSettings();
  const { session, profile } = useAuth();
  const navigation = useNavigation();
  const [view, setView] = useState<Screen>({ v: 'home' });
  const teacher = profile?.role === 'teacher';

  useLayoutEffect(() => {
    const title = view.v === 'home' ? tx('My classes') : view.v === 'new' ? (view.edit ? tx('Edit task') : tx('New task')) : view.v === 'settings' ? tx('Class settings') : view.v === 'assign' ? view.a.title : view.cls.name;
    navigation.setOptions({
      title,
      headerLeft: view.v === 'home' ? undefined : () => (
        <Pressable accessibilityRole="button" onPress={() => setView(view.v === 'class' ? { v: 'home' } : { v: 'class', cls: view.cls })} hitSlop={8} accessibilityLabel={tx('Back')}
          style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
      ),
    });
  }, [navigation, view, c.text, tx]);

  if (!session) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, gap: 12 }}>
        <Text style={{ color: c.text2, lineHeight: 21 }}>{tx('Sign in on the Account tab to join a class or, as a teacher, to make one.')}</Text>
        <Button label={tx('Go to Account')} kind="accent" onPress={() => { router.back(); router.navigate('/account'); }} />
      </View>
    );
  }
  if (!teacher) return <StudentHome userId={session.user.id} c={c} />;
  if (view.v === 'home') return <TeacherHome c={c} userId={session.user.id} onOpen={(cls) => setView({ v: 'class', cls })} />;
  if (view.v === 'class') return <ClassView c={c} cls={view.cls} onNew={() => setView({ v: 'new', cls: view.cls })} onAssign={(a, members) => setView({ v: 'assign', cls: view.cls, a, members })} onSettings={() => setView({ v: 'settings', cls: view.cls })} />;
  if (view.v === 'settings') return <ClassSettings c={c} cls={view.cls} onSaved={(cls) => setView({ v: 'class', cls })} onDeleted={() => setView({ v: 'home' })} />;
  if (view.v === 'new') return <NewTask key={view.edit?.id ?? 'new'} c={c} cls={view.cls} edit={view.edit} onDone={() => setView({ v: 'class', cls: view.cls })} />;
  return <Results c={c} cls={view.cls} a={view.a} members={view.members} onDeleted={() => setView({ v: 'class', cls: view.cls })} onEdit={() => setView({ v: 'new', cls: view.cls, edit: view.a })} />;
}

/** Loads data, with pull to refresh and an error message. */
function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const reload = useCallback(async () => {
    setRefreshing(true);
    try { setData(await load()); setError(''); } catch (e) { setError((e as Error).message); } finally { setRefreshing(false); }
  }, [load]);
  useEffect(() => {
    let live = true;
    load().then((d) => { if (live) { setData(d); setError(''); } }, (e) => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [load]);
  return { data, error, refreshing, reload };
}

function Wrap({ c, refreshing, onRefresh, children }: { c: Palette; refreshing: boolean; onRefresh: () => void; children: React.ReactNode }) {
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <ScrollView contentContainerStyle={[{ padding: 12, gap: 12, paddingBottom: 40 }, READABLE]} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} />}>
        {children}
      </ScrollView>
    </View>
  );
}

function Status({ c, error, loading }: { c: Palette; error: string; loading: boolean }) {
  const tx = useT();
  if (error) return <Text style={{ color: c.err, fontWeight: '600' }}>{tx('Something went wrong: {error}', { error })}</Text>;
  if (loading) return <ActivityIndicator color={c.accent} style={{ marginTop: 20 }} />;
  return null;
}

function Pill({ c, text, tone }: { c: Palette; text: string; tone: 'ok' | 'part' | 'bad' | 'none' }) {
  const col = tone === 'ok' ? c.ok : tone === 'part' ? c.warn : tone === 'bad' ? c.err : c.muted;
  return <Text style={[styles.pill, { color: col, borderColor: col }]}>{text}</Text>;
}

// ------------------------------------------------------------------ student
function StudentHome({ userId, c }: { userId: string; c: Palette }) {
  const tx = useT();
  const load = useCallback(() => studentHome(userId), [userId]);
  const { data, error, refreshing, reload } = useLoad(load);
  const { create } = usePrograms();
  const { settings } = useSettings();
  // Reminders before tasks are due (src/lib/reminders.ts), refreshed each time the list loads.
  useEffect(() => {
    if (!data) return;
    if (!settings.dueReminders) { cancelAllDueReminders(); return; }
    syncDueReminders(data.assignments.map((a) => ({ id: a.id, title: a.title, due_at: a.due_at, done: data.mine.has(a.id) })));
  }, [data, settings.dueReminders]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  const join = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    try { const r = await joinClass(code.trim()); setMsg({ text: `Joined ${r.name}` }); setCode(''); reload(); } catch (e) { setMsg({ text: (e as Error).message, bad: true }); }
    setBusy(false);
  };
  const leave = (cls: ClassRow) => Alert.alert(tx('Leave {name}?', { name: cls.name }), tx('You can join again with the code.'), [
    { text: tx('Cancel'), style: 'cancel' },
    { text: tx('Leave'), style: 'destructive', onPress: async () => { try { await leaveClass(cls.id, userId); reload(); } catch (e) { Alert.alert((e as Error).message); } } },
  ]);
  const start = (a: Assignment) => {
    create({
      name: `${slugName(a.title)}.pseudo`,
      code: a.starter?.trim() ? a.starter : '// Write your answer here\n',
      tests: a.tests.map((t) => ({ id: tid(), name: t.name, input: t.input, expected: t.expected, auto: true })),
      task: { title: a.title, question: a.question, tests: a.tests, markScheme: a.mark_scheme, msOfficial: true, assignmentId: a.id },
    });
    goToCode();
  };

  return (
    <Wrap c={c} refreshing={refreshing} onRefresh={reload}>
      <Text style={{ color: c.text2, lineHeight: 20 }}>{tx('Join a class with the code from your teacher. Your tasks appear here.')}</Text>
      <View style={styles.row}>
        <TextInput value={code} onChangeText={(v) => setCode(v.toUpperCase())} placeholder={tx('Class code, e.g. 4F7A2C')} placeholderTextColor={c.muted}
          autoCapitalize="characters" autoCorrect={false} maxLength={12} onSubmitEditing={join} accessibilityLabel={tx('Class code')}
          style={[styles.input, { color: c.text, borderColor: c.line2, backgroundColor: c.panel, fontFamily: MONO }]} />
        <Button label={tx('Join')} kind="accent" busy={busy} onPress={join} />
      </View>
      {msg && <Text style={{ color: msg.bad ? c.err : c.ok, fontWeight: '600' }} accessibilityLiveRegion="polite">{msg.text}</Text>}
      <Status c={c} error={error} loading={!data} />
      {data && !data.classes.length && <Text style={[styles.empty, { color: c.text2, borderColor: c.line }]}>{tx('You haven\'t joined a class yet. Ask your teacher for the class code.')}</Text>}
      {data?.classes.map((cls) => {
        const list = data.assignments.filter((a) => a.class_id === cls.id);
        return (
          <View key={cls.id} style={{ gap: 8 }}>
            <View style={styles.row}>
              {!!cls.teacher && (
                <Pressable onPress={() => cls.teacherId && openPerson(cls.teacherId, cls.teacher ?? '')} accessibilityRole="button" accessibilityLabel={tx('See {name}\'s profile', { name: cls.teacher })}>
                  <ProfileAvatar url={cls.teacherAvatar} name={cls.teacher} size={36} />
                </Pressable>
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: '800', fontSize: 16 }}>{cls.name}</Text>
                {!!cls.teacher && (
                  <Pressable onPress={() => cls.teacherId && openPerson(cls.teacherId, cls.teacher ?? '')} accessibilityRole="link" hitSlop={6}>
                    <Text style={{ color: c.muted, fontSize: 12.5 }}>{tx('with {name}', { name: cls.teacher })}</Text>
                  </Pressable>
                )}
                {!!cls.description && <Text style={{ color: c.text, fontSize: 13.5, marginTop: 2 }}>{cls.description}</Text>}
                {!!cls.teacherBio && <Text style={{ color: c.text2, fontSize: 12.5 }} numberOfLines={2}>{cls.teacherBio}</Text>}
                {!!(cls.teacherAvatar || cls.teacherBio) && <ReportButton kind="profile" content={`teacher ${cls.teacherId}: ${cls.teacher}\n${cls.teacherBio ?? ''}\n${cls.teacherAvatar ?? ''}`} />}
              </View>
              <Pressable onPress={() => leave(cls)} hitSlop={8} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: c.err, fontWeight: '600' }}>{tx('Leave')}</Text>
              </Pressable>
            </View>
            <Classmates c={c} classId={cls.id} me={userId} />
            {!list.length && <Text style={{ color: c.muted }}>{tx('No tasks yet.')}</Text>}
            {list.map((a) => {
              const s = data.mine.get(a.id);
              const late = !!a.due_at && !s && new Date(a.due_at) < new Date();
              return (
                <View key={a.id} style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
                  <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{a.title}</Text>
                  <Text style={{ color: c.muted, fontSize: 12.5 }}>{a.tests.length} tests{a.due_at ? ` · due ${when(a.due_at)}` : ''}</Text>
                  <View style={[styles.row, { marginTop: 6 }]}>
                    <View style={{ flex: 1, alignItems: 'flex-start' }}>
                      <Pill c={c} tone={s ? (s.total && s.passed === s.total ? 'ok' : 'part') : late ? 'bad' : 'none'}
                        text={s ? `${tx('Handed in')}${s.total ? ` · ${tx('{n}/{total} tests', { n: s.passed, total: s.total })}` : ''}${s.out_of ? ` · ${+(s.score ?? 0)}/${+s.out_of}` : ''}` : late ? tx('Late') : tx('To do')} />
                    </View>
                    <Button small label={s ? tx('Open again') : tx('Start')} kind={s ? 'plain' : 'accent'} onPress={() => start(a)} />
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}
    </Wrap>
  );
}

/** A student's classmates (folded until opened), each opening their profile. Needs class_people() (migration 007). */
function Classmates({ c, classId, me }: { c: Palette; classId: string; me: string }) {
  const tx = useT();
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<PublicProfile[] | null>(null);
  const [error, setError] = useState('');
  const toggle = async () => {
    setOpen((v) => !v);
    if (people || open) return;
    try { setPeople((await classPeople(classId)).filter((x) => x.role !== 'teacher' && x.id !== me)); } catch (e) { setError((e as Error).message); }
  };
  return (
    <View style={{ gap: 6 }}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={[styles.row, { minHeight: 36 }]}>
        <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={15} color={c.accent} />
        <Text style={{ color: c.accent, fontWeight: '700', fontSize: 13.5 }}>{people ? tx('Classmates ({n})', { n: people.length }) : tx('Classmates')}</Text>
      </Pressable>
      {open && !!error && <Text style={{ color: c.err, fontSize: 12.5 }}>{error}</Text>}
      {open && !people && !error && <ActivityIndicator color={c.accent} />}
      {open && people && !people.length && <Text style={{ color: c.muted, fontSize: 12.5 }}>{tx('No one else has joined yet.')}</Text>}
      {open && people && (
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {people.map((x) => {
            const n = x.full_name || x.username || tx('Student');
            return (
              <Pressable key={x.id} onPress={() => openPerson(x.id, n)} accessibilityRole="button" accessibilityLabel={tx('See {name}\'s profile', { name: n })}
                style={[styles.chip, styles.row, { borderColor: c.line2, backgroundColor: c.panel, paddingLeft: 4, gap: 6 }]}>
                <ProfileAvatar url={x.avatar_url} name={n} size={28} />
                <Text style={{ color: c.text, fontWeight: '600' }}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

// ------------------------------------------------------------------ teacher
function TeacherHome({ c, userId, onOpen }: { c: Palette; userId: string; onOpen: (cls: ClassRow) => void }) {
  const tx = useT();
  const { seenNew } = useSettings().settings;
  const { data, error, refreshing, reload } = useLoad(teacherClasses);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const make = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try { const cls = await createClass(name.trim(), userId); setName(''); onOpen(cls); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  const active = (data ?? []).filter((x) => !x.archived);
  const archived = (data ?? []).filter((x) => x.archived);
  const card = (cls: ClassRow) => (
    <Pressable key={cls.id} onPress={() => onOpen(cls)} accessibilityRole="button" style={[styles.card, styles.row, { borderColor: c.line, backgroundColor: c.panel, opacity: cls.archived ? 0.75 : 1 }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontWeight: '700', fontSize: 15.5 }}>{cls.name}</Text>
        {!!cls.description && <Text style={{ color: c.text2, fontSize: 12.5 }} numberOfLines={1}>{cls.description}</Text>}
        <Text style={{ color: c.muted, fontSize: 12.5 }}>{cls.students} students · {cls.tasks} tasks</Text>
      </View>
      {cls.archived ? <Pill c={c} tone="none" text={tx('Archived')} /> : <Text style={[styles.code, { color: c.accent, borderColor: c.accent }]}>{cls.join_code}</Text>}
    </Pressable>
  );
  return (
    <Wrap c={c} refreshing={refreshing} onRefresh={reload}>
      <Text style={{ color: c.text2, lineHeight: 20 }}>{tx('Create a class, share its code with your students, then set tasks.')}</Text>
      <View style={styles.row}>
        <TextInput value={name} onChangeText={setName} placeholder={tx('New class name, e.g. Year 10 CS')} placeholderTextColor={c.muted} maxLength={80}
          onSubmitEditing={make} accessibilityLabel={tx('New class name')} style={[styles.input, { color: c.text, borderColor: c.line2, backgroundColor: c.panel }]} />
        <Button label={tx('Create')} kind="accent" busy={busy} onPress={make} />
      </View>
      {!!msg && <Text style={{ color: c.err }} accessibilityLiveRegion="polite">{msg}</Text>}
      <Pressable onPress={() => router.push('/mark-exam')} accessibilityRole="button" style={[styles.card, styles.row, { borderColor: c.accent, borderStyle: 'dashed', backgroundColor: c.panel }]}>
        <Text style={{ fontSize: 24 }}>📝</Text>
        <View style={{ flex: 1 }}>
          <View style={styles.row}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 15.5 }}>{tx('Mark an exam')}</Text>
            {!seenNew.includes('markExam') && <NewPill />}
          </View>
          <Text style={{ color: c.muted, fontSize: 12.5 }}>{tx("Add a school exam's questions and a student's answers. The buddy marks it, with your mark scheme if you have one.")}</Text>
        </View>
      </Pressable>
      <Status c={c} error={error} loading={!data} />
      {data && !data.length && <Text style={[styles.empty, { color: c.text2, borderColor: c.line }]}>{tx('No classes yet. Create your first one above.')}</Text>}
      {active.map(card)}
      {!!archived.length && (
        <Pressable onPress={() => setShowArchived((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showArchived }} style={[styles.row, { minHeight: 44 }]}>
          <Ionicons name={showArchived ? 'chevron-down' : 'chevron-forward'} size={16} color={c.text2} />
          <Text style={{ color: c.text2, fontWeight: '700' }}>{tx('Archived classes ({n})', { n: archived.length })}</Text>
        </Pressable>
      )}
      {showArchived && archived.map(card)}
    </Wrap>
  );
}

function ClassView({ c, cls, onNew, onAssign, onSettings }: { c: Palette; cls: ClassRow; onNew: () => void; onAssign: (a: Assignment, m: Member[]) => void; onSettings: () => void }) {
  const tx = useT();
  const load = useCallback(() => classDetail(cls.id), [cls.id]);
  const { data, error, refreshing, reload } = useLoad(load);
  const [copied, setCopied] = useState(false);
  const n = data?.members.length ?? 0;
  const remove = (m: Member) => Alert.alert(tx('Remove {name}?', { name: m.name }), tx('Their handed-in work stays until you delete the task.'), [
    { text: tx('Cancel'), style: 'cancel' },
    { text: tx('Remove'), style: 'destructive', onPress: async () => { try { await removeStudent(cls.id, m.student_id); reload(); } catch (e) { Alert.alert((e as Error).message); } } },
  ]);
  return (
    <Wrap c={c} refreshing={refreshing} onRefresh={reload}>
      {!!cls.description && <Text style={{ color: c.text, lineHeight: 20 }}>{cls.description}</Text>}
      {cls.archived ? (
        <View style={[styles.card, { borderColor: c.line2, backgroundColor: c.panel }]}>
          <Text style={{ color: c.text2, lineHeight: 20 }}>{tx('This class is archived. Students no longer see it and no one can join. Unarchive it in Class settings.')}</Text>
        </View>
      ) : (
        <View style={[styles.card, styles.row, { borderColor: c.accent, backgroundColor: c.accentSoft }]}>
          <Text style={{ color: c.text, flex: 1 }}>{tx('Students join with the code')}</Text>
          <Text style={[styles.code, { color: c.accent, borderColor: c.accent, fontSize: 17 }]} selectable>{cls.join_code}</Text>
          <Button small label={copied ? tx('Copied') : tx('Copy')} onPress={() => { Clipboard.setStringAsync(cls.join_code ?? ''); setCopied(true); }} />
        </View>
      )}
      <Button label={tx('Class settings')} icon={<Ionicons name="settings-outline" size={16} color={c.text} />} onPress={onSettings} />
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[styles.h, { color: c.text, flex: 1 }]}>{tx('Tasks')}</Text>
        <Button small kind="accent" label={tx('New task')} icon={<Ionicons name="add" size={16} color={c.onAccent} />} onPress={onNew} />
      </View>
      <Status c={c} error={error} loading={!data} />
      {data && !data.assignments.length && <Text style={[styles.empty, { color: c.text2, borderColor: c.line }]}>{tx('No tasks yet. Open a question and its tests on the Code tab (a practice question works well), then tap New task.')}</Text>}
      {data?.assignments.map((a) => (
        <Pressable key={a.id} onPress={() => onAssign(a, data.members)} accessibilityRole="button" style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
          <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{a.title}</Text>
          <Text style={{ color: c.muted, fontSize: 12.5 }}>{a.tests.length} tests{a.mark_scheme.length ? ' · mark scheme' : ''}{a.due_at ? ` · due ${when(a.due_at)}` : ''}</Text>
          <View style={{ alignItems: 'flex-start', marginTop: 6 }}><Pill c={c} tone={a.handed && a.handed === n ? 'ok' : a.handed ? 'part' : 'none'} text={`${a.handed ?? 0} / ${n} handed in`} /></View>
        </Pressable>
      ))}
      <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{tx('Students ({n})', { n })}</Text>
      {data && !n && <Text style={{ color: c.text2 }}>{tx('No students yet. Give them the code {code}.', { code: cls.join_code ?? '' })}</Text>}
      {data?.members.map((m) => (
        <View key={m.student_id} style={[styles.card, styles.row, { borderColor: c.line, backgroundColor: c.panel }]}>
          <Pressable onPress={() => openPerson(m.student_id, m.name)} accessibilityRole="button" accessibilityLabel={tx('See {name}\'s profile', { name: m.name })}>
            <ProfileAvatar url={m.avatar_url} name={m.name} size={36} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Pressable onPress={() => openPerson(m.student_id, m.name)} accessibilityRole="link" hitSlop={4}>
              <Text style={{ color: c.text, fontWeight: '600' }}>{m.name}</Text>
            </Pressable>
            {!!m.email && <Text style={{ color: c.muted, fontSize: 12.5 }}>{m.email}</Text>}
            {!!m.bio && <Text style={{ color: c.text2, fontSize: 12.5 }} numberOfLines={2}>{m.bio}</Text>}
            {!!(m.avatar_url || m.bio) && <ReportButton kind="profile" content={`student ${m.student_id}: ${m.name}\n${m.bio ?? ''}\n${m.avatar_url ?? ''}`} />}
          </View>
          <Pressable onPress={() => remove(m)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${m.name} from the class`} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: c.err, fontWeight: '600' }}>{tx('Remove')}</Text>
          </Pressable>
        </View>
      ))}
    </Wrap>
  );
}

/** Teacher: rename the class, describe it, give it a new join code, archive or delete it (migration 007). */
function ClassSettings({ c, cls, onSaved, onDeleted }: { c: Palette; cls: ClassRow; onSaved: (cls: ClassRow) => void; onDeleted: () => void }) {
  const tx = useT();
  const [name, setName] = useState(cls.name);
  const [desc, setDesc] = useState(cls.description ?? '');
  const [code, setCode] = useState(cls.join_code ?? '');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const box = [styles.box, { color: c.text, borderColor: c.line2, backgroundColor: c.panel }];
  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ text: (e as Error).message, bad: true }); }
    setBusy('');
  };
  const current = (): ClassRow => ({ ...cls, name: name.trim() || cls.name, description: desc.trim() || null, join_code: code });
  const save = () => {
    if (!name.trim()) { setMsg({ text: tx('Give the class a name.'), bad: true }); return; }
    run('save', async () => { await updateClass(cls.id, { name: name.trim(), description: desc.trim() || null }); onSaved(current()); });
  };
  const reset = () => Alert.alert(tx('Make a new join code?'), tx('The old code stops working. Students already in the class stay in it.'), [
    { text: tx('Cancel'), style: 'cancel' },
    { text: tx('New code'), onPress: () => run('code', async () => { const k = await newJoinCode(cls.id); setCode(k); setMsg({ text: tx('The new code is {code}.', { code: k }) }); }) },
  ]);
  const archive = () => {
    const to = !cls.archived;
    const go = () => run('archive', async () => { await updateClass(cls.id, { archived: to }); onSaved({ ...current(), archived: to }); });
    if (!to) { go(); return; }
    Alert.alert(tx('Archive "{name}"?', { name: cls.name }), tx('Students stop seeing it and no one can join. Its tasks and handed-in work are kept, and you can unarchive it any time.'), [
      { text: tx('Cancel'), style: 'cancel' }, { text: tx('Archive'), onPress: go },
    ]);
  };
  const del = () => Alert.alert(tx('Delete "{name}"?', { name: cls.name }), tx("This removes its tasks and everything handed in. It can't be undone."), [
    { text: tx('Cancel'), style: 'cancel' },
    { text: tx('Delete'), style: 'destructive', onPress: () => run('delete', async () => { await deleteClass(cls.id); onDeleted(); }) },
  ]);
  return (
    <Wrap c={c} refreshing={false} onRefresh={() => {}}>
      <Text style={[styles.label, { color: c.text2 }]}>{tx('Class name')}</Text>
      <TextInput value={name} onChangeText={setName} maxLength={80} style={[box, { minHeight: 44 }]} accessibilityLabel={tx('Class name')} />
      <Text style={[styles.label, { color: c.text2 }]}>{tx('Description (optional, students see it)')}</Text>
      <TextInput value={desc} onChangeText={setDesc} multiline maxLength={300} textAlignVertical="top" style={[box, { minHeight: 70 }]} accessibilityLabel={tx('Description')}
        placeholder={tx('For example: Year 10, Paper 2 practice. Tasks every Monday.')} placeholderTextColor={c.muted} />
      <Button label={tx('Save')} kind="accent" busy={busy === 'save'} onPress={save} />
      {msg && <Text style={{ color: msg.bad ? c.err : c.ok, fontWeight: '600' }} accessibilityLiveRegion="polite">{msg.text}</Text>}
      <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{tx('Join code')}</Text>
      <View style={styles.row}>
        <Text style={[styles.code, { color: c.accent, borderColor: c.accent, fontSize: 17 }]} selectable>{code}</Text>
        <Text style={{ color: c.text2, flex: 1, fontSize: 13 }}>{tx('Shared it too widely? Make a new one.')}</Text>
      </View>
      <Button label={tx('Make a new join code')} icon={<Ionicons name="refresh" size={16} color={c.text} />} busy={busy === 'code'} onPress={reset} />
      <Text accessibilityRole="header" style={[styles.h, { color: c.text }]}>{cls.archived ? tx('Archived') : tx('Finished with this class?')}</Text>
      <Text style={{ color: c.text2, lineHeight: 20 }}>{cls.archived
        ? tx('Students don\'t see this class and no one can join. Unarchive it to bring it back.')
        : tx('Archive it to hide it from students and stop new students joining. Everything is kept.')}</Text>
      <Button label={cls.archived ? tx('Unarchive this class') : tx('Archive this class')} icon={<Ionicons name="archive-outline" size={16} color={c.text} />} busy={busy === 'archive'} onPress={archive} />
      <Pressable onPress={del} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: c.err, fontWeight: '600' }}>{tx('Delete this class')}</Text>
      </Pressable>
    </Wrap>
  );
}

/** Mark scheme lines like "[2] Uses a loop" → points (same rule as the website). */
const parseScheme = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const m = /^\[?(\d+)\]?\s*[-:.)]?\s*(.+)$/.exec(l);
  return m ? { point: m[2], marks: +m[1] || 1 } : { point: l, marks: 1 };
});

function NewTask({ c, cls, edit, onDone }: { c: Palette; cls: ClassRow; edit?: Assignment; onDone: () => void }) {
  const tx = useT();
  const { current, files } = usePrograms();
  const engine = useEngine();
  const { settings } = useSettings();
  // Editing a task that is already set starts from that task; a new one starts from the open program.
  const task = edit ? { title: edit.title, question: edit.question, starter: edit.starter, markScheme: edit.mark_scheme } : current?.task;
  const own = edit ? edit.tests : (current?.tests ?? []).map((t) => ({ name: t.name, input: t.input, expected: t.expected }));
  const [ai, setAi] = useState<{ tests: { name: string; input: string; expected: string }[]; checked: boolean; solution: string } | null>(null);
  const [aiTopic, setAiTopic] = useState('mixed');
  const [aiSize, setAiSize] = useState<'short' | 'long'>('short');
  const [brief, setBrief] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [showAns, setShowAns] = useState(false);
  const tests = ai ? ai.tests : own;
  const [title, setTitle] = useState(task?.title ?? (current?.name ?? '').replace(/\.pseudo$/, ''));
  const [due, setDue] = useState<string | null>(edit?.due_at ?? null);
  const [question, setQuestion] = useState(task?.question ?? '');
  const [starter, setStarter] = useState(task?.starter ?? '// Write your answer here\n');
  const [ms, setMs] = useState((task?.markScheme ?? []).map((p) => `[${p.marks}] ${p.point}`).join('\n'));
  // undefined = keep the current due date (editing a task)
  const [days, setDays] = useState<number | null | undefined>(edit ? undefined : null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const box = [styles.box, { color: c.text, borderColor: c.line2, backgroundColor: c.panel }];

  /** The buddy writes the task (api/buddy.js mode "practice" with the teacher's brief), then the model answer is run to get exact expected outputs. */
  const writeWithAi = async () => {
    setAiBusy(true); setAiMsg(null);
    try {
      const t = await requestTask({ mode: 'practice', topic: aiTopic, size: aiSize, brief: brief.trim() || undefined, purpose: 'class_task' });
      let checked = !!t.solution;
      const made: { name: string; input: string; expected: string }[] = [];
      for (const x of t.tests ?? []) {
        let expected = x.expected || '';
        if (t.solution) {
          const m = await runCase(engine, { code: t.solution, stdin: splitInput(x.input), files, strict: settings.strict, ms: 5000 });
          if (m.ok && !m.tle) expected = m.out; else checked = false;
        }
        made.push({ name: x.name, input: x.input, expected });
      }
      setTitle(t.title || title);
      setQuestion(t.question || '');
      setStarter(t.starter || '// Write your answer here\n');
      setMs((t.markScheme ?? []).map((p) => `[${p.marks}] ${p.point}`).join('\n'));
      setAi({ tests: made, checked, solution: t.solution || '' });
      setShowAns(false);
      setAiMsg({ text: tx('Done. Read it through and change anything you like before you set it.'), ok: true });
    } catch (e) { setAiMsg({ text: (e as Error).message, ok: false }); }
    setAiBusy(false);
  };

  const save = async () => {
    if (!title.trim()) { setMsg(tx('Give the task a title.')); return; }
    setBusy(true);
    try {
      let dueAt = due;
      if (days != null) { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(23, 59, 0, 0); dueAt = d.toISOString(); }
      if (edit) {
        await updateAssignment(edit.id, { title: title.trim(), question, starter, mark_scheme: parseScheme(ms), due_at: dueAt });
        Alert.alert(tx('Task saved'), tx('Students who start it from now on get the new version.'));
      } else {
        await createAssignment({ class_id: cls.id, title: title.trim(), question, starter, tests, mark_scheme: parseScheme(ms), due_at: dueAt });
        Alert.alert(tx('Task set'), tx('Your students in {name} can start it now.', { name: cls.name }));
      }
      onDone();
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  return (
    <Wrap c={c} refreshing={false} onRefresh={() => {}}>
      <Text style={{ color: c.text2, lineHeight: 20 }}>{tx('Students get the question, the starter code and the tests. With a mark scheme, the AI also marks their answer.')}</Text>
      {!edit && <View style={[styles.aiCard, { borderColor: c.accent, backgroundColor: c.accentSoft }]}>
        <View style={styles.row}>
          <Ionicons name="sparkles" size={18} color={c.accent} />
          <Text accessibilityRole="header" style={{ color: c.text, fontWeight: '800', fontSize: 16, flex: 1 }}>{tx('Write it with AI')}</Text>
          <NewPill />
        </View>
        <Text style={{ color: c.text2, lineHeight: 20 }}>{tx('Pick a topic and the buddy writes the question, starter code, tests and a mark scheme, like a practice question. You can change everything before you set it.')}</Text>
        <Text style={[styles.label, { color: c.text2 }]}>{tx('Topic')}</Text>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {PRACTICE_TOPICS.map(([v, l]) => {
            const on = v === aiTopic;
            return (
              <Pressable key={v} onPress={() => setAiTopic(v)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[styles.chip, { borderColor: on ? c.accent : c.line2, backgroundColor: c.panel }]}>
                <Text style={{ color: on ? c.accent : c.text, fontWeight: on ? '700' : '500' }}>{l}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.label, { color: c.text2 }]}>{tx('Size')}</Text>
        <Segmented value={aiSize} onChange={setAiSize} options={[{ value: 'short', label: tx('Short (4–6 marks)') }, { value: 'long', label: tx('Long (15 marks)') }]} />
        <Text style={[styles.label, { color: c.text2 }]}>{tx('Your idea (optional)')}</Text>
        <TextInput value={brief} onChangeText={setBrief} multiline maxLength={500} textAlignVertical="top" style={[box, { minHeight: 60 }]} accessibilityLabel={tx('Your idea (optional)')}
          placeholder={tx('For example: a school canteen, use a 1D array of prices')} placeholderTextColor={c.muted} />
        {!!aiMsg && <Text style={{ color: aiMsg.ok ? c.text : c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{aiMsg.text}</Text>}
        <Button label={ai ? tx('Write another one') : tx('Write the task')} kind="accent" busy={aiBusy} onPress={writeWithAi} />
        {!!ai?.solution && (
          <Pressable onPress={() => setShowAns((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showAns }} style={styles.row}>
            <Ionicons name={showAns ? 'chevron-down' : 'chevron-forward'} size={16} color={c.accent} />
            <Text style={{ color: c.accent, fontWeight: '700' }}>{tx('Model answer (only you see this)')}</Text>
          </Pressable>
        )}
        {!!ai?.solution && showAns && <Text selectable style={[box, { fontFamily: MONO, fontSize: 13 }]}>{ai.solution}</Text>}
      </View>}
      <Text style={[styles.label, { color: c.text2 }]}>{tx('Title')}</Text>
      <TextInput value={title} onChangeText={setTitle} maxLength={120} style={[box, { minHeight: 44 }]} accessibilityLabel={tx('Title')} />
      <Text style={[styles.label, { color: c.text2 }]}>{tx('Question (Markdown)')}</Text>
      <TextInput value={question} onChangeText={setQuestion} multiline maxLength={20000} textAlignVertical="top" style={[box, { minHeight: 140 }]} accessibilityLabel={tx('Question')}
        placeholder={tx('Write the question here')} placeholderTextColor={c.muted} />
      <Text style={[styles.label, { color: c.text2 }]}>{tx('Starter code')}</Text>
      <TextInput value={starter} onChangeText={setStarter} multiline maxLength={20000} textAlignVertical="top" autoCapitalize="none" autoCorrect={false}
        style={[box, { minHeight: 80, fontFamily: MONO }]} accessibilityLabel={tx('Starter code')} />
      <Text style={[styles.label, { color: c.text2 }]}>{tx('Tests')}</Text>
      <Text style={{ color: c.text, lineHeight: 20 }}>
        {edit ? tx('The task keeps its {n} tests. To change the tests, set it again as a new task.', { n: edit.tests.length })
          : ai ? (ai.tests.length ? tx('The {n} tests the buddy wrote will be used.', { n: ai.tests.length }) + ' ' + (ai.checked ? tx('Their expected outputs were checked by running the model answer.') : tx('Some expected outputs could not be checked, so look at them in the results before marking.')) : tx('The buddy wrote no tests for this one.'))
          : tests.length ? `The ${tests.length} tests of ${current?.name} will be used (${tests.map((t) => t.name).join(', ')}).` : `${current?.name ?? 'The open program'} has no tests, so this task will have none. Add tests from ⋯ → Tests first if you want answers checked automatically.`}
      </Text>
      <Text style={[styles.label, { color: c.text2 }]}>{tx('Mark scheme (optional, one point per line, marks in brackets)')}</Text>
      <TextInput value={ms} onChangeText={setMs} multiline maxLength={10000} textAlignVertical="top" style={[box, { minHeight: 100 }]} accessibilityLabel={tx('Mark scheme')}
        placeholder={'[1] Inputs the number of students\n[2] Uses a loop to total the marks'} placeholderTextColor={c.muted} />
      <Text style={[styles.label, { color: c.text2 }]}>{tx('Due')}</Text>
      {edit && <Text style={{ color: c.text2 }}>{due ? tx('Now due {when}. Pick a new date, or No date to remove it.', { when: when(due) }) : tx('No due date now. Pick one to add it.')}</Text>}
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        {([[null, tx('No date')], [1, tx('Tomorrow')], [3, tx('In 3 days')], [7, tx('In a week')], [14, tx('In 2 weeks')]] as [number | null, string][]).map(([d, l]) => (
          <Pressable key={l} onPress={() => { setDays(d); if (d === null) setDue(null); }} accessibilityRole="radio" accessibilityState={{ selected: days === d }}
            style={[styles.chip, { borderColor: days === d ? c.accent : c.line2, backgroundColor: days === d ? c.accentSoft : c.panel }]}>
            <Text style={{ color: days === d ? c.accent : c.text, fontWeight: days === d ? '700' : '500' }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      {!!msg && <Text style={{ color: c.err, fontWeight: '600' }} accessibilityLiveRegion="polite">{msg}</Text>}
      <Button label={edit ? tx('Save changes') : tx('Set the task')} kind="accent" busy={busy} onPress={save} />
    </Wrap>
  );
}

function Results({ c, cls, a, members, onDeleted, onEdit }: { c: Palette; cls: ClassRow; a: Assignment; members: Member[]; onDeleted: () => void; onEdit: () => void }) {
  const tx = useT();
  const load = useCallback(() => submissionsFor(a.id), [a.id]);
  const { data, error, refreshing, reload } = useLoad(load);
  const { create } = usePrograms();
  const by = new Map((data ?? []).map((s) => [s.student_id, s]));
  const done = data?.length ?? 0;
  const avg = done ? Math.round((data as Submission[]).reduce((t, s) => t + (s.total ? s.passed / s.total : 0), 0) / done * 100) : 0;
  const scored = (data ?? []).filter((s) => s.out_of);
  const avgScore = scored.length ? Math.round(scored.reduce((t, s) => t + Number(s.score) / Number(s.out_of), 0) / scored.length * 100) : null;
  const del = () => Alert.alert(tx('Delete "{name}"?', { name: a.title }), tx("This deletes all the work handed in for it. It can't be undone."), [
    { text: tx('Cancel'), style: 'cancel' },
    { text: tx('Delete'), style: 'destructive', onPress: async () => { try { await deleteAssignment(a.id); onDeleted(); } catch (e) { Alert.alert((e as Error).message); } } },
  ]);
  const [others, setOthers] = useState<ClassRow[] | null>(null);
  const pickClass = async () => {
    try {
      const list = (await teacherClasses()).filter((x) => x.id !== cls.id && !x.archived);
      if (!list.length) { Alert.alert(tx('No other classes'), tx('Make another class first, then you can copy this task to it.')); return; }
      setOthers(list);
    } catch (e) { Alert.alert((e as Error).message); }
  };
  const copyTo = async (o: ClassRow) => {
    setOthers(null);
    try {
      await createAssignment({ class_id: o.id, title: a.title, question: a.question, starter: a.starter, tests: a.tests, mark_scheme: a.mark_scheme, due_at: a.due_at });
      Alert.alert(tx('Task copied'), tx('"{task}" is now set for {name} too.', { task: a.title, name: o.name }));
    } catch (e) { Alert.alert((e as Error).message); }
  };
  const open = (m: Member, s: Submission) => {
    create({ name: `${slugName(m.name)}-${slugName(a.title)}.pseudo`, code: s.code ?? '', tests: a.tests.map((t) => ({ id: tid(), ...t })) });
    goToCode();
  };
  return (
    <Wrap c={c} refreshing={refreshing} onRefresh={reload}>
      <Text style={{ color: c.text2, lineHeight: 20 }}>
        {done} of {members.length} handed in{done && a.tests.length ? ` · average ${avg}% of tests passed` : ''}{avgScore != null ? ` · average mark ${avgScore}%` : ''}{a.due_at ? ` · due ${when(a.due_at)}` : ''}
      </Text>
      <Status c={c} error={error} loading={!data} />
      {data && !members.length && <Text style={{ color: c.text2 }}>{tx('No students in this class yet.')}</Text>}
      {data && members.map((m) => {
        const s = by.get(m.student_id);
        const all = !!s && !!s.total && s.passed === s.total;
        return (
          <View key={m.student_id} style={[styles.card, { borderColor: c.line, backgroundColor: c.panel, gap: 6 }]}>
            <View style={styles.row}>
              <Pressable onPress={() => openPerson(m.student_id, m.name)} accessibilityRole="link" accessibilityLabel={tx('See {name}\'s profile', { name: m.name })} hitSlop={6} style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: '700', textDecorationLine: 'underline' }}>{m.name}</Text>
              </Pressable>
              {s?.out_of ? <Text style={{ color: c.text, fontWeight: '700' }}>{+(s.score ?? 0)}/{+s.out_of}</Text> : null}
            </View>
            <View style={styles.row}>
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <Pill c={c} tone={!s ? 'none' : all ? 'ok' : s.passed ? 'part' : 'bad'} text={!s ? tx('Not handed in') : s.total ? tx('{n}/{total} tests', { n: s.passed, total: s.total }) : tx('Handed in')} />
                {s && <Text style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>{when(s.updated_at)}</Text>}
              </View>
              {s && <Button small label={tx('Open code')} onPress={() => open(m, s)} />}
            </View>
          </View>
        );
      })}
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        <Button small label={tx('Edit task')} icon={<Ionicons name="create-outline" size={16} color={c.text} />} onPress={onEdit} />
        <Button small label={tx('Copy to another class')} icon={<Ionicons name="copy-outline" size={16} color={c.text} />} onPress={pickClass} />
      </View>
      <Pressable onPress={del} accessibilityRole="button" style={{ alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: c.err, fontWeight: '600' }}>{tx('Delete this task')}</Text>
      </Pressable>
      <ActionSheet visible={!!others} onClose={() => setOthers(null)} title={tx('Copy "{name}" to', { name: a.title })}
        actions={(others ?? []).map((o) => ({ icon: 'people-outline' as const, label: o.name, hint: tx('{n} students', { n: o.students ?? 0 }), onPress: () => copyTo(o) }))} />
    </Wrap>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, height: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontSize: 15 },
  card: { borderWidth: 1, borderRadius: 14, padding: 12 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, padding: 16, textAlign: 'center', lineHeight: 20 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  code: { fontFamily: MONO, fontWeight: '800', borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, letterSpacing: 1 },
  h: { fontSize: 16, fontWeight: '800' },
  label: { fontSize: 12.5, fontWeight: '600' },
  box: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 14.5 },
  aiCard: { borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, minHeight: 38, justifyContent: 'center' },
});
