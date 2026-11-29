/**
 * PROTOTİP (müvəqqəti): Konsolun statistika bloku üçün 3 fərqli istiqamət + seçici.
 * Marşrut: /admin/prototypes/console-stats · Klaviş: 1–3, ←/→. Qalib seçiləndə bu qovluq silinir.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarClock, Check, Coins, Inbox, ShieldCheck, Users } from 'lucide-react'
import { t } from '../../../i18n/az'
import { loadConsole, type ConsoleData } from '../../../lib/account'
import { planInfo } from '../../../lib/roles'
import { PageHeader, Spinner } from '../../../components/ui'
import './proto-picker.css'

const C = t.acct.console
const DAY = 86_400_000
const money = (n: number) => `${n.toLocaleString('az-AZ', { maximumFractionDigits: 0 })} ₼`

interface Stats {
  users: number; new7: number; prev7: number; students: number; trainers: number; team: number
  trials: number; expired: number; licensed: number; expiring: number
  leads: number; month: number; prevMonth: number; total: number
}

function useStats(data: ConsoleData | null): Stats | null {
  return useMemo(() => {
    if (!data) return null
    const now = Date.now()
    const members = new Map(data.members.map((m) => [m.uid, m]))
    let students = 0, trainers = 0, trials = 0, expired = 0, licensed = 0, expiring = 0, new7 = 0, prev7 = 0
    for (const u of data.users) {
      const j = u.createdAt?.toDate().getTime() ?? 0
      if (j && now - j < 7 * DAY) new7++; else if (j && now - j < 14 * DAY) prev7++
      if (u.type === 'student') { students++; continue }
      trainers++
      const m = members.get(u.uid) ?? null
      const p = planInfo(m)
      if (!m) { expired++; continue }
      if (!p.selfServe) continue
      if (p.licensed && p.active) { licensed++; if (p.endsAt && p.endsAt.getTime() - now < 7 * DAY) expiring++ } else if (p.active) trials++; else expired++
    }
    const known = new Set(data.users.map((u) => u.uid))
    const team = data.members.filter((m) => !known.has(m.uid)).length
    const d = new Date(), y = d.getFullYear(), mo = d.getMonth()
    const sumWhere = (f: (x: Date) => boolean) => data.licenses.reduce((s, l) => (l.at && f(l.at.toDate()) ? s + (l.amount || 0) : s), 0)
    return {
      users: data.users.length, new7, prev7, students, trainers, team, trials, expired, licensed, expiring,
      leads: data.leads.filter((l) => l.status === 'new').length,
      month: sumWhere((x) => x.getFullYear() === y && x.getMonth() === mo),
      prevMonth: sumWhere((x) => (mo === 0 ? x.getFullYear() === y - 1 && x.getMonth() === 11 : x.getFullYear() === y && x.getMonth() === mo - 1)),
      total: data.licenses.reduce((s, l) => s + (l.amount || 0), 0),
    }
  }, [data])
}

function Delta({ now, prev, suffix = '' }: { now: number; prev: number; suffix?: string }) {
  if (!prev && !now) return null
  const up = now >= prev
  const I = up ? ArrowUpRight : ArrowDownRight
  return <span className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${up ? 'text-[#04855A]' : 'text-[#C8103D]'}`}><I className="h-3.5 w-3.5" />{now - prev >= 0 ? '+' : ''}{now - prev}{suffix}</span>
}

/* ───────── 1. QRUPLAR — mövzuya görə 3 blok: bir əsas rəqəm + kiçik sətirlər ───────── */
function Grouped({ s }: { s: Stats }) {
  const row = (label: string, v: number | string, opts: { tone?: 'warn' | 'good'; share?: number; color?: string } = {}) => (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-1.5">
      <span className="flex items-center gap-2 text-sm text-fg2">
        {opts.tone === 'warn' && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />}
        {opts.tone === 'good' && <span className="h-1.5 w-1.5 rounded-full bg-[#0FBF7F]" aria-hidden />}
        {label}
      </span>
      <b className={`text-sm tabular-nums ${opts.tone === 'warn' ? 'text-amber-700' : ''}`}>{v}</b>
      {opts.share != null && <span className="col-span-2 h-1 overflow-hidden rounded-full bg-panel-2"><i className="block h-full origin-left rounded-full" style={{ transform: `scaleX(${opts.share})`, background: opts.color }} /></span>}
    </li>
  )
  const pct = (n: number, d: number) => (d ? n / d : 0)
  return (
    <div className="mb-4 grid overflow-hidden rounded-[var(--radius)] border border-line bg-panel md:grid-cols-3 md:divide-x md:divide-line">
      <section className="p-5">
        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-muted"><span className="tile-red flex h-6 w-6 items-center justify-center rounded-lg"><Users className="h-3.5 w-3.5" /></span>İstifadəçilər</h3>
        <p className="flex items-baseline gap-2"><span className="font-display text-4xl font-black tabular-nums">{s.users}</span><span className="text-sm text-muted">{C.kpi.users.toLowerCase()}</span></p>
        <p className="mt-1 flex items-center gap-2 text-sm text-fg2">{C.kpi.new7}: <b className="tabular-nums text-fg">{s.new7}</b><Delta now={s.new7} prev={s.prev7} /></p>
        <ul className="mt-3 border-t border-line pt-2">
          {row(C.kpi.students, s.students, { share: pct(s.students, s.users), color: 'var(--play-blue-grad)' })}
          {row(C.kpi.trainers, s.trainers, { share: pct(s.trainers, s.users), color: 'var(--play-red-grad)' })}
          {s.team > 0 && row('Komanda üzvü', s.team)}
        </ul>
      </section>
      <section className="border-t border-line p-5 md:border-t-0">
        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-muted"><span className="tile-green flex h-6 w-6 items-center justify-center rounded-lg"><ShieldCheck className="h-3.5 w-3.5" /></span>Abunə</h3>
        <p className="flex items-baseline gap-2"><span className="font-display text-4xl font-black tabular-nums">{s.licensed}</span><span className="text-sm text-muted">{C.kpi.licensed.toLowerCase()}</span></p>
        <p className="mt-1 text-sm text-fg2">{C.kpi.trials}: <b className="tabular-nums text-fg">{s.trials}</b></p>
        <ul className="mt-3 border-t border-line pt-2">
          {row(C.revenue.expiring, s.expiring, { tone: s.expiring ? 'warn' : undefined })}
          {row(C.kpi.expired, s.expired, { tone: s.expired ? 'warn' : undefined })}
          {row('Lisenziyalı payı', `${Math.round(pct(s.licensed, s.trainers) * 100)}%`, { share: pct(s.licensed, s.trainers), color: 'var(--play-green-grad)' })}
        </ul>
      </section>
      <section className="border-t border-line p-5 md:border-t-0">
        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-muted"><span className="tile-yellow flex h-6 w-6 items-center justify-center rounded-lg"><Coins className="h-3.5 w-3.5" /></span>Gəlir və satış</h3>
        <p className="flex items-baseline gap-2"><span className="font-display text-4xl font-black tabular-nums">{money(s.month)}</span><span className="text-sm text-muted">bu ay</span></p>
        <p className="mt-1 flex items-center gap-2 text-sm text-fg2">Keçən ay: <b className="tabular-nums text-fg">{money(s.prevMonth)}</b></p>
        <ul className="mt-3 border-t border-line pt-2">
          {row(C.revenue.total, money(s.total))}
          {row(C.kpi.leads, s.leads, { tone: s.leads ? 'warn' : undefined })}
        </ul>
      </section>
    </div>
  )
}

