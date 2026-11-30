/**
 * PROTOTİP (müvəqqəti): Panel + qabıq — istifadəçinin göndərdiyi 3 nümunəyə görə 3 istiqamət.
 * 1 Yumşaq (Coursue) · 2 Gecə (Stakent) · 3 Şüşə (SugarCRM). Real məlumat; klaviş 1–3.
 * Qalib seçiləndə istehsal qabığına və Panelə köçürülür, bu fayl silinir.
 */
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useOutletContext } from 'react-router-dom'
import type { Timestamp } from 'firebase/firestore'
import {
  ArrowRight, ArrowUpRight, BarChart3, Bell, BookOpen, Bot, CalendarDays, ChevronRight, Gamepad2, GraduationCap, History, LayoutDashboard,
  ListChecks, LogOut, Mail, MoreHorizontal, Play, Plus, Search, Settings, Share2, Sparkles, Star, Target, UserRound, Users,
} from 'lucide-react'
import { listGames, listQuizzes, loadProfile } from '../../../firebase/db'
import type { AdminState } from '../../../firebase/auth'
import { orgGamesScope, orgScope, scopeUid, visibleGames } from '../../../lib/access'
import { fmtDateTime } from '../../../lib/format'
import { Logo } from '../../../components/Brand'
import { PLAY, Shape } from '../../../components/PlayShapes'
import type { GameStats, Phase } from '../../../types'
import { ProtoPicker, useVariant } from './ProtoPicker'

type G = { id: string; hostUid?: string; orgId?: string; title?: string; pin?: string; playerCount?: number; phase?: Phase; createdAt?: Timestamp; stats?: GameStats | null }
type Q = { id: string; title: string; count: number; coverEmoji?: string; coverColor?: string; updatedAt?: Timestamp }

const NAV = [
  { icon: LayoutDashboard, label: 'Panel' }, { icon: ListChecks, label: 'Quizlər' }, { icon: History, label: 'Oyunlar' },
  { icon: GraduationCap, label: 'Siniflər' }, { icon: BookOpen, label: 'Kurslar' }, { icon: BarChart3, label: 'Analitika' },
]

function useData() {
  const admin = useOutletContext<AdminState>()
  const [quizzes, setQ] = useState<Q[] | null>(null)
  const [games, setG] = useState<G[] | null>(null)
  const [name, setName] = useState('')
  useEffect(() => {
    void listQuizzes(scopeUid(admin), admin.perms.library, orgScope(admin)).then((q) => setQ(q as unknown as Q[])).catch(() => setQ([]))
    void listGames(200, scopeUid(admin), orgGamesScope(admin)).then((g) => setG(visibleGames(admin, g as G[]))).catch(() => setG([]))
    if (admin.user) void loadProfile(admin.user.uid).then((p) => setName(p?.name ?? '')).catch(() => {})
  }, [admin])
  const first = (name || admin.user?.displayName || admin.user?.email?.split('@')[0] || '').split(' ')[0]
  const gs = useMemo(() => games ?? [], [games])
  const players = gs.reduce((s, g) => s + (g.playerCount ?? 0), 0)
  const acc = gs.filter((g) => g.stats?.avgAccuracy != null)
  const accuracy = acc.length ? Math.round((acc.reduce((s, g) => s + (g.stats!.avgAccuracy ?? 0), 0) / acc.length) * 100) : 0
  // son 6 həftə: həftə başına oyun sayı
  const weeks = useMemo(() => {
    const now = Date.now(), W = 7 * 86_400_000
    return Array.from({ length: 6 }, (_, i) => {
      const end = now - (5 - i) * W, start = end - W
      return { label: new Date(start).toLocaleDateString('az-AZ', { day: 'numeric', month: 'short' }), n: gs.filter((g) => { const t = g.createdAt?.toMillis() ?? 0; return t >= start && t < end }).length }
    })
  }, [gs])
  const plan = admin.plan
  const daysLeft = plan.endsAt ? Math.max(0, Math.ceil((plan.endsAt.getTime() - Date.now()) / 86_400_000)) : null
  return { admin, quizzes: quizzes ?? [], games: gs, loading: !quizzes || !games, first, players, accuracy, weeks, plan, daysLeft, initials: (name || first || 'J').split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase() }
}
type D = ReturnType<typeof useData>

const statusChip = (p?: Phase) => (p === 'finished' ? 'Bitib' : 'Canlı')

