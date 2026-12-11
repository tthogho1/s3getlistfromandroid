// 認証状態（F-01）。今回は起動時の判定だけ。ログイン・ログアウトは次の機能追加で実装する。

import { create } from 'zustand';

import * as authService from '@/services/authService';
import type { AuthStatus } from '@/types';

interface AuthStoreState {
  status: AuthStatus;
  email: string | null;
  initialize: () => Promise<void>;
}

export const useAuthStore = create<AuthStoreState>((set) => ({
  status: 'initializing',
  email: null,
  initialize: async () => {
    const s = await authService.getAuthState();
    set({ status: s.status, email: s.email });
  },
}));
