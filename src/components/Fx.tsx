/** 3D ikonlar (Microsoft Fluent Emoji 3D, MIT lisenziyası — public/fx/LICENSE.txt). */
export type FxName =
  | 'trophy' | 'fire' | 'gem_stone' | 'wrapped_gift' | 'crown' | 'coin' | 'star' | 'glowing_star' | 'rocket' | 'sports_medal'
  | '1st_place_medal' | '2nd_place_medal' | '3rd_place_medal' | 'party_popper' | 'books' | 'graduation_cap' | 'high_voltage' | 'brain'
  | 'video_game' | 'sparkles' | 'hundred_points' | 'seedling' | 'shield' | 'locked' | 'light_bulb' | 'volcano' | 'money_bag'
  | 'chart_increasing' | 'bell' | 'puzzle_piece' | 'crystal_ball' | 'joystick' | 'ticket' | 'mobile_phone' | 'memo' | 'alarm_clock'
  | 'bullseye' | 'check_mark_button' | 'robot' | 'card_index_dividers' | 'school' | 'briefcase' | 'artist_palette' | 'top_hat'
  | 'cowboy_hat_face' | 'billed_cap' | 'sunglasses' | 'headphone' | 'dashing_away' | 'smiling_face_with_sunglasses'

export function Fx({ name, size = 48, className = '', alt = '' }: { name: FxName; size?: number; className?: string; alt?: string }) {
  return <img src={`/fx/${name}.webp`} width={size} height={size} alt={alt} aria-hidden={alt ? undefined : true} loading="lazy" decoding="async" draggable={false} className={`fx ${className}`} />
}
