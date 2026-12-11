import { create } from 'zustand';
import type { IconName } from '@/design/icons';

interface ToastState {
  current: { id: number; msg: string; icon: IconName } | null;
  show: (msg: string, icon?: IconName) => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useToast = create<ToastState>()((set) => ({
  current: null,
  show: (msg, icon = 'checkCircle') => {
    clearTimeout(timer);
    set({ current: { id: Date.now(), msg, icon } });
    timer = setTimeout(() => set({ current: null }), 2600);
  },
}));

export const toast = (msg: string, icon?: IconName) => useToast.getState().show(msg, icon);
