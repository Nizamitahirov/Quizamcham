/**
 * Payriff ilə ödəniş (API v3). Secret key YALNIZ serverdədir (PAYRIFF_SECRET_KEY, deploy/.env ← GitHub Secrets).
 *
 *   POST /api/pay/checkout { plan, months }  → məbləği SERVER hesablayır (settings/pricing), Payriff sifarişi yaradır, paymentUrl qaytarır
 *   GET|POST /api/pay/callback?pid=…         → Payriff qayıdışı / bildirişi: vəziyyət Payriff-dən YENİDƏN oxunur (gələn məlumata etibar edilmir)
 *   GET  /api/pay/:pid                       → ödəyən (və ya super admin) üçün vəziyyət — lazım olsa Payriff-dən yoxlanır
 *   GET  /api/pay                            → super admin: son ödənişlər
 *
 * APPROVED olanda lisenziya avtomatik aktivləşir: admins/{uid}.plan/licenseUntil (+ ay), licenses jurnalı, qəbz məktubu.
 * Aktivləşmə sətir kilidi ilə bir dəfə baş verir (callback və sorğu eyni anda gəlsə belə).
 */
import { randomBytes } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { authFrom, bearer, testHeader } from './auth.js'
import { renderEmail, pickLang, SIGN, type Lang } from './emails.js'
import { sendMail } from './mailer.js'
import { byAccount, limit } from './ratelimit.js'
import { SUPER } from './rules.js'
import { commit, loadDoc, pool } from './store.js'
import { ts } from './values.js'

const BYPASS = { auth: null, bypass: true }
const API = () => (process.env.PAYRIFF_API ?? 'https://api.payriff.com').replace(/\/$/, '')
const KEY = () => process.env.PAYRIFF_SECRET_KEY ?? ''
const SITE = () => (process.env.PUBLIC_URL ?? 'https://jabr.az').replace(/\/$/, '')
const fail = (code: string, statusCode = 400) => Object.assign(new Error(code), { statusCode, code })
const ms = (v: unknown) => (v && typeof v === 'object' && typeof (v as { __t?: number }).__t === 'number' ? (v as { __t: number }).__t : 0)

export const PLANS = ['trainer', 'pro', 'business'] as const
export type PayPlan = (typeof PLANS)[number]
export const MONTHS = [1, 3, 12] as const
const RANK: readonly PayPlan[] = PLANS
/** Standart aylıq qiymətlər (AZN) — admin "Qiymətlər" redaktorunda dəyişsə, oradakı rəqəm götürülür. */
const DEFAULT_MONTHLY: Record<PayPlan, number> = { trainer: 15, pro: 35, business: 79 }
/** İllik ödənişdə 2 ay pulsuz (12 ay = 10 aylıq qiymət). */
const factor = (months: number) => (months === 12 ? 10 : months)

export async function migratePayments() {
  await pool.query(`create table if not exists payments (
    id text primary key, uid text not null, email text not null default '', plan text not null, months int not null,
    amount numeric(10,2) not null, currency text not null default 'AZN', order_id text, status text not null default 'CREATED',
    payriff_status text, created_at timestamptz not null default now(), paid_at timestamptz, license_until timestamptz)`)
  await pool.query('create index if not exists payments_uid on payments (uid, created_at desc)')
  await pool.query('create unique index if not exists payments_order on payments (order_id) where order_id is not null')
}

/** "15 ₼", "15.50 AZN", "15,5" → 15.5; tapılmasa standart qiymət. */
export async function monthlyPrice(plan: PayPlan): Promise<number> {
  const plans = ((await loadDoc('settings/pricing').catch(() => null))?.plans ?? []) as { key?: string; price?: string }[]
  const raw = plans.find((p) => p.key === plan)?.price ?? ''
  const n = Number(String(raw).replace(',', '.').replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : DEFAULT_MONTHLY[plan]
}

// ───────── Payriff API
interface PayriffResp<T> { code: string; message?: string; payload?: T }
async function payriff<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  if (!KEY()) throw fail('pay/not-configured', 503)
  const r = await fetch(`${API()}${path}`, {
    method, headers: { Authorization: KEY(), 'content-type': 'application/json', accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000),
  }).catch((e: Error) => { throw (console.error('[pay] unreachable', e.message), fail('pay/unreachable', 502)) })
  const j = (await r.json().catch(() => null)) as PayriffResp<T> | null
  if (!r.ok || !j || j.code !== '00000' || !j.payload) {
    console.error('[pay] payriff error', r.status, j?.code, j?.message)
    throw fail('pay/provider-error', 502)
  }
  return j.payload
}

