import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, Building2, Check, CreditCard, GraduationCap, Loader2, Lock, Mail, MessageCircle, Minus, Phone, Send, Sparkles, X } from 'lucide-react'
import { TIERS, TIER_ORDER, tierRank, type Tier } from '../../lib/roles'
import { payQuote, payStatus, startCheckout, type PayMonths, type PayPlan, type PayStatus } from '../../lib/pay'
import { CONTACT, loadPricing, requestLicense, useAccount, type PricePlan } from '../../lib/account'
import { LOCALE, t } from '../../i18n/az'
import { Logo } from '../../components/Brand'
import { LangSwitch } from '../../components/LangSwitch'
import { Fx, type FxName } from '../../components/Fx'

const A = t.acct
type PlanKey = 'trainer' | 'pro' | 'business' | 'institution' | 'event' | 'custom'
const P = t.pricing2
const Y = P.pay
const fmtAzn = (n: number) => `${n.toFixed(2).replace(/\.00$/, '')} ₼`

/** Planlar, qiymətlər (konsoldan idarə olunur), lisenziya müraciəti və birbaşa əlaqə. */
export default function Pricing() {
  const { user, profile } = useAccount()
  const [prices, setPrices] = useState<PricePlan[] | null>(null)
  const [plan, setPlan] = useState<PlanKey>('pro')
  const [f, setF] = useState({ name: '', phone: '', organization: '', seats: '', message: '' })
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { void loadPricing().then(setPrices).catch(() => setPrices(null)); void import('../../firebase/extras').then((m) => m.track('pricing_view')) }, [])
  useEffect(() => {
    if (!profile) return
    setF((x) => ({ ...x, name: x.name || `${profile.firstName} ${profile.lastName}`.trim(), phone: x.phone || profile.phone || '', organization: x.organization || profile.organization || profile.institution || '', seats: x.seats || profile.seats || '' }))
    if (profile.type === 'institution') setPlan('custom')
  }, [profile])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (f.name.trim().length < 2 || f.phone.trim().length < 9) return setErr(A.required)
    setBusy(true); setErr('')
    try { await requestLicense({ email: user?.email ?? '', name: f.name.trim(), phone: f.phone.trim(), organization: f.organization.trim(), plan, seats: f.seats, message: f.message.trim() }); setDone(true) } catch { setErr(t.app.error) } finally { setBusy(false) }
  }
  const price = (k: string) => prices?.find((p) => p.key === k)
  // ───── kartla ödəniş (Payriff)
  const [quote, setQuote] = useState<Awaited<ReturnType<typeof payQuote>>>(null)
  const [payFor, setPayFor] = useState<PayPlan | null>(null)
  // aylıq / illik (illik — 2 ay pulsuz; qiymətlər serverin kotirovkasından)
  const [yearly, setYearly] = useState(false)
  useEffect(() => { void payQuote().then(setQuote) }, [])
  const canPay = !!quote?.configured && profile?.type !== 'student' && profile?.type !== 'institution'
  // 1 kliklə uzatma: xatırlatma məktubundan / panel zolağından ?renew=<plan> ilə gəlir — ödəniş pəncərəsi dərhal açılır
  const [sp] = useSearchParams()
  const renewed = useRef(false)
  useEffect(() => {
    const r = sp.get('renew')
    if (renewed.current || !canPay || !quote || (r !== 'trainer' && r !== 'pro' && r !== 'business')) return
    renewed.current = true
    setPayFor(r)
  }, [sp, canPay, quote])

  return (
    <div className="theme-dark arena overflow-x-hidden">
      <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between px-4 pt-5 sm:px-8">
        <Link to="/" aria-label={t.app.home}><Logo size={32} /></Link>
        <div className="flex items-center gap-2">
          <LangSwitch />
          <Link to={user ? (profile?.type === 'student' ? '/learn' : '/admin') : '/start'} className="btn btn-ghost btn-sm">{user ? '←' : A.signIn}</Link>
        </div>
      </header>
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-8 sm:py-10">
        <PayResult />
        <div className="relative flex flex-col items-center text-center">
          <div className="relative h-32 w-32 sm:h-40 sm:w-40">
            <div className="a-rays a-spin-slow absolute -inset-16" aria-hidden />
            <Fx name="glowing_star" size={160} className="a-float relative h-full w-full" />
          </div>
          <h1 className="a-title mt-2 text-[34px] sm:text-6xl">{t.arena.planKicker}</h1>
          <p className="a-text-2 mt-3 max-w-xl text-[15px] font-medium sm:text-lg">{A.pricingSub}</p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-1.5 text-sm font-semibold text-emerald-200"><GraduationCap className="h-4 w-4" />{P.studentsFree}</p>
        </div>
        {canPay && quote && (
          <div className="mx-auto -mb-2 inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[.06] p-1.5" role="radiogroup" aria-label={t.ux.monthly + ' / ' + t.ux.yearly}>
            {([false, true] as const).map((y) => (
              <button key={String(y)} type="button" role="radio" aria-checked={yearly === y} onClick={() => setYearly(y)}
                className={`flex min-h-[42px] items-center gap-2 rounded-full px-5 text-sm font-extrabold transition ${yearly === y ? 'bg-white text-[#1B0F3D] shadow-[0_4px_0_rgba(0,0,0,.35)]' : 'text-white/75 hover:text-white'}`}>
                {y ? t.ux.yearly : t.ux.monthly}{y && <span className="rounded-full bg-[#A3E635] px-2 py-0.5 text-[11px] font-black text-[#14320A]">{t.ux.yearlyBadge}</span>}
              </button>
            ))}
          </div>
        )}
        {/* Təlimçi planları — iştirakçı sayına görə (host ödəyir, iştirakçı heç vaxt) */}
        <PlanRail>
          {(['free', 'trainer', 'pro', 'business'] as const).map((k) => {
            const p = A.plans[k], pr = price(k), hot = k === 'pro', look = PLAN_LOOK[k]
            return (
              <div key={k} data-plan={k} className={`a-card relative flex w-[84%] shrink-0 flex-col overflow-hidden sm:w-[46%] xl:w-auto ${hot ? 'border-transparent shadow-[0_0_0_2px_#FF6A2A,0_30px_60px_-24px_rgba(255,74,31,.7)]' : ''}`}>
                <div className={`a-hero ${look.cls} rounded-none rounded-t-[23px] px-6 pb-5 pt-6`}>
                  <Fx name={look.fx} size={84} className="a-float absolute right-3 top-3" />
                  {hot && <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#FFC531] px-3 py-1 text-xs font-black text-[#3A2300]"><Sparkles className="h-3.5 w-3.5" />{A.popular}</span>}
                  <h2 className="a-title text-[26px]">{p.title}</h2>
                  <p className="max-w-[70%] text-sm font-semibold text-white/80">{p.desc}</p>
                  <div className="a-num mt-4 text-[40px] leading-none">
                    {yearly && k !== 'free' && quote?.prices[k as PayPlan]?.[12]
                      ? <>{fmtAzn(quote.prices[k as PayPlan][12])}<span className="text-base font-bold text-white/70"> {t.ux.perYear}</span>
                          <span className="mt-2 block font-sans text-xs font-bold text-white/85">{t.ux.perMonthYearly((quote.prices[k as PayPlan][12] / 12).toFixed(2).replace(/\.00$/, ''))}</span></>
                      : pr?.price ? <>{pr.price}<span className="text-base font-bold text-white/70"> {pr.period}</span></> : <span className="text-xl">{A.priceOnRequest}</span>}
                  </div>
                </div>
                <ul className="flex flex-1 flex-col gap-2.5 p-6">
                  {p.feats.map((x) => <li key={x} className="flex items-start gap-2.5 text-sm font-medium text-white/85"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#A3E635] text-[#14320A]"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>{x}</li>)}
                </ul>
                <div className="px-6 pb-6">
                  {/* hər kartda bir düymə: kartla ödəniş aktivdirsə — abunə dialoqu, deyilsə — müraciət forması */}
                  {k === 'free'
                    ? <Link to={user ? '/admin' : '/start'} className="a-btn a-btn-ghost a-btn-block">{A.start}</Link>
                    : canPay
                      ? (user
                        ? <button type="button" onClick={() => setPayFor(k)} className={`a-btn a-btn-block ${hot ? '' : 'a-btn-white'}`} data-pay={k}>{Y.cta}</button>
                        : <Link to="/start?next=/pricing" className={`a-btn a-btn-block ${hot ? '' : 'a-btn-white'}`}>{Y.cta}</Link>)
                      : <a href="#request" onClick={() => setPlan(k)} className={`a-btn a-btn-block ${hot ? '' : 'a-btn-white'}`}>{A.getLicense}</a>}
                  {k !== 'free' && (!user || profile?.type === 'student') && <p className="mt-3 text-center text-xs font-semibold text-white/55">{A.freeTrial}</p>}
                </div>
              </div>
            )
          })}
        </PlanRail>
        <ComparePlans />
        {/* Qalan hər şey — fərdi paket (məktəb, şirkət, tədbir, böyük auditoriya) */}
        <section className="a-hero a-violet grid items-center gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_auto]">
          <div className="relative">
            <h2 className="a-title flex items-center gap-3 text-2xl sm:text-3xl"><Fx name="briefcase" size={48} />{P.customTitle}</h2>
            <p className="mt-2 max-w-2xl font-medium text-white/85">{P.customText}</p>
            <div className="mt-4 flex flex-wrap gap-2">{P.customTags.map((x) => <span key={x} className="a-chip border-white/20 bg-white/15 text-white">{x}</span>)}</div>
          </div>
          <a href="#request" onClick={() => setPlan('custom')} className="a-btn a-btn-white a-btn-lg">{P.customCta}<ArrowRight /></a>
        </section>

        <section id="request" className="grid scroll-mt-6 gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="a-card p-6 sm:p-8">
            <h2 className="a-title text-2xl">{A.requestTitle}</h2>
            <p className="mb-5 text-sm text-white/60">{A.requestSub}</p>
            {!user && !done && (
              <ol className="mb-6 grid gap-3 sm:grid-cols-3">
                {A.how.map((x, i) => (
                  <li key={x} className="flex flex-col gap-2 rounded-2xl bg-white/5 p-4">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full font-black" style={{ background: 'var(--grad)' }}>{i + 1}</span>
                    <span className="text-sm text-white/80">{x}</span>
                  </li>
                ))}
              </ol>
            )}
            {done ? <p className="rounded-xl bg-green-500/15 p-4 font-semibold text-green-200" role="status">{A.sent}</p>
              : !user ? <Link to="/start?next=/pricing%23request" className="btn btn-primary">{A.signInToRequest}</Link> : (
                <form onSubmit={send} className="flex flex-col gap-4">
                  <div>
                    <span className="label-dark">{A.plan}</span>
                    <div className="flex flex-wrap gap-2">
                      {(['trainer', 'pro', 'business', 'custom'] as PlanKey[]).map((k) => (
                        <button key={k} type="button" aria-pressed={plan === k} onClick={() => setPlan(k)} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${plan === k ? 'border-transparent' : 'border-white/15 bg-white/5 text-white/75'}`} style={plan === k ? { background: 'var(--grad)' } : undefined}>
                          {k === 'custom' ? A.planCustom : A.plans[k].title}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div><label className="label-dark" htmlFor="rn">{A.firstName} / {A.lastName} *</label><input id="rn" className="input-dark" value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
                    <div><label className="label-dark" htmlFor="rp">{A.phone} *</label><input id="rp" className="input-dark" type="tel" value={f.phone} maxLength={30} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
                    <div><label className="label-dark" htmlFor="ro">{A.organization}</label><input id="ro" className="input-dark" value={f.organization} maxLength={120} onChange={(e) => setF({ ...f, organization: e.target.value })} /></div>
                    <div><label className="label-dark" htmlFor="rs">{A.seatsReq}</label><input id="rs" className="input-dark" value={f.seats} maxLength={20} onChange={(e) => setF({ ...f, seats: e.target.value })} /></div>
                  </div>
                  <div><label className="label-dark" htmlFor="rm">{A.message}</label><textarea id="rm" className="input-dark min-h-24 py-3" maxLength={1000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></div>
                  {err && <p className="rounded-xl bg-red-500/15 px-3 py-2 text-sm font-semibold text-red-200" role="alert">{err}</p>}
                  <button className="a-btn a-btn-lg" disabled={busy}><Send />{A.send}</button>
                </form>
              )}
          </div>
          <div className="a-card flex flex-col gap-3 p-6 sm:p-8">
            <h2 className="a-title text-xl">{A.contactUs}</h2>
            <a href={`tel:${CONTACT.phone}`} className="flex items-center gap-3 rounded-2xl bg-white/5 p-4 hover:bg-white/10"><span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'var(--grad)' }}><Phone className="h-5 w-5" /></span><span><span className="block text-xs text-white/55">{A.call}</span><span className="font-bold">{CONTACT.phoneLabel}</span></span></a>
            <a href={CONTACT.whatsapp} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl bg-white/5 p-4 hover:bg-white/10"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-600"><MessageCircle className="h-5 w-5" /></span><span><span className="block text-xs text-white/55">{A.whatsapp}</span><span className="font-bold">{CONTACT.phoneLabel}</span></span></a>
            <a href={`mailto:${CONTACT.email}?subject=${encodeURIComponent('Jabr lisenziya')}`} className="flex items-center gap-3 rounded-2xl bg-white/5 p-4 hover:bg-white/10"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><Mail className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-xs text-white/55">{A.mail}</span><span className="block truncate font-bold">{CONTACT.email}</span></span></a>
          </div>
        </section>
      </main>
      {payFor && quote && <PayDialog plan={payFor} prices={quote.prices[payFor]} initial={yearly ? 12 : 1} onClose={() => setPayFor(null)} onInvoice={() => { setPlan(payFor); setPayFor(null); document.getElementById('request')?.scrollIntoView({ behavior: 'smooth' }) }} />}
    </div>
  )
}

function PayDialog({ plan, prices, initial = 1, onClose, onInvoice }: { plan: PayPlan; prices: Record<PayMonths, number>; initial?: PayMonths; onClose: () => void; onInvoice: () => void }) {
  const [months, setMonths] = useState<PayMonths>(initial)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [busy, onClose])
  const go = async () => {
    setBusy(true); setErr('')
    try { await startCheckout(plan, months) } catch (e) {
      const c = (e as { code?: string }).code
      setErr(c === 'pay/not-self-serve' ? Y.notSelf : c === 'pay/downgrade' ? Y.downgrade : c === 'pay/not-configured' ? Y.off : t.app.error); setBusy(false)
    }
  }
  const fmt = (n: number) => `${n.toFixed(2).replace(/\.00$/, '')} ₼`
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => !busy && onClose()} role="dialog" aria-modal="true" aria-labelledby="pay-title">
      <div className="theme-dark arena-sheet w-full max-w-md rounded-t-[28px] p-6 sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="pay-title" className="a-title flex items-center gap-2 text-2xl"><Fx name="coin" size={34} />{Y.title}</h2>
            <p className="text-sm text-white/60">{A.plans[plan].title}</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="btn btn-ghost btn-sm" aria-label={t.app.close}><X /></button>
        </div>
        <span className="label-dark">{Y.period}</span>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={Y.period}>
          {([1, 3, 12] as PayMonths[]).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={months === m} onClick={() => setMonths(m)}
              className={`flex flex-col items-center gap-0.5 rounded-xl border px-2 py-3 text-sm font-semibold ${months === m ? 'border-transparent' : 'border-white/15 bg-white/5 text-white/75'}`} style={months === m ? { background: 'var(--grad)' } : undefined}>
              <span>{m === 1 ? Y.m1 : m === 3 ? Y.m3 : Y.m12}</span>
              <span className="text-xs font-bold opacity-80">{fmt(prices[m])}</span>
              {m === 12 && <span className="text-[10px] font-bold text-emerald-200">{Y.save}</span>}
            </button>
          ))}
        </div>
        <div className="mt-5 flex items-baseline justify-between border-t border-white/10 pt-4">
          <span className="text-white/65">{Y.total}</span>
          <span className="font-display text-3xl font-black">{fmt(prices[months])}</span>
        </div>
        {err && <p className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-sm font-semibold text-red-200" role="alert">{err}</p>}
        <button type="button" onClick={go} disabled={busy} className="a-btn a-btn-lg a-btn-block mt-5">{busy ? <Loader2 className="animate-spin" /> : <CreditCard />}{Y.go}</button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-white/50"><Lock className="h-3.5 w-3.5" />{Y.secure}</p>
        <button type="button" onClick={onInvoice} disabled={busy} className="btn btn-ghost mt-2 h-auto w-full whitespace-normal py-2.5 text-sm"><Building2 className="h-4 w-4 shrink-0" />{Y.invoice}</button>
      </div>
    </div>
  )
}

/** Payriff-dən qayıdanda (?pay=<id>) vəziyyəti göstərir; təsdiq gecikərsə bir neçə dəfə yenidən yoxlayır. */
function PayResult() {
  const [sp] = useSearchParams()
  const id = sp.get('pay') ?? ''
  const [st, setSt] = useState<PayStatus | null>(null)
  const [state, setState] = useState<'idle' | 'checking' | 'done' | 'error'>(id ? 'checking' : 'idle')
  useEffect(() => {
    if (!id) return
    let alive = true, n = 0
    const tick = async () => {
      let missing = false
      const r = await payStatus(id).catch((e: { code?: string }) => { missing = e.code === 'pay/not-found'; return null })
      if (!alive) return
      if (missing) return setState('error')
      if (r) setSt(r)
      if (r && (r.status === 'PAID' || r.status === 'FAILED' || r.status === 'REVIEW')) return setState('done')
      if (++n >= 10) return setState(r ? 'done' : 'error')
      setTimeout(() => void tick(), 3000)
    }
    void tick()
    return () => { alive = false }
  }, [id])
  if (state === 'idle') return null
  const paid = st?.status === 'PAID', failed = st?.status === 'FAILED' || state === 'error'
  const tone = paid ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100' : failed ? 'border-red-500/30 bg-red-500/10 text-red-100' : 'border-white/15 bg-white/5 text-white/85'
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${tone}`} role="status" data-pay-status={st?.status ?? state}>
      {state === 'checking' ? <Loader2 className="h-5 w-5 animate-spin" /> : paid ? <Check className="h-5 w-5" /> : <CreditCard className="h-5 w-5" />}
      <span className="flex-1 font-semibold">
        {state === 'checking' ? Y.checking : paid ? Y.ok : failed ? Y.fail : Y.pending}
        {paid && st?.licenseUntil && <span className="block text-sm font-normal opacity-80">{Y.until}: {new Date(st.licenseUntil).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
      </span>
      {paid && <Link to="/admin" className="btn btn-primary btn-sm">{Y.toPanel}</Link>}
    </div>
  )
}

/** Planların eyni sırada müqayisəsi (H6: yadda saxlamaq yox, tanımaq) — kartlardakı fərqli siyahıları bir cədvəldə düzür. */
const CMP_MIN: (Tier | null)[] = [null, null, 'free', 'free', 'trainer', 'trainer', 'trainer', 'trainer', 'pro', 'pro', 'pro', 'pro', 'business', 'business']
function ComparePlans() {
  const tiers = TIER_ORDER
  return (
    <section className="a-card overflow-hidden p-0" aria-labelledby="cmp-h">
      <h2 id="cmp-h" className="a-title px-6 pt-6 text-2xl">{t.ux.compareTitle}</h2>
      <div className="mt-4 overflow-x-auto" tabIndex={0} aria-label={t.ux.compareTitle}>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-white/60">
              <th className="px-6 py-3 font-semibold">{t.ux.feature}</th>
              {tiers.map((k) => <th key={k} className={`px-4 py-3 text-center font-bold ${k === 'pro' ? 'text-brand' : ''}`}>{A.plans[k].title}</th>)}
            </tr>
          </thead>
          <tbody>
            {t.ux.cmpRows.map((row, i) => (
              <tr key={row} className="border-b border-white/5 last:border-0">
                <th scope="row" className="px-6 py-3 font-medium text-white/85">{row}</th>
                {tiers.map((k) => (
                  <td key={k} className={`px-4 py-3 text-center ${k === 'pro' ? 'bg-white/[.04]' : ''}`}>
                    {i === 0 ? <b className="tabular">{TIERS[k].players}</b>
                      : i === 1 ? <b className="tabular">{TIERS[k].ai}</b>
                        : tierRank(k) >= tierRank(CMP_MIN[i]!) ? <Check className="mx-auto h-5 w-5 text-green-400" aria-label={t.ux.yes} />
                          : <Minus className="mx-auto h-4 w-4 text-white/30" aria-label={t.ux.no} />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

const PLAN_LOOK: Record<'free' | 'trainer' | 'pro' | 'business', { cls: string; fx: FxName }> = {
  free: { cls: 'a-cyan', fx: 'seedling' }, trainer: { cls: 'a-lime', fx: 'rocket' }, pro: { cls: 'a-brand', fx: 'crown' }, business: { cls: 'a-violet', fx: 'gem_stone' },
}
/** Mobil — sürüşdürülən karusel (Pro mərkəzdə açılır) + nöqtələr; masaüstü — 4 sütun. */
function PlanRail({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [idx, setIdx] = useState(2)
  useEffect(() => {
    const el = ref.current
    if (!el || el.scrollWidth <= el.clientWidth + 4) return
    const pro = el.querySelector<HTMLElement>('[data-plan="pro"]')
    if (pro) el.scrollLeft += pro.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - pro.clientWidth) / 2
    const on = () => { const kids = [...el.children] as HTMLElement[]; const r = el.getBoundingClientRect(), c = r.left + r.width / 2; let best = 0, d = 1e9; kids.forEach((k, i) => { const b = k.getBoundingClientRect(), m = Math.abs(b.left + b.width / 2 - c); if (m < d) { d = m; best = i } }); setIdx(best) }
    on(); el.addEventListener('scroll', on, { passive: true })
    return () => el.removeEventListener('scroll', on)
  }, [])
  return (
    <section>
      <div ref={ref} tabIndex={0} aria-label={t.arena.planKicker} className="a-rail items-stretch xl:mx-0 xl:grid xl:grid-cols-4 xl:gap-5 xl:overflow-visible xl:px-0">{children}</div>
      <div className="flex justify-center gap-2 xl:hidden" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i} className={`h-2 rounded-full transition-all ${i === idx ? 'w-6 bg-white' : 'w-2 bg-white/25'}`} />)}</div>
    </section>
  )
}
