/**
 * Ctrl/⌘+K əmr paneli: səhifələrə keçid və tez əmrlər (tema və s.). Klaviatura: ↑/↓ seçim, Enter icra, Esc bağla.
 * Dialoq rolu, fokus axtarış sahəsində, siyahı aria-activedescendant ilə idarə olunur.
 */
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, Search } from 'lucide-react'
import { t } from '../i18n/az'

export interface Command { id: string; label: string; group: 'pages' | 'actions'; icon: ComponentType<{ className?: string }>; to?: string; run?: () => void; keywords?: string }

const norm = (s: string) => s.toLocaleLowerCase('az').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ə/g, 'e').replace(/ı/g, 'i')

/** Ctrl/⌘+K qısayolu — açıq/bağlı vəziyyətini qaytarır. */
export function useCommandHotkey(): [boolean, (v: boolean) => void] {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o) } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  return [open, setOpen]
}

export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const nav = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const items = useMemo(() => {
    const n = norm(q.trim())
    return n ? commands.filter((c) => norm(`${c.label} ${c.keywords ?? ''}`).includes(n)) : commands
  }, [q, commands])
  useEffect(() => { if (open) { setQ(''); setI(0); requestAnimationFrame(() => input.current?.focus()) } }, [open])
  useEffect(() => { setI(0) }, [q])
  useEffect(() => { list.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' }) }, [i])
  if (!open) return null
  const exec = (c?: Command) => { if (!c) return; onClose(); if (c.to) nav(c.to); c.run?.() }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(items.length - 1, x + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); exec(items[i]) }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
    else if (e.key === 'Tab') e.preventDefault()
  }
  let idx = -1
  const groups = (['pages', 'actions'] as const).map((g) => ({ g, rows: items.filter((c) => c.group === g) })).filter((x) => x.rows.length)
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-[2px] animate-fade-in" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t.shell.search} className="w-full max-w-lg overflow-hidden rounded-2xl border border-line-strong bg-panel shadow-elevated" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.shell.searchPh} aria-label={t.shell.search}
            role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-activedescendant={items[i] ? `cmd-${items[i].id}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent text-ui-lg text-fg outline-none placeholder:text-muted" />
          <kbd className="rounded-md border border-line px-1.5 py-0.5 text-micro text-muted">Esc</kbd>
        </div>
        <ul id="cmd-list" ref={list} role="listbox" className="max-h-[50vh] overflow-y-auto p-2 scrollbar-thin">
          {!items.length && <li className="px-3 py-8 text-center text-ui text-muted">{t.shell.noResults}</li>}
          {groups.map(({ g, rows }) => (
            <li key={g} role="presentation">
              <p className="px-3 pb-1 pt-2 text-micro font-semibold uppercase tracking-[.12em] text-muted">{t.shell[g]}</p>
              <ul role="presentation">
                {rows.map((c) => {
                  idx++
                  const me = idx, active = me === i
                  return (
                    <li key={c.id} id={`cmd-${c.id}`} data-i={me} role="option" aria-selected={active} onMouseMove={() => setI(me)} onClick={() => exec(c)}
                      className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-3 text-ui ${active ? 'bg-brand/10 text-fg' : 'text-fg2'}`}>
                      <c.icon className={`h-4 w-4 shrink-0 ${active ? 'text-brand' : 'text-muted'}`} />
                      <span className="flex-1 truncate">{c.label}</span>
                      {active && <CornerDownLeft className="h-3.5 w-3.5 text-muted" aria-hidden />}
                    </li>
                  )
                })}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  )
}