type Row = { id: string; uid: string; email: string; plan: PayPlan; months: number; amount: string; order_id: string | null; status: string; payriff_status: string | null; created_at: Date; paid_at: Date | null; license_until: Date | null }
const view = (r: Row) => ({ id: r.id, plan: r.plan, months: r.months, amount: Number(r.amount), currency: 'AZN', status: r.status, createdAt: r.created_at.getTime(), paidAt: r.paid_at?.getTime() ?? null, licenseUntil: r.license_until?.getTime() ?? null })

function addMonths(from: number, months: number) {
  const d = new Date(from); const day = d.getUTCDate()
  d.setUTCMonth(d.getUTCMonth() + months)
  if (d.getUTCDate() < day) d.setUTCDate(0) // 31 yanvar + 1 ay → fevralın son günü
  return d.getTime()
}

/** Ödənişi Payriff-dən yoxlayır; APPROVED olanda lisenziyanı bir dəfə aktivləşdirir. */
export async function verify(pid: string): Promise<Row | null> {
  const r0 = (await pool.query<Row>('select * from payments where id = $1', [pid])).rows[0]
  if (!r0 || !r0.order_id || r0.status === 'PAID' || r0.status === 'FAILED' || r0.status === 'REVIEW') return r0 ?? null
  const info = await payriff<{ paymentStatus?: string; amount?: number }>('GET', `/api/v3/orders/${encodeURIComponent(r0.order_id)}`)
  const ps = String(info.paymentStatus ?? '').toUpperCase()
  if (ps === 'APPROVED' || ps === 'PAID') {
    // məbləğ uyğun gəlmirsə aktivləşdirmə (saxtakarlığa qarşı)
    if (info.amount != null && Math.abs(Number(info.amount) - Number(r0.amount)) > 0.009) {
      await pool.query("update payments set status = 'REVIEW', payriff_status = $2 where id = $1", [pid, `${ps}:amount-mismatch`])
      console.error('[pay] amount mismatch', pid, info.amount, r0.amount)
      notifyAdmin('⚠️ Ödəniş yoxlanmalıdır (məbləğ uyğun gəlmir)', `${r0.email} (${r0.uid})\nSifariş: ${r0.order_id}\nGözlənilən: ${r0.amount} AZN, Payriff: ${info.amount} AZN\nLisenziya aktivləşdirilmədi — Konsol → Ödənişlər.`)
      return (await pool.query<Row>('select * from payments where id = $1', [pid])).rows[0]
    }
    await activate(pid, ps)
  } else if (['DECLINED', 'CANCELED', 'CANCELLED', 'EXPIRED', 'REVERSE', 'REFUNDED'].includes(ps)) {
    await pool.query("update payments set status = 'FAILED', payriff_status = $2 where id = $1 and status in ('CREATED','PENDING','EXPIRED')", [pid, ps])
  } else if (ps) {
    await pool.query("update payments set payriff_status = $2 where id = $1 and status in ('CREATED','PENDING','EXPIRED')", [pid, ps])
  }
  return (await pool.query<Row>('select * from payments where id = $1', [pid])).rows[0]
}

async function activate(pid: string, ps: string) {
  const client = await pool.connect()
  let row: Row | undefined, until: number
  try {
    await client.query('begin')
    row = (await client.query<Row>('select * from payments where id = $1 for update', [pid])).rows[0]
    if (!row || row.status === 'PAID') { await client.query('rollback'); return }
    const now = Date.now()
    const adm = await loadDoc(`admins/${row.uid}`, client)
    const cur = ms(adm?.licenseUntil)
    // aktiv lisenziya varsa — onun sonundan uzadılır (eyni və ya yüksək plan); əks halda bu gündən
    until = addMonths(Math.max(now, cur), row.months)
    await client.query("update payments set status = 'PAID', payriff_status = $2, paid_at = now(), license_until = to_timestamp($3 / 1000.0) where id = $1", [pid, ps, until])
    await client.query('commit')
  } catch (e) { await client.query('rollback').catch(() => {}); throw e } finally { client.release() }
  if (!row) return
  const adm = await loadDoc(`admins/${row.uid}`)
  await commit(BYPASS, [
    { op: 'update', path: `admins/${row.uid}`, data: { plan: row.plan, licenseUntil: ts(until), seats: Math.max(1, Number(adm?.seats) || 1) } },
    { op: 'set', path: `licenses/${row.id}`, data: { uid: row.uid, email: row.email, plan: row.plan, seats: Math.max(1, Number(adm?.seats) || 1), from: ts(Date.now()), until: ts(until), amount: Number(row.amount), currency: 'AZN', note: `Payriff · ${row.months} ay · ${row.order_id}`, by: 'payriff', at: ts(Date.now()) } },
  ])
  void receipt(row, until).catch((e) => console.error('[pay] receipt', e))
  notifyAdmin(`✅ Ödəniş: ${PLAN_NAME[row.plan]} · ${row.months} ay · ${Number(row.amount).toFixed(2)} AZN`, `${row.email} (${row.uid})\nSifariş: ${row.order_id}\nLisenziya: ${new Date(until).toISOString().slice(0, 10)}-dək`)
}

