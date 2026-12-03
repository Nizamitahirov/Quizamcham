import { useCallback, useEffect, type ReactNode } from 'react'
import { NotificationBell } from './NotificationBell'
import { studentNotices } from '../lib/notifications'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, BookOpen, Gamepad2, House, LayoutDashboard, Sparkles, UserRound } from 'lucide-react'
import { t } from '../i18n/az'
import { useAccount } from '../lib/account'
import { Logo } from './Brand'
import { LangSwitch } from './LangSwitch'
import { AccountMenu, type MenuLink } from './AccountMenu'

/** Daxil olmuş istifadəçi üçün hesab menyusunun keçidləri. */
export function useAccountLinks(): MenuLink[] {
  const { profile } = useAccount()
  return [
    { to: '/learn', label: t.menu.learn, icon: BookOpen },
    ...(profile && profile.type !== 'student' ? [{ to: '/admin', label: t.menu.panel, icon: LayoutDashboard }] : []),
    { to: '/avatar', label: t.menu.avatar, icon: Sparkles, hint: '3D' },
    { to: '/account', label: t.acct.myAccount, icon: UserRound },
  ]
}

/** Tələbə səhifələri üçün vahid çərçivə: yapışqan başlıq + fon (təlimçi panelindəki ilə eyni üslub). */
/** Tələbə bölmələrinin kodu boş vaxtda əvvəlcədən yüklənir — keçidlər dərhal olur. */
let preloaded = false
function usePreloadStudent() {
  useEffect(() => {
    if (preloaded) return
    preloaded = true
    const run = () => { for (const f of [() => import('../pages/account/Learn'), () => import('../pages/account/CoursePage'), () => import('../pages/account/Practice'), () => import('../pages/account/AssignmentPage'), () => import('../pages/account/Account'), () => import('../pages/account/Flashcards')]) void f().catch(() => {}) }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 3000 }); else window.setTimeout(run, 1500)
  }, [])
}

export function StudentShell({ children, back, title, width = 'max-w-6xl', actions, tabbar = true }: { children: ReactNode; back?: string; title?: ReactNode; width?: string; actions?: ReactNode; tabbar?: boolean }) {
  usePreloadStudent()
  const { user, profile } = useAccount()
  const nav = useNavigate()
  const links = useAccountLinks()
  const uid = user && !user.isAnonymous ? user.uid : ''
  const notices = useCallback(() => studentNotices(uid), [uid])
  const name = profile ? `${profile.firstName} ${profile.lastName}`.trim() : user?.displayName || user?.email?.split('@')[0] || ''
  const signed = !!user && !user.isAnonymous
  return (
    <div className="theme-dark arena">
      <header className="sticky top-0 z-30 border-b border-white/[.06] bg-[#0B0920]/70 backdrop-blur-xl">
        <div className={`mx-auto flex w-full ${width} items-center gap-3 px-4 py-2.5 sm:px-6`}>
          {back && (back === '-1'
            ? <button onClick={() => (history.length > 1 ? nav(-1) : nav('/learn'))} className="btn btn-ghost-dark btn-icon btn-sm" aria-label={t.app.back}><ArrowLeft /></button>
            : <Link to={back} className="btn btn-ghost-dark btn-icon btn-sm" aria-label={t.app.back}><ArrowLeft /></Link>)}
          <Link to="/learn" aria-label={t.app.home} className="shrink-0"><Logo size={26} /></Link>
          {title && <span className="hidden min-w-0 truncate border-l border-white/10 pl-3 text-sm font-semibold text-[#C9C5E8] sm:block">{title}</span>}
          <div className="ml-auto flex items-center gap-2">
            {actions}
            {signed && <NotificationBell load={notices} />}
            {signed
              ? <AccountMenu uid={user.uid} name={name || '—'} email={user.email} photo={profile?.photoURL || user.photoURL} badge={profile ? (profile.type === 'student' ? t.menu.student : t.menu.trainer) : undefined} links={links} />
              : <LangSwitch />}
          </div>
        </div>
      </header>
      <main className={`fade-up mx-auto flex w-full ${width} flex-col gap-7 px-4 py-5 sm:px-6 sm:py-9 ${tabbar && signed ? 'pb-32 md:pb-12' : ''}`}>{children}</main>
      {tabbar && signed && <TabBar />}
    </div>
  )
}

/** Mobil alt naviqasiya (oyun tətbiqləri kimi): ortada qabarıq "Oyna" düyməsi. */
function TabBar() {
  const { pathname, hash } = useLocation()
  const R = t.arena
  const on = (k: string) => (k === 'catalog' ? pathname === '/learn' && hash === '#catalog' : k === 'home' ? pathname === '/learn' && hash !== '#catalog' : pathname.startsWith(k))
  const item = (to: string, k: string, Icon: typeof House, label: string) => (
    <Link to={to} className="a-tab" aria-current={on(k) ? 'page' : undefined}><Icon />{label}</Link>
  )
  return (
    <nav className="a-tabbar md:hidden" aria-label={t.app.home}>
      {item('/learn', 'home', House, R.tabHome)}
      {item('/learn#catalog', 'catalog', BookOpen, R.tabCatalog)}
      <Link to="/join" className="a-tab a-tab-play"><span><Gamepad2 /></span>{R.tabPlay}</Link>
      {item('/avatar', '/avatar', Sparkles, R.tabAvatar)}
      {item('/account', '/account', UserRound, R.tabMe)}
    </nav>
  )
}

/** Bölmə başlığı (tələbə səhifələri). */
export function SectionTitle({ icon: Icon, children, aside }: { icon?: React.ComponentType<{ className?: string }>; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <h2 className="a-title flex items-center gap-2.5 text-xl">{Icon && <span className="icon-tile h-8 w-8"><Icon className="h-4 w-4" /></span>}{children}</h2>
      {aside && <div className="ml-auto flex flex-wrap items-center gap-2">{aside}</div>}
    </div>
  )
}
