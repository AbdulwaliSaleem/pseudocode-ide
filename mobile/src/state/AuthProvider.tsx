/**
 * Sign-in state. Mirrors the website's login (js/classroom.js): email OR username + password.
 * Usernames are turned into emails with the `email_for_login` database function, like on the site.
 * Sign-up and password reset happen on the website for now (see docs/ROADMAP.md).
 */
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { SITE_URL } from '@/lib/config';
import { cancelAllDueReminders } from '@/lib/reminders';
import { getSupabase } from '@/lib/supabase';
import { tr } from '@/i18n';

export type Profile = {
  id: string;
  full_name?: string | null;
  username?: string | null;
  email?: string | null;
  role?: 'student' | 'teacher' | string | null;
  country?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  /** Edit profile (migration 006): up to 200 characters. */
  bio?: string | null;
  /** Public URL of the picture in the `avatars` bucket (with ?v= so a new one isn't cached). */
  avatar_url?: string | null;
};

export type SignUpFields = { role: 'student' | 'teacher'; first: string; last: string; username: string; email: string; country: string; password: string };

type Ctx = {
  /** null = still loading, false = accounts not available (offline or not configured). */
  available: boolean | null;
  session: Session | null;
  profile: Profile | null;
  signIn: (login: string, password: string) => Promise<string | null>;
  signUp: (f: SignUpFields) => Promise<{ error: string | null; needsConfirm: boolean }>;
  resetPassword: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Deletes the account and everything linked to it (migration 004). Returns an error message or null. */
  deleteAccount: () => Promise<string | null>;
  retry: () => void;
  /** Loads the profile again (after Edit profile saves). */
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loadedProfile, setProfile] = useState<Profile | null>(null);
  // Only show the profile that belongs to the signed-in user (it is cleared implicitly on sign-out).
  const profile = session && loadedProfile?.id === session.user.id ? loadedProfile : null;
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    getSupabase().then(async (client) => {
      setSb(client);
      setAvailable(!!client);
      if (!client) return;
      const { data } = await client.auth.getSession();
      setSession(data.session);
      const sub = client.auth.onAuthStateChange((_e, s) => setSession(s));
      unsub = () => sub.data.subscription.unsubscribe();
    });
    return () => unsub?.();
  }, [attempt]);

  const loadProfile = useCallback(async () => {
    if (!sb || !session) return;
    const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    setProfile((data as Profile) ?? { id: session.user.id, email: session.user.email });
  }, [sb, session]);
  useEffect(() => {
    if (!sb || !session) return;
    sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setProfile((data as Profile) ?? { id: session.user.id, email: session.user.email }));
  }, [sb, session]);

  const signIn = useCallback(async (login: string, password: string): Promise<string | null> => {
    if (!sb) return tr("Sign-in isn't available right now. Check your internet connection.");
    let email = login.trim();
    if (!email.includes('@')) {
      const r = await sb.rpc('email_for_login', { p_login: email, p_password: password });
      if (r.error) return tr('Sign in with your email for now.');
      if (!r.data) return tr('Wrong username or password.');
      email = r.data as string;
    }
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (!error) return null;
    if (/confirm/i.test(error.message)) return tr('Please confirm your email first: open the link we sent you.');
    if (/invalid/i.test(error.message)) return tr('That email/username or password is wrong.');
    return error.message;
  }, [sb]);

  /** Creates an account with the same fields as the website. Returns an error message, or null plus whether
   *  the user must confirm their email first (Supabase sends the link; it opens the website, then they sign in here). */
  const signUp = useCallback(async (f: SignUpFields): Promise<{ error: string | null; needsConfirm: boolean }> => {
    if (!sb) return { error: "Accounts aren't reachable right now. Check your internet connection.", needsConfirm: false };
    const username = f.username.trim().toLowerCase();
    const free = await sb.rpc('username_available', { p_username: username });
    if (!free.error && free.data === false) return { error: tr('That username is taken. Try another one.'), needsConfirm: false };
    const first = f.first.trim(), last = f.last.trim();
    const { data, error } = await sb.auth.signUp({
      email: f.email.trim(), password: f.password,
      options: {
        emailRedirectTo: SITE_URL,
        data: { first_name: first, last_name: last, full_name: `${first} ${last}`.trim(), username, country: f.country, role: f.role },
      },
    });
    if (error) return { error: /registered|exists/i.test(error.message) ? tr('There is already an account with that email. Sign in instead.') : error.message, needsConfirm: false };
    return { error: null, needsConfirm: !data.session };
  }, [sb]);

  /** Emails a reset link. The link opens the website, where the new password is chosen. */
  const resetPassword = useCallback(async (email: string): Promise<string | null> => {
    if (!sb) return tr("Accounts aren't reachable right now. Check your internet connection.");
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: SITE_URL });
    return error ? error.message : null;
  }, [sb]);

  const signOut = useCallback(async () => { await sb?.auth.signOut(); cancelAllDueReminders(); }, [sb]);

  const deleteAccount = useCallback(async (): Promise<string | null> => {
    if (!sb) return tr("Can't reach the server. Check your internet connection.");
    // Storage files aren't deleted with the account's rows, so remove the profile picture first.
    if (session) await sb.storage.from('avatars').remove([`${session.user.id}/avatar.jpg`]).catch(() => {});
    const { error } = await sb.rpc('delete_my_account');
    if (error) return error.message;
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    setSession(null);
    return null;
  }, [sb, session]);

  const value = useMemo<Ctx>(() => ({ available, session, profile, signIn, signUp, resetPassword, signOut, deleteAccount, retry: () => setAttempt((a) => a + 1), refreshProfile: loadProfile }),
    [available, session, profile, signIn, signUp, resetPassword, signOut, deleteAccount, loadProfile]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth must be used inside <AuthProvider>');
  return c;
}
