import { useCallback, useEffect, useRef, useState } from 'react'
import { useAdmin } from '../firebase/auth'
import { NotificationBell } from '../components/NotificationBell'
import { studentNotices, trainerNotices } from '../lib/notifications'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Building2, GraduationCap, Languages, Menu, Presentation, QrCode, Smartphone, UserCheck, X } from 'lucide-react'
import { currentLang, t } from '../i18n/az'
import { Logo } from '../components/Brand'
import { CONTACT, useAccount } from '../lib/account'
import { AccountMenu } from '../components/AccountMenu'
import { useAccountLinks } from '../components/StudentShell'
import { LangSwitch } from '../components/LangSwitch'
import '../styles/home.css'

/*
  Ana səhifə — Motionsites "Agent Wave" istinadı (https://motionsites.ai/?prompt=agent-wave) Jabr üçün:
  qara kətan + "Eclipse Ring" fon videosu (public/media, öz serverimizdən — CSP media-src 'self'),
  iri başlıq, maye-şüşə düymələr, alt fakt zolağı. İmza anı: oyun PIN-i yanan halqanın içində.
*/

const H = t.hero2
const CATALOG = { az: 'Quiz kataloqu', ru: 'Каталог квизов', en: 'Quiz catalogue' } as const

/** Fon videosu: yüklənəndə yumşaq görünür (0→1, 1.06→1); reduced-motion-da yalnız poster. */
function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null)
  const [still] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const on = () => v.classList.add('is-ready')
    if (v.readyState >= 2) on(); else v.addEventListener('loadeddata', on, { once: true })
    v.play().catch(() => {})
  }, [])
  return (
    <div className="hm-video" aria-hidden>
      <img src="/media/hero-poster.jpg" alt="" />
      {!still && (
        <video ref={ref} autoPlay muted loop playsInline preload="auto" poster="/media/hero-poster.jpg">
          <source src="/media/hero.webm" type="video/webm" />
          <source src="/media/hero.mp4" type="video/mp4" />
        </video>
      )}
    </div>
  )
}

/** Giriş animasiyası bitəndə .is-in (hover transformları azad olsun); animasiya işləməzsə dərhal son hal. Scroll reveal bir dəfə. */
function useAppear(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    const items = Array.from(el.querySelectorAll<HTMLElement>('.appear'))
    const done = (e: AnimationEvent) => (e.target as HTMLElement).classList?.add('is-in')
    el.addEventListener('animationend', done)
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => {
      if (!items.some((i) => i.getAnimations?.().length)) items.forEach((i) => i.classList.add('is-in'))
    }) })
    const rv = el.querySelectorAll<HTMLElement>('.hm-rv')
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io?.unobserve(e.target) } }), { threshold: 0.15 }) : null
    rv.forEach((r) => (io ? io.observe(r) : r.classList.add('is-in')))
    return () => { el.removeEventListener('animationend', done); cancelAnimationFrame(id); io?.disconnect() }
  }, [root])
}

const d = (s: number) => ({ '--d': `${s}s` }) as React.CSSProperties

