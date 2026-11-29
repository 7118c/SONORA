import { create } from 'zustand';
import { api, ApiError } from '../lib/api';
import type { User } from '../lib/types';

interface AuthState {
  user: User | null;
  status: 'idle' | 'loading' | 'ready';
  error: string | null;
  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, displayName?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (patch: { displayName?: string; avatarColor?: string }) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  clearError: () => void;
  guest: () => void;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  status: 'idle',
  error: null,

  hydrate: async () => {
    if (get().status === 'loading') return;
    set({ status: 'loading' });
    try {
      const { user } = await api.me();
      set({ user, status: 'ready' });
    } catch {
      set({ user: null, status: 'ready' });
    }
  },

  login: async (email, password) => {
    set({ error: null });
    try {
      const { user } = await api.login({ email, password });
      set({ user, status: 'ready' });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not sign in';
      set({ error: message });
      throw err;
    }
  },

  signup: async (email, password, displayName) => {
    set({ error: null });
    try {
      const { user } = await api.signup({ email, password, displayName });
      set({ user, status: 'ready' });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not create account';
      set({ error: message });
      throw err;
    }
  },

  logout: async () => {
    try { await api.logout(); } catch { /* offline logout still clears local state */ }
    set({ user: null, status: 'ready', error: null });
  },

  updateProfile: async (patch) => {
    const { user } = await api.updateMe(patch);
    set({ user });
  },

  changePassword: async (currentPassword, newPassword) => {
    await api.changePassword({ currentPassword, newPassword });
  },

  clearError: () => set({ error: null }),
  guest: () => set({ user: null, status: 'ready' }),
}));

export const useIsAuthed = () => useAuth((s) => Boolean(s.user));
