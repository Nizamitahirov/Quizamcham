/**
 * Rəng rejimi: açıq (standart) / tünd / sistem. Seçim brauzerdə saxlanılır; ilk rəsmdən əvvəl /theme-init.js eyni məntiqi tətbiq edir.
 * "Sistem" rejimində əməliyyat sisteminin seçimi canlı izlənir (matchMedia).
 * Tətbiq olunan rejim <html data-theme="light|dark"> atributu ilə verilir (portala çəkilən dialoqlar da tema alsın).
 */
import { useSyncExternalStore } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
export type Theme = 'light' | 'dark'
const KEY = 'jabr.theme'
const subs = new Set<() => void>()
const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

export function getPref(): ThemePref {
  try { const v = localStorage.getItem(KEY); return v === 'dark' || v === 'system' ? v : 'light' } catch { return 'light' }
}
const resolve = (p: ThemePref): Theme => (p === 'system' ? (mq?.matches ? 'dark' : 'light') : p)
export const getTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

function apply(t: Theme) {
  const el = document.documentElement
  el.dataset.theme = t
  el.style.colorScheme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#FAFAFA' : '#0A0A0C')
  subs.forEach((f) => f())
}
export function setTheme(p: ThemePref) {
  try { localStorage.setItem(KEY, p) } catch { /* noop */ }
  apply(resolve(p))
}
// sistem rejimində ƏS dəyişəndə dərhal uyğunlaş
mq?.addEventListener('change', () => { if (getPref() === 'system') apply(resolve('system')) })

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useTheme = () => useSyncExternalStore(subscribe, getTheme, () => 'light' as Theme)
export const useThemePref = () => useSyncExternalStore(subscribe, getPref, () => 'light' as ThemePref)