/* ───────── 2. SIX ZOLAQ — bütün göstəricilər bir nazik zolaqda ───────── */
function Dense({ s }: { s: Stats }) {
  const groups: { title: string; items: { label: string; v: string | number; warn?: boolean; extra?: React.ReactNode }[] }[] = [
    { title: 'İstifadəçilər', items: [
      { label: C.kpi.users, v: s.users }, { label: C.kpi.new7, v: s.new7, extra: <Delta now={s.new7} prev={s.prev7} /> },
      { label: C.kpi.students, v: s.students }, { label: 'Təlimçi', v: s.trainers },
    ] },
    { title: 'Abunə', items: [
      { label: C.kpi.trials, v: s.trials }, { label: C.kpi.licensed, v: s.licensed },
      { label: C.revenue.expiring, v: s.expiring, warn: s.expiring > 0 }, { label: C.kpi.expired, v: s.expired, warn: s.expired > 0 },
    ] },
    { title: 'Gəlir', items: [
      { label: 'Bu ay', v: money(s.month) }, { label: C.revenue.total, v: money(s.total) }, { label: C.kpi.leads, v: s.leads, warn: s.leads > 0 },
    ] },
  ]
  return (
    <div className="mb-4 flex flex-wrap overflow-hidden rounded-[var(--radius)] border border-line bg-panel">
      {groups.map((g) => (
        <section key={g.title} className="flex min-w-0 flex-1 basis-[280px] flex-col border-b border-line px-4 py-3 last:border-b-0 lg:border-b-0 lg:border-r lg:last:border-r-0">
          <h3 className="mb-2 text-[11px] font-semibold text-muted">{g.title}</h3>
          <dl className="flex flex-wrap gap-x-4 gap-y-2">
            {g.items.map((it) => (
              <div key={it.label} className="min-w-0">
                <dt className="truncate text-[11px] text-muted">{it.label}</dt>
                <dd className={`flex items-center gap-1.5 text-lg font-bold tabular-nums leading-tight ${it.warn ? 'text-amber-700' : ''}`}>
                  {it.warn && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />}{it.v}{it.extra}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

/* ───────── 3. TƏRKİB + DİQQƏT — kimlərdən ibarətik + indi nə etməli ───────── */
function Composition({ s }: { s: Stats }) {
  const free = Math.max(0, s.trainers - s.trials - s.licensed - s.expired)
  const segs = [
    { label: C.kpi.students, n: s.students, bg: 'var(--play-blue-grad)' },
    { label: C.kpi.trials, n: s.trials, bg: 'var(--play-yellow-grad)' },
    { label: C.kpi.licensed, n: s.licensed, bg: 'var(--play-green-grad)' },
    { label: C.kpi.expired, n: s.expired, bg: 'var(--play-red-grad)' },
    { label: 'Digər təlimçi', n: free + s.team, bg: 'var(--panel-3)' },
  ].filter((x) => x.n > 0)
  const total = segs.reduce((a, x) => a + x.n, 0) || 1
  const todo = [
    { icon: Inbox, n: s.leads, text: (n: number) => `${n} yeni müraciət cavab gözləyir`, tone: 'tile-red' },
    { icon: CalendarClock, n: s.expiring, text: (n: number) => `${n} lisenziya 7 gün ərzində bitir`, tone: 'tile-yellow' },
    { icon: AlertTriangle, n: s.expired, text: (n: number) => `${n} təlimçinin sınağı/lisenziyası bitib`, tone: 'tile-yellow' },
  ].filter((x) => x.n > 0)
  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className="rounded-[var(--radius)] border border-line bg-panel p-5">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <p><span className="font-display text-4xl font-black tabular-nums">{s.users}</span> <span className="text-sm text-muted">{C.kpi.users.toLowerCase()}</span></p>
          <p className="flex items-center gap-2 pb-1 text-sm text-fg2">{C.kpi.new7}: <b className="tabular-nums text-fg">{s.new7}</b><Delta now={s.new7} prev={s.prev7} /></p>
          <p className="ml-auto pb-1 text-sm text-fg2">Bu ay <b className="text-fg tabular-nums">{money(s.month)}</b> · cəmi <b className="text-fg tabular-nums">{money(s.total)}</b></p>
        </div>
        <div className="mt-4 flex h-4 w-full overflow-hidden rounded-full bg-panel-2" role="img" aria-label={segs.map((x) => `${x.label} ${x.n}`).join(', ')}>
          {segs.map((x) => <span key={x.label} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(x.n / total) * 100}%`, background: x.bg }} />)}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {segs.map((x) => (
            <li key={x.label} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: x.bg }} aria-hidden />{x.label} <b className="tabular-nums">{x.n}</b><span className="text-muted tabular-nums">{Math.round((x.n / total) * 100)}%</span></li>
          ))}
        </ul>
      </section>
      <section className="rounded-[var(--radius)] border border-line bg-panel p-5">
        <h3 className="mb-3 text-sm font-semibold">İndi diqqət tələb edir</h3>
        {todo.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-fg2"><span className="tile-green flex h-7 w-7 items-center justify-center rounded-lg"><Check className="h-4 w-4" /></span>Hər şey qaydasındadır</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {todo.map((x) => (
              <li key={x.text(0)} className="flex items-center gap-3 rounded-xl bg-panel-2 px-3 py-2.5">
                <span className={`${x.tone} flex h-8 w-8 shrink-0 items-center justify-center rounded-lg`}><x.icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1 text-sm">{x.text(x.n)}</span>
                <a href="#users" className="text-sm font-semibold text-accent">Bax</a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

/* ───────── köhnə vəziyyət — müqayisə üçün ───────── */
function Current({ s }: { s: Stats }) {
  const items: [string, string | number][] = [[C.kpi.users, s.users], [C.kpi.new7, s.new7], [C.kpi.students, s.students], [C.kpi.trainers, s.trainers], [C.kpi.trials, s.trials], [C.kpi.expired, s.expired], [C.kpi.licensed, s.licensed], [C.kpi.leads, s.leads], [C.revenue.active, s.licensed], [C.revenue.month, money(s.month)], [C.revenue.total, money(s.total)], [C.revenue.expiring, s.expiring]]
  return (
    <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
      {items.map(([l, v]) => (
        <div key={l} className="card flex items-center gap-4 p-4"><span className="kpi-ico flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"><Users className="h-5 w-5" /></span><div><div className="font-display text-2xl font-black tabular-nums">{v}</div><div className="mt-1 text-xs font-semibold text-muted">{l}</div></div></div>
      ))}
    </div>
  )
}

const VARIANTS = [
  { name: 'Qruplar', C: Grouped },
  { name: 'Sıx zolaq', C: Dense },
  { name: 'Tərkib + diqqət', C: Composition },
  { name: 'İndiki', C: Current },
]

export default function ConsoleStatsProto() {
  const [data, setData] = useState<ConsoleData | null>(null)
  useEffect(() => { void loadConsole().then(setData).catch(() => setData(null)) }, [])
  const s = useStats(data)
  const [sp, setSp] = useSearchParams()
  const req = Number(sp.get('v'))
  const [cur, setCur] = useState(req >= 1 && req <= VARIANTS.length ? req - 1 : 0)
  const nav = useRef<HTMLElement>(null)
  const hl = useRef<HTMLSpanElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const [ready, setReady] = useState(false)
  const set = (i: number) => { if (i < 0 || i >= VARIANTS.length) return; setCur(i); setSp({ v: String(i + 1) }, { replace: true }) }
  useLayoutEffect(() => {
    const el = items.current[cur]
    if (el && hl.current) { hl.current.style.width = `${el.offsetWidth}px`; hl.current.style.transform = `translateX(${el.offsetLeft}px)` }
  }, [cur, s])
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true))); return () => cancelAnimationFrame(id) }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= VARIANTS.length) set(n - 1)
      else if (e.key === 'ArrowRight') set((cur + 1) % VARIANTS.length)
      else if (e.key === 'ArrowLeft') set((cur - 1 + VARIANTS.length) % VARIANTS.length)
    }
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  })
  const V = VARIANTS[cur].C
  return (
    <div className="mx-auto max-w-[1440px] p-4 pb-28 sm:p-8">
      <PageHeader title={C.title} sub={C.sub} />
      {!s ? <Spinner /> : <V key={cur} s={s} />}
      {/* kontekst: altdakı bölmələrin yeri (real səhifədə server vəziyyəti, ödənişlər, qrafiklər) */}
      <div className="grid gap-4 opacity-60 xl:grid-cols-[1.6fr_1fr]" aria-hidden>
        <div className="card h-40 p-5"><p className="font-semibold">{C.signups}</p></div>
        <div className="card h-40 p-5"><p className="font-semibold">{C.funnel}</p></div>
      </div>
      {createPortal(<nav ref={nav} className="proto-picker" aria-label="Prototype variants" data-ready={ready || undefined}>
        <span ref={hl} className="proto-picker-highlight" aria-hidden="true" />
        {VARIANTS.map((v, i) => (
          <button key={v.name} ref={(el) => { items.current[i] = el }} className="proto-picker-item" data-active={i === cur || undefined} aria-current={i === cur ? 'true' : undefined} onClick={() => set(i)}>{v.name}</button>
        ))}
      </nav>, document.body)}
    </div>
  )
}
