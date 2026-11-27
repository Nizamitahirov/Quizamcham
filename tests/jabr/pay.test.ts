/**
 * Payriff ödənişi: məbləği server hesablayır, lisenziya YALNIZ Payriff "APPROVED" deyəndə aktivləşir,
 * təkrar callback-lər lisenziyanı ikinci dəfə uzatmır, məbləğ uyğunsuzluğu aktivləşdirmir.
 * Server PAYRIFF_API=http://127.0.0.1:3199 PAYRIFF_SECRET_KEY=test-key ilə işə salınmalıdır (CI belə edir).
 */
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { initializeTestEnvironment } from './rules-unit-testing'
import { doc, getDoc, setDoc, Timestamp } from '../../src/lib/jdb/firestore'

const BASE = process.env.JABR_TEST_URL ?? 'http://127.0.0.1:3100'
const DAY = 86_400_000
const hdr = (uid: string) => ({ 'content-type': 'application/json', 'x-test-auth': Buffer.from(JSON.stringify({ uid })).toString('base64') })

// ───── saxta Payriff
const orders = new Map<string, { amount: number; status: string; body: Record<string, unknown> }>()
let seen: { auth?: string } = {}
let srv: Server
const env = await initializeTestEnvironment()

beforeAll(async () => {
  srv = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      seen = { auth: req.headers.authorization }
      res.setHeader('content-type', 'application/json')
      if (req.headers.authorization !== 'test-key') return res.writeHead(401).end(JSON.stringify({ code: '01000', message: 'unauthorized' }))
      if (req.method === 'POST' && req.url === '/api/v3/orders') {
        const body = JSON.parse(raw) as Record<string, unknown>
        const id = `ORD${Date.now().toString(36)}${orders.size + 1}`
        orders.set(id, { amount: Number(body.amount), status: 'CREATED', body })
        return res.end(JSON.stringify({ code: '00000', message: 'ok', payload: { orderId: id, paymentUrl: `https://pay.payriff.com/r/${id}`, transactionId: 1 } }))
      }
      const m = req.url?.match(/^\/api\/v3\/orders\/(\w+)$/)
      const o = m && orders.get(m[1])
      if (req.method === 'GET' && o) return res.end(JSON.stringify({ code: '00000', message: 'ok', payload: { orderId: m[1], amount: o.amount, currencyType: 'AZN', paymentStatus: o.status } }))
      res.writeHead(404).end(JSON.stringify({ code: '15000', message: 'not found' }))
    })
  })
  await new Promise<void>((r) => srv.listen(3199, '127.0.0.1', r))
  const now = Date.now()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore()
    await setDoc(doc(d, 'settings', 'pricing'), { plans: [{ key: 'trainer', price: '15 ₼', period: '/ay' }, { key: 'pro', price: '35,50 AZN', period: '/ay' }] })
    await setDoc(doc(d, 'admins', 'payer'), { role: 'trainer', source: 'signup', email: 'payer@x.az', createdAt: Timestamp.fromMillis(now - 5 * DAY), trialEndsAt: Timestamp.fromMillis(now - DAY) })
    await setDoc(doc(d, 'admins', 'renew'), { role: 'trainer', source: 'signup', email: 'renew@x.az', plan: 'pro', seats: 1, licenseUntil: Timestamp.fromMillis(now + 10 * DAY) })
    await setDoc(doc(d, 'admins', 'member'), { role: 'trainer', source: 'org', orgId: 'o1', email: 'm@x.az' })
    await setDoc(doc(d, 'admins', 'inst'), { role: 'trainer', source: 'signup', email: 'i@x.az', plan: 'institution', seats: 5, licenseUntil: Timestamp.fromMillis(now + 30 * DAY) })
  })
})
afterAll(() => new Promise<void>((r) => srv.close(() => r())))

const checkout = async (uid: string, body: Record<string, unknown>) => {
  const r = await fetch(`${BASE}/api/pay/checkout`, { method: 'POST', headers: hdr(uid), body: JSON.stringify(body) })
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}
const status = async (uid: string, id: string) => {
  const r = await fetch(`${BASE}/api/pay/${id}`, { headers: hdr(uid) })
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}
const orderOf = (url: unknown) => String(url).split('/').pop()!
const admin = async (uid: string) => { let out: Record<string, unknown> = {}; await env.withSecurityRulesDisabled(async (ctx) => { out = (await getDoc(doc(ctx.firestore(), 'admins', uid))).data() ?? {} }); return out }

