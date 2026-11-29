/**
 * Bitmə xatırlatmasının vaxtı — təmiz funksiya, heç bir server asılılığı yoxdur
 * (frontend testləri də import edir; pg/nodemailer çəkilməməlidir).
 */
type V = unknown
type D = Record<string, V>
const DAY = 86_400_000
const TRIAL_MS = 3 * DAY
const ms = (v: V) => (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { __t?: unknown }).__t === 'number' ? (v as { __t: number }).__t : 0)

/** Hansı xatırlatma vaxtıdır (yoxdursa null). Açar eyni bitmə tarixi üçün bir dəfə göndərilməni təmin edir. */
export function dueReminder(a: D | null, now: number): { key: string; days: number; until: number; trial: boolean; plan: string } | null {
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

