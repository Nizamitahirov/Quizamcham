import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Ban, PanelLeftClose, PanelLeftOpen, Crown, Megaphone, Menu, Plus, Search, BarChart3, BookOpen, Building2, Gauge, GraduationCap, Sparkles, History, LayoutDashboard, ListChecks, LogOut, Music2, ScrollText, Settings, UserRound, Users } from 'lucide-react'
import { ForcePasswordChange } from '../../components/ForcePasswordChange'
import type { PermKey } from '../../lib/roles'
import { useCallback, useEffect, useState } from 'react'
import { NotificationBell } from '../../components/NotificationBell'
import { trainerNotices } from '../../lib/notifications'
import { createQuiz, loadProfile } from '../../firebase/db'
import type { TrainerProfile } from '../../types'
import { logout, useAdmin, type AdminState } from '../../firebase/auth'
import { LOCALE, t } from '../../i18n/az'
import { Spinner } from '../../components/ui'
import { Logo, LogoMark } from '../../components/Brand'
import { CommandPalette, useCommandHotkey, type Command } from '../../components/CommandPalette'
import { setTheme } from '../../lib/theme'
import { THEMES, ThemeButton } from '../../components/ThemeButton'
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
    ...(admin.plan.selfServe && admin.org.role !== 'member' ? [{ to: '/account', icon: UserRound, label: t.acct.myAccount }] : []),
  ]
  const ok = (n: NavItem) => !n.perm || admin.perms[n.perm]
  return GROUPS.map((g, i) => ({ ...g, items: [...g.items, ...(i === 2 ? extra : [])].filter(ok) }))
}

