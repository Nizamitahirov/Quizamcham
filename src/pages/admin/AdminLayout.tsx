import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Ban, ChevronRight, CreditCard, Crown, Megaphone, Menu, PanelLeftClose, PanelLeftOpen, BarChart3, BookOpen, Building2, Gauge, GraduationCap, Sparkles, History, LayoutDashboard, ListChecks, LogOut, Music2, ScrollText, Settings, UserRound, Users } from 'lucide-react'
import { ForcePasswordChange } from '../../components/ForcePasswordChange'
import type { PermKey } from '../../lib/roles'
import { useCallback, useEffect, useState } from 'react'
import { NotificationBell } from '../../components/NotificationBell'
import { trainerNotices } from '../../lib/notifications'
import { loadProfile } from '../../firebase/db'
import type { TrainerProfile } from '../../types'
import { logout, useAdmin, type AdminState } from '../../firebase/auth'
import { LOCALE, t } from '../../i18n/az'
import { Spinner } from '../../components/ui'
import { Logo, LogoMark } from '../../components/Brand'
import { LangSwitch } from '../../components/LangSwitch'
import { AccountMenu, type MenuLink } from '../../components/AccountMenu'

type NavItem = { to: string; end?: boolean; icon: typeof Settings; label: string; perm?: PermKey }
const GROUPS: { label: string; items: NavItem[] }[] = [
  { label: t.shell.content, items: [
    { to: '/admin', end: true, icon: LayoutDashboard, label: t.admin.nav.dashboard },
    { to: '/admin/quizzes', icon: ListChecks, label: t.admin.nav.quizzes },
    { to: '/admin/games', icon: History, label: t.admin.nav.games },
  ] },
  { label: t.shell.teaching, items: [
    { to: '/admin/classes', icon: GraduationCap, label: t.cls.nav },
    { to: '/admin/courses', icon: BookOpen, label: t.course.nav },
    { to: '/admin/analytics', icon: BarChart3, label: t.admin.nav.analytics },
  ] },
  { label: t.shell.manage, items: [
    { to: '/admin/profile', icon: UserRound, label: t.admin.nav.profile },
    { to: '/admin/team', icon: Users, label: t.admin.nav.team, perm: 'trainers' },
    { to: '/admin/sounds', icon: Music2, label: t.admin.nav.sounds, perm: 'settings' },
    { to: '/admin/settings', icon: Settings, label: t.admin.nav.settings, perm: 'settings' },
    { to: '/admin/console', icon: Gauge, label: t.admin.nav.console, perm: 'console' },
    { to: '/admin/logs', icon: ScrollText, label: t.admin.nav.logs, perm: 'logs' },
  ] },
]
const MOBILE = ['/admin', '/admin/quizzes', '/admin/classes', '/admin/games']

function useNav(admin: AdminState) {
  const extra: NavItem[] = [
    ...(admin.role === 'super' ? [{ to: '/admin/campaigns', icon: Megaphone, label: t.camp.nav }] : []),
    ...(admin.org.role === 'owner' ? [{ to: '/admin/org', icon: Building2, label: t.acct.org.nav }] : []),
    ...(admin.plan.selfServe && admin.org.role !== 'member' ? [{ to: '/account', icon: CreditCard, label: t.acct.myAccount }] : []),
  ]
  const ok = (n: NavItem) => !n.perm || admin.perms[n.perm]
  return GROUPS.map((g, i) => ({ ...g, items: [...g.items, ...(i === 2 ? extra : [])].filter(ok) }))
}

/** Rels elementi (hron üslubu): 44px kvadrat ikon; aktiv — albalı dolğu. Yığılmış halda ad — sağda açılan ipucu. */
function RailItem({ n }: { n: NavItem }) {
  return (
    <NavLink end={n.end} to={n.to} className={({ isActive }) => `hr-rail-item ${isActive ? 'is-active' : ''}`} aria-label={n.label} onMouseEnter={placeTip} onFocus={placeTip}>
      <n.icon className="h-[19px] w-[19px] shrink-0" strokeWidth={1.9} />
      <span className="hr-rail-label">{n.label}</span>
      <span className="hr-rail-tip" aria-hidden>{n.label}</span>
    </NavLink>
  )
}
/** İpucu relsin sürüşən siyahısında kəsilməsin deyə ekrana bağlıdır (fixed) — yuxarı məsafəsi elementdən götürülür. */
function placeTip(e: { currentTarget: HTMLElement }) {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--tip-y', `${r.top + r.height / 2}px`)
}