/** Ödəniş haqqında adminə məlumat (ALERT_EMAIL; yoxdursa heç nə). */
function notifyAdmin(subject: string, text: string) {
  const to = process.env.ALERT_EMAIL
  if (to) void sendMail(to, `${subject} — Jabr`, text, undefined, { tags: ['payment-admin'] }).catch(() => {})
}
const PLAN_NAME: Record<PayPlan, string> = { trainer: 'Trainer', pro: 'Pro', business: 'Business' }
const R: Record<Lang, { subject: string; title: string; intro: string; plan: string; period: string; amount: string; until: string; order: string; cta: string; months: (n: number) => string }> = {
  az: { subject: 'Ödəniş qəbul edildi — Jabr', title: 'Təşəkkürlər, ödəniş qəbul edildi', intro: 'Planınız aktivləşdirildi. Bütün imkanlardan dərhal istifadə edə bilərsiniz.', plan: 'Plan', period: 'Müddət', amount: 'Məbləğ', until: 'Etibarlıdır', order: 'Sifariş', cta: 'Panelə keç', months: (n) => `${n} ay` },
  ru: { subject: 'Оплата получена — Jabr', title: 'Спасибо, оплата получена', intro: 'Ваш план активирован. Все возможности доступны сразу.', plan: 'План', period: 'Срок', amount: 'Сумма', until: 'Действует до', order: 'Заказ', cta: 'Открыть панель', months: (n) => `${n} мес.` },
  en: { subject: 'Payment received — Jabr', title: 'Thank you, payment received', intro: 'Your plan is active. All features are available right away.', plan: 'Plan', period: 'Period', amount: 'Amount', until: 'Valid until', order: 'Order', cta: 'Open dashboard', months: (n) => `${n} month${n > 1 ? 's' : ''}` },
}
async function receipt(row: Row, until: number) {
  if (!row.email) return
  const lang = pickLang((await loadDoc(`users/${row.uid}`))?.lang)
  const T = R[lang]
  const date = new Date(until).toLocaleDateString(lang === 'az' ? 'az-AZ' : lang === 'ru' ? 'ru-RU' : 'en-GB', { timeZone: 'Asia/Baku', day: 'numeric', month: 'long', year: 'numeric' })
  const m = renderEmail({ lang, preheader: T.intro, title: T.title, intro: [T.intro], footer: SIGN[lang], cta: { label: T.cta, url: `${SITE()}/admin` },
    facts: [{ label: T.plan, value: PLAN_NAME[row.plan] }, { label: T.period, value: T.months(row.months) }, { label: T.amount, value: `${Number(row.amount).toFixed(2)} AZN` }, { label: T.until, value: date }, { label: T.order, value: row.order_id ?? row.id }] }, SITE())
  await sendMail(row.email, T.subject, m.text, m.html, { tags: ['payment'] }, undefined)
}

async function caller(req: FastifyRequest) {
  const { auth } = await authFrom(bearer(req), testHeader(req))
  if (!auth || auth.token.firebase?.sign_in_provider === 'anonymous') throw fail('auth/unauthenticated', 401)
  return auth
}
const isSuper = async (uid: string) => { if (uid === SUPER) return true; const a = await loadDoc(`admins/${uid}`); return a?.role === 'super' && a.disabled !== true }
const PID = /^[a-f0-9]{24}$/

