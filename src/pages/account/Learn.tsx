import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Layers, Play, Search, Star } from 'lucide-react'
import { listCatalog, myAttempts, myPlays, ratingStats, useAccount, type Attempt, type CatalogItem } from '../../lib/account'
import { fmtDateTime } from '../../lib/format'
import { catLabel, t } from '../../i18n/az'
import { Spinner } from '../../components/ui'
import { EmptyState, PctBadge, Segmented } from '../../components/kit'
import { Fx, type FxName } from '../../components/Fx'
import { SectionTitle, StudentShell } from '../../components/StudentShell'
import { MyClasses } from './MyClasses'
import { myCourses, type Course } from '../../lib/classes'

import { computeGamify, type BadgeId, type Gamify } from '../../lib/gamify'

const A = t.acct
const L2 = t.learn2
const R = t.arena
const pct = (a: Pick<Attempt, 'correct' | 'total'>) => (a.total ? Math.round((a.correct / a.total) * 100) : 0)

/** Tələbə portalı: irəliləyiş, siniflər, ictimai kataloq və tarixçə. */
export default function Learn() {
  const { loading, user, profile } = useAccount()
  const [items, setItems] = useState<CatalogItem[] | null>(null)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [q, setQ] = useState('')
  const [tag, setTag] = useState('')
  const [level, setLevel] = useState('')
  const [plays, setPlays] = useState<Awaited<ReturnType<typeof myPlays>>>([])
  const [ratings, setRatings] = useState<Map<string, { avg: number; count: number }>>(new Map())
  const [sort, setSort] = useState<'new' | 'top'>('new')
  useEffect(() => {
    if (!user) return
    void listCatalog().then(setItems).catch(() => setItems([]))
    void myAttempts(user.uid).then(setAttempts).catch(() => {})
    void myPlays(user.uid).then(setPlays).catch(() => {})
    void ratingStats().then(setRatings).catch(() => {})
  }, [user])
  const tags = useMemo(() => [...new Set((items ?? []).map((i) => i.category).filter(Boolean) as string[])].slice(0, 12), [items])
  const shown0 = useMemo(() => (items ?? []).filter((i) => (!tag || i.category === tag) && (!level || (i.level ?? 'medium') === level) && (!q || `${i.title} ${i.description ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [items, q, tag, level])
  const shown = useMemo(() => (sort === 'top' ? [...shown0].sort((a, b) => (ratings.get(b.id)?.avg ?? 0) - (ratings.get(a.id)?.avg ?? 0)) : shown0), [shown0, sort, ratings])
  const best = useMemo(() => { const m = new Map<string, number>(); attempts.forEach((a) => m.set(a.quizId, Math.max(m.get(a.quizId) ?? 0, pct(a)))); return m }, [attempts])
  const g = useMemo(() => computeGamify(attempts, plays), [attempts, plays])

  // sinif linki (?join=KOD) giriş/qeydiyyatdan sonra da itməsin
  try { const j = new URLSearchParams(location.search).get('join'); if (j) sessionStorage.setItem('jabr.join', j) } catch { /* noop */ }
  if (loading) return <div className="theme-dark arena flex min-h-dvh items-center justify-center"><Spinner /></div>
  if (!user) return <Navigate to={`/start?next=${encodeURIComponent('/learn' + location.search)}`} replace />
  if (!profile?.onboarded) return <Navigate to="/onboarding" replace />

  const last = attempts[0]
  const lastBest = last ? best.get(last.quizId) ?? pct(last) : 0
  return (
    <StudentShell>
      <Hero name={profile.firstName} g={g} />

      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        {last ? (
          <Link to={`/learn/${last.quizId}`} className="a-hero a-violet group flex min-h-48 flex-col justify-between gap-4 p-6 sm:p-7">
            <Fx name="books" size={108} className="a-float pointer-events-none absolute -right-2 -top-2 sm:right-5 sm:top-4 sm:h-[132px] sm:w-[132px]" />
            <div className="max-w-[64%]">
              <p className="a-kicker text-white/75">{R.continueKicker}</p>
              <h2 className="a-title mt-2 line-clamp-2 text-2xl sm:text-[28px]">{last.quizTitle}</h2>
              <p className="mt-1.5 text-sm font-semibold text-white/80">{R.lastScore(lastBest)}</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="a-bar flex-1"><i style={{ width: `${Math.max(6, lastBest)}%` }} /></div>
              <span className="a-btn a-btn-white a-btn-sm"><Play className="fill-current" />{R.continueCta}</span>
            </div>
          </Link>
        ) : (
          <a href="#catalog" className="a-hero a-violet flex min-h-48 flex-col justify-between gap-4 p-6 sm:p-7">
            <Fx name="rocket" size={130} className="a-float absolute -right-2 -top-2 sm:right-4" />
            <div className="max-w-[68%]"><h2 className="a-title text-2xl sm:text-[28px]">{R.exploreTitle}</h2><p className="mt-1.5 text-sm font-semibold text-white/80">{R.exploreText}</p></div>
            <span className="a-btn a-btn-white a-btn-sm self-start">{R.exploreCta}<ArrowRight /></span>
          </a>
        )}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
          <div className="a-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
            <Fx name="wrapped_gift" size={60} className={g.today ? 'a-pulse' : 'a-float-2'} />
            <div className="min-w-0 flex-1">
              <p className="a-kicker">{R.goal}</p>
              <p className="mt-1 text-sm font-bold leading-snug">{g.today ? R.goalDone : R.goalText}</p>
              <div className="mt-2.5 flex items-center gap-2"><div className="a-bar h-2.5 flex-1"><i style={{ width: g.today ? '100%' : '8%' }} /></div><span className="text-xs font-extrabold text-[#FFC531]">{R.reward}</span></div>
            </div>
          </div>
          <Link to="/join" className="a-hero a-pink flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
            <Fx name="joystick" size={60} className="a-float" />
            <div className="min-w-0 flex-1"><p className="a-title text-base sm:text-lg">{R.joinTitle}</p><p className="mt-0.5 text-xs font-semibold text-white/80 sm:text-sm">{R.joinText}</p></div>
            <span className="a-btn a-btn-white a-btn-sm hidden sm:inline-flex">{R.joinCta}<ArrowRight /></span>
          </Link>
        </div>
      </section>

      <Badges g={g} />

      <MyClasses name={`${profile.firstName} ${profile.lastName}`.trim()} email={user.email ?? ''} />

      <MyCourses />

      <Link to="/avatar" className="a-hero a-cyan flex items-center gap-4 p-5 sm:p-6">
        <Fx name="artist_palette" size={72} className="a-float-2 shrink-0" />
        <div className="min-w-0 flex-1"><p className="a-title text-lg sm:text-xl">{R.avatarTitle}</p><p className="mt-0.5 text-sm font-semibold text-white/85">{R.avatarText}</p></div>
        <span className="a-btn a-btn-white a-btn-sm hidden shrink-0 sm:inline-flex">{R.avatarCta}<ArrowRight /></span>
      </Link>

      <section id="catalog" className="scroll-mt-20">
        <SectionTitle aside={
          <label className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder={A.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={A.search} />
          </label>
        }><Fx name="books" size={34} />{A.catalog}</SectionTitle>
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <div className="-mx-1 flex max-w-full gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-thin">
            {['', ...tags].map((x) => <button key={x || 'all'} onClick={() => setTag(x)} aria-pressed={tag === x} className="a-chip shrink-0">{x ? catLabel(x) : A.all}</button>)}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select className="input h-9 min-h-9 w-auto py-0 text-sm" value={level} onChange={(e) => setLevel(e.target.value)} aria-label={A.difficulty}>
              <option value="">{A.difficulty}: {A.all}</option>
              {(['easy', 'medium', 'hard'] as const).map((l) => <option key={l} value={l}>{A.levelsQ[l]}</option>)}
            </select>
            <Segmented size="sm" value={sort} onChange={setSort} options={[{ value: 'new', label: t.rating.sortNew }, { value: 'top', label: t.rating.sortTop }]} />
          </div>
        </div>
        {!items ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-60 rounded-3xl" />)}</div>
          : shown.length === 0 ? <EmptyState icon={Search} title={A.emptyCatalog} />
          : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((i, n) => {
                const r = ratings.get(i.id)
                const color = i.coverColor ?? '#F0262F'
                return (
                  <motion.article key={i.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(n, 9) * 0.035 }} className="a-card a-card-hover group flex flex-col overflow-hidden">
                    <Link to={`/learn/${i.id}`} className="relative flex h-28 items-end overflow-hidden px-5 pb-3" style={{ background: `radial-gradient(120% 120% at 85% 0%, ${color}cc, ${color}55 45%, transparent 75%), linear-gradient(160deg, ${color}40, rgba(255,255,255,.02))` }}>
                      <span className="pointer-events-none absolute -bottom-3 right-3 select-none text-[86px] leading-none drop-shadow-[0_12px_14px_rgba(0,0,0,.45)] transition duration-300 group-hover:-translate-y-1 group-hover:rotate-6">{i.coverEmoji ?? '🎯'}</span>
                      <span className="flex flex-wrap gap-1.5">
                        <span className="a-chip h-7 border-white/20 bg-black/30 text-white">{A.questions(i.questionCount)}</span>
                        {r && r.count > 0 && <span className="a-chip h-7 border-white/20 bg-black/30 text-[#FFD66B]" aria-label={t.rating.avg(r.avg, r.count)}><Star className="h-3 w-3 fill-current" />{r.avg.toFixed(1)}</span>}
                      </span>
                    </Link>
                    <div className="flex flex-1 flex-col gap-2 p-5 pt-4">
                      <h3 className="a-title text-[17px] leading-snug">{i.title}</h3>
                      <div className="flex flex-wrap gap-1.5">
                        <span className={`chip ${i.level === 'hard' ? 'chip-bad' : i.level === 'easy' ? 'chip-ok' : 'chip-warn'}`}>{A.levelsQ[i.level ?? 'medium']}</span>
                        {i.category && <span className="chip chip-muted">{catLabel(i.category)}</span>}
                      </div>
                      {i.description && <p className="a-muted line-clamp-2 text-sm">{i.description}</p>}
                      <div className="mt-auto flex items-center gap-2 pt-3">
                        {best.has(i.id) && <span className="mr-auto flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold a-muted">{A.best} <PctBadge pct={best.get(i.id)!} /></span>}
                        <Link to={`/learn/${i.id}/cards`} className={`a-btn a-btn-ghost a-btn-sm ${best.has(i.id) ? '' : 'ml-auto'}`} aria-label={t.cards.open}><Layers /><span className="hidden sm:inline">{t.cards.open}</span></Link>
                        <Link to={`/learn/${i.id}`} className="a-btn a-btn-sm"><Play className="fill-current" />{best.has(i.id) ? A.again : A.start}</Link>
                      </div>
                    </div>
                  </motion.article>
                )
              })}
            </div>
          )}
      </section>

      <section>
        <h2 className="a-title mb-3 text-xl">{L2.history}</h2>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="a-card overflow-hidden">
            <h3 className="flex items-center gap-2.5 border-b border-white/[.07] px-5 py-3.5 a-title text-base"><Fx name="trophy" size={28} />{A.liveGames}</h3>
            {plays.length === 0 ? <p className="px-5 py-6 text-sm text-muted">{A.noLive}</p> : (
              <ul className="divide-y divide-white/[.06]">
                {plays.slice(0, 8).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.title}</span><span className="text-xs text-muted">{p.at ? fmtDateTime(p.at.toDate()) : ''}</span></span>
                    <span className={`chip ${p.rank <= 3 ? 'chip-warn' : 'chip-muted'} tabular`}>{p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : '#'}{A.rankOf(p.rank, p.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="a-card overflow-hidden">
            <h3 className="flex items-center gap-2.5 border-b border-white/[.07] px-5 py-3.5 a-title text-base"><Fx name="bullseye" size={28} />{A.recent}</h3>
            {attempts.length === 0 ? <p className="px-5 py-6 text-sm text-muted">{A.noAttempts}</p> : (
              <ul className="divide-y divide-white/[.06]">
                {attempts.slice(0, 8).map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.quizTitle}</span><span className="text-xs text-muted">{a.at ? fmtDateTime(a.at.toDate()) : ''} · {a.correct}/{a.total}</span></span>
                    <PctBadge pct={pct(a)} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </StudentShell>
  )
}

/** Salamlama + seriya/XP "valyutası" + səviyyə. */
function Hero({ name, g }: { name: string; g: Gamify }) {
  const frac = Math.min(1, (g.xp - g.levelFrom) / Math.max(1, g.levelTo - g.levelFrom))
  return (
    <section className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="a-title text-[32px] sm:text-5xl">{R.hello(name)} <span className="inline-block origin-[70%_70%] animate-[wave_2.4s_ease-in-out_1]">👋</span></h1>
          <p className="a-text-2 mt-2 max-w-xl text-[15px] font-medium sm:text-base">{g.today || g.streak ? R.keepGoing : R.startToday}</p>
        </div>
        <Fx name="rocket" size={96} className="a-float -mt-2 hidden shrink-0 sm:block" />
      </div>
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="a-stat">
          <Fx name="fire" size={44} className={g.streak ? 'a-pulse' : 'opacity-60 grayscale'} />
          <span className="a-num mt-1 text-2xl sm:text-3xl">{g.streak}</span>
          <span className="text-[11px] font-bold a-muted sm:text-xs">{R.streak} · {R.days}</span>
        </div>
        <div className="a-stat">
          <Fx name="gem_stone" size={44} />
          <span className="a-num mt-1 text-2xl sm:text-3xl">{g.xp.toLocaleString()}</span>
          <span className="text-[11px] font-bold a-muted sm:text-xs">{R.totalXp}</span>
        </div>
        <div className="a-stat">
          <Fx name="trophy" size={44} />
          <span className="a-num mt-1 text-2xl sm:text-3xl">{g.level}</span>
          <span className="text-[11px] font-bold a-muted sm:text-xs">{R.level}</span>
          <div className="mt-1.5 w-full px-2"><div className="a-bar h-2"><i style={{ width: `${Math.max(6, frac * 100)}%`, background: 'linear-gradient(90deg,#FFE27A,#FFB41F)' }} /></div></div>
          <span className="mt-1 text-[10px] font-bold text-[#FFC531] sm:text-xs">{R.toNext(Math.max(0, g.levelTo - g.xp))}</span>
        </div>
      </div>
    </section>
  )
}

const BADGE_FX: Record<BadgeId, FxName> = { first: 'seedling', five: 'books', twenty: 'graduation_cap', perfect: 'hundred_points', perfect5: 'sports_medal', streak3: 'fire', streak7: 'high_voltage', streak30: 'volcano', live: 'video_game', podium: '3rd_place_medal', champion: 'crown', xp1000: 'gem_stone' }
function Badges({ g }: { g: Gamify }) {
  const G = t.gamify
  const earned = g.badges.filter((b) => b.earned).length
  // qazanılanlar əvvəl gəlir — bölmə boş/sönük görünməsin
  const list = [...g.badges].sort((a, b) => Number(b.earned) - Number(a.earned))
  return (
    <section>
      <div className="mb-3 flex items-center gap-3"><h2 className="a-title text-xl">{R.badges}</h2><span className="a-chip ml-auto h-7"><Fx name="sports_medal" size={18} />{L2.badgesEarned(earned, g.badges.length)}</span></div>
      <ul className="a-rail" tabIndex={0} aria-label={R.badges}>
        {list.map((b, i) => (
          <motion.li key={b.id} initial={{ opacity: 0, scale: .85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 8) * 0.04, type: 'spring', stiffness: 320, damping: 22 }}
            className={`a-badge ${b.earned ? 'is-on' : 'is-locked'}`} title={G.names[b.id]} aria-label={`${G.names[b.id]}${b.earned ? ' ✓' : ''}`}>
            <Fx name={BADGE_FX[b.id]} size={52} />
            {!b.earned && <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-black/50"><Fx name="locked" size={14} className="drop-shadow-none" /></span>}
            <span className={`text-[11px] font-bold leading-tight ${b.earned ? 'text-white' : 'a-muted'}`}>{G.names[b.id]}</span>
          </motion.li>
        ))}
      </ul>
    </section>
  )
}

/** Tələbənin başladığı kurslar — irəliləyiş və "davam et". */
function MyCourses() {
  const [rows, setRows] = useState<{ course: Course; done: number; completed: boolean }[] | null>(null)
  useEffect(() => { void myCourses().then(setRows).catch(() => setRows([])) }, [])
  if (!rows?.length) return null
  const K2 = t.course2
  return (
    <section>
      <h2 className="a-title mb-3 text-xl">{K2.myCourses}</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ course: c, done, completed }) => {
          const total = c.items?.length || 1
          return (
            <Link key={c.id} to={`/learn/course/${c.id}`} className="a-card a-card-hover flex items-center gap-4 p-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#8B5CF6,#4C1D95)] text-3xl shadow-[0_8px_18px_-8px_rgba(124,77,255,.8)]">{c.coverEmoji ?? '📚'}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{c.title}</div>
                <div className="mt-2 flex items-center gap-2"><div className="a-bar h-2.5 flex-1"><i style={{ width: `${Math.max(4, (done / total) * 100)}%` }} /></div><span className="text-xs font-bold tabular a-muted">{done}/{total}</span></div>
              </div>
              {completed ? <span className="chip chip-ok hidden shrink-0 sm:inline-flex">{K2.completedChip}</span> : <span className="chip chip-brand hidden shrink-0 sm:inline-flex"><Play className="h-3 w-3 fill-current" />{K2.continueCourse}</span>}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
