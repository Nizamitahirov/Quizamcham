/**
 * Jabr-ın oyun dili: 4 cavab rəngi + forma (▲ ◆ ● ■). Platformanın ikinci vizual dili —
 * vurğu, ikon kafelləri, boş vəziyyətlər və nadir sevinc anları üçün.
 */
export type ShapeKind = 'tri' | 'dia' | 'cir' | 'sq'
export const PLAY = [
  { kind: 'tri', color: 'var(--play-red)', bg: 'var(--play-red-grad)', tile: 'tile-red' },
  { kind: 'dia', color: 'var(--play-blue)', bg: 'var(--play-blue-grad)', tile: 'tile-blue' },
  { kind: 'cir', color: 'var(--play-yellow)', bg: 'var(--play-yellow-grad)', tile: 'tile-yellow' },
  { kind: 'sq', color: 'var(--play-green)', bg: 'var(--play-green-grad)', tile: 'tile-green' },
] as const satisfies readonly { kind: ShapeKind; color: string; bg: string; tile: string }[]

export function Shape({ kind, size = 16, color = 'currentColor', className = '' }: { kind: ShapeKind; size?: number; color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className={className} aria-hidden fill={color}>
      {kind === 'tri' && <path d="M10 2.6 18.4 17.4H1.6Z" strokeLinejoin="round" />}
      {kind === 'dia' && <path d="M10 1.5 18.5 10 10 18.5 1.5 10Z" />}
      {kind === 'cir' && <circle cx="10" cy="10" r="8" />}
      {kind === 'sq' && <rect x="2.5" y="2.5" width="15" height="15" rx="3" />}
    </svg>
  )
}

/** 4 kiçik rəngli forma — loqonun yanında, başlıq vurğusu kimi. */
export function ShapeRow({ size = 12, gap = 4, className = '' }: { size?: number; gap?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center ${className}`} style={{ gap }} aria-hidden>
      {PLAY.map((p) => <Shape key={p.kind} kind={p.kind} size={size} color={p.color} />)}
    </span>
  )
}

/** i-ci rəngli ikon kafeli sinfi (dövri). */
export const playTile = (i: number) => PLAY[i % 4].tile
