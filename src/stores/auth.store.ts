import { create } from 'zustand';
import type { SessionUser } from '@/types';

interface AuthState {
  /** Kept in memory only. The refresh token is an httpOnly cookie that scripts cannot read. */
  token: string | null;
  user: SessionUser | null;
  /** `offline`: the app was opened without a connection, so nobody knows yet whether the sign-in is still good. */
  status: 'checking' | 'in' | 'out' | 'offline';
  setSession: (token: string, user: SessionUser) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  token: null,
  user: null,
  status: 'checking',
  setSession: (token, user) => set({ token, user, status: 'in' }),
  clear: () => set({ token: null, user: null, status: 'out' }),
}));

/** `const can = useCan(); can('orders.create')`. Only decides what is shown; the server decides what is allowed. */
export const useCan = () => {
  const user = useAuth((s) => s.user);
  return (...any: string[]) => any.some((p) => user?.permissions.includes(p));
};
