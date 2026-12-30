import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Profile, Role } from './types';

export type Module = 'dashboard' | 'clients' | 'opportunities' | 'tenders' | 'activities' | 'vendors' | 'awards' | 'forecast' | 'reports' | 'ai' | 'settings' | 'users' | 'audit';
export type Action = 'read' | 'write' | 'delete';

interface AuthCtx {
  session: Session | null; profile: Profile | null; role: Role | null; loading: boolean;
  can: (m: Module, a?: Action) => boolean; viewAll: boolean; refreshProfile: () => Promise<void>; signOut: () => Promise<void>;
}
const Ctx = createContext<AuthCtx>(null as never);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) { setProfile(null); setRole(null); return; }
    const { data: p } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile(p as Profile | null);
    if (p) {
      const { data: r } = await supabase.from('roles').select('*').eq('key', (p as Profile).role).maybeSingle();
      setRole(r as Role | null);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      // defer to avoid deadlocks inside the auth callback
      setTimeout(() => { loadProfile(s?.user.id); }, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const can = (m: Module, a: Action = 'read') => {
    if (!profile?.is_active || !role) return false;
    const list = role.permissions[m];
    return Array.isArray(list) && list.includes(a);
  };

  return (
    <Ctx.Provider value={{
      session, profile, role, loading, can, viewAll: Boolean(role?.permissions.view_all),
      refreshProfile: () => loadProfile(session?.user.id),
      signOut: async () => { await supabase.auth.signOut(); },
    }}>
      {children}
    </Ctx.Provider>
  );
}
export const useAuth = () => useContext(Ctx);