/* ═════════ 1. YUMŞAQ — Coursue: açıq boz-yasəmən fon, iri radius ağ kartlar, banner, sağ panel ═════════ */
function Soft({ d }: { d: D }) {
  const max = Math.max(1, ...d.weeks.map((w) => w.n))
  const ring = d.accuracy / 100
  return (
    <div className="min-h-dvh bg-[#E9E9EF] p-0 text-[#16161A] lg:p-6">
      <div className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-[1400px] overflow-hidden bg-[#F6F6FA] lg:rounded-[28px] lg:shadow-[0_30px_60px_-30px_rgba(22,22,26,.25)]">
        <aside className="hidden w-60 shrink-0 flex-col bg-[#fff] px-5 py-7 lg:flex">
          <div className="mb-9 px-2"><Logo size={28} /></div>
          <p className="mb-2 px-2 text-[11px] font-semibold text-[#9A9AA6]">Ümumi</p>
          <nav className="flex flex-col gap-1">
            {NAV.map((n, i) => (
              <a key={n.label} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] ${i === 0 ? 'font-semibold text-[#16161A]' : 'text-[#5B5B66] hover:bg-[#F4F4F8]'}`}>
                <n.icon className={`h-5 w-5 ${i === 0 ? 'text-[#F2301F]' : ''}`} />{n.label}
              </a>
            ))}
          </nav>
          <p className="mb-2 mt-8 px-2 text-[11px] font-semibold text-[#9A9AA6]">Son quizlər</p>
          <ul className="flex flex-col gap-3 px-2">
            {d.quizzes.slice(0, 3).map((q) => (
              <li key={q.id} className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full text-lg" style={{ background: `${q.coverColor ?? '#F2301F'}22` }}>{q.coverEmoji ?? '🎯'}</span>
                <span className="min-w-0"><b className="block truncate text-sm font-semibold">{q.title}</b><span className="text-xs text-[#9A9AA6]">{q.count} sual</span></span></li>
            ))}
          </ul>
          <div className="mt-auto flex flex-col gap-1 pt-6">
            <a className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-[#5B5B66]"><Settings className="h-5 w-5" />Ayarlar</a>
            <a className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-[#F2301F]"><LogOut className="h-5 w-5" />Çıxış</a>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:py-7">
          <div className="mb-6 flex items-center gap-3">
            <label className="flex h-12 flex-1 items-center gap-3 rounded-full border border-[#E4E4EC] bg-[#fff] px-5 text-sm text-[#9A9AA6]"><Search className="h-4 w-4" />Quiz, oyun və ya şagird axtar…</label>
            <button className="hidden h-12 w-12 items-center justify-center rounded-full border border-[#E4E4EC] bg-[#fff] sm:flex"><Mail className="h-4 w-4" /></button>
            <button className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#E4E4EC] bg-[#fff]"><Bell className="h-4 w-4" /><i className="absolute right-3 top-3 h-2 w-2 rounded-full bg-[#F2301F]" /></button>
          </div>

          <section className="relative overflow-hidden rounded-[24px] p-7 text-[#fff] sm:p-9" style={{ background: 'var(--grad)' }}>
            <Sparkles className="absolute right-10 top-6 h-24 w-24 text-[#fff]/15" strokeWidth={1} />
            <Shape kind="dia" size={120} color="rgba(255,255,255,.08)" className="absolute -bottom-6 right-40" />
            <p className="text-xs font-semibold tracking-[.18em] text-[#fff]/80">CANLI QUIZ</p>
            <h1 className="mt-2 max-w-lg text-3xl font-bold leading-tight text-[#fff] sm:text-4xl">Növbəti təliminizi canlı yarışa çevirin</h1>
            <button className="mt-6 inline-flex items-center gap-3 rounded-full bg-[#16161A] py-2 pl-5 pr-2 text-sm font-semibold text-[#fff]">Yeni quiz <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#fff] text-[#16161A]"><ArrowRight className="h-4 w-4" /></span></button>
          </section>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {[{ l: 'Quiz', v: d.quizzes.length, i: ListChecks }, { l: 'Oyun', v: d.games.length, i: Gamepad2 }, { l: 'İştirakçı', v: d.players, i: Users }].map((k, i) => (
              <div key={k.l} className="flex items-center gap-4 rounded-[20px] bg-[#fff] p-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${PLAY[i].color} 14%, white)`, color: PLAY[i].color }}><k.i className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><span className="block text-xs text-[#9A9AA6]">Cəmi</span><b className="text-lg">{k.v} {k.l.toLowerCase()}</b></span>
                <MoreHorizontal className="h-4 w-4 text-[#9A9AA6]" />
              </div>
            ))}
          </div>

          <div className="mb-3 mt-7 flex items-center justify-between"><h2 className="text-xl font-semibold">Quizlərim</h2><span className="flex gap-2"><button className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E4EC] bg-[#fff]"><ChevronRight className="h-4 w-4 rotate-180" /></button><button className="flex h-9 w-9 items-center justify-center rounded-full text-[#fff]" style={{ background: 'var(--grad)' }}><ChevronRight className="h-4 w-4" /></button></span></div>
          <div className="grid gap-4 rounded-[24px] bg-[#fff] p-4 sm:grid-cols-3">
            {(d.quizzes.length ? d.quizzes : [{ id: 'x', title: 'İlk quizinizi yaradın', count: 0 } as Q]).slice(0, 3).map((q, i) => (
              <article key={q.id}>
                <div className="flex aspect-[16/10] items-center justify-center rounded-2xl text-5xl" style={{ background: PLAY[i % 4].bg }}>{q.coverEmoji ?? '🎯'}</div>
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, ${PLAY[i % 4].color} 12%, white)`, color: PLAY[i % 4].color }}><Shape kind={PLAY[i % 4].kind} size={9} color={PLAY[i % 4].color} />{q.count} SUAL</span>
                <h3 className="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug">{q.title}</h3>
                <div className="mt-3 h-1 rounded-full bg-[#EEEEF4]"><i className="block h-full rounded-full" style={{ width: `${30 + i * 20}%`, background: 'var(--grad)' }} /></div>
                <button className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#F2301F]"><Play className="h-4 w-4 fill-current" />Oyunu başlat</button>
              </article>
            ))}
          </div>

          <div className="mb-3 mt-7 flex items-center justify-between"><h2 className="text-xl font-semibold">Son oyunlar</h2><a className="text-sm font-semibold text-[#F2301F] underline-offset-4">Hamısı</a></div>
          <div className="overflow-hidden rounded-[24px] bg-[#fff]">
            <div className="grid grid-cols-[1.4fr_1fr_.6fr_auto] gap-3 border-b border-[#EEEEF4] px-5 py-3 text-[11px] font-semibold text-[#9A9AA6]"><span>QUIZ</span><span>TARİX</span><span>İŞTİRAKÇI</span><span /></div>
            {d.games.slice(0, 4).map((g) => (
              <div key={g.id} className="grid grid-cols-[1.4fr_1fr_.6fr_auto] items-center gap-3 border-b border-dashed border-[#EEEEF4] px-5 py-3 text-sm last:border-0">
                <b className="truncate font-semibold">{g.title}</b><span className="text-[#5B5B66]">{g.createdAt ? fmtDateTime(g.createdAt.toDate()) : ''}</span><span>{g.playerCount ?? 0}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E4E4EC] text-[#5B5B66]"><ArrowUpRight className="h-4 w-4" /></span>
              </div>
            ))}
            {d.games.length === 0 && <p className="p-6 text-center text-sm text-[#9A9AA6]">Hələ oyun yoxdur</p>}
          </div>
        </main>

        <aside className="hidden w-[300px] shrink-0 flex-col gap-5 bg-[#fff] px-5 py-7 xl:flex">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Statistika</h2><MoreHorizontal className="h-4 w-4 text-[#9A9AA6]" /></div>
          <div className="flex flex-col items-center text-center">
            <div className="relative h-36 w-36">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90"><circle cx="50" cy="50" r="46" fill="none" stroke="#EEEEF4" strokeWidth="3" /><circle cx="50" cy="50" r="46" fill="none" stroke="#F2301F" strokeWidth="3" strokeLinecap="round" strokeDasharray={289} strokeDashoffset={289 * (1 - ring)} /></svg>
              <span className="absolute inset-3 flex items-center justify-center rounded-full text-3xl font-bold text-[#fff]" style={{ background: 'var(--grad)' }}>{d.initials}</span>
              <span className="absolute -right-1 top-3 rounded-full px-2 py-0.5 text-[11px] font-bold text-[#fff]" style={{ background: 'var(--grad)' }}>{d.accuracy}%</span>
            </div>
            <p className="mt-4 text-lg font-semibold">Sabahınız xeyir, {d.first} 🔥</p>
            <p className="text-xs text-[#9A9AA6]">Orta dəqiqlik — iştirakçıların düzgün cavab payı</p>
          </div>
          <div className="rounded-[20px] bg-[#F6F6FA] p-4">
            <div className="flex h-36 items-end gap-2">
              {d.weeks.map((w, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <span className="w-full rounded-lg" style={{ height: `${Math.max(8, (w.n / max) * 110)}px`, background: w.n === max && w.n > 0 ? 'var(--grad)' : '#FFD9CF' }} />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-[#9A9AA6]"><span>{d.weeks[0].label}</span><span>{d.weeks[5].label}</span></div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Tez əməliyyatlar</h3><Plus className="h-4 w-4 text-[#9A9AA6]" /></div>
            <div className="flex flex-col gap-2 rounded-[20px] bg-[#F6F6FA] p-3">
              {[{ i: Bot, t: 'AI ilə quiz', c: 0 }, { i: Sparkles, t: 'Şablondan başla', c: 1 }, { i: Users, t: 'Sinif yarat', c: 3 }].map((x) => (
                <button key={x.t} className="flex items-center gap-3 rounded-xl bg-[#fff] px-3 py-2.5 text-sm font-semibold"><span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: PLAY[x.c].bg, color: '#fff' }}><x.i className="h-4 w-4" /></span>{x.t}<ChevronRight className="ml-auto h-4 w-4 text-[#9A9AA6]" /></button>
              ))}
            </div>
          </div>
        </aside>
      </div>
      {/* telefon: həb formalı alt menyu */}
      <nav className="fixed inset-x-4 bottom-4 z-10 flex items-center justify-between rounded-full bg-[#fff] p-2 shadow-[0_10px_30px_-10px_rgba(22,22,26,.3)] lg:hidden">
        <span className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-[#fff]" style={{ background: 'var(--grad)' }}><LayoutDashboard className="h-4 w-4" />Panel</span>
        {[ListChecks, History, GraduationCap, UserRound].map((I, i) => <span key={i} className="flex h-10 w-10 items-center justify-center text-[#5B5B66]"><I className="h-5 w-5" /></span>)}
      </nav>
    </div>
  )
}

/* ═════════ 2. GECƏ — Stakent: tünd parlaq kartlar, iri rəqəmlər, mini qrafiklər ═════════ */
function Spark({ pts, color }: { pts: number[]; color: string }) {
  const max = Math.max(1, ...pts), w = 200, h = 60
  const xy = pts.map((p, i) => [(i / (pts.length - 1)) * w, h - (p / max) * (h - 8) - 4])
  const path = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full" preserveAspectRatio="none" aria-hidden>
      <defs><linearGradient id={`sg${color}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${path} L${w},${h} L0,${h} Z`} fill={`url(#sg${color})`} />
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
function Night({ d }: { d: D }) {
  const series = d.weeks.map((w) => w.n)
  const kpis = [
    { l: 'Oyunlar', v: d.games.length, s: series, c: '#FF7A00', icon: Gamepad2 },
    { l: 'İştirakçılar', v: d.players, s: series.map((x, i) => x * (2 + i)), c: '#8B7CFF', icon: Users },
    { l: 'Orta dəqiqlik', v: `${d.accuracy}%`, s: [40, 52, 48, 61, 58, d.accuracy || 60], c: '#2EE6A6', icon: Target },
  ]
  return (
    <div className="theme-dark min-h-dvh bg-[#08080C] text-[#F2F2F6]">
      <div className="mx-auto flex min-h-dvh max-w-[1440px]">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-[#fff]/[.06] p-5 lg:flex">
          <div className="mb-6 flex items-center justify-between"><Logo size={26} /><span className="rounded-md bg-[#fff]/[.06] px-2 py-0.5 text-[10px] font-semibold text-[#fff]/60">{d.plan.tier.toUpperCase()}</span></div>
          <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#fff]/[.04] p-1 text-sm"><span className="rounded-lg bg-[#fff]/[.08] py-1.5 text-center font-semibold">Təlim</span><span className="py-1.5 text-center text-[#fff]/50">Tədris</span></div>
          <nav className="flex flex-col gap-0.5">
            {NAV.map((n, i) => <a key={n.label} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${i === 0 ? 'bg-[#fff]/[.07] font-semibold' : 'text-[#fff]/55 hover:text-[#fff]'}`}><n.icon className="h-4 w-4" />{n.label}</a>)}
          </nav>
          <p className="mb-2 mt-7 flex items-center justify-between px-3 text-xs font-semibold text-[#fff]/50">Aktiv quizlər <span className="rounded bg-[#fff]/[.08] px-1.5">{d.quizzes.length}</span></p>
          <ul className="flex flex-col gap-3 px-3">
            {d.quizzes.slice(0, 4).map((q, i) => (
              <li key={q.id} className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg text-[#fff]" style={{ background: PLAY[i % 4].bg }}><Shape kind={PLAY[i % 4].kind} size={12} color="#fff" /></span><span className="min-w-0"><b className="block truncate text-xs font-semibold text-[#B9A8FF]">{q.title}</b><span className="text-xs text-[#fff]/60">{q.count} sual</span></span></li>
            ))}
          </ul>
          <div className="mt-auto rounded-xl border border-[#fff]/[.08] bg-[#fff]/[.03] p-3 text-xs"><b className="flex items-center gap-1.5 text-sm"><Sparkles className="h-4 w-4 text-[#FF7A00]" />Pro-nu aktivləşdir</b><span className="text-[#fff]/50">{d.daysLeft != null ? `${d.daysLeft} gün qalıb` : 'Bütün imkanlar'}</span></div>
        </aside>
        <main className="min-w-0 flex-1 p-5 sm:p-8">
          <div className="mb-8 flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold" style={{ background: 'var(--grad)' }}>{d.initials}</span><span><span className="block text-[11px] text-[#fff]/50">Təlimçi</span><b className="text-sm">{d.first}</b></span></span>
            <button className="rounded-lg bg-[#B9A8FF] px-3.5 py-2 text-sm font-semibold text-[#120E2B]">+ Yeni quiz</button>
            <span className="ml-auto flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#fff]/[.08]"><Bell className="h-4 w-4" /></span><span className="flex h-9 items-center gap-2 rounded-lg border border-[#fff]/[.08] px-3 text-sm text-[#fff]/50"><Search className="h-4 w-4" />Axtar…</span></span>
          </div>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
            <section>
              <p className="flex items-center gap-2 text-xs text-[#fff]/50">Son 6 həftə <span className="rounded bg-[#fff]/[.06] px-1.5 py-0.5">{d.games.length} oyun</span></p>
              <h1 className="mb-5 mt-1 text-3xl font-semibold tracking-tight">Göstəricilər</h1>
              <div className="grid gap-4 md:grid-cols-3">
                {kpis.map((k) => (
                  <div key={k.l} className="rounded-2xl border border-[#fff]/[.07] bg-gradient-to-b from-[#fff]/[.05] to-[#fff]/[.01] p-4">
                    <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `${k.c}22`, color: k.c }}><k.icon className="h-4 w-4" /></span><span className="text-sm text-[#fff]/70">{k.l}</span><ArrowUpRight className="ml-auto h-4 w-4 text-[#fff]/40" /></div>
                    <p className="mt-4 text-[11px] text-[#fff]/45">Cəmi</p>
                    <p className="text-4xl font-semibold tabular-nums tracking-tight">{k.v}</p>
                    <Spark pts={k.s} color={k.c} />
                  </div>
                ))}
              </div>
            </section>
            <section className="relative overflow-hidden rounded-2xl border border-[#fff]/[.08] p-5" style={{ background: 'linear-gradient(160deg, #1A1030 0%, #2A1240 50%, #FF4A1F55 130%)' }}>
              <span className="float-right rounded-md bg-[#B9A8FF] px-2 py-0.5 text-[11px] font-semibold text-[#120E2B]">Yeni</span>
              <Logo size={22} />
              <h2 className="mt-6 text-2xl font-semibold">AI ilə quiz</h2>
              <p className="mt-1 text-sm text-[#fff]/60">Mövzu və ya PDF verin — suallar bir dəqiqəyə hazırdır.</p>
              <button className="mt-6 w-full rounded-xl bg-[#B9A8FF] py-2.5 text-sm font-semibold text-[#120E2B]">AI ilə yarat</button>
              <button className="mt-2 w-full rounded-xl border border-[#fff]/[.12] py-2.5 text-sm text-[#fff]/80">Şablondan başla</button>
            </section>
          </div>
          <section className="mt-6 rounded-2xl border border-[#fff]/[.07] bg-[#fff]/[.02] p-5">
            <div className="mb-4 flex items-center"><h2 className="font-semibold">Son oyunlar</h2><span className="ml-auto flex gap-1.5 text-[#fff]/50"><BarChart3 className="h-4 w-4" /><Plus className="h-4 w-4" /></span></div>
            {d.games.length === 0 ? <p className="text-sm text-[#fff]/50">Hələ oyun yoxdur</p> : (
              <div className="grid gap-3 md:grid-cols-2">
                {d.games.slice(0, 4).map((g) => (
                  <div key={g.id} className="flex items-center gap-4 rounded-xl border border-[#fff]/[.06] bg-black/30 p-4">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: 'var(--grad)' }}><Gamepad2 className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1"><b className="block truncate">{g.title}</b><span className="text-xs text-[#fff]/50">{g.createdAt ? fmtDateTime(g.createdAt.toDate()) : ''} · PIN {g.pin}</span></span>
                    <span className="text-right"><b className="block text-2xl tabular-nums">{g.playerCount ?? 0}</b><span className="text-[11px] text-[#fff]/45">iştirakçı</span></span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  )
}

/* ═════════ 3. ŞÜŞƏ — SugarCRM: boz şüşə fon, yuxarıda həb menyu, dairəvi ikon düymələr, axın lövhəsi ═════════ */
function Glass({ d }: { d: D }) {
  const icon = 'flex h-11 w-11 items-center justify-center rounded-full border border-[#fff]/70 bg-[#fff]/60 text-[#2A2A33] backdrop-blur'
  const cols = [
    { t: 'Hazırla', items: d.quizzes.filter((q) => q.count === 0).slice(0, 3).map((q) => q.title), empty: 'Boş quiz yoxdur', add: true },
    { t: 'Hazırdır', items: d.quizzes.filter((q) => q.count > 0).slice(0, 4).map((q) => `${q.title} · ${q.count} sual`) },
    { t: 'Canlı / son oyunlar', items: d.games.slice(0, 4).map((g) => `${g.title} · ${g.playerCount ?? 0} nəfər`) },
  ]
  return (
    <div className="min-h-dvh overflow-x-clip text-[#16161A]" style={{ background: 'linear-gradient(160deg, #ECEDF2 0%, #DADCE6 55%, #CDD3E3 100%)' }}>
      <header className="mx-auto flex max-w-[1440px] items-center gap-4 px-5 py-5 sm:px-8">
        <Logo size={28} />
        <nav className="mx-auto hidden items-center gap-1 rounded-full bg-[#fff]/50 p-1 backdrop-blur md:flex">
          {NAV.map((n, i) => <span key={n.label} className={`rounded-full px-4 py-2 text-sm ${i === 0 ? 'bg-[#16161A] font-semibold text-[#fff]' : 'text-[#3D3D47]'}`}>{n.label}</span>)}
        </nav>
        <span className="flex gap-2"><span className={icon}><Search className="h-4 w-4" /></span><span className={`${icon} relative`}><Bell className="h-4 w-4" /><i className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#F2301F]" /></span><span className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-[#fff]" style={{ background: 'var(--grad)' }}>{d.initials}</span></span>
      </header>
      <div className="mx-auto flex max-w-[1440px] gap-5 px-5 pb-10 sm:px-8">
        <aside className="hidden flex-col items-center gap-3 lg:flex">
          {[Plus, Share2, Star, CalendarDays, Mail].map((I, i) => <span key={i} className={icon}><I className="h-4 w-4" /></span>)}
          <span className="mt-6 flex h-11 w-11 items-center justify-center rounded-full bg-[#16161A] text-[#fff]"><Settings className="h-4 w-4" /></span>
        </aside>
        <main className="min-w-0 flex-1">
          <h1 className="mb-5 text-4xl font-semibold tracking-tight">Salam, {d.first}</h1>
          <section className="rounded-[32px] border border-[#fff]/70 bg-[#fff]/45 p-5 backdrop-blur-xl sm:p-6">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold">Quiz axını</h2>
              <span className="mx-auto hidden -space-x-2 sm:flex">{d.games.slice(0, 6).map((g, i) => <span key={g.id} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#fff] text-xs font-bold text-[#fff]" style={{ background: PLAY[i % 4].bg }}>{g.playerCount ?? 0}</span>)}</span>
              <span className="ml-auto flex gap-2"><span className={icon}><Plus className="h-4 w-4" /></span><span className={icon}><Share2 className="h-4 w-4" /></span><span className={icon}><CalendarDays className="h-4 w-4" /></span></span>
            </div>
            <div className="grid gap-4 md:grid-cols-[1fr_1fr_1fr_.9fr]">
              {cols.map((c, ci) => (
                <div key={c.t} className="flex min-w-0 flex-col">
                  <div className="flex flex-1 flex-col gap-2 rounded-[24px] bg-[#fff]/80 p-3">
                    {c.items.length === 0 && <p className="p-3 text-sm text-[#6B6B76]">{c.empty ?? '—'}</p>}
                    {c.items.map((x, i) => (
                      <div key={x + i} className="flex items-center gap-3 rounded-2xl px-2 py-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#fff]" style={{ background: PLAY[(ci + i) % 4].bg }}><Shape kind={PLAY[(ci + i) % 4].kind} size={12} color="#fff" /></span>
                        <span className="min-w-0 flex-1 truncate text-sm">{x}</span>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E2E3EA]"><ChevronRight className="h-4 w-4" /></span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-center text-sm text-[#3D3D47]">{c.t}</p>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-3 content-start">
                {[{ t: 'Yeni quiz', dark: true }, { t: 'AI ilə' }, { t: 'Şablon' }, { t: 'Sinif' }].map((b) => (
                  <span key={b.t} className={`flex aspect-[1.1] items-start rounded-[22px] p-4 text-sm font-semibold ${b.dark ? 'bg-[#16161A] text-[#fff]' : 'bg-[#fff]/80'}`}>{b.t}</span>
                ))}
              </div>
            </div>
          </section>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <section className="rounded-[32px] border border-[#fff]/70 bg-[#fff]/45 p-6 backdrop-blur-xl">
              <h2 className="mb-4 text-lg font-semibold">Son oyunlar</h2>
              <div className="grid grid-cols-[1fr_auto_auto] gap-x-5 gap-y-3 text-sm">
                <span className="text-[#6B6B76]">Quiz</span><span className="text-[#6B6B76]">Status</span><span className="text-[#6B6B76]">İştirakçı</span>
                {d.games.slice(0, 5).map((g) => [
                  <b key={g.id + 'a'} className="truncate font-medium">{g.title}</b>,
                  <span key={g.id + 'b'} className={`rounded-full px-3 py-0.5 text-xs font-semibold text-[#fff] ${g.phase === 'finished' ? 'bg-[#7C8BD6]' : 'bg-[#E26A6A]'}`}>{statusChip(g.phase)}</span>,
                  <span key={g.id + 'c'} className="tabular-nums">{g.playerCount ?? 0}</span>,
                ])}
              </div>
            </section>
            <section className="rounded-[32px] border border-[#fff]/70 bg-[#fff]/45 p-6 backdrop-blur-xl">
              <h2 className="mb-4 text-lg font-semibold">Ümumi mənzərə</h2>
              <div className="flex items-end justify-around gap-6">
                {[{ l: 'Oyun', v: d.games.length, c: '#7C8BD6' }, { l: 'İştirakçı', v: d.players, c: '#E26A6A' }, { l: 'Dəqiqlik', v: `${d.accuracy}%`, c: '#16161A' }].map((x) => (
                  <div key={x.l} className="flex flex-col items-center gap-2">
                    <span className="flex h-28 w-28 items-center justify-center rounded-full border-[14px] text-xl font-bold" style={{ borderColor: x.c }}>{x.v}</span>
                    <span className="text-sm text-[#3D3D47]">{x.l}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  )
}

const VARIANTS = [{ name: 'Yumşaq', C: Soft, top: true }, { name: 'Gecə', C: Night, top: false }, { name: 'Şüşə', C: Glass, top: false }]

export default function DashboardProto() {
  const d = useData()
  const [cur, set] = useVariant(VARIANTS.length)
  const V = VARIANTS[cur].C
  // tam ekran: istehsal qabığının üstündən (hər variantın öz qabığı var)
  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-auto">
      {d.loading ? <div className="flex h-dvh items-center justify-center bg-[#F6F6FA]"><Link to="/admin" className="text-sm">…</Link></div> : <V key={cur} d={d} />}
      <ProtoPicker names={VARIANTS.map((v) => v.name)} cur={cur} set={set} top={VARIANTS[cur].top} />
    </div>, document.body)
}