export default function Home() {
  const nav = useNavigate()
  const [pin, setPin] = useState('')
  const [menu, setMenu] = useState(false)
  const { user, profile } = useAccount()
  const links = useAccountLinks()
  const signedIn = !!user && !user.isAnonymous
  const admin = useAdmin()
  const notices = useCallback(() => (admin.isAdmin ? trainerNotices(admin) : studentNotices(user?.uid ?? '')), [admin, user?.uid])
  const name = profile ? `${profile.firstName} ${profile.lastName}`.trim() : user?.displayName || user?.email?.split('@')[0] || ''
  const go = (e: React.FormEvent) => { e.preventDefault(); nav(pin.length === 6 ? `/join?pin=${pin}` : '/join') }
  const root = useRef<HTMLDivElement>(null)
  useAppear(root)
  // mobil menyu: Esc ilə bağlanır, açıq olanda səhifə sürüşmür
  useEffect(() => {
    if (!menu) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [menu])
  const L = t.landing
  const navLinks: { label: string; to?: string; href?: string }[] = [
    { href: '#who', label: H.navWho }, { href: '#how', label: H.navHow },
    { to: '/pricing', label: t.acct.pricingTitle }, { href: '/quizzes', label: CATALOG[currentLang()] },
  ]

  return (
    <div ref={root} className="hm theme-dark">
      <div className="hm-grain" aria-hidden />
      <section className="hm-first">
        <HeroVideo />
        <header className="hm-header">
          <Link to="/" className="appear appear--scale justify-self-start" style={d(0.08)} aria-label="Jabr"><Logo size={34} /></Link>
          <nav className="hm-nav" aria-label={H.menu}>
            {navLinks.map((n, i) => n.to
              ? <Link key={n.label} to={n.to} className={`hm-pill appear ${i % 2 ? 'appear--soft' : 'appear--scale'}`} style={d(0.16 + i * 0.12)}>{n.label}</Link>
              : <a key={n.label} href={n.href} className={`hm-pill appear ${i % 2 ? 'appear--soft' : 'appear--scale'}`} style={d(0.16 + i * 0.12)}>{n.label}</a>)}
          </nav>
          <div className="hm-right appear appear--scale" style={d(0.34)}>
            {signedIn ? <><NotificationBell load={notices} /><AccountMenu uid={user!.uid} name={name} email={user!.email} photo={profile?.photoURL || user!.photoURL} badge={profile ? (profile.type === 'student' ? t.menu.student : t.menu.trainer) : undefined} links={links} /></> : <>
              <span className="hidden sm:block"><LangSwitch /></span>
              <Link to="/start" className="hm-btn hm-btn--ghost hidden md:inline-flex">{t.acct.signIn}</Link>
              <Link to="/start" className="hm-btn hm-btn--solid">{t.acct.signUp}</Link>
            </>}
            <button type="button" className="hm-burger" onClick={() => setMenu(true)} aria-label={H.menu} aria-expanded={menu}><Menu className="h-5 w-5" /></button>
          </div>
        </header>

        <main className="hm-hero">
          <span className="hm-badge appear appear--pop" style={d(0.22)}>
            <svg width="16" height="18" viewBox="0 0 24 24" fill="#FFB27A" aria-hidden><path d="M12 2.6c.55 0 .88.55 1.08 2.1.62 4.7 1.52 5.6 6.22 6.22 1.55.2 2.1.53 2.1 1.08s-.55.88-2.1 1.08c-4.7.62-5.6 1.52-6.22 6.22-.2 1.55-.53 2.1-1.08 2.1s-.88-.55-1.08-2.1c-.62-4.7-1.52-5.6-6.22-6.22C3.15 12.88 2.6 12.55 2.6 12s.55-.88 2.1-1.08c4.7-.62 5.6-1.52 6.22-6.22.2-1.55.53-2.1 1.08-2.1Z" /></svg>
            {t.home.badge}
          </span>
          <h1 className="hm-h1">
            <span className="ln"><span className="appear appear--mask" style={d(0.42)}>{t.home.title1} <em>{t.home.title2}</em></span></span>
            <span className="ln"><span className="appear appear--mask" style={d(0.62)}>{t.home.title3}</span></span>
          </h1>
          <p className="hm-lede appear appear--soft" style={{ ...d(0.82), animationDuration: '1.25s' }}>{t.home.lead}</p>
          <div className="hm-actions">
            <Link to="/start" className="hm-btn hm-btn--solid hm-btn--lg appear appear--btn" style={d(0.96)}>{t.acct.signUp} · {t.acct.freeTrial}<ArrowRight className="h-4 w-4" /></Link>
            <a href="#who" className="hm-btn hm-btn--ghost hm-btn--lg appear appear--side" style={d(1.1)}>{H.navWho}</a>
          </div>
        </main>

        <div className="hm-ring">
          <form onSubmit={go} className="hm-pin appear appear--btn" style={d(1.05)}>
            <label htmlFor="home-pin">{t.home.pinLabel}</label>
            <input id="home-pin" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" maxLength={6} placeholder="••••••" value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            <button type="submit" disabled={pin.length !== 6}>{t.home.go}<ArrowRight className="h-4 w-4" /></button>
          </form>
          <p className="hm-scan appear appear--soft" style={d(1.2)}><QrCode className="h-4 w-4" />{t.home.scan}</p>
        </div>

        <footer className="hm-stats" aria-label={t.home.badge}>
          {[Smartphone, UserCheck, Languages].map((I, i) => (
            <span key={i} className="hm-stat appear appear--stat" style={d(1.12 + i * 0.16)}><I className="h-5 w-5" />{H.facts[i]}</span>
          ))}
        </footer>
      </section>

      {menu && (
        <div className="hm-menu" role="dialog" aria-modal="true" aria-label={H.menu}>
          <button type="button" className="hm-burger absolute right-5 top-6" onClick={() => setMenu(false)} aria-label={H.close}><X className="h-5 w-5" /></button>
          {navLinks.map((n) => n.to ? <Link key={n.label} to={n.to} onClick={() => setMenu(false)}>{n.label}</Link> : <a key={n.label} href={n.href} onClick={() => setMenu(false)}>{n.label}</a>)}
          <div className="mt-6 flex flex-wrap items-center gap-3"><LangSwitch />{!signedIn && <Link to="/start" className="hm-btn hm-btn--ghost">{t.acct.signIn}</Link>}</div>
        </div>
      )}

      {/* KİMLƏR ÜÇÜN */}
      <section id="who" className="hm-sec" aria-labelledby="who-h">
        <div className="hm-wrap">
          <span className="hm-label hm-rv">01 — {H.navWho}</span>
          <h2 id="who-h" className="hm-h2 hm-rv">{L.whoTitle}</h2>
          <div className="hm-cards hm-rv">
            {[
              { icon: Presentation, ...L.who[0], to: '/start', cta: L.ctaTrainer },
              { icon: GraduationCap, ...L.who[1], to: '/start?next=/learn', cta: L.ctaStudent },
              { icon: Building2, ...L.who[2], to: '/pricing#request', cta: L.ctaOrg },
            ].map((c, i) => (
              <div key={c.title} className="hm-card">
                <div className="flex items-center justify-between"><span className="ico"><c.icon className="h-5 w-5" /></span><span className="idx">0{i + 1}</span></div>
                <h3>{c.title}</h3>
                <p>{c.desc}</p>
                <Link to={c.to} className="hm-link">{c.cta}<ArrowUpRight className="h-4 w-4" /></Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* NECƏ İŞLƏYİR */}
      <section id="how" className="hm-sec" aria-labelledby="how-h">
        <div className="hm-wrap">
          <span className="hm-label hm-rv">02 — {H.navHow}</span>
          <h2 id="how-h" className="hm-h2 hm-rv">{L.howTitle}</h2>
          <ol className="hm-steps">
            {L.how.map((s, i) => (
              <li key={s.title} className="hm-step hm-rv" style={{ transitionDelay: `${i * 0.1}s` }}>
                <div className="n">0{i + 1}</div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* SON ÇAĞIRIŞ */}
      <section className="hm-sec" aria-labelledby="cta-h">
        <div className="hm-wrap">
          <div className="hm-cta hm-rv">
            <h2 id="cta-h" className="hm-h2">{L.ctaTitle}</h2>
            <p>{L.ctaSub}</p>
            <div className="hm-actions">
              <Link to="/start" className="hm-btn hm-btn--solid hm-btn--lg">{t.acct.signUp} · {t.acct.freeTrial}<ArrowRight className="h-4 w-4" /></Link>
              <Link to="/pricing" className="hm-btn hm-btn--ghost hm-btn--lg">{t.acct.pricingTitle}</Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="hm-foot">
        <div className="hm-foot__in">
          <Logo size={26} />
          <nav aria-label={t.legal.docs}>
            <Link to="/privacy">{t.legal.privacy}</Link>
            <Link to="/terms">{t.legal.terms}</Link>
            <Link to="/consent">{t.legal.consent}</Link>
            <Link to="/pricing">{t.acct.pricingTitle}</Link>
            {/* ictimai kataloq serverdə hazırlanır (SPA-dan kənar) */}
            <a href="/quizzes">{CATALOG[currentLang()]}</a>
          </nav>
          <div className="flex flex-wrap gap-x-4 gap-y-1 md:ml-auto"><a href={`tel:${CONTACT.phone}`}>{CONTACT.phoneLabel}</a><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></div>
          <span className="hm-by w-full md:w-auto">{H.madeBy}<b>Databyte</b></span>
        </div>
      </footer>
    </div>
  )
}
