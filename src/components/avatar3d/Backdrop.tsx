/**
 * Avatar studiyasının illüstrasiyalı səhnə fonu (SVG): səma, işıq şüaları, uzaq təpələr,
 * kənarlarda ağac siluetləri, döşəmədə duman və uçuşan "atəşböcəkləri". Rənglər seçilmiş fon cütündən gəlir.
 */
const mix = (a: string, b: string, p: number) => `color-mix(in srgb, ${a} ${p}%, ${b})`
const FLIES = [[62, 300, 2.2, 0], [118, 220, 1.6, 1.2], [300, 260, 2, .6], [338, 360, 1.4, 2], [90, 410, 1.8, 1.6], [250, 150, 1.3, .3], [190, 330, 1.2, 2.4], [355, 170, 1.7, 1.1]] as const
export function Backdrop({ bg }: { bg: readonly [string, string] }) {
  const [a, b] = bg
  const night = '#0B0920'
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="bd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix(a, '#fff', 70)} />
          <stop offset=".45" stopColor={a} />
          <stop offset="1" stopColor={mix(b, night, 70)} />
        </linearGradient>
        <radialGradient id="bd-sun" cx=".5" cy=".3" r=".5"><stop offset="0" stopColor="#fff" stopOpacity=".75" /><stop offset=".4" stopColor="#fff" stopOpacity=".18" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <linearGradient id="bd-ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id="bd-mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={mix(a, '#fff', 60)} stopOpacity="0" /><stop offset=".55" stopColor={mix(a, '#fff', 55)} stopOpacity=".28" /><stop offset="1" stopColor={mix(b, night, 50)} stopOpacity=".9" /></linearGradient>
        <radialGradient id="bd-vig" cx=".5" cy=".45" r=".75"><stop offset=".55" stopColor={night} stopOpacity="0" /><stop offset="1" stopColor={night} stopOpacity=".55" /></radialGradient>
      </defs>
      <rect width="400" height="600" fill="url(#bd-sky)" />
      <rect width="400" height="600" fill="url(#bd-sun)" />
      {/* işıq şüaları */}
      <g className="bd-rays">
        <polygon points="170,0 205,0 150,600 80,600" fill="url(#bd-ray)" />
        <polygon points="215,0 235,0 260,600 215,600" fill="url(#bd-ray)" opacity=".7" />
        <polygon points="245,0 290,0 380,600 300,600" fill="url(#bd-ray)" opacity=".55" />
      </g>
      {/* uzaq təpələr */}
      <path d="M0 330 Q60 280 120 315 T240 300 T400 290 V600 H0Z" fill={mix(b, a, 45)} opacity=".55" />
      <path d="M0 380 Q80 330 160 372 T300 350 T400 362 V600 H0Z" fill={mix(b, night, 75)} opacity=".6" />
      {/* ağac siluetləri — sol */}
      <g fill={mix(b, night, 35)} opacity=".92">
        <rect x="28" y="170" width="16" height="330" rx="6" />
        <ellipse cx="36" cy="160" rx="70" ry="58" /><ellipse cx="-10" cy="230" rx="62" ry="54" /><ellipse cx="74" cy="214" rx="46" ry="40" />
        <rect x="-6" y="300" width="12" height="250" rx="5" /><ellipse cx="0" cy="300" rx="44" ry="40" />
        <path d="M0 470 Q30 440 70 470 T120 480 V600 H0Z" />
      </g>
      {/* ağac siluetləri — sağ */}
      <g fill={mix(b, night, 30)} opacity=".92">
        <rect x="350" y="150" width="18" height="360" rx="6" />
        <ellipse cx="360" cy="140" rx="74" ry="60" /><ellipse cx="410" cy="215" rx="60" ry="56" /><ellipse cx="318" cy="200" rx="44" ry="38" />
        <path d="M290 480 Q330 450 370 478 T420 470 V600 H280Z" />
      </g>
      {/* lianalar */}
      <g stroke={mix(b, night, 30)} strokeWidth="3" fill="none" opacity=".7" strokeLinecap="round">
        <path d="M70 200 C 76 250, 64 290, 72 340" /><path d="M330 190 C 324 240, 338 280, 330 320" /><path d="M95 205 C 100 235, 92 255, 98 280" />
      </g>
      <rect y="330" width="400" height="270" fill="url(#bd-mist)" />
      {/* atəşböcəkləri */}
      <g fill="#FFF7C2">
        {FLIES.map(([x, y, r, d], i) => (
          <circle key={i} cx={x} cy={y} r={r} className="bd-fly" style={{ animationDelay: `${d}s` }} />
        ))}
      </g>
      <rect width="400" height="600" fill="url(#bd-vig)" />
    </svg>
  )
}
