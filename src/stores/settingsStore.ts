// バケット設定の保持と永続化（F-08）

import { create } from 'zustand';

import * as settingsRepository from '@/services/settingsRepository';
import type { BucketSettings } from '@/types';

interface SettingsState extends BucketSettings {
  loaded: boolean;
  load: () => Promise<void>;
  /** 永続化に失敗したら例外を投げる（状態は変えない） */
  save: (s: BucketSettings) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  guestBucket: '',
  userBucket: '',
  loaded: false,
  load: async () => {
    const s = await settingsRepository.load();
    set({ ...s, loaded: true });
  },
  save: async (s) => {
    await settingsRepository.save(s);
    set({ guestBucket: s.guestBucket, userBucket: s.userBucket });
  },
}));
