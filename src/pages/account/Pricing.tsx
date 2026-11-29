import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, Building2, Check, CreditCard, GraduationCap, Loader2, Lock, Mail, MessageCircle, Minus, Phone, Send, Sparkles, X } from 'lucide-react'
import { TIERS, TIER_ORDER, tierRank, type Tier } from '../../lib/roles'
import { payQuote, payStatus, startCheckout, type PayMonths, type PayPlan, type PayStatus } from '../../lib/pay'
import { CONTACT, loadPricing, requestLicense, useAccount, type PricePlan } from '../../lib/account'
import { LOCALE, t } from '../../i18n/az'
import { FuturisticBg } from '../../components/FuturisticBg'
import { Logo } from '../../components/Brand'
import { LangSwitch } from '../../components/LangSwitch'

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
    setF((x) => ({ ...x, name: x.name || `${profile.firstName} ${profile.lastName}`.trim(), phone: x.phone || profile.phone, organization: x.organization || profile.organization || profile.institution || '', seats: x.seats || profile.seats || '' }))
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
    <div className="noise relative min-h-dvh overflow-hidden bg-night text-[#fff]">
      <FuturisticBg floor={false} intensity={0.6} />
      <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between px-4 pt-5 sm:px-8">
        <Link to="/" aria-label={t.app.home}><Logo size={32} /></Link>
        <div className="flex items-center gap-2">
          <LangSwitch />
          <Link to={user ? (profile?.type === 'student' ? '/learn' : '/admin') : '/start'} className="btn btn-ghost btn-sm">{user ? '←' : A.signIn}</Link>
        </div>
      </header>
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-10 sm:px-8">
        <PayResult />
        <div className="text-center">
          <h1 className="text-4xl font-black sm:text-5xl">{A.pricingTitle}</h1>
          <p className="mt-3 text-white/65">{A.pricingSub}</p>
          <p className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-4 py-1.5 text-sm font-medium text-emerald-200"><GraduationCap className="h-4 w-4" />{P.studentsFree}</p>
        </div>
        {canPay && quote && (
          <div className="mx-auto -mb-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 p-1" role="radiogroup" aria-label={t.ux.monthly + ' / ' + t.ux.yearly}>
            {([false, true] as const).map((y) => (
              <button key={String(y)} type="button" role="radio" aria-checked={yearly === y} onClick={() => setYearly(y)}
                className={`flex min-h-[40px] items-center gap-2 rounded-full px-5 text-sm font-semibold transition ${yearly === y ? 'bg-[#fff] text-onlight' : 'text-white/75 hover:text-white'}`}>
                {y ? t.ux.yearly : t.ux.monthly}{y && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${yearly ? 'bg-[#D1FAE5] text-[#065F46]' : 'bg-emerald-500/20 text-emerald-300'}`}>{t.ux.yearlyBadge}</span>}
              </button>
            ))}
          </div>
        )}
        {/* Təlimçi planları — iştirakçı sayına görə (host ödəyir, iştirakçı heç vaxt) */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(['free', 'trainer', 'pro', 'business'] as const).map((k) => {
            const p = A.plans[k], pr = price(k), hot = k === 'pro'
            return (
              <div key={k} className={`relative flex flex-col gap-4 p-6 ${hot ? 'glass-strong gradient-border' : 'glass'}`}>
                {hot && <span className="chip absolute -top-3 left-6 bg-[#fff] text-onlight shadow-lg"><Sparkles className="h-3.5 w-3.5 text-brand" />{A.popular}</span>}
                <div>
                  <h2 className="text-2xl font-black">{p.title}</h2>
                  <p className="text-sm text-white/60">{p.desc}</p>
                </div>
                <div className="font-display text-3xl font-black">
                  {yearly && k !== 'free' && quote?.prices[k as PayPlan]?.[12]
                    ? <>{fmtAzn(quote.prices[k as PayPlan][12])}<span className="text-base font-semibold text-white/55"> {t.ux.perYear}</span>
                        <span className="mt-1 block font-sans text-xs font-semibold text-emerald-300">{t.ux.perMonthYearly((quote.prices[k as PayPlan][12] / 12).toFixed(2).replace(/\.00$/, ''))}</span></>
                    : pr?.price ? <>{pr.price}<span className="text-base font-semibold text-white/55"> {pr.period}</span></> : <span className="text-xl">{A.priceOnRequest}</span>}
                </div>
                <ul className="flex flex-1 flex-col gap-2">
                  {p.feats.map((x) => <li key={x} className="flex items-start gap-2 text-sm text-white/80"><Check className="mt-0.5 h-4 w-4 shrink-0 text-green-400" />{x}</li>)}
                </ul>
                {/* hər kartda bir düymə: kartla ödəniş aktivdirsə — abunə dialoqu, deyilsə — müraciət forması */}
                {k === 'free'
                  ? <Link to={user ? '/admin' : '/start'} className="btn btn-ghost w-full">{A.start}</Link>
                  : canPay
                    ? (user
                      ? <button type="button" onClick={() => setPayFor(k)} className={`btn w-full ${hot ? 'btn-primary' : 'btn-ghost'}`} data-pay={k}>{Y.cta}</button>
                      : <Link to="/start?next=/pricing" className={`btn w-full ${hot ? 'btn-primary' : 'btn-ghost'}`}>{Y.cta}</Link>)
                    : <a href="#request" onClick={() => setPlan(k)} className={`btn w-full ${hot ? 'btn-primary' : 'btn-ghost'}`}>{A.getLicense}</a>}
                {k !== 'free' && (!user || profile?.type === 'student') && <p className="text-center text-xs text-white/50">{A.freeTrial}</p>}
              </div>
            )
          })}
        </section>
        <ComparePlans />
        {/* Qalan hər şey — fərdi paket (məktəb, şirkət, tədbir, böyük auditoriya) */}
        <section className="card hairline-top relative grid items-center gap-6 overflow-hidden p-6 sm:p-8 lg:grid-cols-[1fr_auto]">
          <span className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full opacity-20 blur-3xl" style={{ background: 'var(--grad)' }} />
          <div className="relative">
            <h2 className="flex items-center gap-2.5 text-2xl font-extrabold"><span className="icon-tile h-9 w-9"><Building2 className="h-[18px] w-[18px]" /></span>{P.customTitle}</h2>
            <p className="mt-2 max-w-2xl text-fg2">{P.customText}</p>
            <div className="mt-4 flex flex-wrap gap-2">{P.customTags.map((x) => <span key={x} className="chip chip-muted py-1">{x}</span>)}</div>
          </div>
          <a href="#request" onClick={() => setPlan('custom')} className="btn btn-primary btn-lg relative">{P.customCta}<ArrowRight /></a>
        </section>

        <section id="request" className="grid scroll-mt-6 gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="glass-strong p-6 sm:p-8">
            <h2 className="text-2xl font-black">{A.requestTitle}</h2>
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
                  <button className="btn btn-primary btn-lg" disabled={busy}><Send />{A.send}</button>
                </form>
              )}
          </div>
          <div className="glass flex flex-col gap-3 p-6 sm:p-8">
            <h2 className="text-xl font-black">{A.contactUs}</h2>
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
      <div className="glass-strong w-full max-w-md rounded-t-3xl p-6 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="pay-title" className="text-xl font-black">{Y.title}</h2>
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
              {m === 12 && <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-200">{Y.save}</span>}
            </button>
          ))}
        </div>
        <div className="mt-5 flex items-baseline justify-between border-t border-white/10 pt-4">
          <span className="text-white/65">{Y.total}</span>
          <span className="font-display text-3xl font-black">{fmt(prices[months])}</span>
        </div>
        {err && <p className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-sm font-semibold text-red-200" role="alert">{err}</p>}
        <button type="button" onClick={go} disabled={busy} className="btn btn-primary btn-lg mt-4 w-full">{busy ? <Loader2 className="animate-spin" /> : <CreditCard />}{Y.go}</button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-white/50"><Lock className="h-3.5 w-3.5" />{Y.secure}</p>
        <button type="button" onClick={onInvoice} disabled={busy} className="btn btn-ghost mt-2 w-full text-sm"><Building2 className="h-4 w-4" />{Y.invoice}</button>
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
    <section className="glass overflow-hidden p-0" aria-labelledby="cmp-h">
      <h2 id="cmp-h" className="px-6 pt-6 text-2xl font-black">{t.ux.compareTitle}</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-white/60">
              <th className="px-6 py-3 font-semibold">{t.ux.feature}</th>
              {tiers.map((k) => <th key={k} className={`px-4 py-3 text-center font-bold ${k === 'pro' ? 'text-[#fff]' : ''}`}>{A.plans[k].title}</th>)}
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