/** Cari səhifənin bölməsi və adı (breadcrumb üçün): redaktor / hesabat kimi alt səhifələr öz siyahısına bağlanır. */
function useCrumb(groups: { label: string; items: NavItem[] }[], path: string) {
  const alias = path.startsWith('/admin/quiz/') ? '/admin/quizzes' : path
  let best: { g: string; n: NavItem } | null = null
  for (const g of groups) for (const n of g.items) {
    const hit = n.end ? alias === n.to : alias === n.to || alias.startsWith(n.to + '/')
    if (hit && (!best || n.to.length > best.n.to.length)) best = { g: g.label, n }
  }
  return { best, sub: !!best && alias !== best.n.to || path !== alias }
}

function PlanCard({ admin }: { admin: AdminState }) {
  if (!admin.plan.selfServe) return null
  const tier = admin.plan.tier
  return (
    <Link to="/pricing" className="relative mb-3 block overflow-hidden rounded-xl border border-line bg-white/[.03] p-3 transition hover:border-line-strong">
      <span className="flex items-center gap-2 text-[11px] font-semibold text-muted"><Crown className="h-3.5 w-3.5 text-brand" />{t.shell.plan}</span>
      <span className="mt-1 flex items-center justify-between gap-2">
        <span className="font-semibold">{t.acct.plans[tier]?.title ?? tier}</span>
        {tier !== 'business' && <span className="chip chip-brand">{t.shell.upgrade}</span>}
      </span>
    </Link>
  )
}

function useAdminMenu(admin: AdminState, prof: TrainerProfile | null) {
  const email = admin.user?.email ?? ''
  const role = admin.role === 'super' ? t.team.super : admin.role === 'admin' ? t.team.admin : t.team.trainer
  const links: MenuLink[] = [
    { to: '/admin/profile', label: t.menu.profile, icon: UserRound },
    { to: '/avatar', label: t.menu.avatar, icon: Sparkles, hint: '3D' },
    { to: '/learn', label: t.menu.learn, icon: BookOpen },
    ...(admin.plan.selfServe && admin.org.role !== 'member' ? [{ to: '/account', label: t.acct.myAccount, icon: Settings }] : []),
  ]
  return { name: prof?.name || admin.user?.displayName || email.split('@')[0], email, photo: prof?.photoUrl || admin.user?.photoURL || null, badge: admin.plan.selfServe ? `${role} · ${t.acct.plans[admin.plan.tier]?.title ?? ''}` : role, links }
}

/** Panel açılandan sonra (boş vaxtda) digər bölmələrin kodu əvvəlcədən yüklənir — keçidlər dərhal olur. */
const PRELOAD = [
  () => import('./Dashboard'), () => import('./QuizList'), () => import('./Games'), () => import('./Classes'), () => import('./Courses'),
  () => import('./Analytics'), () => import('./Profile'), () => import('./Team'), () => import('./Settings'), () => import('./QuizEditor'),
  () => import('./GameReport'), () => import('./Console'), () => import('./Campaigns'), () => import('./Logs'), () => import('./Sounds'), () => import('./OrgTeam'),
]
function usePreloadSections() {
  useEffect(() => {
    const run = () => { for (const f of PRELOAD) void f().catch(() => {}) }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    const id = w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 3000 }) : window.setTimeout(run, 1500)
    return () => { if (!w.requestIdleCallback) clearTimeout(id) }
  }, [])
}

