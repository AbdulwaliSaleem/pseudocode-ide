/**
 * Classroom data in Supabase: the same tables, columns and RPC as the website (js/classroom.js; schema in
 * supabase/schema.sql). Row level security decides what each person can see: teachers see their own classes,
 * students see the classes they joined and only their own submissions.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { getSupabase } from '@/lib/supabase';
import { withPlan } from '@/plan/plan';
import type { MarkPoint } from '@/practice/types';
import { tr } from '@/i18n';

export type ClassTest = { name: string; input: string; expected: string };
export type ClassRow = { id: string; name: string; join_code?: string; teacher?: string; teacherId?: string; teacherAvatar?: string | null; teacherBio?: string | null; students?: number; tasks?: number;
  /** Shown to students under the class name (migration 007). */
  description?: string | null;
  /** A finished class: hidden from students, takes no new students, listed under Archived for the teacher (migration 007). */
  archived?: boolean;
};
export type Assignment = {
  id: string; class_id: string; title: string; question: string; starter: string; tests: ClassTest[]; mark_scheme: MarkPoint[];
  due_at: string | null; created_at: string; handed?: number;
};
export type Member = { student_id: string; name: string; email: string; avatar_url?: string | null; bio?: string | null };
export type Submission = { assignment_id?: string; student_id?: string; code?: string; passed: number; total: number; score: number | null; out_of: number | null; updated_at: string };

async function sb(): Promise<SupabaseClient> {
  const c = await getSupabase();
  if (!c) throw new Error(tr("Classes need the internet. Check your connection and try again."));
  return c;
}
function check<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}
const count = (x: unknown) => (Array.isArray(x) && x[0] && typeof x[0].count === 'number' ? x[0].count : 0);

// ---- teacher
export async function teacherClasses(): Promise<ClassRow[]> {
  // '*' rather than a column list, so the list still loads before migration 007 adds description and archived.
  const rows = check(await (await sb()).from('classes').select('*, class_members(count), assignments(count)').order('created_at')) as any[];
  return rows.map((c) => ({ id: c.id, name: c.name, join_code: c.join_code, description: c.description ?? null, archived: !!c.archived, students: count(c.class_members), tasks: count(c.assignments) }));
}
export async function createClass(name: string, teacherId: string): Promise<ClassRow> {
  // A free plan limit (1 class) shows the "watch an ad or get Pro" sheet and tries once more after an ad.
  const db = await sb();
  const c = check(await withPlan(() => db.from('classes').insert({ name, teacher_id: teacherId }).select().single())) as any;
  return { id: c.id, name: c.name, join_code: c.join_code, students: 0, tasks: 0 };
}
export async function classDetail(classId: string): Promise<{ members: Member[]; assignments: Assignment[] }> {
  const s = await sb();
  const [m, a] = await Promise.all([
    s.from('class_members').select('student_id, joined_at, profiles!class_members_student_id_fkey(full_name, email, avatar_url, bio)').eq('class_id', classId).order('joined_at'),
    s.from('assignments').select('id, class_id, title, question, starter, due_at, created_at, tests, mark_scheme, submissions(count)').eq('class_id', classId).order('created_at', { ascending: false }),
  ]);
  const members = (check(m) as any[]).map((x) => ({ student_id: x.student_id, name: x.profiles?.full_name || 'Student', email: x.profiles?.email || '', avatar_url: x.profiles?.avatar_url ?? null, bio: x.profiles?.bio ?? null }));
  const assignments = (check(a) as any[]).map((x) => ({ ...x, tests: x.tests ?? [], mark_scheme: x.mark_scheme ?? [], handed: count(x.submissions) }));
  return { members, assignments };
}
export async function createAssignment(a: { class_id: string; title: string; question: string; starter: string; tests: ClassTest[]; mark_scheme: MarkPoint[]; due_at: string | null }) {
  const db = await sb();
  check(await withPlan(() => db.from('assignments').insert(a)));
}
/** Teacher: rename a class, change its description, or archive it (archived classes take no new students). */
export async function updateClass(classId: string, patch: { name?: string; description?: string | null; archived?: boolean }) {
  check(await (await sb()).from('classes').update(patch).eq('id', classId));
}
/** Teacher: a new join code for the class (the old one stops working). Returns the new code. */
export async function newJoinCode(classId: string): Promise<string> {
  return check(await (await sb()).rpc('new_join_code', { p_class: classId })) as string;
}
/** Teacher: change a task after setting it. Students who start it after this get the new version. */
export async function updateAssignment(id: string, patch: { title?: string; question?: string; starter?: string; mark_scheme?: MarkPoint[]; due_at?: string | null }) {
  check(await (await sb()).from('assignments').update(patch).eq('id', id));
}
/** Public fields only (never email): what classmates and teachers see of each other (migration 007, section 4). */
export type PublicProfile = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; bio: string | null; role: 'student' | 'teacher'; joined?: string; classes?: string[] };
/** The people in a class, teacher first. For its teacher or anyone in it. */
export async function classPeople(classId: string): Promise<PublicProfile[]> {
  return (check(await (await sb()).rpc('class_people', { p_class: classId })) as PublicProfile[]) ?? [];
}
/** One person's public profile and the classes you share, or null when you share no class with them. */
export async function publicProfile(userId: string): Promise<PublicProfile | null> {
  return (check(await (await sb()).rpc('public_profile', { p_user: userId })) as PublicProfile | null) ?? null;
}
export async function submissionsFor(assignmentId: string): Promise<Submission[]> {
  return check(await (await sb()).from('submissions').select('student_id, code, passed, total, score, out_of, updated_at').eq('assignment_id', assignmentId)) as Submission[];
}
export async function removeStudent(classId: string, studentId: string) {
  check(await (await sb()).from('class_members').delete().eq('class_id', classId).eq('student_id', studentId));
}
export async function deleteClass(classId: string) { check(await (await sb()).from('classes').delete().eq('id', classId)); }
export async function deleteAssignment(id: string) { check(await (await sb()).from('assignments').delete().eq('id', id)); }