describe('Payriff ödənişi', () => {
  it('qiymətlər serverdən: settings/pricing + illik endirim', async () => {
    const r = (await (await fetch(`${BASE}/api/pay/quote`)).json()) as { prices: Record<string, Record<string, number>>; configured: boolean }
    expect(r.configured).toBe(true)
    expect(r.prices.trainer).toEqual({ 1: 15, 3: 45, 12: 150 })
    expect(r.prices.pro[1]).toBe(35.5)
    expect(r.prices.business[1]).toBe(79) // standart
  })

  it('giriş, plan və hesab növü yoxlanılır', async () => {
    expect((await fetch(`${BASE}/api/pay/checkout`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"plan":"pro","months":1}' })).status).toBe(401)
    expect((await checkout('payer', { plan: 'institution', months: 1 })).status).toBe(400)
    expect((await checkout('payer', { plan: 'pro', months: 2 })).status).toBe(400)
    const m = await checkout('member', { plan: 'pro', months: 1 })
    expect(m.status).toBe(403)
    expect(m.body.code).toBe('pay/not-self-serve')
  })

  it('müştəri məbləği dəyişə bilmir; ödənişsiz lisenziya aktivləşmir; APPROVED → aktivləşir, bir dəfə', async () => {
    const c = await checkout('payer', { plan: 'pro', months: 3, amount: 0.01 })
    expect(c.status).toBe(200)
    expect(c.body.amount).toBe(106.5)
    const oid = orderOf(c.body.paymentUrl)
    const o = orders.get(oid)!
    expect(seen.auth).toBe('test-key')
    expect(o.amount).toBe(106.5)
    expect(o.body).toMatchObject({ currency: 'AZN', operation: 'PURCHASE', callbackUrl: expect.stringMatching(new RegExp(`/api/pay/callback\\?pid=${c.body.id}$`)) })

    // hələ ödənilməyib — saxta callback heç nə etmir
    await fetch(`${BASE}/api/pay/callback?pid=${c.body.id}`, { method: 'POST' })
    expect((await status('payer', String(c.body.id))).body.status).toBe('PENDING')
    expect((await admin('payer')).licenseUntil).toBeUndefined()

    // başqası görə bilmir
    expect((await status('renew', String(c.body.id))).status).toBe(404)

    o.status = 'APPROVED'
    const cb = await fetch(`${BASE}/api/pay/callback?pid=${c.body.id}`, { redirect: 'manual' })
    expect(cb.status).toBe(302)
    expect(cb.headers.get('location')).toMatch(new RegExp(`/pricing\\?pay=${c.body.id}$`))
    const s = await status('payer', String(c.body.id))
    expect(s.body.status).toBe('PAID')
    const a = await admin('payer')
    expect(a.plan).toBe('pro')
    const until = (a.licenseUntil as Timestamp).toMillis()
    expect(until).toBeGreaterThan(Date.now() + 88 * DAY)
    expect(until).toBeLessThan(Date.now() + 93 * DAY)
    // təkrar callback-lər uzatmır
    await Promise.all([1, 2, 3].map(() => fetch(`${BASE}/api/pay/callback?pid=${c.body.id}`, { method: 'POST' })))
    expect(((await admin('payer')).licenseUntil as Timestamp).toMillis()).toBe(until)
    let lic: unknown
    await env.withSecurityRulesDisabled(async (ctx) => { lic = (await getDoc(doc(ctx.firestore(), 'licenses', String(c.body.id)))).data() })
    expect(lic).toMatchObject({ uid: 'payer', plan: 'pro', amount: 106.5, by: 'payriff' })
  })

  it('aktiv lisenziya onun sonundan uzadılır', async () => {
    const before = ((await admin('renew')).licenseUntil as Timestamp).toMillis()
    const c = await checkout('renew', { plan: 'pro', months: 1 })
    orders.get(orderOf(c.body.paymentUrl))!.status = 'APPROVED'
    await status('renew', String(c.body.id))
    const after = ((await admin('renew')).licenseUntil as Timestamp).toMillis()
    expect(after - before).toBeGreaterThanOrEqual(28 * DAY)
    expect(after - before).toBeLessThanOrEqual(31 * DAY)
  })

  it('rədd edilən ödəniş FAILED olur; məbləğ uyğunsuzluğu aktivləşdirmir', async () => {
    const c = await checkout('payer', { plan: 'pro', months: 1 })
    orders.get(orderOf(c.body.paymentUrl))!.status = 'DECLINED'
    expect((await status('payer', String(c.body.id))).body.status).toBe('FAILED')

    const before = ((await admin('payer')).licenseUntil as Timestamp).toMillis()
    const d = await checkout('payer', { plan: 'pro', months: 1 })
    const o = orders.get(orderOf(d.body.paymentUrl))!
    o.status = 'APPROVED'; o.amount = 0.01
    expect((await status('payer', String(d.body.id))).body.status).toBe('REVIEW')
    expect(((await admin('payer')).licenseUntil as Timestamp).toMillis()).toBe(before)
  })

  it('müəssisə sahibi kartla ödəyə bilmir; aktiv yüksək planda aşağı plan alınmır, eyni/yüksək plan olar', async () => {
    expect((await checkout('inst', { plan: 'business', months: 1 })).body.code).toBe('pay/not-self-serve')
    // payer-in aktiv Pro lisenziyası var
    const down = await checkout('payer', { plan: 'trainer', months: 1 })
    expect(down.status).toBe(409)
    expect(down.body.code).toBe('pay/downgrade')
    expect((await checkout('payer', { plan: 'business', months: 1 })).status).toBe(200)
  })
})
