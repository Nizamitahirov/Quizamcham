/**
 * Jabr serveri ilə əsas axınlar (brauzerdə, real API və Postgres ilə):
 *  - məşq → sertifikat → /verify səhifəsində təsdiq
 *  - sinif tapşırığı: tələbə təhvil verir → müəllim qiymətləndirir → tələbə qiyməti görür
 *  - sertifikat dizayneri: önizləmə çəkilir
 *  - kampaniya: alıcını siyahıdan çıxarmaq
 *  - oyunçu əlçatanlığı: şrift və böyük mətn tətbiq olunur
 */
import { expect, test } from '@playwright/test'
import { API, catalogQuiz, getDoc, login, makeUser, seed, ts } from './helpers'

test('məşq → sertifikat (QR kodlu) → ictimai yoxlama səhifəsi', async ({ page }) => {
  const author = await makeUser('trainer', 'Author')
  const student = await makeUser('student', 'Aysel')
  const quiz = await catalogQuiz(author.uid)
  await login(page, student)
  await page.goto(`/learn/${quiz.id}`)
  const next = page.getByRole('button', { name: /Növbəti|Nəticəyə bax/ })
  await page.getByRole('button', { name: /Bakı/ }).click()
  await next.click()
  await page.getByRole('button', { name: /Doğru/ }).click()
  await next.click()
  // nəticə ekranı: sertifikat düyməsi (≥ 70%)
  const cert = page.getByRole('button', { name: 'Sertifikat' })
  await expect(cert).toBeVisible({ timeout: 30_000 })
  const [download] = await Promise.all([page.waitForEvent('download'), cert.click()])
  expect(download.suggestedFilename()).toMatch(/\.png$/)
  // server sertifikatı qeydə alıb — kod ilə yoxlama səhifəsi
  const r = await fetch(`${API}/api/certs`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-test-auth': Buffer.from(JSON.stringify({ uid: student.uid })).toString('base64') }, body: JSON.stringify({ kind: 'practice', ref: quiz.id }) })
  const c = (await r.json()) as { id: string }
  expect(c.id).toMatch(/^[A-HJ-NP-Z2-9]{10}$/)
  await page.goto(`${API}/verify/${c.id}`)
  await expect(page.getByText('Sertifikat təsdiqləndi')).toBeVisible()
  await expect(page.getByText('Aysel Test')).toBeVisible()
  await expect(page.getByText(quiz.title)).toBeVisible()
})

test('tapşırıq: tələbə təhvil verir → müəllim qiymətləndirir → tələbə qiyməti görür', async ({ browser }) => {
  const teacher = await makeUser('trainer', 'Teacher')
  const student = await makeUser('student', 'Murad')
  const cid = `c${Date.now().toString(36)}`, tid = 't1'
  await seed([
    { op: 'set', path: `classes/${cid}`, data: { ownerUid: teacher.uid, ownerName: teacher.name, name: 'E2E sinif', code: 'E2E123', archived: false, createdAt: ts() } },
    { op: 'set', path: `classes/${cid}/members/${student.uid}`, data: { uid: student.uid, name: student.name, email: student.email, code: 'E2E123', joinedAt: ts() } },
    { op: 'set', path: `classes/${cid}/tasks/${tid}`, data: { kind: 'assignment', title: 'Esse: iqlim', description: 'Qısa esse yazın.', points: 10, allowLate: true, dueAt: null, createdAt: ts() } },
  ])
  // tələbə
  const sp = await (await browser.newContext()).newPage()
  await login(sp, student)
  await sp.goto(`/learn/class/${cid}/task/${tid}`)
  await expect(sp.getByRole('heading', { name: 'Esse: iqlim' })).toBeVisible()
  await sp.getByPlaceholder('Cavabınızı bura yazın…').fill('İqlim dəyişikliyi qlobal problemdir.')
  await sp.getByRole('button', { name: 'Təhvil ver' }).click()
  await sp.getByRole('dialog').getByRole('button', { name: 'Təhvil ver' }).click()
  await expect(sp.getByText('Təhvil verildi ✓')).toBeVisible()
  // müəllim
  const tp = await (await browser.newContext({ viewport: { width: 1400, height: 950 } })).newPage()
  await login(tp, teacher)
  await tp.goto(`/admin/classes/${cid}`)
  await tp.getByRole('button', { name: 'Yoxla' }).click()
  await expect(tp.getByText('İqlim dəyişikliyi qlobal problemdir.')).toBeVisible()
  await tp.locator('input[type=number]').fill('8')
  await tp.getByPlaceholder('Tələbəyə şərh…').fill('Yaxşı iş!')
  await tp.getByRole('button', { name: 'Qiymətləndir və qaytar' }).click()
  await expect(tp.getByText('Qiymət qaytarıldı')).toBeVisible()
  const sub = await getDoc(`classes/${cid}/submissions/${student.uid}_${tid}`)
  expect(sub).toMatchObject({ grade: 8, status: 'returned' })
  // tələbə qiyməti görür
  await sp.reload()
  await expect(sp.getByText('8 / 10')).toBeVisible()
  await expect(sp.getByText('Yaxşı iş!')).toBeVisible()
})

test('sertifikat dizayneri: aktivləşdirmək və önizləmə', async ({ page }) => {
  const trainer = await makeUser('trainer', 'Designer')
  await login(page, trainer)
  await page.goto('/admin/profile?tab=cert')
  const sec = page.locator('section', { hasText: 'Sertifikat dizaynı' }).first()
  await sec.getByRole('switch').click()
  await sec.getByText('Müasir', { exact: true }).click()
  const img = sec.locator('img[alt="Sertifikatın önizləməsi"]')
  await expect(img).toBeVisible({ timeout: 20_000 })
  await expect.poll(async () => (await getDoc(`profiles/${trainer.uid}`))?.cert).toMatchObject({ on: true, template: 'modern' })
})

test('kampaniya: seçilmiş şəxslərdən birini çıxarmaq', async ({ page }) => {
  const admin = await makeUser('trainer', 'Super', { super: true })
  const a = await makeUser('student', 'Leyla'), b = await makeUser('student', 'Rauf')
  await login(page, admin)
  await page.goto('/admin/campaigns')
  await page.getByText('Seçilmiş şəxslər', { exact: true }).click()
  await page.locator('textarea.font-mono').fill(`${a.email}\n${b.email}`)
  await page.getByText('Xidməti elan', { exact: true }).first().click()
  const count = page.locator('span.text-2xl.font-black').first()
  await expect(count).toHaveText('2', { timeout: 15_000 })
  await page.getByRole('button', { name: `Çıxar: ${b.email}` }).click()
  await expect(count).toHaveText('1')
  await expect(page.getByText(/Çıxarılanlar \(1\)/)).toBeVisible()
})

test('əlçatanlıq: disleksiya rejimi və böyük mətn tətbiq olunur, yadda qalır', async ({ page }) => {
  const author = await makeUser('trainer', 'Author2')
  const student = await makeUser('student', 'Nigar')
  const quiz = await catalogQuiz(author.uid)
  await login(page, student)
  await page.goto(`/learn/${quiz.id}`)
  await page.getByRole('button', { name: 'Əlçatanlıq' }).click()
  await page.getByRole('menu').getByRole('radio', { name: 'Disleksiya' }).click()
  await page.getByRole('menuitemcheckbox', { name: /Böyük mətn/ }).click()
  const attrs = () => page.evaluate(() => [document.documentElement.dataset.a11yFont, document.documentElement.hasAttribute('data-a11y-large')])
  expect(await attrs()).toEqual(['dyslexic', true])
  // yenidən açılanda ilk rəsmdən əvvəl tətbiq olunur (theme-init.js)
  await page.reload()
  await expect.poll(attrs).toEqual(['dyslexic', true])
})

test('kartla ödəniş: dialoq, müddət və məbləğ, qayıdış bildirişi', async ({ page }) => {
  const trainer = await makeUser('trainer', 'Payer')
  await login(page, trainer)
  await page.goto('/pricing')
  await page.locator('[data-pay="trainer"]').click()
  const dlg = page.getByRole('dialog')
  await expect(dlg.getByRole('heading', { name: 'Kartla ödəniş' })).toBeVisible()
  await expect(dlg.getByText('15 ₼').first()).toBeVisible()
  await dlg.getByRole('radio', { name: /12 ay/ }).click()
  await expect(dlg.locator('.font-display')).toHaveText('150 ₼')
  await page.keyboard.press('Escape')
  await expect(dlg).toBeHidden()
  // naməlum ödəniş — uğursuz kimi göstərilir, lisenziya verilmir
  await page.goto('/pricing?pay=000000000000000000000000')
  await expect(page.locator('[data-pay-status]')).toContainText('Ödəniş tamamlanmadı', { timeout: 45_000 })
})

test('lobbi plan limiti: n/10 xəbərdarlığı, ödənişdən sonra limit avtomatik artır', async ({ page }) => {
  const tr = await makeUser('trainer', 'Capper')
  const past = Date.now() - 86_400_000
  await seed([{ op: 'update', path: `admins/${tr.uid}`, data: { licenseUntil: ts(past), trialEndsAt: ts(past), plan: 'trainer' } }])
  await login(page, tr)
  await page.goto('/admin')
  // brauzerdə Vite modulları: yol dəyişəndədir ki, tsc onu həll etməyə çalışmasın
  type Mods = { createQuiz(u: string, p: object, q: object[]): Promise<string>; launchQuiz(q: string, u: string): Promise<string> }
  const qid = await page.evaluate(async (uid) => {
    const path = '/src/firebase/db.ts'
    const m = (await import(/* @vite-ignore */ path)) as Mods
    return m.createQuiz(uid, { title: 'Limit testi' }, [{ id: 'q1', type: 'truefalse', text: '2 + 2 = 4', timeLimit: 20, points: 'standard', options: [{ id: 't', text: 'Doğru' }, { id: 'f', text: 'Yanlış' }], correct: ['t'] }] as never)
  }, tr.uid)
  const gid = (await page.evaluate(async ({ qid, uid }) => { const path = '/src/lib/gameEngine.ts'; return ((await import(/* @vite-ignore */ path)) as Mods).launchQuiz(qid, uid) }, { qid, uid: tr.uid })).split('/').pop()!
  await seed(Array.from({ length: 9 }, (_, i) => ({ op: 'set' as const, path: `games/${gid}/players/p${i}`, data: { firstName: `Oyunçu${i}`, lastName: 'T', score: 0, streak: 0, history: [], joinedAt: ts(), avatar: { emoji: '🦊', color: '#f97316' } } })))
  await page.goto(`/host/${gid}`)
  const cap = page.getByTestId('lobby-cap')
  await expect(cap).toContainText('9 / 10')
  await expect(cap).toContainText('Limitə 1 yer qalıb')
  await expect(cap.getByRole('link', { name: /Limiti artır/ })).toHaveAttribute('href', '/pricing')
  // host ödəniş edir → plan canlı yenilənir → oyunun limiti qaldırılır
  await seed([{ op: 'update', path: `admins/${tr.uid}`, data: { licenseUntil: ts(Date.now() + 30 * 86_400_000) } }])
  await expect(cap).toContainText('Limit 50 iştirakçıya qaldırıldı', { timeout: 15_000 })
  expect(((await getDoc(`games/${gid}`))?.settings as { maxPlayers: number }).maxPlayers).toBe(50)
})

test('AI sualları: "yoxlanmayıb" nişanı, Yoxladım, başlatmazdan əvvəl xəbərdarlıq', async ({ page }) => {
  const tr = await makeUser('trainer', 'Aiuser')
  await login(page, tr)
  await page.goto('/admin')
  type Mods = { createQuiz(u: string, p: object, q: object[]): Promise<string> }
  const tf = (id: string) => ({ id, type: 'truefalse', text: `Sual ${id}`, timeLimit: 20, points: 'standard', options: [{ id: 't', text: 'Doğru' }, { id: 'f', text: 'Yanlış' }], correct: ['t'], aiReview: true })
  const qid = await page.evaluate(async ({ uid, qs }) => { const path = '/src/firebase/db.ts'; return ((await import(/* @vite-ignore */ path)) as Mods).createQuiz(uid, { title: 'AI quiz' }, qs) }, { uid: tr.uid, qs: [tf('q1'), tf('q2')] })
  await page.goto(`/admin/quiz/${qid}`)
  await expect(page.getByTestId('ai-review')).toContainText('2 AI sualı yoxlanmayıb')
  await page.getByTestId('ai-check-q').getByRole('button', { name: 'Yoxladım' }).click()
  await expect(page.getByTestId('ai-review')).toContainText('1 AI sualı yoxlanmayıb')
  await page.getByRole('button', { name: /Oyunu başlat/ }).first().click()
  const dlg = page.getByRole('dialog')
  await expect(dlg).toContainText('1 AI sualı yoxlanmayıb')
  await dlg.getByRole('button', { name: /Ləğv|İmtina/ }).click()
  await page.getByTestId('ai-review').getByRole('button', { name: 'Hamısını yoxladım' }).click()
  await expect(page.getByTestId('ai-review')).toBeHidden()
})

test('lisenziya bitir: panel zolağı → 1 kliklə uzat → ödəniş pəncərəsi', async ({ page }) => {
  const tr = await makeUser('trainer', 'Renewer')
  await seed([{ op: 'update', path: `admins/${tr.uid}`, data: { plan: 'pro', licenseUntil: ts(Date.now() + 5 * 86_400_000) } }])
  await login(page, tr)
  await page.goto('/admin')
  await page.getByTestId('renew').click()
  await expect(page).toHaveURL(/\/pricing\?renew=pro/)
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Kartla ödəniş' })).toBeVisible()
})

test('cədvəl alətləri: oyunlar siyahısında axtarış, status filtri, sıralama və sıfırlama', async ({ page }) => {
  const tr = await makeUser('trainer', 'Tabler')
  await login(page, tr)
  await page.goto('/admin')
  type Mods = { createQuiz(u: string, p: object, q: object[]): Promise<string>; launchQuiz(q: string, u: string): Promise<string> }
  const tf = { id: 'q1', type: 'truefalse', text: '2 + 2 = 4', timeLimit: 20, points: 'standard', options: [{ id: 't', text: 'Doğru' }, { id: 'f', text: 'Yanlış' }], correct: ['t'] }
  const ids: string[] = []
  for (const title of ['Alma testi', 'Bakı testi']) {
    const gid = await page.evaluate(async ({ uid, title, q }) => {
      const p1 = '/src/firebase/db.ts', p2 = '/src/lib/gameEngine.ts'
      const qid = await ((await import(/* @vite-ignore */ p1)) as Mods).createQuiz(uid, { title }, [q])
      return ((await import(/* @vite-ignore */ p2)) as Mods).launchQuiz(qid, uid)
    }, { uid: tr.uid, title, q: tf })
    ids.push(gid.split('/').pop()!)
  }
  await seed([{ op: 'update', path: `games/${ids[0]}`, data: { phase: 'finished' } }])
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/admin/games')
  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(2)
  await page.getByPlaceholder(/PIN/).fill('bakı')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Bakı testi')
  await page.getByRole('button', { name: 'Sıfırla' }).click()
  await expect(rows).toHaveCount(2)
  await page.getByRole('combobox', { name: 'Status' }).selectOption('finished')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Alma testi')
  await page.getByRole('combobox', { name: 'Status' }).selectOption('all')
  // quiz adına görə sıralama: artan → azalan
  await page.getByRole('columnheader', { name: /Quiz/ }).getByRole('button').click()
  await expect(rows.first()).toContainText('Alma testi')
  await page.getByRole('columnheader', { name: /Quiz/ }).getByRole('button').click()
  await expect(rows.first()).toContainText('Bakı testi')
})