export default function AdminLayout() {
  usePreloadSections()
  const admin = useAdmin()
  const [prof, setProf] = useState<TrainerProfile | null>(null)
  const [sheet, setSheet] = useState(false)
  const loc = useLocation()
  const uid = admin.user?.uid
  useEffect(() => { if (uid) void loadProfile(uid).then(setProf) }, [uid])
  useEffect(() => { setSheet(false) }, [loc.pathname])
  const groups = useNav(admin)
  const crumb = useCrumb(groups, loc.pathname)
  const [wide, setWide] = useState(() => { try { return localStorage.getItem('jabr.rail') === 'wide' } catch { return false } })
  const toggleWide = () => setWide((w) => { try { localStorage.setItem('jabr.rail', w ? 'rail' : 'wide') } catch { /* noop */ } return !w })
  const menu = useAdminMenu(admin, prof)
  const notices = useCallback(() => trainerNotices(admin), [admin])
  if (admin.loading) return <div className="bg-app flex min-h-dvh items-center justify-center"><Spinner /></div>
  if (admin.disabled) {
    return (
      <div className="bg-app flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/15 text-red-300"><Ban className="h-7 w-7" /></span>
        <h1 className="text-2xl font-black">{t.access.restrictedTitle}</h1>
        <p className="max-w-md text-muted">{t.access.restrictedText}</p>
        <button className="btn btn-primary" onClick={() => void logout()}><LogOut className="h-4 w-4" />{t.admin.logout}</button>
      </div>
    )
  }
  if (!admin.isAdmin) return <Navigate to="/admin/login" replace />
  const all = groups.flatMap((g) => g.items)
  return (
    <div className={`hr-ws bg-app min-h-dvh ${wide ? 'is-wide' : ''}`}>
      <aside className="hr-rail hidden lg:flex" aria-label={t.shell.menu}>
        <Link to="/admin" className="hr-rail-brand" aria-label="Jabr"><LogoMark mono size={34} className="!bg-[#E8164F]" />{wide && <span className="hr-rail-name">Jabr</span>}</Link>
        <nav className="hr-rail-nav">
          {groups.filter((g) => g.items.length).map((g, gi) => (
            <div key={g.label} className="hr-rail-group">
              {gi > 0 && <span className="hr-rail-sep" aria-hidden />}
              {wide && <p className="hr-rail-title">{g.label}</p>}
              {g.items.map((n) => <RailItem key={n.to} n={n} />)}
            </div>
          ))}
        </nav>
        <div className="hr-rail-foot">
          {admin.plan.selfServe && (
            <Link to="/pricing" className="hr-rail-item" aria-label={`${t.shell.plan}: ${t.acct.plans[admin.plan.tier]?.title ?? admin.plan.tier}`} onMouseEnter={placeTip} onFocus={placeTip}>
              <Crown className="h-[19px] w-[19px] shrink-0 text-[#FFA32B]" strokeWidth={1.9} />
              <span className="hr-rail-label">{t.acct.plans[admin.plan.tier]?.title ?? admin.plan.tier}{admin.plan.tier !== 'business' && <span className="ml-auto rounded-full bg-[#E8164F] px-2 py-0.5 text-[10px] font-semibold text-[#fff]">{t.shell.upgrade}</span>}</span>
              <span className="hr-rail-tip" aria-hidden>{t.shell.plan}: {t.acct.plans[admin.plan.tier]?.title ?? admin.plan.tier}</span>
            </Link>
          )}
          <button type="button" className="hr-rail-item" onMouseEnter={placeTip} onFocus={placeTip} onClick={toggleWide} aria-label={wide ? t.shell.collapse : t.shell.expand} aria-pressed={wide}>
            {wide ? <PanelLeftClose className="h-[19px] w-[19px] shrink-0" strokeWidth={1.9} /> : <PanelLeftOpen className="h-[19px] w-[19px] shrink-0" strokeWidth={1.9} />}
            <span className="hr-rail-label">{t.shell.collapse}</span>
            {!wide && <span className="hr-rail-tip" aria-hidden>{t.shell.expand}</span>}
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-canvas/90 px-4 py-2.5 backdrop-blur-xl lg:hidden">
        <Link to="/admin"><Logo size={26} dark /></Link>
        <div className="ml-auto flex items-center gap-2"><NotificationBell load={notices} /><AccountMenu uid={uid} {...menu} compact /></div>
      </header>

      <div className="hr-sheet-wrap pb-24 lg:pb-0">
        <div className="hr-sheet">
          <div className="hr-bar hidden lg:flex">
            <nav className="hr-crumbs" aria-label="breadcrumb">
              {crumb.best ? <>
                <span className="truncate">{crumb.best.g}</span><ChevronRight className="h-3 w-3 shrink-0 opacity-60" />
                {crumb.sub ? <Link to={crumb.best.n.to} className="hr-crumb-link">{crumb.best.n.label}</Link> : <span className="hr-crumb-page">{crumb.best.n.label}</span>}
              </> : <span className="hr-crumb-page">Jabr</span>}
            </nav>
            <div className="ml-auto flex items-center gap-1.5"><LangSwitch /><NotificationBell load={notices} /><AccountMenu uid={uid} {...menu} /></div>
          </div>
          {admin.plan.selfServe && <PlanBanner plan={admin.plan} />}
          <main className="fade-up" key={loc.pathname.split('/').slice(0, 3).join('/')}><Outlet context={admin} /></main>
        </div>
        {admin.mustChangePassword && admin.user && <ForcePasswordChange user={admin.user} />}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-canvas/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        {MOBILE.map((to) => all.find((n) => n.to === to)).filter(Boolean).map((n) => (
          <NavLink key={n!.to} end={n!.end} to={n!.to} className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold ${isActive ? 'text-accent' : 'text-muted'}`}>
            {n && <n.icon className="h-5 w-5" />}<span className="max-w-full truncate px-1">{n!.label}</span>
          </NavLink>
        ))}
        <button onClick={() => setSheet(true)} className={`flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold ${sheet ? 'text-accent' : 'text-muted'}`} aria-haspopup="dialog">
          <Menu className="h-5 w-5" />{t.shell.more}
        </button>
      </nav>

      <AnimatePresence>
        {sheet && (
          <motion.div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet(false)}>
            <motion.div role="dialog" aria-label={t.shell.menu} className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-line-strong bg-panel px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3"
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 36 }} onClick={(e) => e.stopPropagation()}>
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
              {groups.filter((g) => g.items.length).map((g) => (
                <div key={g.label} className="mb-4">
                  <p className="mb-2 px-1 text-[10.5px] font-semibold text-muted/70">{g.label}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {g.items.map((n) => (
                      <NavLink key={n.to} end={n.end} to={n.to} className={({ isActive }) => `flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs font-semibold ${isActive ? 'border-brand/40 bg-brand/10 text-fg' : 'border-line bg-white/[.03] text-fg2'}`}>
                        <n.icon className="h-5 w-5" />{n.label}
                      </NavLink>
                    ))}
                  </div>
                </div>
              ))}
              <PlanCard admin={admin} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Özü qeydiyyatdan keçən təlimçi üçün sınaq / lisenziya zolağı. */
function PlanBanner({ plan }: { plan: AdminState['plan'] }) {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 60_000); return () => clearInterval(id) }, [])
  const left = plan.endsAt ? plan.endsAt.getTime() - Date.now() : 0
  const A = t.acct
  if (plan.licensed && plan.active && left > 7 * 86_400_000) return null
  const ended = !plan.active || left <= 0
  const text = ended ? (plan.licensed ? A.licenseEnded : plan.gameTrial ? A.trialEndedGame : A.trialEnded)
    : plan.licensed ? A.licensedUntil(plan.endsAt!.toLocaleDateString(LOCALE)) : A.trialLeft(Math.floor(left / 86_400_000), Math.floor((left % 86_400_000) / 3_600_000))
  return (
    <div className={`flex flex-wrap items-center gap-3 border-b px-4 py-2.5 text-sm font-semibold sm:px-8 ${ended ? 'border-red-500/25 bg-red-500/10 text-red-300' : 'border-amber-500/25 bg-amber-500/10 text-amber-300'}`} role="status">
      <Sparkles className="h-4 w-4 shrink-0" /><span className="flex-1">{text}{!ended && plan.trial && plan.gameTrial && <span className="ml-1 font-normal opacity-80">· {A.trialGameNote}</span>}</span>
      {plan.licensed
        ? <Link to={`/pricing?renew=${plan.tier === 'free' ? 'pro' : plan.tier}`} className="btn btn-primary btn-sm" data-testid="renew">{A.renew}</Link>
        : <Link to="/pricing" className="btn btn-primary btn-sm">{A.getLicense}</Link>}
    </div>
  )
}
