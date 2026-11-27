/** Serverdəki qiymətləndirmə (tələbənin məşq nəticəsi serverdə yoxlanılır) klientdəki ilə eyni olmalıdır. */
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('server/src/shared/scoring.ts = src/lib/scoring.ts', () => {
  const body = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8').split('\n').filter((l) => !l.startsWith('import ') && !l.startsWith('// AVTOMATİK')).join('\n').trim()
  expect(body('../../server/src/shared/scoring.ts')).toBe(body('./scoring.ts'))
})
