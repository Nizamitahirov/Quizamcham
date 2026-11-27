/**
 * Tələbə: "Kurslarım" — başladığı kurslar (courses/{id}/progress/{uid} sənədləri üzrə).
 * Klient SDK-da collectionGroup sorğusu yoxdur; server yalnız çağıranın öz irəliləyişini oxuyur.
 */
import { randomBytes } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { authFrom, bearer, testHeader } from './auth.js'
import { byAccount, limit } from './ratelimit.js'
import { evaluateAnswer, SCORED_TYPES } from './shared/scoring.js'
import type { AnswerValue, Question } from './shared/types.js'
import { commit, loadDoc, pool } from './store.js'
import { ts, type Doc } from './values.js'

const BYPASS = { auth: null, bypass: true }
const fail = (code: string, statusCode = 400) => Object.assign(new Error(code), { statusCode, code })
const FLAGS = ['tab', 'blur', 'paste', 'copy', 'dual', 'fast']
/** Cavab dəyəri: mətn, mətn siyahısı və ya ədəd — ölçü məhdudiyyəti ilə. */
const cleanValue = (v: unknown): AnswerValue | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') return v.slice(0, 500)
  if (Array.isArray(v) && v.length <= 50 && v.every((x) => typeof x === 'string')) return (v as string[]).map((x) => x.slice(0, 200))
  return null
}
interface AttemptBody {
  quizId?: string; durationMs?: number; answers?: { qi?: number; value?: unknown; ms?: number }[]
  classId?: string; taskId?: string; courseId?: string; name?: string; flags?: Record<string, unknown>
}

/**
 * Məşq nəticəsi SERVERDƏ qiymətləndirilir (əvvəl klient "correct/total" yazırdı — sertifikat və müəllim jurnalı saxtalaşdırıla bilərdi).
 * Cəhd, sinif tapşırığının nəticəsi və kurs irəliləyişi yalnız buradan yazılır.
 */
