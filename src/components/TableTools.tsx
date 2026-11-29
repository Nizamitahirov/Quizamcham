/**
 * Cədvəllər üçün ortaq vasitə: axtarış + filtrlər + başlığa basaraq sıralama + nəticə sayı.
 * useTable — məlumatı süzür və sıralayır (klientdə; siyahılar yüzlərlə sətirdir); TableToolbar — üst panel; SortTh — sıralanan başlıq.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown, Search, X } from 'lucide-react'
import { t } from '../i18n/az'

export type SortDir = 'asc' | 'desc'
type Val = string | number | boolean | null | undefined
const norm = (s: string) => s.toLocaleLowerCase('az').normalize('NFKD').replace(/[̀-ͯ]/g, '')

export interface Table<T> { q: string; setQ: (v: string) => void; sort: [string, SortDir] | null; toggle: (k: string) => void; view: T[]; total: number }

export function useTable<T>(rows: T[] | null | undefined, o: {
  search?: (r: T) => (Val | Val[])
  sorters?: Record<string, (r: T) => Val>
  initial?: [string, SortDir]
  /** əlavə filtr (seçimlərdən) — true qaytaran sətirlər qalır */
  filter?: (r: T) => boolean
}): Table<T> {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<[string, SortDir] | null>(o.initial ?? null)
  const { search, sorters, filter } = o
  const view = useMemo(() => {
    let list = rows ?? []
    if (filter) list = list.filter(filter)
    const needle = norm(q.trim())
    if (needle && search) list = list.filter((r) => { const v = search(r); return norm((Array.isArray(v) ? v : [v]).filter((x) => x != null).join(' ')).includes(needle) })
    const get = sort && sorters?.[sort[0]]
    if (get) {
      const dir = sort![1] === 'asc' ? 1 : -1
      list = [...list].sort((a, b) => {
        const x = get(a), y = get(b)
        if (x == null && y == null) return 0
        if (x == null) return 1 // boşlar həmişə sonda
        if (y == null) return -1
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir
        return String(x).localeCompare(String(y), 'az', { numeric: true, sensitivity: 'base' }) * dir
      })
    }
    return list
  }, [rows, q, sort, search, sorters, filter])
  // eyni sütuna təkrar basış istiqaməti dəyişir; yeni sütun — rəqəm/tarix üçün azalan daha faydalıdır, mətn üçün artan
  const toggle = (k: string) => setSort((s) => (s && s[0] === k ? [k, s[1] === 'asc' ? 'desc' : 'asc'] : [k, typeof sorters?.[k]?.((rows ?? [])[0] as T) === 'number' ? 'desc' : 'asc']))
  return { q, setQ, sort, toggle, view, total: rows?.length ?? 0 }
}

export function SortTh<T>({ k, tb, children, className = 'p-3', align = 'left' }: { k: string; tb: Table<T>; children: ReactNode; className?: string; align?: 'left' | 'right' | 'center' }) {
  const on = tb.sort?.[0] === k
  const Icon = !on ? ChevronsUpDown : tb.sort![1] === 'asc' ? ArrowUp : ArrowDown
  return (
    <th className={className} aria-sort={on ? (tb.sort![1] === 'asc' ? 'ascending' : 'descending') : 'none'} style={{ textAlign: align }}>
      <button type="button" onClick={() => tb.toggle(k)} className={`inline-flex items-center gap-1 rounded-md font-[inherit] hover:text-fg ${on ? 'text-fg' : ''}`}>
        {children}<Icon className={`h-3.5 w-3.5 ${on ? '' : 'opacity-50'}`} aria-hidden />
      </button>
    </th>
  )
}

/** Üst panel: axtarış sahəsi, filtr seçimləri (children), nəticə sayı və "Sıfırla". */
export function TableToolbar<T>({ tb, placeholder, children, active, onReset, className = 'mb-4' }: { tb: Table<T>; placeholder?: string; children?: ReactNode; active?: boolean; onReset?: () => void; className?: string }) {
  const T = t.table
  const dirty = !!tb.q || !!active
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
        <span className="sr-only">{T.search}</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <input type="search" className="input pl-9" placeholder={placeholder ?? T.search} value={tb.q} onChange={(e) => tb.setQ(e.target.value)} />
      </label>
      {children}
      <span className="chip chip-muted tabular" aria-live="polite">{T.results(tb.view.length, tb.total)}</span>
      {dirty && <button type="button" className="btn btn-ghost-dark btn-sm" onClick={() => { tb.setQ(''); onReset?.() }}><X />{T.reset}</button>}
    </div>
  )
}

/** Kiçik seçim filtri (toolbar üçün). */
export function FilterSelect<V extends string>({ label, value, onChange, options }: { label: string; value: V; onChange: (v: V) => void; options: { value: V; label: string }[] }) {
  return (
    <label className="min-w-0">
      <span className="sr-only">{label}</span>
      <select className="input w-auto min-w-[9rem] py-1.5" value={value} onChange={(e) => onChange(e.target.value as V)} aria-label={label}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

/** Süzgəcdən sonra heç nə qalmayanda. */
export function NoMatches({ onReset }: { onReset?: () => void }) {
  return <p className="card p-8 text-center text-muted">{t.table.none}{onReset && <> · <button type="button" className="font-semibold text-accent underline-offset-4 hover:underline" onClick={onReset}>{t.table.reset}</button></>}</p>
}
