import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Building2, Check, GraduationCap, Languages, Menu, Presentation, QrCode, Smartphone, UserCheck, X } from 'lucide-react'
import { useAdmin } from '../firebase/auth'
import { NotificationBell } from '../components/NotificationBell'
import { studentNotices, trainerNotices } from '../lib/notifications'
import { currentLang, t } from '../i18n/az'
import { Logo } from '../components/Brand'
import { CONTACT, useAccount } from '../lib/account'
import { AccountMenu } from '../components/AccountMenu'
import { useAccountLinks } from '../components/StudentShell'
import { LangSwitch } from '../components/LangSwitch'
import '../styles/home.css'

/*
  Ana səhifə — "Kağız və mürəkkəb".
  Sakit kağız fon, qara mürəkkəb başlıq, Jabr qırmızısı yalnız vurğuda. Dekorativ video/parıltı yoxdur.
  Hero-dakı yeganə "illüstrasiya" məhsulun özüdür: proyektordakı canlı sual + iştirakçının telefonu.
  Hərəkət: giriş bir dəfə (mətn bloku + səhnə, kiçik stagger), cavab zolaqları bir dəfə dolur (izah məqsədli),
  bölmələr görünəndə bir dəfə; reduced-motion-da hamısı statik.
*/

const H = t.hero2
const P = t.hero3
const CATALOG = { az: 'Quiz kataloqu', ru: 'Каталог квизов', en: 'Quiz catalogue' } as const
// oyunun cavab rəngləri və formaları (AnswerTile ilə eyni ailə)
const TILES = [
  { c: 'var(--tile-a)', s: 'tri' }, { c: 'var(--tile-b)', s: 'dia' }, { c: 'var(--tile-c)', s: 'cir' }, { c: 'var(--tile-d)', s: 'sq' },
] as const
const VOTES = [68, 14, 11, 7]

function Shape({ s }: { s: (typeof TILES)[number]['s'] }) {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden fill="#fff">
      {s === 'tri' && <path d="M10 3 18 17H2Z" />}
      {s === 'dia' && <path d="M10 2 18 10 10 18 2 10Z" />}
      {s === 'cir' && <circle cx="10" cy="10" r="7.5" />}
      {s === 'sq' && <rect x="3" y="3" width="14" height="14" rx="2" />}
    </svg>
  )
}

