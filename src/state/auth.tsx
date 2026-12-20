import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as account from '../api/account';
import { realtime } from '../api/realtime';
import AuthModal from '../components/AuthModal';
import type { User } from '../types';

export type AuthMode = 'login' | 'register';

type AuthState = {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  continueAsGuest: () => Promise<void>;
  logout: () => Promise<void>;
  openAuth: (mode?: AuthMode, reason?: string) => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [modal, setModal] = useState<{ mode: AuthMode; reason?: string } | null>(null);

  useEffect(() => {
    account
      .me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setReady(true));
  }, []);

  const signedIn = useCallback((u: User | null) => {
    setUser(u);
    setModal(null);
    realtime.reconnect();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      login: async (email, password) => signedIn(await account.login(email, password)),
      register: async (name, email, password) =>
        signedIn(await (user?.isGuest ? account.upgrade(name, email, password) : account.register(name, email, password))),
      continueAsGuest: async () => signedIn(await account.guest()),
      logout: async () => {
        await account.logout();
        signedIn(null);
      },
      openAuth: (mode = 'login', reason) => setModal({ mode, reason }),
    }),
    [user, ready, signedIn],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {modal && <AuthModal initialMode={modal.mode} reason={modal.reason} onClose={() => setModal(null)} />}
    </AuthContext.Provider>
  );
}
