// 通知の表示キュー（1 件ずつ表示する）

import { create } from 'zustand';

export interface SnackbarMessage {
  text: string;
}

interface SnackbarState {
  current: SnackbarMessage | null;
  queue: SnackbarMessage[];
  show: (m: SnackbarMessage) => void;
  dismiss: () => void;
}

export const useSnackbarStore = create<SnackbarState>((set) => ({
  current: null,
  queue: [],
  show: (m) => set((s) => (s.current ? { queue: [...s.queue, m] } : { current: m })),
  dismiss: () =>
    set((s) => {
      const [next, ...rest] = s.queue;
      return { current: next ?? null, queue: rest };
    }),
}));
