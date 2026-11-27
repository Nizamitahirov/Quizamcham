/** Ödənişli funksiyalar serverdə də yoxlanılır: sinif — Təlimçi planı, yeni kurs — Pro planı (yalnız UI-da gizlətmək kifayət deyil). */
import { beforeAll, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from './rules-unit-testing'
import { doc, serverTimestamp, setDoc, Timestamp } from '../../src/lib/jdb/firestore'

const DAY = 86_400_000
let env: RulesTestEnvironment
const now = Date.now(), t = (ms: number) => Timestamp.fromMillis(ms)
const cls = (uid: string, id: string) => setDoc(doc(env.authenticatedContext(uid).firestore(), 'classes', id), { ownerUid: uid, name: 'Sinif', code: id.slice(-6).toUpperCase().padStart(6, 'X'), createdAt: serverTimestamp(), archived: false, ownerName: 'T' })
const course = (uid: string, id: string) => setDoc(doc(env.authenticatedContext(uid).firestore(), 'courses', id), { ownerUid: uid, ownerName: 'T', title: 'Kurs', items: [{ quizId: 'q1', title: 'Q' }], createdAt: serverTimestamp() })

beforeAll(async () => {
  env = await initializeTestEnvironment()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore()
    const base = { role: 'trainer', source: 'signup', email: 'x@x.az' }
    await setDoc(doc(d, 'admins', 'gFree'), { ...base, createdAt: t(now - 30 * DAY) }) // sınaq bitib
    await setDoc(doc(d, 'admins', 'gTrial'), { ...base, createdAt: t(now - DAY) }) // sınaq (Pro)
    await setDoc(doc(d, 'admins', 'gTrainer'), { ...base, createdAt: t(now - 30 * DAY), plan: 'trainer', licenseUntil: t(now + 10 * DAY) })
    await setDoc(doc(d, 'admins', 'gPro'), { ...base, createdAt: t(now - 30 * DAY), plan: 'pro', licenseUntil: t(now + 10 * DAY) })
  })
})

describe('plan pillələri serverdə', () => {
  it('sinif: pulsuz plan yarada bilmir, Təlimçi / sınaq yaradır', async () => {
    await assertFails(cls('gFree', 'gatefree1'))
    await assertSucceeds(cls('gTrainer', 'gatetrn1'))
    await assertSucceeds(cls('gTrial', 'gatetri1'))
  })
  it('kurs: yalnız Pro (və ya sınaq); Təlimçi və pulsuz yarada bilmir', async () => {
    await assertFails(course('gFree', 'cFree'))
    await assertFails(course('gTrainer', 'cTrainer'))
    await assertSucceeds(course('gPro', 'cPro'))
    await assertSucceeds(course('gTrial', 'cTrial'))
  })
  it('plan bitəndən sonra mövcud kursu redaktə etmək olar (məzmun itmir)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'admins', 'gPro'), { role: 'trainer', source: 'signup', email: 'x@x.az', createdAt: t(now - 30 * DAY), plan: 'pro', licenseUntil: t(now - DAY) }) })
    await assertSucceeds(setDoc(doc(env.authenticatedContext('gPro').firestore(), 'courses', 'cPro'), { ownerUid: 'gPro', ownerName: 'T', title: 'Kurs 2', items: [{ quizId: 'q1', title: 'Q' }], createdAt: serverTimestamp() }))
  })

  it('təşkilat: lisenziyadakı yer sayından artıq təlimçi yaradılmır', async () => {
    const own = `inst${Date.now().toString(36)}`
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'admins', own), { role: 'trainer', source: 'signup', email: 'o@x.az', plan: 'institution', seats: 1, licenseUntil: t(now + 10 * DAY), createdAt: t(now - DAY) })
    })
    const mk = (uid: string) => setDoc(doc(env.authenticatedContext(own).firestore(), 'admins', uid), { email: `${uid}@x.az`, name: 'M', role: 'trainer', source: 'org', orgId: own, createdAt: serverTimestamp(), createdBy: own, disabled: false, mustChangePassword: true })
    await assertSucceeds(mk(`${own}m1`))
    await assertFails(mk(`${own}m2`))
  })
})
