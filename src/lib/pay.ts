/** Payriff kartla ödəniş — klient tərəfi. Məbləğ və secret key serverdədir; burada yalnız plan/müddət seçilir. */
import { auth } from '../firebase/config'
import { currentLang } from '../i18n/az'

export type PayPlan = 'trainer' | 'pro' | 'business'
export type PayMonths = 1 | 3 | 12
export type PayState = 'CREATED' | 'PENDING' | 'PAID' | 'FAILED' | 'REVIEW' | 'EXPIRED'
export interface PayStatus { id: string; plan: PayPlan; months: number; amount: number; currency: string; status: PayState; licenseUntil: number | null }

const enabled = import.meta.env.VITE_BACKEND === 'jabr'
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const tk = await auth.currentUser?.getIdToken().catch(() => '')
  const r = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...(tk ? { authorization: `Bearer ${tk}` } : {}) } })
  const j = (await r.json().catch(() => ({}))) as T & { code?: string; error?: string }
  if (!r.ok) throw Object.assign(new Error(j.code ?? j.error ?? String(r.status)), { code: j.code ?? String(r.status) })
  return j
}

export async function payQuote(): Promise<{ prices: Record<PayPlan, Record<PayMonths, number>>; configured: boolean } | null> {
  if (!enabled) return null
  return call<{ prices: Record<PayPlan, Record<PayMonths, number>>; configured: boolean }>('/api/pay/quote').catch(() => null)
}
/** Sifariş yaradır və Payriff ödəniş səhifəsinə yönləndirir. */
export async function startCheckout(plan: PayPlan, months: PayMonths) {
  const r = await call<{ paymentUrl: string }>('/api/pay/checkout', { method: 'POST', body: JSON.stringify({ plan, months, lang: currentLang() }) })
  window.location.assign(r.paymentUrl)
}
export const payStatus = (id: string) => call<PayStatus>(`/api/pay/${encodeURIComponent(id)}`)
/** Super admin: son ödənişlər (konsol). */
export interface PayRow extends PayStatus { email: string; uid: string; createdAt: number; paidAt: number | null }
export const payList = () => call<{ items: PayRow[]; configured?: boolean }>('/api/pay')
