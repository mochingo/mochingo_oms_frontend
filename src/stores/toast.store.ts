import { create } from 'zustand';

export interface Toast { id: number; kind: 'good' | 'bad'; text: string }
let next = 1;
export const useToasts = create<{ toasts: Toast[]; dismiss: (id: number) => void }>((set) => ({
  toasts: [],
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

const show = (kind: Toast['kind'], text: string, ms: number) => {
  const id = next++;
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, kind, text }] }));
  setTimeout(() => useToasts.getState().dismiss(id), ms);
};
export const toast = { good: (text: string) => show('good', text, 3500), bad: (text: string) => show('bad', text, 7000) };