export async function gradeAttempt(uid: string, b: AttemptBody) {
  const quizId = String(b.quizId ?? '')
  if (!/^[\w-]{1,128}$/.test(quizId)) throw fail('invalid-argument')
  const cat = await loadDoc(`catalog/${quizId}`)
  if (!cat || !Array.isArray(cat.questions)) throw fail('not-found', 404)
  const qs = cat.questions as unknown as Question[]
  const byQi = new Map<number, { value: AnswerValue | null; ms: number }>()
  for (const a of (Array.isArray(b.answers) ? b.answers : []).slice(0, 300)) {
    const qi = Number(a?.qi)
    if (Number.isInteger(qi) && qi >= 0 && qi < qs.length && !byQi.has(qi)) byQi.set(qi, { value: cleanValue(a?.value), ms: Number(a?.ms) || 0 })
  }
  let correct = 0, total = 0, score = 0
  qs.forEach((q, i) => {
    if (!SCORED_TYPES.has(q.type)) return
    total++
    const a = byQi.get(i)
    const ms = Math.min(Math.max(0, a?.ms ?? 0), (Number(q.timeLimit) || 30) * 1000)
    const ev = evaluateAnswer(q, a?.value ?? null, ms, 'speed')
    if (ev.correct) correct++
    score += Math.max(0, ev.points)
  })
  if (!total) return { correct: 0, total: 0, score: 0, pct: 0, course: null }
  const pct = Math.round((correct / total) * 100)
  const now = Date.now(), name = String(b.name ?? '').slice(0, 80)
  const writes: { op: 'set' | 'update'; path: string; data: Doc }[] = [{ op: 'set', path: `attempts/${randomBytes(10).toString('hex')}`, data: {
    uid, quizId, quizTitle: String(cat.title ?? '').slice(0, 120), correct, total, score, durationMs: Math.max(0, Math.min(86_400_000, Number(b.durationMs) || 0)), at: ts(now),
  } }]
  // sinif tapşırığı: yalnız üzv və tapşırıq bu quizə aiddirsə; ən yaxşı nəticə saxlanılır
  const cid = String(b.classId ?? ''), tid = String(b.taskId ?? '')
  if (cid && tid && /^[\w-]{1,128}$/.test(cid) && /^[\w-]{1,128}$/.test(tid)) {
    const [member, task, prev] = await Promise.all([loadDoc(`classes/${cid}/members/${uid}`), loadDoc(`classes/${cid}/tasks/${tid}`), loadDoc(`classes/${cid}/results/${uid}_${tid}`)])
    if (member && task && task.kind === 'practice' && task.quizId === quizId && !(prev && Number(prev.pct) >= pct)) {
      const flags = Object.fromEntries(Object.entries(b.flags ?? {}).filter(([k, v]) => FLAGS.includes(k) && typeof v === 'number' && v > 0).map(([k, v]) => [k, Math.min(1000, Math.round(v as number))]))
      writes.push({ op: 'set', path: `classes/${cid}/results/${uid}_${tid}`, data: { uid, name: name || String(member.name ?? ''), taskId: tid, score, correct, total, pct, ...(Object.keys(flags).length ? { flags } : {}), at: ts(now) } })
    }
  }
  // kurs: keçid faizinə çatıbsa bu quiz "keçilib" sayılır (ardıcıl kursda əvvəlkilər keçilməlidir)
  let course: { ok: boolean; need: number; done: string[]; complete: boolean } | null = null
  const coid = String(b.courseId ?? '')
  if (coid && /^[\w-]{1,128}$/.test(coid)) {
    const c = await loadDoc(`courses/${coid}`)
    const items = Array.isArray(c?.items) ? (c!.items as Doc[]).map((x) => String(x.quizId)) : []
    const idx = items.indexOf(quizId)
    if (c && idx >= 0) {
      const need = typeof c.passPct === 'number' ? c.passPct : 50
      const prev = await loadDoc(`courses/${coid}/progress/${uid}`)
      const prevDone = (Array.isArray(prev?.done) ? (prev!.done as string[]) : []).filter((q) => items.includes(q))
      const unlocked = c.sequential !== true || items.slice(0, idx).every((q) => prevDone.includes(q))
      const ok = pct >= need && unlocked
      const done = ok ? [...new Set([...prevDone, quizId])] : prevDone
      const complete = items.length > 0 && items.every((q) => done.includes(q))
      if (ok) writes.push({ op: 'set', path: `courses/${coid}/progress/${uid}`, data: {
        uid, name: name || String(prev?.name ?? ''), done, ...(complete ? { completedAt: prev?.completedAt ?? ts(now) } : {}), at: ts(now),
      } })
      course = { ok, need, done, complete }
    }
  }
  await commit(BYPASS, writes)
  return { correct, total, score, pct, course }
}

export function learnRoutes(app: FastifyInstance) {
  app.post<{ Body: AttemptBody }>('/api/learn/attempt', { preHandler: limit('attempt', 60, 600_000, byAccount) }, async (req) => {
    const { auth } = await authFrom(bearer(req), testHeader(req))
    if (!auth || auth.token.firebase?.sign_in_provider === 'anonymous') throw fail('auth/unauthenticated', 401)
    return gradeAttempt(auth.uid, req.body ?? {})
  })
  app.get('/api/learn/courses', async (req) => {
    const { auth } = await authFrom(bearer(req), testHeader(req))
    if (!auth) throw Object.assign(new Error('auth/unauthenticated'), { statusCode: 401, code: 'auth/unauthenticated' })
    const r = await pool.query<{ parent: string; data: Doc; course: Doc | null }>(
      `select p.parent, p.data, c.data as course from docs p
       left join docs c on c.path = split_part(p.parent, '/', 1) || '/' || split_part(p.parent, '/', 2)
       where p.parent like 'courses/%/progress' and p.id = $1 order by p.updated_at desc limit 50`, [auth.uid])
    const items = r.rows.filter((x) => x.course).map((x) => {
      const id = x.parent.split('/')[1]
      const course = { id, ...(x.course as Doc) } as Doc & { items?: { quizId: string }[] }
      const done = Array.isArray(x.data.done) ? (x.data.done as string[]) : []
      const n = (course.items ?? []).filter((i) => done.includes(i.quizId)).length
      return { course, done: n, completed: !!x.data.completedAt || (n > 0 && n === (course.items ?? []).length) }
    })
    return { items }
  })
}
