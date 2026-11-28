import { useEffect, type RefObject } from 'react'

/**
 * .tint-card üçün kursoru izləyən glow + yüngül 3D əyilmə (07 §6.1c). Konteynerdə delegasiya olunur — dinamik siyahılarda da işləyir.
 * Amplituda kartın --tilt-max dəyərindən (standart 3°). prefers-reduced-motion və toxunma cihazlarında söndürülür.
 */
export function useCardTilt(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current
    if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover)').matches) return
    const move = (e: MouseEvent) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('.tint-card')
      if (!card || !root.contains(card)) return
      const max = parseFloat(getComputedStyle(card).getPropertyValue('--tilt-max')) || 3
      const r = card.getBoundingClientRect()
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
      card.style.setProperty('--mx', `${px * 100}%`)
      card.style.setProperty('--my', `${py * 100}%`)
      card.style.setProperty('--rx', `${(0.5 - py) * 2 * max}deg`)
      card.style.setProperty('--ry', `${(px - 0.5) * 2 * max}deg`)
    }
    const leave = (e: MouseEvent) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('.tint-card')
      if (card && !card.contains(e.relatedTarget as Node)) ['--mx', '--my', '--rx', '--ry'].forEach((v) => card.style.removeProperty(v))
    }
    root.addEventListener('mousemove', move)
    root.addEventListener('mouseout', leave)
    return () => { root.removeEventListener('mousemove', move); root.removeEventListener('mouseout', leave) }
  }, [ref])
}

/** Bütün səhifədə bir dəfə (main.tsx): sənəd səviyyəsində delegasiya — hər .tint-card avtomatik işləyir. */
export function installCardTilt() {
  if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover)').matches) return
  const ref = { current: document.body as HTMLElement | null }
  let last: HTMLElement | null = null
  document.addEventListener('mousemove', (e) => {
    const card = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('.tint-card') ?? null
    if (last && last !== card) { ['--mx', '--my', '--rx', '--ry'].forEach((v) => last!.style.removeProperty(v)) }
    last = card
    if (!card || !ref.current) return
    const max = parseFloat(getComputedStyle(card).getPropertyValue('--tilt-max')) || 3
    const r = card.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
    card.style.setProperty('--mx', `${px * 100}%`); card.style.setProperty('--my', `${py * 100}%`)
    card.style.setProperty('--rx', `${(0.5 - py) * 2 * max}deg`); card.style.setProperty('--ry', `${(px - 0.5) * 2 * max}deg`)
  }, { passive: true })
}
