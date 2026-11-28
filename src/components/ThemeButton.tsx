import { useEffect, useRef, useState } from 'react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { t } from '../i18n/az'
import { setTheme, useTheme, useThemePref, type ThemePref } from '../lib/theme'

export const THEMES: [ThemePref, typeof Sun, string][] = [['light', Sun, t.menu.light], ['dark', Moon, t.menu.dark], ['system', Monitor, t.menu.system]]

/** Başlıqda tema menyusu (07 §9.2): Açıq / Tünd / Sistem — click-outside və Esc ilə bağlanır. */
export function ThemeButton({ className = 'h-9 w-9' }: { className?: string }) {
  const pref = useThemePref()
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open])
  const Icon = theme === 'dark' ? Moon : Sun
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={t.menu.theme} title={t.menu.theme}
        className={`flex items-center justify-center rounded-full text-fg2 transition-colors hover:bg-white/[.07] hover:text-fg ${className}`}>
        <Icon className="h-[18px] w-[18px]" />
      </button>
      {open && (
        <div role="menu" aria-label={t.menu.theme} className="animate-fade-in absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-line-strong bg-panel p-1 shadow-elevated">
          {THEMES.map(([v, I, l]) => (
            <button key={v} type="button" role="menuitemradio" aria-checked={pref === v} onClick={() => { setTheme(v); setOpen(false) }}
              className={`flex min-h-[40px] w-full items-center gap-3 rounded-lg px-3 text-left text-ui font-medium transition-colors ${pref === v ? 'bg-white/[.06] text-fg' : 'text-fg2 hover:bg-white/[.04] hover:text-fg'}`}>
              <I className="h-4 w-4" /><span className="flex-1">{l}</span>{pref === v && <Check className="h-4 w-4 text-brand" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
