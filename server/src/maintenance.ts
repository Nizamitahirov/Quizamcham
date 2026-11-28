/**
 * Serverdə birdəfəlik/təkrarlana bilən məlumat düzəlişləri (hər deploy-da işə düşür, artıq düzəldilibsə heç nə etmir).
 *   node dist/maintenance.js
 */
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { pool } from './store.js'

const FIXES: { name: string; sql: string }[] = [
  // Köhnə təşkilat adı (AmCham) profil və oyun qeydlərindən çıxarılır
  { name: 'profiles.org: amcham', sql: `update docs set data = jsonb_set(data, '{org}', '""') where parent = 'profiles' and data->>'org' ilike '%amcham%'` },
  { name: 'games.host.org: amcham', sql: `update docs set data = jsonb_set(data, '{host,org}', '""') where parent = 'games' and data #>> '{host,org}' ilike '%amcham%'` },
  // köhnə anonim oyunçu hesabları (30 gündən çox girişsiz) və vaxtı keçmiş sessiyalar / sıfırlama linkləri
  { name: 'auth: stale anonymous', sql: `delete from auth_users where provider = 'anonymous' and coalesce(last_login_at, created_at) < now() - interval '30 days'` },
  { name: 'auth: expired sessions', sql: `delete from sessions where expires_at < now()` },
  { name: 'auth: old resets', sql: `delete from password_resets where expires_at < now() - interval '1 day'` },
  // 14 gündən köhnə, açıq qalmış PIN-lər (lobbidə tərk edilmiş oyunlar) sərbəst buraxılır — PIN fondu tükənməsin
  { name: 'pins: stale active', sql: `update docs set data = jsonb_set(data, '{active}', 'false') where parent = 'pins' and data->>'active' = 'true' and updated_at < now() - interval '14 days'` },
  // yarımçıq qalmış kart ödənişləri (istifadəçi Payriff səhifəsini bağlayıb) — 2 gündən sonra "EXPIRED"; gec bildiriş gəlsə yenə yoxlanılır
  { name: 'payments: expired', sql: `update payments set status = 'EXPIRED' where status in ('CREATED','PENDING') and created_at < now() - interval '2 days'` },
]
const done: Record<string, number> = {}
for (const f of FIXES) done[f.name] = (await pool.query(f.sql).catch(() => ({ rowCount: 0 }))).rowCount ?? 0
// silinmiş siniflərin faylları (cədvəl + disk)
const orphans = await pool.query<{ id: string }>(`delete from files f where not exists (select 1 from docs d where d.path = 'classes/' || f.class_id) returning id`).catch(() => ({ rows: [] as { id: string }[] }))
const dir = process.env.FILES_DIR ?? '/data/files'
await Promise.all(orphans.rows.map((f) => rm(path.join(dir, f.id), { force: true })))
done['files: orphan class files'] = orphans.rows.length
console.log(JSON.stringify({ ok: true, maintenance: done }))
await pool.end()