/** Məhsulun özü — proyektordakı canlı sual və iştirakçının telefonu (statik HTML, şəkil yox). */
function Stage() {
  const total = 24
  return (
    <div className="hp-stage" aria-hidden>
      <div className="hp-screen theme-dark">
        <div className="hp-screen__top">
          <span className="hp-live"><i />{P.live}</span>
          <span>{P.answered(total)} · {P.joined(26)}</span>
        </div>
        <p className="hp-screen__q">{P.q}</p>
        <ul className="hp-bars">
          {P.answers.map((a, i) => (
            <li key={a} style={{ '--v': VOTES[i] / 100, '--d': `${280 + i * 70}ms` } as React.CSSProperties}>
              <span className="hp-chip" style={{ background: TILES[i].c }}><Shape s={TILES[i].s} /></span>
              <span className="hp-bar__label">{a}</span>
              <span className="hp-bar"><i style={{ background: TILES[i].c }} /></span>
              <span className="hp-bar__pct">{VOTES[i]}%</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="hp-phone">
        <span className="hp-phone__cap">{P.phone}</span>
        <div className="hp-phone__grid">
          {TILES.map((x, i) => (
            <span key={i} className={i === 0 ? 'is-picked' : ''} style={{ background: x.c }}><Shape s={x.s} /></span>
          ))}
        </div>
        <span className="hp-phone__ok"><Check className="h-3.5 w-3.5" />{P.you}</span>
      </div>
    </div>
  )
}

/** Bölmələr görünəndə bir dəfə; JS işləməsə hər şey görünən qalır (data-rv yalnız observer qoşulanda). */
function useReveal(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current
    if (!el || !('IntersectionObserver' in window)) return
    el.setAttribute('data-rv', '')
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -10% 0px' })
    el.querySelectorAll('.rv').forEach((r) => io.observe(r))
    return () => io.disconnect()
  }, [root])
}

export default function Home() {
  const nav = useNavigate()
  const [pin, setPin] = useState('')
  const [menu, setMenu] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { user, profile } = useAccount()
  const links = useAccountLinks()
  const signedIn = !!user && !user.isAnonymous
  const admin = useAdmin()
  const notices = useCallback(() => (admin.isAdmin ? trainerNotices(admin) : studentNotices(user?.uid ?? '')), [admin, user?.uid])
  const name = profile ? `${profile.firstName} ${profile.lastName}`.trim() : user?.displayName || user?.email?.split('@')[0] || ''
  const go = (e: React.FormEvent) => { e.preventDefault(); nav(pin.length === 6 ? `/join?pin=${pin}` : '/join') }
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)
  // başlıq altındakı ayırıcı yalnız məzmun altından axanda görünür
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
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
    <div ref={root} className="hp">
      <header className="hp-header" data-scrolled={scrolled || undefined}>
        <div className="hp-wrap hp-header__in">
          <Link to="/" aria-label="Jabr"><Logo size={30} /></Link>
          <nav className="hp-nav" aria-label={H.menu}>
            {navLinks.map((n) => n.to ? <Link key={n.label} to={n.to}>{n.label}</Link> : <a key={n.label} href={n.href}>{n.label}</a>)}
          </nav>
          <div className="hp-header__end">
            {signedIn ? <><NotificationBell load={notices} /><AccountMenu uid={user!.uid} name={name} email={user!.email} photo={profile?.photoURL || user!.photoURL} badge={profile ? (profile.type === 'student' ? t.menu.student : t.menu.trainer) : undefined} links={links} /></> : <>
              <span className="hidden sm:block"><LangSwitch /></span>
              <Link to="/start" className="btn btn-primary btn-sm">{t.ux.signInUp}</Link>
            </>}
            <button type="button" className="hp-burger" onClick={() => setMenu(true)} aria-label={H.menu} aria-expanded={menu}><Menu className="h-5 w-5" /></button>
          </div>
        </div>
      </header>

      {menu && (
        <div className="hp-menu" role="dialog" aria-modal="true" aria-label={H.menu}>
          <div className="hp-wrap flex items-center justify-between py-4">
            <Logo size={30} />
            <button type="button" className="hp-burger" onClick={() => setMenu(false)} aria-label={H.close}><X className="h-5 w-5" /></button>
          </div>
          <nav className="hp-wrap hp-menu__nav">
            {navLinks.map((n) => n.to ? <Link key={n.label} to={n.to} onClick={() => setMenu(false)}>{n.label}</Link> : <a key={n.label} href={n.href} onClick={() => setMenu(false)}>{n.label}</a>)}
          </nav>
          <div className="hp-wrap mt-auto flex flex-wrap items-center gap-3 pb-8"><LangSwitch />{!signedIn && <Link to="/start" className="btn btn-primary">{t.ux.signInUp}</Link>}</div>
        </div>
      )}

      <main>
        {/* HERO */}
        <section className="hp-wrap hp-hero">
          <div className="hp-copy">
            <span className="hp-eyebrow"><i />{P.eyebrow}</span>
            <h1 className="hp-h1">{P.h1a} <em>{P.h1b}</em> {P.h1c}</h1>
            <p className="hp-lead">{P.lead}</p>
            <div className="hp-actions">
              <Link to="/start" className="btn btn-primary btn-lg">{P.start}<ArrowRight /></Link>
              <a href="#how" className="btn btn-secondary btn-lg">{P.how}</a>
            </div>
            <form onSubmit={go} className="hp-pin" aria-label={t.home.join}>
              <div className="min-w-0">
                <label htmlFor="home-pin" className="hp-pin__t">{P.pinTitle}</label>
                <p className="hp-pin__h"><QrCode className="h-3.5 w-3.5" />{P.pinHint}</p>
              </div>
              <div className="hp-pin__row">
                <input id="home-pin" aria-label={t.home.pinLabel} className="input tabular" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" maxLength={6} placeholder="000 000" value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                <button type="submit" className="btn btn-secondary" disabled={pin.length !== 6}>{t.home.go}</button>
              </div>
            </form>
          </div>
          <Stage />
        </section>

        {/* FAKTLAR */}
        <section className="hp-wrap">
          <ul className="hp-facts rv">
            {[Smartphone, UserCheck, Languages].map((I, i) => <li key={i}><I className="h-4 w-4" />{H.facts[i]}</li>)}
          </ul>
        </section>

        {/* KİMLƏR ÜÇÜN */}
        <section id="who" className="hp-wrap hp-sec" aria-labelledby="who-h">
          <div className="hp-sec__head rv">
            <h2 id="who-h" className="hp-h2">{L.whoTitle}</h2>
          </div>
          <div className="hp-cards">
            {[
              { icon: Presentation, ...L.who[0], to: '/start', cta: L.ctaTrainer },
              { icon: GraduationCap, ...L.who[1], to: '/start?next=/learn', cta: L.ctaStudent },
              { icon: Building2, ...L.who[2], to: '/pricing#request', cta: L.ctaOrg },
            ].map((c, i) => (
              <article key={c.title} className="hp-card rv" style={{ '--i': i } as React.CSSProperties}>
                <span className="icon-tile"><c.icon className="h-5 w-5" /></span>
                <h3>{c.title}</h3>
                <p>{c.desc}</p>
                <Link to={c.to} className="hp-link">{c.cta}<ArrowUpRight className="h-4 w-4" /></Link>
              </article>
            ))}
          </div>
        </section>

        {/* NECƏ İŞLƏYİR */}
        <section id="how" className="hp-wrap hp-sec" aria-labelledby="how-h">
          <div className="hp-sec__head rv">
            <h2 id="how-h" className="hp-h2">{L.howTitle}</h2>
          </div>
          <ol className="hp-steps">
            {L.how.map((s, i) => (
              <li key={s.title} className="rv" style={{ '--i': i } as React.CSSProperties}>
                <span className="hp-step__n">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* SON ÇAĞIRIŞ */}
        <section className="hp-wrap hp-sec">
          <div className="hp-cta rv">
            <div>
              <h2 className="hp-h2">{L.ctaTitle}</h2>
              <p>{L.ctaSub}</p>
            </div>
            <div className="hp-actions">
              <Link to="/start" className="btn btn-primary btn-lg">{P.start}<ArrowRight /></Link>
              <Link to="/pricing" className="btn btn-secondary btn-lg">{t.acct.pricingTitle}</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="hp-foot">
        <div className="hp-wrap hp-foot__in">
          <Logo size={24} />
          <nav aria-label={t.legal.docs}>
            <Link to="/privacy">{t.legal.privacy}</Link>
            <Link to="/terms">{t.legal.terms}</Link>
            <Link to="/consent">{t.legal.consent}</Link>
            <Link to="/pricing">{t.acct.pricingTitle}</Link>
            {/* ictimai kataloq serverdə hazırlanır (SPA-dan kənar) */}
            <a href="/quizzes">{CATALOG[currentLang()]}</a>
          </nav>
          <div className="hp-foot__contact"><a href={`tel:${CONTACT.phone}`}>{CONTACT.phoneLabel}</a><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></div>
          <span className="hp-foot__by">{H.madeBy} <b>Databyte</b></span>
        </div>
      </footer>
    </div>
  )
}
