import { useSyncExternalStore } from 'react'

/** CSS media sorğusu (məs. '(min-width: 1024px)') — dəyişəndə komponent yenidən render olunur. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
/** Standart keçid nöqtəsi: ≥1024px — cədvəl (desktop), kiçik ekran — tile kartlar (07 §3.1). */
export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)')
