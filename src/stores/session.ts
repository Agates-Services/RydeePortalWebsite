import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Me } from '@/api/auth';

export type SessionUser = Me;

interface SessionState {
  token: string | null;
  user: SessionUser | null;
  signIn: (s: { token: string; user: SessionUser }) => void;
  updateUser: (patch: Partial<SessionUser>) => void;
  signOut: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      signIn: ({ token, user }) => set({ token, user }),
      updateUser: (patch) => set((s) => (s.user ? { user: { ...s.user, ...patch } } : s)),
      signOut: () => set({ token: null, user: null }),
    }),
    // v2 = /admin sessions; older stored sessions hold /v1 tokens the backend no longer accepts.
    { name: 'rydee.portal.session', version: 2, migrate: () => ({ token: null, user: null }) },
  ),
);
