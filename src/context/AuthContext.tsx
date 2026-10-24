import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../services';
import type { AppUser } from '../types';

interface AuthState {
  user: AppUser | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<AppUser>;
  signUp: (name: string, email: string, password: string) => Promise<AppUser>;
  signInWithGoogle: () => Promise<AppUser>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const off = api.onAuthChange((u) => {
      setUser(u);
      setLoading(false);
    });
    return off;
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      isAdmin: user?.role === 'admin',
      signIn: async (e, p) => {
        const u = await api.signIn(e, p);
        setUser(u);
        return u;
      },
      signUp: async (n, e, p) => {
        const u = await api.signUp(n, e, p);
        setUser(u);
        return u;
      },
      signInWithGoogle: async () => {
        const u = await api.signInWithGoogle();
        setUser(u);
        return u;
      },
      signOut: async () => {
        await api.signOut();
        setUser(null);
      },
      resetPassword: (e) => api.resetPassword(e),
    }),
    [user, loading],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
