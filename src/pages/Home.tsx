import { useCallback, useEffect, useRef, useState } from 'react'
import { useAdmin } from '../firebase/auth'
import { NotificationBell } from '../components/NotificationBell'
import { studentNotices, trainerNotices } from '../lib/notifications'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, BarChart3, Award, Bot, Check, GraduationCap, Presentation, QrCode, Building2, Trophy, Users, Zap } from 'lucide-react'
import { currentLang, t } from '../i18n/az'
import { Logo } from '../components/Brand'
import { CONTACT, useAccount } from '../lib/account'
import { AccountMenu } from '../components/AccountMenu'
import { useAccountLinks } from '../components/StudentShell'
import { LangSwitch } from '../components/LangSwitch'
import { TILE_HEX, Shape } from '../components/AnswerTile'
import '../styles/landing.css'

/*
  Ana səhifə (landing) — 18-landing-design xətti + Motionsites "Reelmark" istinadı (mərkəzləşmiş böyük başlıq üzərində
  qövs boyu axan kartlar). Jabr-a uyğunlaşdırma: kartlar canlı quizin telefon ekranlarıdır (sual, cavab, reytinq, PIN).
  Şriftlər toxunulmayıb (Montserrat + Inter). Hərəkət yalnız transform/opacity; reduced-motion-da statik.
*/

const L2 = t.land2

/** Scroll-da görünmə (IntersectionObserver) — .reveal wrapper-lərinə .is-in əlavə edir. */
function useReveal(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    const items = el.querySelectorAll<HTMLElement>('.reveal')
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) { items.forEach((i) => i.classList.add('is-in')); return }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) } }), { threshold: 0.15, rootMargin: '0px 0px -40px 0px' })
    items.forEach((i) => io.observe(i))
    return () => io.disconnect()
  }, [root])
}

