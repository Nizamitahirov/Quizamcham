/**
 * Məşq nəticəsi serverdə qiymətləndirilir: klient "correct/total" yaza bilmir, sinif nəticəsi və kurs irəliləyişi
 * yalnız server tərəfindən (həqiqi cavablara görə) yazılır — sertifikatlar saxtalaşdırıla bilmir.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from './rules-unit-testing'
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc } from '../../src/lib/jdb/firestore'

const BASE = process.env.JABR_TEST_URL ?? 'http://127.0.0.1:3100'
const hdr = (uid: string) => ({ 'content-type': 'application/json', 'x-test-auth': Buffer.from(JSON.stringify({ uid })).toString('base64') })
const post = async (uid: string, body: unknown) => {
  const r = await fetch(`${BASE}/api/learn/attempt`, { method: 'POST', headers: hdr(uid), body: JSON.stringify(body) })
  return { status: r.status, body: (await r.json()) as Record<string, unknown> & { pct: number; correct: number; total: number; course: { ok: boolean; done: string[]; complete: boolean } | null } }
}
const cert = async (uid: string, kind: string, ref: string) => (await fetch(`${BASE}/api/certs`, { method: 'POST', headers: hdr(uid), body: JSON.stringify({ kind, ref }) })).status
let env: RulesTestEnvironment
/** sertifikatlar ayrı cədvəldədir (clearFirestore silmir) — hər işə salmada yeni tələbə */
const STU = `stu${Date.now().toString(36)}`
const q = (id: string, correct: string) => ({ id, type: 'single', text: id, timeLimit: 20, points: 'standard', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correct: [correct] })

beforeAll(async () => {
  env = await initializeTestEnvironment()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore()
    await setDoc(doc(d, 'users', STU), { type: 'student', firstName: 'Lalə', lastName: 'M', email: 'l@x.az', onboarded: true })
    await setDoc(doc(d, 'catalog', 'qa'), { title: 'Quiz A', author: 'T', publishedBy: 'tch', questions: [q('1', 'a'), q('2', 'b'), { ...q('3', 'a'), type: 'poll' }] })
    await setDoc(doc(d, 'catalog', 'qb'), { title: 'Quiz B', author: 'T', publishedBy: 'tch', questions: [q('1', 'a')] })
    await setDoc(doc(d, 'classes', 'cl1'), { ownerUid: 'tch', name: 'S', code: 'ABC123', archived: false })
    await setDoc(doc(d, 'classes', 'cl1', 'members', STU), { uid: STU, name: 'Lalə M', email: 'l@x.az', code: 'ABC123' })
    await setDoc(doc(d, 'classes', 'cl1', 'tasks', 't1'), { kind: 'practice', title: 'A', quizId: 'qa' })
    await setDoc(doc(d, 'courses', 'co1'), { ownerUid: 'tch', ownerName: 'T', title: 'Kurs', sequential: true, passPct: 100, items: [{ quizId: 'qa', title: 'A' }, { quizId: 'qb', title: 'B' }] })
  })
})

describe('serverdə qiymətləndirilən məşq', () => {
  it('klient cəhdi, sinif nəticəsini və kurs irəliləyişini birbaşa yaza bilmir', async () => {
    const d = env.authenticatedContext(STU).firestore()
    await assertFails(addDoc(collection(d, 'attempts'), { uid: STU, quizId: 'qa', quizTitle: 'x', correct: 2, total: 2, score: 2000, durationMs: 1, at: serverTimestamp() }))
    await assertFails(setDoc(doc(d, 'classes', 'cl1', 'results', `${STU}_t1`), { uid: STU, name: 'L', taskId: 't1', score: 1, correct: 2, total: 2, pct: 100, at: serverTimestamp() }))
    await assertFails(setDoc(doc(d, 'courses', 'co1', 'progress', STU), { uid: STU, name: 'L', done: ['qa', 'qb'], at: serverTimestamp() }))
  })

  it('anonim və girişsiz istifadəçi qəbul edilmir; naməlum quiz — 404', async () => {
    expect((await fetch(`${BASE}/api/learn/attempt`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"quizId":"qa"}' })).status).toBe(401)
    expect((await post(STU, { quizId: 'nope', answers: [] })).status).toBe(404)
  })

  it('nəticə həqiqi cavablara görə hesablanır (sorğu sayılmır); səhv cəhd sertifikat vermir', async () => {
    const bad = await post(STU, { quizId: 'qa', answers: [{ qi: 0, value: 'b', ms: 1000 }, { qi: 1, value: 'a', ms: 1000 }], correct: 2, total: 2 })
    expect(bad.body).toMatchObject({ correct: 0, total: 2, pct: 0 })
    expect(await cert(STU, 'practice', 'qa')).toBe(403)
  })

  it('düzgün cavablar → cəhd, sinif nəticəsi; ardıcıl kurs: B, A-dan əvvəl keçilmir; tam keçəndə kurs sertifikatı', async () => {
    // B əvvəl — kilidlidir
    const early = await post(STU, { quizId: 'qb', answers: [{ qi: 0, value: 'a', ms: 500 }], courseId: 'co1' })
    expect(early.body.course).toMatchObject({ ok: false })
    const a = await post(STU, { quizId: 'qa', answers: [{ qi: 0, value: 'a', ms: 500 }, { qi: 1, value: 'b', ms: 500 }], classId: 'cl1', taskId: 't1', courseId: 'co1', name: 'Lalə M' })
    expect(a.body).toMatchObject({ correct: 2, total: 2, pct: 100 })
    expect(a.body.course).toMatchObject({ ok: true, done: ['qa'], complete: false })
    expect(await cert(STU, 'practice', 'qa')).toBe(200)
    expect(await cert(STU, 'course', 'co1')).toBe(403)
    const b = await post(STU, { quizId: 'qb', answers: [{ qi: 0, value: 'a', ms: 500 }], courseId: 'co1' })
    expect(b.body.course).toMatchObject({ ok: true, complete: true })
    expect(await cert(STU, 'course', 'co1')).toBe(200)
    await env.withSecurityRulesDisabled(async (ctx) => {
      expect((await getDoc(doc(ctx.firestore(), 'classes', 'cl1', 'results', `${STU}_t1`))).data()).toMatchObject({ pct: 100, correct: 2, total: 2 })
    })
  })

  it('sinif nəticəsi: üzv olmayan və ya tapşırıq başqa quizə aiddirsə yazılmır', async () => {
    await post('other', { quizId: 'qa', answers: [{ qi: 0, value: 'a' }, { qi: 1, value: 'b' }], classId: 'cl1', taskId: 't1' })
    await post(STU, { quizId: 'qb', answers: [{ qi: 0, value: 'a' }], classId: 'cl1', taskId: 't1' })
    await env.withSecurityRulesDisabled(async (ctx) => {
      expect((await getDoc(doc(ctx.firestore(), 'classes', 'cl1', 'results', 'other_t1'))).exists()).toBe(false)
    })
  })
})
