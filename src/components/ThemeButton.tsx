import { Monitor, Moon, Sun } from 'lucide-react'
import { t } from '../i18n/az'
import { setTheme, useThemePref, type ThemePref } from '../lib/theme'

export const THEMES: [ThemePref, typeof Sun, string][] = [['light', Sun, t.menu.light], ['dark', Moon, t.menu.dark], ['system', Monitor, t.menu.system]]
/** Başlıqda tema düyməsi: Açıq → Tünd → Sistem dövrü. */
export function ThemeButton() {
  const pref = useThemePref()
  const i = Math.max(0, THEMES.findIndex(([v]) => v === pref))
  const [, Icon, label] = THEMES[i]
  return (
    <button type="button" className="btn btn-ghost-dark btn-icon" onClick={() => setTheme(THEMES[(i + 1) % 3][0])} aria-label={`${t.menu.theme}: ${label}`} title={`${t.menu.theme}: ${label}`}>
      <Icon className="h-[18px] w-[18px]" />
    </button>
  )
}

