import { create } from 'zustand'
interface T { msg: string | null; tone: 'ok' | 'bad'; show: (m: string, tone?: 'ok' | 'bad') => void; clear: () => void }
let timer: ReturnType<typeof setTimeout> | undefined
export const useToast = create<T>(set => ({
  msg: null, tone: 'ok',
  show: (msg, tone = 'ok') => { clearTimeout(timer); set({ msg, tone }); timer = setTimeout(() => set({ msg: null }), 3200) },
  clear: () => set({ msg: null }),
}))
export const toast = (m: string, tone?: 'ok' | 'bad') => useToast.getState().show(m, tone)
