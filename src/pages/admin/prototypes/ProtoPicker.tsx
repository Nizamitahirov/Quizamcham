/** Prototip seçicisi (harness chrome — "prototype" skill spesifikasiyası). 1–N, ←/→ klavişləri; ?v= URL-də saxlanılır. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import './proto-picker.css'

export function useVariant(n: number) {
  const [sp, setSp] = useSearchParams()
  const req = Number(sp.get('v'))
  const [cur, setCur] = useState(req >= 1 && req <= n ? req - 1 : 0)
  const set = (i: number) => { if (i < 0 || i >= n) return; setCur(i); setSp({ v: String(i + 1) }, { replace: true }) }
  return [cur, set] as const
}

/** top — variantın alt-mərkəzində öz elementi (məs. telefon menyusu) olanda seçici yuxarı qalxır (spesifikasiyanın yeganə icazəli dəyişikliyi). */
export function ProtoPicker({ names, cur, set, top }: { names: string[]; cur: number; set: (i: number) => void; top?: boolean }) {
  const hl = useRef<HTMLSpanElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    const el = items.current[cur]
    if (el && hl.current) { hl.current.style.width = `${el.offsetWidth}px`; hl.current.style.transform = `translateX(${el.offsetLeft}px)` }
  }, [cur])
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true))); return () => cancelAnimationFrame(id) }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= names.length) set(n - 1)
      else if (e.key === 'ArrowRight') set((cur + 1) % names.length)
      else if (e.key === 'ArrowLeft') set((cur - 1 + names.length) % names.length)
    }
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  })
  return createPortal(
    <nav className="proto-picker" aria-label="Prototype variants" data-ready={ready || undefined} data-position={top ? 'top' : undefined}>
      <span ref={hl} className="proto-picker-highlight" aria-hidden="true" />
      {names.map((v, i) => (
        <button key={v} ref={(el) => { items.current[i] = el }} className="proto-picker-item" data-active={i === cur || undefined} aria-current={i === cur ? 'true' : undefined} onClick={() => set(i)}>{v}</button>
      ))}
    </nav>, document.body)
}
