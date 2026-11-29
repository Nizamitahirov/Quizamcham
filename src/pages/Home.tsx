import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Award, Building2, Check, Flame, GraduationCap, Languages, Menu, Presentation, QrCode, Smartphone, Trophy, UserCheck, X, Zap } from 'lucide-react'
import { useAdmin } from '../firebase/auth'
import { NotificationBell } from '../components/NotificationBell'
import { studentNotices, trainerNotices } from '../lib/notifications'
import { currentLang, t } from '../i18n/az'
import { Logo } from '../components/Brand'
import { CONTACT, useAccount } from '../lib/account'
import { AccountMenu } from '../components/AccountMenu'
import { useAccountLinks } from '../components/StudentShell'
import { LangSwitch } from '../components/LangSwitch'
import { PLAY, Shape, ShapeRow, playTile } from '../components/PlayShapes'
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
const VOTES = [16, 3, 3, 2] // canlı demo: başlanğıc səslər (cəmi 24)

/**
 * Məhsulun özü — proyektordakı canlı sual + iştirakçının telefonu. İnteraktivdir: telefonda cavabı seçəndə
 * proyektordakı zolaqlar dəyişir, düzgün cavabda konfetti və xal (izah + nadir sevinc anı).
 */
function Stage() {
  const [pick, setPick] = useState<number | null>(null)
  const phone = useRef<HTMLDivElement>(null)
  const votes = VOTES.map((v, i) => v + (pick === i ? 1 : 0))
  const total = votes.reduce((a, b) => a + b, 0)
  const choose = (i: number) => {
    if (pick !== null) return
    setPick(i)
    if (i === 0 && phone.current) void import('../components/Confetti').then((m) => m.burstFrom(phone.current!, 0.7))
  }
  const ok = pick === 0
  return (
    <div className="hp-stage">
      <span className="hp-deco float-soft" style={{ top: -18, left: '8%', '--r': '-12deg' } as React.CSSProperties} aria-hidden><Shape kind="tri" size={34} color="var(--play-yellow)" /></span>
      <span className="hp-deco float-soft" style={{ top: '38%', left: -22, animationDelay: '-2s', '--r': '18deg' } as React.CSSProperties} aria-hidden><Shape kind="dia" size={26} color="var(--play-blue)" /></span>
      <span className="hp-deco float-soft" style={{ bottom: 40, left: '22%', animationDelay: '-4s' } as React.CSSProperties} aria-hidden><Shape kind="cir" size={20} color="var(--play-green)" /></span>
      <div className="hp-screen theme-dark" aria-hidden>
        <div className="hp-screen__top">
          <span className="hp-live"><i />{P.live}</span>
          <span>{P.answered(total)} · {P.joined(26)}</span>
        </div>
        <p className="hp-screen__q">{P.q}</p>
        <ul className="hp-bars">
          {P.answers.map((a, i) => {
            const pct = Math.round((votes[i] / total) * 100)
            return (
              <li key={a} className={pick !== null && i === 0 ? 'is-correct' : ''} style={{ '--v': pct / 100, '--d': `${280 + i * 70}ms` } as React.CSSProperties}>
                <span className="hp-chip" style={{ background: PLAY[i].bg }}><Shape kind={PLAY[i].kind} size={14} color="#fff" /></span>
                <span className="hp-bar__label">{a}</span>
                <span className="hp-bar"><i style={{ background: PLAY[i].bg }} /></span>
                <span className="hp-bar__pct">{pct}%</span>
              </li>
            )
          })}
        </ul>
      </div>
      <div ref={phone} className={`hp-phone ${pick !== null && !ok ? 'shake' : ''}`}>
        <span className="hp-phone__cap">{pick === null ? P.demoHint : P.phone}</span>
        <div className="hp-phone__grid" role="group" aria-label={P.q}>
          {PLAY.map((x, i) => (
            <button key={x.kind} type="button" onClick={() => choose(i)} disabled={pick !== null && pick !== i}
              aria-label={P.answers[i]} aria-pressed={pick === i}
              className={pick === null ? 'is-idle' : pick === i ? 'is-picked' : i === 0 ? 'is-answer' : ''} style={{ background: x.bg }}>
              <Shape kind={x.kind} size={18} color="#fff" />
            </button>
          ))}
        </div>
        {pick === null ? (
          <span className="hp-phone__note">{P.answers.slice(0, 2).join(' · ')} …</span>
        ) : (
          <div className={`hp-phone__res pop-in ${ok ? 'is-ok' : 'is-bad'}`} role="status">
            <span>{ok ? <><Check className="h-3.5 w-3.5" />{P.demoOk} <b>{P.points(850)}</b></> : P.demoBad}</span>
            <button type="button" onClick={() => setPick(null)}>{P.demoAgain}</button>
          </div>
        )}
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
            <span className="hp-eyebrow"><ShapeRow size={11} gap={3} />{P.eyebrow}</span>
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
                <span className={`icon-tile ${playTile(i)}`}><c.icon className="h-5 w-5" /></span>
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
                <span className="hp-step__n" style={{ background: PLAY[i % 4].bg }}>{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* OYUNLAŞDIRMA */}
        <section id="game" className="hp-wrap hp-sec" aria-labelledby="game-h">
          <div className="hp-sec__head rv">
            <h2 id="game-h" className="hp-h2">{P.gameTitle}</h2>
            <p className="hp-sec__sub">{P.gameSub}</p>
          </div>
          <div className="hp-game">
            {[Zap, Flame, Award, Trophy].map((I, i) => (
              <article key={i} className="hp-game__card rv" style={{ '--i': i, '--c': PLAY[i].color } as React.CSSProperties}>
                <span className={`hp-game__ico ${i === 1 ? 'is-flame' : ''}`} style={{ background: PLAY[i].bg }}><I className="h-5 w-5" /></span>
                <h3>{P.game[i].t}</h3>
                <p>{P.game[i].d}</p>
                {i === 0 && <div className="hp-mini"><span>Aysel</span><b>2 450</b><span>Murad</span><b>2 310</b></div>}
                {i === 1 && <div className="hp-mini hp-mini--days">{[1, 1, 1, 1, 1, 0, 0].map((on, d) => <i key={d} className={on ? 'on' : ''} />)}</div>}
                {i === 2 && <div className="hp-mini hp-mini--xp"><i style={{ '--x': 0.68 } as React.CSSProperties} /><span>Lv 4 · 680 / 1000 XP</span></div>}
                {i === 3 && <div className="hp-mini hp-mini--pod"><i style={{ height: 22 }} /><i style={{ height: 34 }} /><i style={{ height: 16 }} /></div>}
              </article>
            ))}
          </div>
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