function NavItemLink({ n, onClick, collapsed }: { n: NavItem; onClick?: () => void; collapsed?: boolean }) {
  return (
    <NavLink end={n.end} to={n.to} onClick={onClick} title={collapsed ? n.label : undefined} aria-label={collapsed ? n.label : undefined}
      className={({ isActive }) => `group relative flex min-h-[40px] items-center gap-3 rounded-xl py-2 text-[13.5px] font-medium transition-colors ${collapsed ? 'justify-center px-0' : 'px-3'} ${isActive ? 'font-semibold text-[#fff]' : 'text-[#B9BCD3] hover:bg-white/[.06] hover:text-[#fff]'}`}>
      {({ isActive }) => (
        <>
          {isActive && <motion.span layoutId="nav-active" className="glossy absolute inset-0 rounded-xl bg-[var(--primary)] shadow-[var(--shadow-brand)]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          <n.icon className="relative h-[18px] w-[18px] shrink-0" strokeWidth={isActive ? 2 : 1.75} />{!collapsed && <span className="relative truncate">{n.label}</span>}
        </>
      )}
    </NavLink>
  )
}

/** Masaüstü yan panelin yığılma vəziyyəti (260 ↔ 76px) — bu cihazda yadda qalır. */
function useCollapsed(): [boolean, () => void] {
  const [v, setV] = useState(() => { try { return localStorage.getItem('jabr.sidebar') === '1' } catch { return false } })
  const toggle = () => setV((x) => { try { localStorage.setItem('jabr.sidebar', x ? '0' : '1') } catch { /* gizli rejim */ } return !x })
  return [v, toggle]
}

function useCommands(groups: { items: NavItem[] }[], newQuiz: () => void): Command[] {
  return [
    ...groups.flatMap((g) => g.items).map((n): Command => ({ id: n.to, label: n.label, group: 'pages', icon: n.icon, to: n.to })),
    { id: 'new-quiz', label: t.admin.newQuiz, group: 'actions', icon: Plus, run: newQuiz, keywords: 'quiz yarat create' },
    ...THEMES.map(([v, icon, l]): Command => ({ id: `theme-${v}`, label: `${t.menu.theme}: ${l}`, group: 'actions', icon, run: () => setTheme(v), keywords: 'theme tema' })),
  ]
}

function PlanCard({ admin }: { admin: AdminState }) {
  if (!admin.plan.selfServe) return null
  const tier = admin.plan.tier
  return (
    <Link to="/pricing" className="relative mb-3 block overflow-hidden rounded-xl border border-line bg-white/[.03] p-3 transition hover:border-line-strong">
      <span className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full opacity-30 blur-2xl" style={{ background: 'var(--grad)' }} />
      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted"><Crown className="h-3.5 w-3.5 text-amber-300" />{t.shell.plan}</span>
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
  const menu = useAdminMenu(admin, prof)
  const [collapsed, toggleCollapsed] = useCollapsed()
  const [palette, setPalette] = useCommandHotkey()
  const nav = useNavigate()
  const commands = useCommands(groups, () => { if (uid) void createQuiz(uid, { title: t.admin.untitled }).then((id) => nav(`/admin/quiz/${id}`)) })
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
  const side = collapsed ? 'lg:pl-[76px]' : 'lg:pl-[260px]'
  return (
    <div className="panel-root min-h-dvh">
      <div className="app-canvas" aria-hidden /><div className="app-blob-teal" aria-hidden />
      {/* yan panel — Jabr "gecə" palitrası hər iki temada (brend kimliyi); aktiv bənd yastı brend pill-i */}
      <aside className={`theme-dark sidebar-night fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-white/[.06] transition-[width] duration-200 lg:flex ${collapsed ? 'w-[76px]' : 'w-[260px]'}`}>
        <div className={`flex h-[68px] shrink-0 items-center border-b border-white/[.06] ${collapsed ? 'justify-center' : 'justify-between pl-6 pr-3'}`}>
          <Link to="/admin" aria-label={t.app.home}>{collapsed ? <LogoMark size={34} /> : <Logo size={30} dark sub="Live quiz" />}</Link>
          {!collapsed && <button type="button" onClick={toggleCollapsed} aria-label={t.shell.collapse} title={t.shell.collapse} className="flex h-9 w-9 items-center justify-center rounded-lg text-[#B9BCD3] transition-colors hover:bg-white/[.06] hover:text-[#fff]"><PanelLeftClose className="h-[18px] w-[18px]" /></button>}
        </div>
        {collapsed && <button type="button" onClick={toggleCollapsed} aria-label={t.shell.expand} title={t.shell.expand} className="mx-auto mt-3 flex h-9 w-9 items-center justify-center rounded-lg text-[#B9BCD3] transition-colors hover:bg-white/[.06] hover:text-[#fff]"><PanelLeftOpen className="h-[18px] w-[18px]" /></button>}
        <nav className={`mt-4 flex flex-1 flex-col gap-5 overflow-y-auto scrollbar-thin ${collapsed ? 'px-3' : 'px-4'}`} aria-label={t.shell.menu}>
          {groups.filter((g) => g.items.length).map((g) => (
            <div key={g.label}>
              {collapsed ? <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden /> : <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[.14em] text-[#8C90AE]">{g.label}</p>}
              <div className="flex flex-col gap-1">{g.items.map((n) => <NavItemLink key={n.to} n={n} collapsed={collapsed} />)}</div>
            </div>
          ))}
        </nav>
        {!collapsed && <div className="px-4 pb-4 pt-3"><PlanCard admin={admin} /></div>}
      </aside>

      <header className={`panel-header sticky top-0 z-20 hidden h-16 grid-cols-[1fr_minmax(0,420px)_1fr] items-center gap-4 border-b border-line px-6 lg:grid ${side}`}>
        <span />
        <button type="button" onClick={() => setPalette(true)} className="flex h-10 w-full items-center gap-2.5 rounded-full border border-line bg-panel px-4 text-ui text-muted shadow-[var(--shadow-sm)] transition-colors hover:border-[color:var(--brand)]" aria-label={t.shell.search} aria-keyshortcuts="Control+K">
          <Search className="h-4 w-4" /><span className="flex-1 truncate text-left">{t.shell.searchPh}</span>
          <kbd className="kbd">{navigator.platform?.startsWith('Mac') ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <div className="flex items-center justify-end gap-3">
          <div className="flex items-center gap-1 rounded-full border border-line bg-panel p-1 shadow-[var(--shadow-sm)]">
            <LangSwitch className="[&>button]:h-[34px] [&>button]:border-0 [&>button]:bg-transparent" />
            <ThemeButton className="h-[34px] w-[34px]" />
            <span className="h-5 w-px bg-line" aria-hidden />
            <NotificationBell load={notices} />
          </div>
          <AccountMenu uid={uid} {...menu} />
        </div>
      </header>
      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} />

      <header className="panel-header sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line px-4 lg:hidden">
        <Link to="/admin"><Logo size={26} dark /></Link>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-fg2 transition-colors hover:bg-white/[.07]" onClick={() => setPalette(true)} aria-label={t.shell.search}><Search className="h-[18px] w-[18px]" /></button>
          <ThemeButton className="h-10 w-10" />
          <NotificationBell load={notices} /><AccountMenu uid={uid} {...menu} compact />
        </div>
      </header>

      <div className={`relative z-[1] pb-24 lg:pb-0 ${side}`}>
        {admin.plan.selfServe && <PlanBanner plan={admin.plan} />}
        <main className="page-in" key={loc.pathname.split('/').slice(0, 3).join('/')}><Outlet context={admin} /></main>
        {admin.mustChangePassword && admin.user && <ForcePasswordChange user={admin.user} />}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        {MOBILE.map((to) => all.find((n) => n.to === to)).filter(Boolean).map((n) => (
          <NavLink key={n!.to} end={n!.end} to={n!.to} className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold ${isActive ? 'text-brand' : 'text-muted'}`}>
            {n && <n.icon className="h-5 w-5" />}<span className="max-w-full truncate px-1">{n!.label}</span>
          </NavLink>
        ))}
        <button onClick={() => setSheet(true)} className={`flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold ${sheet ? 'text-brand' : 'text-muted'}`} aria-haspopup="dialog">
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
                  <p className="mb-2 px-1 text-[10.5px] font-semibold uppercase tracking-[.12em] text-muted/70">{g.label}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {g.items.map((n) => (
                      <NavLink key={n.to} end={n.end} to={n.to} className={({ isActive }) => `flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs font-semibold ${isActive ? 'border-orange-400/40 bg-orange-500/10 text-fg' : 'border-line bg-white/[.03] text-fg2'}`}>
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
  const text = ended ? (plan.licensed ? A.licenseEnded : A.trialEnded)
    : plan.licensed ? A.licensedUntil(plan.endsAt!.toLocaleDateString(LOCALE)) : A.trialLeft(Math.floor(left / 86_400_000), Math.floor((left % 86_400_000) / 3_600_000))
  return (
    <div className={`flex flex-wrap items-center gap-3 border-b px-4 py-2.5 text-sm font-semibold sm:px-8 ${ended ? 'border-red-500/25 bg-red-500/10 text-red-300' : 'border-amber-500/25 bg-amber-500/10 text-amber-300'}`} role="status">
      <Sparkles className="h-4 w-4 shrink-0" /><span className="flex-1">{text}</span>
      <Link to="/pricing#request" className="btn btn-primary btn-sm">{A.getLicense}</Link>
    </div>
  )
}
