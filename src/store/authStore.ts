import { create } from 'zustand';
import type { AuthUser } from '@/lib/auth/validation';

/**
 * Who is signed in, and the sign-in dialog. Kept apart from the viewer store:
 * accounts are optional, and the viewer works the same either way.
 */
export type AuthStatus = 'unknown' | 'signedOut' | 'signedIn';
export type AuthDialogMode = 'signIn' | 'register';

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  dialog: AuthDialogMode | null;
  setUser: (user: AuthUser | null) => void;
  openDialog: (mode: AuthDialogMode) => void;
  closeDialog: () => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'unknown',
  user: null,
  dialog: null,
  setUser: (user) => set({ user, status: user ? 'signedIn' : 'signedOut' }),
  openDialog: (mode) => set({ dialog: mode }),
  closeDialog: () => set({ dialog: null }),
}));
