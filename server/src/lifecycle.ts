/**
 * Abunə həyat dövrü (səyahət xəritəsindən):
 * 1) Sınaq ilk canlı oyundan sayılır: özü qeydiyyatdan keçən təlimçi ilk oyununu yaradanda Pro sınağı
 *    həmin andan ən azı 3 gün davam edir (hesab başına bir dəfə; e-poçt hash-i ilə qorunur).
 * 2) Bitmə xatırlatmaları: lisenziya bitməzdən 7/3/1 gün, sınaq bitməzdən 1 gün əvvəl məktub — 1 kliklə uzatma keçidi ilə.
 */
import { createHash } from 'node:crypto'
import { commit, loadDoc, pool } from './store.js'
import { sendMail } from './mailer.js'
import { pickLang, renewEmail } from './emails.js'
import type { Doc, J } from './values.js'

const DAY = 86_400_000
export const TRIAL_MS = 3 * DAY
const BYPASS = { auth: null, bypass: true } as const
const ms = (v: J | undefined) => (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { __t?: unknown }).__t === 'number' ? (v as { __t: number }).__t : 0)
const markerPath = (email: string) => `trialUsed/${createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 40)}`

/** İlk canlı oyun: sınaq bu andan ən azı 3 gün davam edir. */
export async function trialFromFirstGame(uid: string, now = Date.now()) {
  const a = await loadDoc(`admins/${uid}`)
  if (!a || a.source !== 'signup' || a.licenseUntil || a.firstGameAt) return
  const email = String(a.email ?? '')
  const marker = email ? await loadDoc(markerPath(email)) : null
  // hesabı silib eyni e-poçtla qayıdan bu bonusu ikinci dəfə almır
  if (marker?.gameAnchored === true) { await commit(BYPASS, [{ op: 'update', path: `admins/${uid}`, data: { firstGameAt: { __t: now } } }]); return }
  const cur = ms(a.trialEndsAt) || (ms(a.createdAt) ? ms(a.createdAt) + TRIAL_MS : 0)
  const end = Math.max(cur, now + TRIAL_MS)
  await commit(BYPASS, [
    { op: 'update', path: `admins/${uid}`, data: { firstGameAt: { __t: now }, trialEndsAt: { __t: end } } },
    ...(email ? [{ op: 'set' as const, path: markerPath(email), data: { endsAt: { __t: end }, gameAnchored: true } }] : []),
  ])
}

/** Hansı xatırlatma vaxtıdır (yoxdursa null). Açar eyni bitmə tarixi üçün bir dəfə göndərilməni təmin edir. */
export function dueReminder(a: Doc | null, now: number): { key: string; days: number; until: number; trial: boolean; plan: string } | null {
  if (!a || a.source !== 'signup' || a.disabled === true) return null
  const lic = ms(a.licenseUntil)
  if (lic) {
    if (lic <= now) return null
    const step = [1, 3, 7].find((d) => lic - now <= d * DAY)
    if (!step) return null
    return { key: `lic:${lic}:${step}`, days: Math.max(1, Math.ceil((lic - now) / DAY)), until: lic, trial: false, plan: String(a.plan ?? 'pro') }
  }
  const end = ms(a.trialEndsAt) || (ms(a.createdAt) ? ms(a.createdAt) + TRIAL_MS : 0)
  if (!end || end <= now || end - now > DAY) return null
  return { key: `trial:${end}:1`, days: 1, until: end, trial: true, plan: 'pro' }
}

export async function sendReminders(now = Date.now()): Promise<number> {
  const site = (process.env.PUBLIC_URL ?? '').replace(/\/$/, '') || 'https://jabr.az'
  const admins = await pool.query<{ id: string; data: Doc }>("select id, data from docs where parent = 'admins' and data->>'source' = 'signup'")
  let sent = 0
  for (const { id: uid, data: a } of admins.rows) {
    const due = dueReminder(a, now)
    if (!due) continue
    const log = await loadDoc(`reminders/${uid}`)
    const keys = Array.isArray(log?.keys) ? (log!.keys as string[]) : []
    if (keys.includes(due.key)) continue
    const au = await pool.query<{ email: string | null; disabled: boolean }>('select email, disabled from auth_users where uid = $1', [uid])
    const email = String(au.rows[0]?.email || a.email || '').trim()
    if (!email || au.rows[0]?.disabled) continue
    const u = await loadDoc(`users/${uid}`)
    const plan = ['trainer', 'pro', 'business'].includes(due.plan) ? due.plan : 'pro'
    const url = due.trial ? `${site}/pricing?renew=pro` : `${site}/pricing?renew=${plan}`
    const m = renewEmail(pickLang(u?.lang), { name: String(u?.firstName ?? '').trim(), days: due.days, until: due.until, trial: due.trial, url }, site)
    const r = await sendMail(email, m.subject, m.text, m.html, { tags: ['reminder'] }).catch(() => ({ sent: false }))
    if (!r.sent) continue
    await commit(BYPASS, [{ op: 'set', path: `reminders/${uid}`, data: { keys: [...keys.slice(-20), due.key], at: { __t: now } } }])
    sent++
  }
  return sent
}

export function startLifecycle() {
  if (process.env.ALLOW_TEST_AUTH === '1') return // testlərdə yox (marşrutla əl ilə işlədilir)
  const tick = () => { void sendReminders().catch((e) => console.error('[reminders]', e)) }
  setTimeout(tick, 5 * 60_000)
  setInterval(tick, 60 * 60_000).unref()
}
