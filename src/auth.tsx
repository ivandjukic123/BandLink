import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { supabase } from './supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Membership = {
  band_id: string;
  display_name: string;
  role: 'owner' | 'member';
  bands: { id: string; name: string; slug: string };
};
type Memberships = { userId: string; memberships: Membership[]; error?: string };
type AuthContextValue = {
  enabled: boolean; ready: boolean; user: User | null;
  memberships: Membership[] | null; membership: Membership | null; membershipError?: string;
  choose: (id: string) => void; chooseAgain: () => void; reload: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase);
  const [user, setUser] = useState<User | null>(null);
  const [result, setResult] = useState<Memberships | null>(null);
  const [selection, setSelection] = useState<{ userId: string; bandId: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const userId = user?.id;

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setReady(true);
      if (!session) {
        setSelection(null);
        setResult(null);
      }
    });
    const state = Platform.OS !== 'web' ? AppState.addEventListener('change', (next) => {
      if (next === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    }) : null;

    return () => {
      data.subscription.unsubscribe();
      state?.remove();
    };
  }, []);

  useEffect(() => {
    if (!supabase || !userId) return;
    const controller = new AbortController();
    const loadMemberships = async () => {
      try {
        const { data, error } = await supabase!.from('band_members')
          .select('band_id,display_name,role,bands(id,name,slug)')
          .eq('user_id', userId)
          .abortSignal(controller.signal)
          .returns<Membership[]>();
        if (error) throw error;
        const memberships = (data ?? []).filter((row) => !!row.bands);
        const preferred = memberships.length > 1
          ? await AsyncStorage.getItem('bandlink:active-band:' + userId).catch(() => null) : null;
        if (!controller.signal.aborted) {
          if (preferred && memberships.some((row) => row.band_id === preferred)) setSelection({ userId, bandId: preferred });
          setResult({ userId, memberships });
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult(previous => previous?.userId === userId && previous.memberships.length
            ? previous : { userId, memberships: [], error: 'Bendovi se trenutno ne mogu učitati.' });
        }
      }
    };
    void loadMemberships();
    // A removed member can still have an open session on another device.
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void loadMemberships();
    }, 60000);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void loadMemberships();
    });
    return () => {
      controller.abort();
      clearInterval(timer);
      listener.remove();
    };
  }, [userId, retry]);

  const ownResult = result?.userId === userId ? result : null;
  const memberships = ownResult?.memberships ?? null;
  const selected = selection?.userId === userId ? selection?.bandId : undefined;
  const membership = memberships?.find((row) => row.band_id === selected)
    ?? (memberships?.length === 1 ? memberships[0] : null);
  return <AuthContext.Provider value={{
    enabled: !!supabase, ready, user, memberships, membership, membershipError: ownResult?.error,
    choose: (id) => {
      if (!userId || !memberships?.some((row) => row.band_id === id)) return;
      setSelection({ userId, bandId: id });
      void AsyncStorage.setItem('bandlink:active-band:' + userId, id).catch(() => {});
    },
    chooseAgain: () => {
      setSelection(null);
      if (userId) void AsyncStorage.removeItem('bandlink:active-band:' + userId).catch(() => {});
    },
    reload: () => { setResult(null); setRetry((value) => value + 1); },
  }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider je obavezan.');
  return value;
}
