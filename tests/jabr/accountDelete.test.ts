/** Hesabın silinməsi təkrar təsdiq tələb edir: köhnə (açıq qalmış) sessiya ilə şifrəsiz silmək olmur. */
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

/** pg — serverin asılılığıdır (kökdə tip faylı yoxdur), e2e köməkçisi kimi oradan götürülür. */
type Db = { connect(): Promise<void>; query(q: string, v?: unknown[]): Promise<{ rowCount: number | null }>; end(): Promise<void> }
const { Client } = createRequire(import.meta.url)('../../server/node_modules/pg') as { Client: new (o: { connectionString: string }) => Db }
const BASE = process.env.JABR_TEST_URL ?? 'http://127.0.0.1:3100'
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:test@localhost:5432/jabr_test'
const post = (path: string, body: unknown, token?: string) =>
  fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })

describe('hesabın silinməsi', () => {
  it('köhnə sessiya: şifrəsiz və ya səhv şifrə ilə olmur, düzgün şifrə ilə olur', async () => {
    const email = `del${Date.now().toString(36)}@x.az`, password = 'Delete-Me-123'
    const r = await post('/api/auth/signup', { email, password })
    const { token, user } = (await r.json()) as { token: string; user: { uid: string } }
    // sessiyanı "köhnə" et (1 saat əvvəl yaradılmış kimi)
    const db = new Client({ connectionString: DB }); await db.connect()
    await db.query("update sessions set created_at = now() - interval '1 hour' where uid = $1", [user.uid])
    expect((await post('/api/auth/delete', {}, token)).status).toBe(401)
    expect((await post('/api/auth/delete', { password: 'wrong-pass-1' }, token)).status).toBe(401)
    expect((await db.query('select 1 from auth_users where uid = $1', [user.uid])).rowCount).toBe(1)
    expect((await post('/api/auth/delete', { password }, token)).status).toBe(200)
    expect((await db.query('select 1 from auth_users where uid = $1', [user.uid])).rowCount).toBe(0)
    await db.end()
  })
})
