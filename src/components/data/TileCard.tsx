/**
 * Mobil data görünüşü (07 §3.4): bir qeyd = bir kart. Başlıq (açar sahə), 2–4 "etiket: dəyər", status chip-i, əməliyyatlar.
 * Toxunma hədəfi ≥ 44px; kliklənən kart klaviatura ilə də açılır (Enter/Space).
 */
import type { ReactNode } from 'react'

export type Tone = 'brand' | 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'violet'
const TONE: Record<Tone, string> = {
  brand: 'chip-brand', neutral: 'chip-muted', info: 'chip-info', success: 'chip-ok', warning: 'chip-warn', danger: 'chip-bad', violet: 'chip-violet',
}
/** Semantik nişan (Badge) — soft fon + tünd/açıq mətn, hər iki temada AA. */
export function Badge({ tone = 'neutral', dot, children, className = '' }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={`chip ${TONE[tone]} ${className}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />
}
/** Yüklənmə yeri tutucusu — boş ekran əvəzinə (07 §4). */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="card flex flex-col gap-3 p-4" aria-hidden>
      <Skeleton className="h-4 w-2/5" />
      {Array.from({ length: lines }, (_, i) => <Skeleton key={i} className={`h-3 ${i % 2 ? 'w-3/5' : 'w-4/5'}`} />)}
    </div>
  )
}
export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="card overflow-hidden" aria-busy="true">
      <div className="h-10 border-b border-line bg-raised" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-0">
          <Skeleton className="h-3.5 w-1/4" /><Skeleton className="h-3.5 w-1/5" /><Skeleton className="ml-auto h-3.5 w-16" />
        </div>
      ))}
    </div>
  )
}

export interface TileField { label: string; value: ReactNode }
export function TileCard({ title, subtitle, leading, fields = [], badge, actions, onClick }: {
  title: ReactNode; subtitle?: ReactNode; leading?: ReactNode; fields?: TileField[]; badge?: ReactNode; actions?: ReactNode; onClick?: () => void
}) {
  const click = onClick ? {
    role: 'button' as const, tabIndex: 0, onClick,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } },
  } : {}
  return (
    <div className={`card glossy-card flex min-h-[44px] w-full max-w-full flex-col gap-3 p-4 ${onClick ? 'cursor-pointer transition-colors hover:border-line-strong' : ''}`} {...click}>
      <div className="flex items-start gap-3">
        {leading}
        <div className="min-w-0 flex-1">
          <div className="truncate text-ui-lg font-semibold text-fg">{title}</div>
          {subtitle && <div className="truncate text-meta text-muted">{subtitle}</div>}
        </div>
        {badge}
      </div>
      {fields.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          {fields.slice(0, 4).map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-micro font-semibold uppercase tracking-wide text-muted">{f.label}</dt>
              <dd className="truncate text-ui text-fg2">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {actions && <div className="flex flex-wrap items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>{actions}</div>}
    </div>
  )
}
export function TileCardList({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2">{children}</div>
}