export function payRoutes(app: FastifyInstance) {
  if (!app.hasContentTypeParser('application/x-www-form-urlencoded')) {
    app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 8192 }, (_r, body, done) => done(null, body))
  }

  app.post<{ Body: { plan?: string; months?: number; lang?: string } }>('/api/pay/checkout', { preHandler: limit('pay-checkout', 20, 600_000, byAccount) }, async (req) => {
    const auth = await caller(req)
    const plan = PLANS.find((p) => p === req.body?.plan)
    const months = MONTHS.find((m) => m === Number(req.body?.months))
    if (!plan || !months) throw fail('invalid-argument')
    // yalnız öz qeydiyyatı ilə gələn təlimçi hesabları (komanda üzvləri təşkilatın lisenziyasındadır)
    const adm = await loadDoc(`admins/${auth.uid}`)
    if (!adm || adm.source !== 'signup' || adm.disabled === true) throw fail('pay/not-self-serve', 403)
    // müəssisə lisenziyası kartla ödənilmir (təşkilatı pozardı); aktiv daha yüksək plan varkən aşağı plan alınmır (ödənilmiş günlər itərdi)
    if (adm.plan === 'institution') throw fail('pay/not-self-serve', 403)
    if (ms(adm.licenseUntil) > Date.now() && RANK.indexOf(adm.plan as PayPlan) > RANK.indexOf(plan)) throw fail('pay/downgrade', 409)
    const amount = Math.round((await monthlyPrice(plan)) * factor(months) * 100) / 100
    const id = randomBytes(12).toString('hex')
    const email = String(auth.token.email ?? adm.email ?? '')
    await pool.query('insert into payments (id, uid, email, plan, months, amount) values ($1,$2,$3,$4,$5,$6)', [id, auth.uid, email, plan, months, amount])
    const lang = String(req.body?.lang ?? 'az').toUpperCase()
    const order = await payriff<{ orderId: string; paymentUrl: string; transactionId?: number }>('POST', '/api/v3/orders', {
      amount, currency: 'AZN', language: ['AZ', 'EN', 'RU'].includes(lang) ? lang : 'AZ',
      description: `Jabr ${PLAN_NAME[plan]} · ${months} ay`.slice(0, 100),
      callbackUrl: `${SITE()}/api/pay/callback?pid=${id}`, cardSave: false, operation: 'PURCHASE',
    }).catch(async (e) => { await pool.query("update payments set status = 'FAILED', payriff_status = 'CREATE_ERROR' where id = $1", [id]); throw e })
    if (!/^https:\/\//.test(order.paymentUrl ?? '')) throw fail('pay/provider-error', 502)
    await pool.query("update payments set order_id = $2, status = 'PENDING' where id = $1", [id, order.orderId])
    return { id, amount, currency: 'AZN', paymentUrl: order.paymentUrl }
  })

  // Payriff qayıdışı (brauzer yönləndirməsi — GET) və ya bildiriş (POST). Hər iki halda vəziyyət serverdən yoxlanılır.
  const callback = async (req: FastifyRequest<{ Querystring: { pid?: string } }>) => {
    const pid = String(req.query.pid ?? '')
    if (!PID.test(pid)) return null
    return verify(pid).catch((e) => { console.error('[pay] callback verify', e); return null })
  }
  app.get<{ Querystring: { pid?: string } }>('/api/pay/callback', { preHandler: limit('pay-cb', 120, 60_000) }, async (req, reply) => {
    const row = await callback(req)
    return reply.redirect(`${SITE()}/pricing?pay=${row?.id ?? ''}`, 302)
  })
  app.post<{ Querystring: { pid?: string } }>('/api/pay/callback', { preHandler: limit('pay-cb', 120, 60_000) }, async (req) => {
    const row = await callback(req)
    return { ok: !!row }
  })

  app.get<{ Params: { pid: string } }>('/api/pay/:pid', { preHandler: limit('pay-status', 120, 60_000) }, async (req) => {
    const auth = await caller(req)
    if (!PID.test(req.params.pid)) throw fail('pay/not-found', 404)
    const r0 = (await pool.query<Row>('select * from payments where id = $1', [req.params.pid])).rows[0]
    if (!r0 || (r0.uid !== auth.uid && !(await isSuper(auth.uid)))) throw fail('pay/not-found', 404)
    const row = (await verify(r0.id).catch(() => null)) ?? r0
    return view(row)
  })

  app.get('/api/pay', async (req) => {
    const auth = await caller(req)
    const mine = (await pool.query<Row>('select * from payments where uid = $1 order by created_at desc limit 20', [auth.uid])).rows.map(view)
    if (!(await isSuper(auth.uid))) return { items: mine }
    const all = await pool.query<Row & { email: string }>('select * from payments order by created_at desc limit 200')
    return { items: all.rows.map((r) => ({ ...view(r), email: r.email, uid: r.uid })), configured: !!KEY() }
  })

  // standart qiymətlər (klient üçün; məbləği yenə də server hesablayır)
  app.get('/api/pay/quote', async () => {
    const out: Record<string, Record<number, number>> = {}
    for (const p of PLANS) { const m = await monthlyPrice(p); out[p] = Object.fromEntries(MONTHS.map((n) => [n, Math.round(m * factor(n) * 100) / 100])) }
    return { prices: out, configured: !!KEY() }
  })
}
