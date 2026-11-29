/** Abunə həyat dövrü: sınaq ilk canlı oyundan sayılır (bir dəfə) və bitmə xatırlatmalarının vaxtı. */
import { beforeAll, describe, expect, it } from 'vitest'
import { initializeTestEnvironment, type RulesTestEnvironment } from './rules-unit-testing'
import { doc, getDoc, setDoc, Timestamp } from '../../src/lib/jdb/firestore'
import { dueReminder } from '../../server/src/reminderRule'

const DAY = 86_400_000
let env: RulesTestEnvironment
const t = (ms: number) => Timestamp.fromMillis(ms)
beforeAll(async () => { env = await initializeTestEnvironment() })

async function waitFor(path: string, pred: (d: Record<string, unknown> | undefined) => boolean) {
  let d: Record<string, unknown> | undefined
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (let i = 0; i < 40; i++) { d = (await getDoc(doc(ctx.firestore(), path))).data(); if (pred(d)) break; await new Promise((r) => setTimeout(r, 100)) }
  })
  return d
}

describe('sınaq ilk canlı oyundan', () => {
  it('sınağı bitmiş təlimçinin ilk oyunu 3 günlük Pro sınağı açır, ikinci oyun uzatmır', async () => {
    const u = `fg${Date.now().toString(36)}`, now = Date.now()
    const game = (id: string) => setDoc(doc(env.authenticatedContext(u).firestore(), 'games', id), { hostUid: u, pin: '123456', quizId: 'q', title: 'T', phase: 'lobby', settings: { maxPlayers: 10 }, plan: 'free' })
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'admins', u), { role: 'trainer', source: 'signup', email: `${u}@gmail.com`, createdAt: t(now - 20 * DAY), disabled: false, mustChangePassword: false })
    })
    await game(`${u}g1`)
    const a = await waitFor(`admins/${u}`, (d) => !!d?.firstGameAt)
    const end = (a?.trialEndsAt as Timestamp).toMillis()
    expect(end).toBeGreaterThan(now + 3 * DAY - 60_000)
    await game(`${u}g2`)
    await new Promise((r) => setTimeout(r, 500))
    const b = await waitFor(`admins/${u}`, () => true)
    expect((b?.trialEndsAt as Timestamp).toMillis()).toBe(end)
  })
  it('lisenziyalı təlimçiyə toxunulmur', async () => {
    const u = `fl${Date.now().toString(36)}`, now = Date.now()
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'admins', u), { role: 'trainer', source: 'signup', email: `${u}@gmail.com`, plan: 'pro', licenseUntil: t(now + 30 * DAY), createdAt: t(now - 40 * DAY), disabled: false, mustChangePassword: false })
    })
    await setDoc(doc(env.authenticatedContext(u).firestore(), 'games', `${u}g`), { hostUid: u, pin: '123457', quizId: 'q', title: 'T', phase: 'lobby', settings: { maxPlayers: 100 }, plan: 'pro' })
    await new Promise((r) => setTimeout(r, 500))
    const a = await waitFor(`admins/${u}`, () => true)
    expect(a?.firstGameAt).toBeUndefined()
    expect(a?.trialEndsAt).toBeUndefined()
  })
})

describe('bitmə xatırlatmaları', () => {
  const now = Date.UTC(2026, 10, 1)
  const lic = (days: number) => ({ source: 'signup', plan: 'pro', licenseUntil: { __t: now + days * DAY } })
  it('lisenziya: 7, 3, 1 gün pillələri; uzaqda və bitmişdə yoxdur', () => {
    expect(dueReminder(lic(10), now)).toBeNull()
    expect(dueReminder(lic(6.5), now)?.key.endsWith(':7')).toBe(true)
    expect(dueReminder(lic(2.5), now)?.key.endsWith(':3')).toBe(true)
    expect(dueReminder(lic(0.5), now)).toMatchObject({ days: 1, trial: false, plan: 'pro' })
    expect(dueReminder(lic(-1), now)).toBeNull()
  })
  it('sınaq: yalnız son gün; komanda üzvləri və bloklananlar xaric', () => {
    expect(dueReminder({ source: 'signup', trialEndsAt: { __t: now + 0.5 * DAY } }, now)).toMatchObject({ trial: true, days: 1 })
    expect(dueReminder({ source: 'signup', trialEndsAt: { __t: now + 2 * DAY } }, now)).toBeNull()
    expect(dueReminder({ source: 'org', licenseUntil: { __t: now + DAY } }, now)).toBeNull()
    expect(dueReminder({ ...lic(1), disabled: true }, now)).toBeNull()
  })
})
