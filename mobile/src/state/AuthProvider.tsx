/**
 * Sign-in state. Mirrors the website's login (js/classroom.js): email OR username + password.
 * Usernames are turned into emails with the `email_for_login` database function, like on the site.
 * Sign-up and password reset happen on the website for now (see docs/ROADMAP.md).
 */
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { getSupabase } from '@/lib/supabase';

export type Profile = {
  id: string;
  full_name?: string | null;
  username?: string | null;
  email?: string | null;
  role?: 'student' | 'teacher' | string | null;
  country?: string | null;
};

type Ctx = {
  /** null = still loading, false = accounts not available (offline or not configured). */
  available: boolean | null;
  session: Session | null;
  profile: Profile | null;
  signIn: (login: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Deletes the account and everything linked to it (migration 004). Returns an error message or null. */
  deleteAccount: () => Promise<string | null>;
  retry: () => void;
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

  useEffect(() => {
    if (!sb || !session) return;
    sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setProfile((data as Profile) ?? { id: session.user.id, email: session.user.email }));
  }, [sb, session]);

  const signIn = useCallback(async (login: string, password: string): Promise<string | null> => {
    if (!sb) return "Sign-in isn't available right now. Check your internet connection.";
    let email = login.trim();
    if (!email.includes('@')) {
      const r = await sb.rpc('email_for_login', { p_login: email, p_password: password });
      if (r.error) return 'Sign in with your email for now.';
      if (!r.data) return 'Wrong username or password.';
      email = r.data as string;
    }
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (!error) return null;
    if (/confirm/i.test(error.message)) return 'Please confirm your email first: open the link we sent you.';
    if (/invalid/i.test(error.message)) return 'That email/username or password is wrong.';
    return error.message;
  }, [sb]);

  const signOut = useCallback(async () => { await sb?.auth.signOut(); }, [sb]);

  const deleteAccount = useCallback(async (): Promise<string | null> => {
    if (!sb) return "Can't reach the server. Check your internet connection.";
    const { error } = await sb.rpc('delete_my_account');
    if (error) return error.message;
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    setSession(null);
    return null;
  }, [sb]);

  const value = useMemo<Ctx>(() => ({ available, session, profile, signIn, signOut, deleteAccount, retry: () => setAttempt((a) => a + 1) }),
    [available, session, profile, signIn, signOut, deleteAccount]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth must be used inside <AuthProvider>');
  return c;
}