// ---- student
export async function studentHome(userId: string): Promise<{ classes: ClassRow[]; assignments: Assignment[]; mine: Map<string, Submission> }> {
  const s = await sb();
  const classes = (check(await s.from('classes').select('*, profiles!classes_teacher_id_fkey(full_name, avatar_url, bio)').order('created_at')) as any[])
    .filter((c) => !c.archived)
    .map((c) => ({ id: c.id, name: c.name, description: c.description ?? null, teacher: c.profiles?.full_name || '', teacherId: c.teacher_id, teacherAvatar: c.profiles?.avatar_url ?? null, teacherBio: c.profiles?.bio ?? null }));
  if (!classes.length) return { classes, assignments: [], mine: new Map() };
  const [a, sub] = await Promise.all([
    s.from('assignments').select('id, class_id, title, question, starter, tests, mark_scheme, due_at, created_at').in('class_id', classes.map((c) => c.id)).order('created_at', { ascending: false }),
    s.from('submissions').select('assignment_id, passed, total, score, out_of, updated_at').eq('student_id', userId),
  ]);
  const assignments = (check(a) as any[]).map((x) => ({ ...x, tests: x.tests ?? [], mark_scheme: x.mark_scheme ?? [] })) as Assignment[];
  const mine = new Map((check(sub) as Submission[]).map((x) => [x.assignment_id as string, x]));
  return { classes, assignments, mine };
}
export async function joinClass(code: string): Promise<{ id: string; name: string }> {
  return check(await (await sb()).rpc('join_class', { p_code: code })) as { id: string; name: string };
}
export async function leaveClass(classId: string, userId: string) {
  check(await (await sb()).from('class_members').delete().eq('class_id', classId).eq('student_id', userId));
}
export async function handInRow(r: { assignment_id: string; student_id: string; code: string; passed: number; total: number; results: unknown[]; score: number | null; out_of: number | null }) {
  check(await (await sb()).from('submissions').upsert({ ...r, updated_at: new Date().toISOString() }, { onConflict: 'assignment_id,student_id' }));
}

export const when = (iso: string) => new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