function useScrolled(px = 12) {
  const [s, setS] = useState(false)
  useEffect(() => {
    const on = () => setS(window.scrollY > px)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [px])
  return s
}

/* ---------- telefon ekranları (imza anı) ---------- */
function QuestionScreen({ q, a, n, pick, time }: { q: string; a: string[]; n: number; pick?: number; time: number }) {
  return (
    <>
      <div className="ld-meta"><span>{n}/10</span><span className="ld-timer">{time}</span></div>
      <div className="ld-q">{q}</div>
      <div className="ld-ans">
        {a.map((x, i) => (
          <span key={x} className={pick == null ? '' : i === pick ? 'ok' : 'dim'} style={{ background: TILE_HEX[i] }}><Shape i={i} size={12} />{x}</span>
        ))}
      </div>
    </>
  )
}
function LeaderScreen() {
  const rows = [['Aysel', 2840], ['Murad', 2615], ['Nigar', 2390], ['Elvin', 2105], ['Leyla', 1980]] as const
  return (
    <>
      <div className="ld-meta"><span>{L2.mockLead}</span><Trophy className="h-4 w-4 text-[#FFB020]" /></div>
      <div className="ld-lead">{rows.map(([n, p], i) => <div key={n}><i>{i + 1}</i>{n}<b>{p}</b></div>)}</div>
    </>
  )
}
function PinScreen() {
  return (
    <div className="ld-pinview">
      <span className="ld-meta" style={{ marginTop: 0 }}>{L2.mockPin}</span>
      <strong>482 917</strong>
      <span className="ld-qr" aria-hidden />
      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white/60"><Users className="h-3.5 w-3.5" />24</span>
    </div>
  )
}
function CorrectScreen() {
  return (
    <div className="ld-correct">
      <span className="ld-check"><Check className="h-8 w-8" strokeWidth={3} /></span>
      {L2.mockCorrect}
      <small>+ 950 {L2.mockPts}</small>
    </div>
  )
}
const SCREENS = [
  () => <QuestionScreen q={L2.mockQ} a={L2.mockA} n={3} time={14} />,
  () => <LeaderScreen />,
  () => <QuestionScreen q={L2.mockQ2} a={L2.mockA2} n={4} pick={0} time={6} />,
  () => <PinScreen />,
  () => <CorrectScreen />,
  () => <QuestionScreen q={L2.mockQ} a={L2.mockA} n={3} pick={0} time={2} />,
  () => <LeaderScreen />,
  () => <QuestionScreen q={L2.mockQ2} a={L2.mockA2} n={4} time={18} />,
]

/** Qövs boyu sağdan sola axan telefon kartları: x → y = k·x², fırlanma x ilə mütənasib. rAF, ekrandan kənarda dayanır. */
function PhoneArc() {
  const track = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = track.current
    if (!el) return
    const cards = Array.from(el.children) as HTMLElement[]
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let off = 0, raf = 0, last = performance.now(), visible = true, hover = false
    const place = () => {
      const small = innerWidth < 768
      const gap = small ? 168 : 228, total = gap * cards.length, k = small ? 0.0011 : 0.00058
      cards.forEach((c, i) => {
        let x = ((i * gap - off) % total + total) % total - total / 2
        if (x > total / 2) x -= total
        const y = k * x * x, r = x * (small ? 0.045 : 0.026)
        c.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${r}deg)`
        c.style.zIndex = String(1000 - Math.round(Math.abs(x)))
      })
    }
    const tick = (now: number) => {
      const dt = Math.min(64, now - last); last = now
      if (visible && !hover) off += dt * 0.045
      place(); raf = requestAnimationFrame(tick)
    }
    place()
    if (reduce) { const onR = () => place(); addEventListener('resize', onR); return () => removeEventListener('resize', onR) }
    raf = requestAnimationFrame(tick)
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(el.parentElement!)
    const enter = () => { hover = true }, leave = () => { hover = false }
    el.parentElement!.addEventListener('mouseenter', enter); el.parentElement!.addEventListener('mouseleave', leave)
    return () => { cancelAnimationFrame(raf); io.disconnect() }
  }, [])
  return (
    <div className="ld-arc" aria-hidden>
      <div className="ld-arc__track" ref={track}>
        {SCREENS.map((S, i) => <div key={i} className="ld-phone"><div className="ld-screen"><S /></div></div>)}
      </div>
    </div>
  )
}

export default function Home() {
  const nav = useNavigate()
  const [pin, setPin] = useState('')
  const { user, profile } = useAccount()
  const links = useAccountLinks()
  const signedIn = !!user && !user.isAnonymous
  const admin = useAdmin()
  const notices = useCallback(() => (admin.isAdmin ? trainerNotices(admin) : studentNotices(user?.uid ?? '')), [admin, user?.uid])
  const name = profile ? `${profile.firstName} ${profile.lastName}`.trim() : user?.displayName || user?.email?.split('@')[0] || ''
  const go = (e: React.FormEvent) => { e.preventDefault(); nav(pin.length === 6 ? `/join?pin=${pin}` : '/join') }
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)
  const scrolled = useScrolled()
  const L = t.landing

  return (
    <div ref={root} className="ld theme-dark min-h-dvh">
      <div className="ld-aurora" aria-hidden><span /><span /><span /></div>
      <div className="ld-grid" aria-hidden />
      <div className="ld-grain" aria-hidden />

      <header className={`ld-nav ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="ld-wrap ld-nav__in">
          <Link to="/" aria-label="Jabr"><Logo size={34} /></Link>
          <nav className="ld-nav__links" aria-label={t.landing.howTitle}>
            <a href="#features">{L2.featEyebrow}</a>
            <a href="#how">{L2.stepsEyebrow}</a>
            <a href="#who">{L2.whoEyebrow}</a>
            <Link to="/pricing">{t.acct.pricingTitle}</Link>
          </nav>
          <div className="ld-nav__right">
            {signedIn ? <><NotificationBell load={notices} /><AccountMenu uid={user!.uid} name={name} email={user!.email} photo={profile?.photoURL || user!.photoURL} badge={profile ? (profile.type === 'student' ? t.menu.student : t.menu.trainer) : undefined} links={links} /></> : <>
              <LangSwitch className="[&>button]:h-10 [&>button]:px-3.5" />
              <Link to="/start" className="btn btn-glass btn-sm hidden h-10 sm:inline-flex">{t.acct.signIn}</Link>
              <Link to="/start" className="btn btn-primary btn-sm h-10 whitespace-nowrap">{t.acct.signUp}</Link>
            </>}
          </div>
        </div>
      </header>

      <main>
        {/* HERO — bir fikir: başlıq, alt mətn, iki CTA, PIN pill-i, imza qövsü */}
        <section className="ld-hero">
          <div className="ld-wrap">
            <span className="ld-badge ld-in"><b><i />LIVE</b>{t.home.badge}</span>
            <h1 className="ld-h1">
              <span className="ln"><span>{t.home.title1} <em>{t.home.title2}</em></span></span>
              <span className="ln"><span>{t.home.title3}</span></span>
            </h1>
            <p className="ld-sub ld-in" style={{ animationDelay: '.3s' }}>{t.home.lead}</p>
            <div className="ld-cta ld-in" style={{ animationDelay: '.42s' }}>
              <Link to="/start" className="btn btn-primary btn-lg glossy">{t.acct.signUp} · {t.acct.freeTrial}<span className="arr"><ArrowRight className="h-4 w-4" /></span></Link>
              <Link to="/join" className="btn btn-glass btn-lg"><Zap className="h-4 w-4" />{L2.ctaJoin}</Link>
            </div>
            <form onSubmit={go} className="ld-pin ld-in" style={{ animationDelay: '.54s' }}>
              <label htmlFor="home-pin">{t.home.pinLabel}</label>
              <input id="home-pin" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" maxLength={6} placeholder="••••••" value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              <button type="submit" className="btn-primary" disabled={pin.length !== 6}>{L2.pinGo}<ArrowRight className="h-4 w-4" /></button>
            </form>
            <ul className="ld-facts ld-in" style={{ animationDelay: '.66s' }}>{L2.facts.map((f) => <li key={f}>{f}</li>)}</ul>
          </div>
          <PhoneArc />
        </section>

        <div className="ld-marquee" aria-hidden>
          <div className="ld-marquee__row">{[...L2.marquee, ...L2.marquee].map((m, i) => <span key={i}>{m}</span>)}</div>
        </div>

        {/* İMKANLAR */}
        <section id="features" className="ld-sec" aria-labelledby="feat-h">
          <div className="ld-wrap">
            <div className="ld-head reveal">
              <span className="ld-eyebrow">{L2.featEyebrow}</span>
              <h2 id="feat-h" className="ld-h2">{L2.featTitle}</h2>
              <p className="ld-lede">{L2.featSub}</p>
            </div>
            <div className="ld-feats">
              {L2.feats.map((f, i) => {
                const Icon = [Bot, Trophy, QrCode, GraduationCap, BarChart3, Award][i]
                const c = ['#E11D2A', '#FF7A1A', '#0EA5E9', '#10B981', '#8B5CF6', '#F59E0B'][i]
                return (
                  <div key={f.t} className="reveal" style={{ transitionDelay: `${(i % 3) * 0.08}s` }}>
                    <div className="tint-card" style={{ '--c': c } as React.CSSProperties}>
                      <span className="ld-ico"><Icon className="h-6 w-6" /></span>
                      <h3 className="ld-card-t">{f.t}</h3>
                      <p className="ld-card-d">{f.d}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* NECƏ İŞLƏYİR */}
        <section id="how" className="ld-sec ld-sec--alt" aria-labelledby="how-h">
          <div className="ld-wrap">
            <div className="ld-head ld-head--c reveal">
              <span className="ld-eyebrow">{L2.stepsEyebrow}</span>
              <h2 id="how-h" className="ld-h2">{L.howTitle}</h2>
              <p className="ld-lede">{L2.stepsSub}</p>
            </div>
            <ol className="ld-steps">
              {L.how.map((s, i) => (
                <li key={s.title} className="reveal" style={{ transitionDelay: `${i * 0.1}s` }}>
                  <div className="flex flex-col items-center px-4 text-center">
                    <span className="ld-num">{i + 1}</span>
                    <h3 className="ld-card-t">{s.title}</h3>
                    <p className="ld-card-d">{s.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* KİMLƏR ÜÇÜN */}
        <section id="who" className="ld-sec" aria-labelledby="who-h">
          <div className="ld-wrap">
            <div className="ld-head reveal">
              <span className="ld-eyebrow">{L2.whoEyebrow}</span>
              <h2 id="who-h" className="ld-h2">{L.whoTitle}</h2>
            </div>
            <div className="ld-who">
              {[
                { icon: Presentation, ...L.who[0], to: '/start', cta: L.ctaTrainer, c: '#E11D2A' },
                { icon: GraduationCap, ...L.who[1], to: '/start?next=/learn', cta: L.ctaStudent, c: '#0EA5E9' },
                { icon: Building2, ...L.who[2], to: '/pricing#request', cta: L.ctaOrg, c: '#10B981' },
              ].map((c, i) => (
                <div key={c.title} className="reveal" style={{ transitionDelay: `${i * 0.08}s` }}>
                  <div className="tint-card flex flex-col" style={{ '--c': c.c } as React.CSSProperties}>
                    <span className="ld-ico"><c.icon className="h-6 w-6" /></span>
                    <h3 className="ld-card-t">{c.title}</h3>
                    <p className="ld-card-d flex-1">{c.desc}</p>
                    <Link to={c.to} className="btn btn-glass mt-6 self-start">{c.cta}<ArrowRight className="h-4 w-4" /></Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA BAND */}
        <section className="ld-sec pt-0" aria-labelledby="cta-h">
          <div className="ld-wrap ld-band-wrap reveal">
            <div className="ld-band tint-card" style={{ '--c': '#FF7A1A' } as React.CSSProperties}>
              <h2 id="cta-h">{L.ctaTitle}</h2>
              <p>{L.ctaSub}</p>
              <div className="ld-cta">
                <Link to="/start" className="btn btn-primary btn-lg glossy">{t.acct.signUp} · {t.acct.freeTrial}<span className="arr"><ArrowRight className="h-4 w-4" /></span></Link>
                <Link to="/pricing" className="btn btn-glass btn-lg">{t.acct.pricingTitle}</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="ld-foot">
        <div className="ld-wrap">
          <div className="ld-foot__grid">
            <div>
              <Logo size={32} />
              <p className="mt-4 max-w-xs text-[14.5px] leading-relaxed text-white/60">{L2.tagline}</p>
            </div>
            <nav aria-labelledby="f-prod">
              <h3 id="f-prod">{L2.footProduct}</h3>
              <ul>
                <li><Link to="/join">{L2.ctaJoin}</Link></li>
                <li><Link to="/pricing">{t.acct.pricingTitle}</Link></li>
                {/* ictimai kataloq serverdə hazırlanır (SPA-dan kənar) */}
                <li><a href="/quizzes">{{ az: 'Quiz kataloqu', ru: 'Каталог квизов', en: 'Quiz catalogue' }[currentLang()]}</a></li>
                <li><Link to="/start">{t.acct.signUp}</Link></li>
              </ul>
            </nav>
            <nav aria-labelledby="f-legal">
              <h3 id="f-legal">{L2.footLegal}</h3>
              <ul>
                <li><Link to="/privacy">{t.legal.privacy}</Link></li>
                <li><Link to="/terms">{t.legal.terms}</Link></li>
                <li><Link to="/consent">{t.legal.consent}</Link></li>
              </ul>
            </nav>
            <div>
              <h3>{L2.footContact}</h3>
              <ul>
                <li><a href={`tel:${CONTACT.phone}`}>{CONTACT.phoneLabel}</a></li>
                <li><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></li>
              </ul>
            </div>
          </div>
          <div className="ld-foot__bottom">
            <span>© {new Date().getFullYear()} Jabr</span>
            <span className="ld-by"><span>{L2.madeBy}</span><b>Databyte</b></span>
          </div>
        </div>
      </footer>
    </div>
  )
}
