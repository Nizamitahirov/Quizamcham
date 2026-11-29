import { Section } from '../../components/kit'
import { FilterSelect, SortTh, TableToolbar, useTable } from '../../components/TableTools'
import { IntegrityTable, useIntegrityRows } from '../../components/IntegrityPanel'
import { ShieldAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { fmtDateTime } from '../../lib/format'
import { Link, useParams } from 'react-router-dom'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { loadReport, reportCsv, reportRows, questionRows, answerText, type GameReportData } from '../../lib/report'
import { PremiumBadge, useFeature } from '../../components/Premium'
import { SCORED_TYPES } from '../../lib/scoring'
import { download } from '../../lib/csv'
import { t } from '../../i18n/az'
import { Spinner } from '../../components/ui'
import { ArrowLeft, Check, Download, MessageSquare, Star, X } from 'lucide-react'
import { useFeedback } from '../../lib/feedback'
import { AssignmentPanel } from './AssignmentPanel'
import { Avatar } from '../../components/Avatar'
import { TILE_COLORS } from '../../components/AnswerTile'
import type { Game } from '../../types'
import { AiGradeOpen, AiInsightsPanel } from './AiReport'

export default function GameReport() {
  const { gameId } = useParams()
  const [game, setGame] = useState<Game | null>(null)
  const [r, setR] = useState<GameReportData | null>(null)
  const [denied, setDenied] = useState(false)
  const fb = useFeedback(gameId ?? '_')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!gameId) return
    void getDoc(doc(db, 'games', gameId)).then((s) => setGame(s.exists() ? ({ ...(s.data() as Game), id: s.id }) : null))
    void loadReport(gameId).then(setR).catch(() => setDenied(true))
  }, [gameId, tick])
  // iştirakçı cədvəli: axtarış, nəticə filtri, sıralama (orta vaxt bir dəfə hesablanır)
  const [res, setRes] = useState<'all' | 'pass' | 'fail'>('all')
  const prows = useMemo(() => (r?.players ?? []).map((p) => {
    const times = p.history.filter((h) => h.answer != null && h.timeMs != null).map((h) => h.timeMs as number)
    return { p, acc: r && r.scoredCount ? (p.correctCount ?? 0) / r.scoredCount : null, avgMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null }
  }), [r])
  const tb = useTable(prows, {
    search: (x) => [x.p.firstName, x.p.lastName],
    sorters: { rank: (x) => -x.p.rank, name: (x) => `${x.p.firstName} ${x.p.lastName}`, score: (x) => x.p.score, correct: (x) => x.p.correctCount ?? 0, acc: (x) => x.acc, time: (x) => (x.avgMs == null ? null : -x.avgMs) },
    initial: ['rank', 'desc'],
    filter: res === 'all' ? undefined : (x) => (x.acc ?? 0) >= 0.5 === (res === 'pass'),
  })
  if (denied) return <div className="mx-auto max-w-3xl p-8"><p className="card p-6 text-sm font-semibold text-amber-300">{t.admin.noAccess}</p></div>
  if (!r || !game) return <div className="p-10"><Spinner /></div>
  const pct = (x: number) => `${Math.round(x * 100)}%`
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Link to="/admin/games" className="btn btn-ghost-dark btn-icon"><ArrowLeft /></Link>
        <div className="mr-auto">
          <h1 className="text-2xl font-bold sm:text-3xl">{t.games.report}</h1>
          <p className="text-sm text-muted">{game.title} · PIN {game.pin} · {(game.createdAt ? fmtDateTime(game.createdAt.toDate()) : '')}</p>
        </div>
        <button className="btn btn-secondary" onClick={() => download(`jabr-${game.pin}.csv`, reportCsv(r))}><Download />{t.host.exportCsv}</button>
        <ExcelButton name={`jabr-${game.pin}`} sheets={() => [{ name: t.games.report, rows: reportRows(r) }, { name: t.games.questionStats, rows: questionRows(r) }]} />
      </div>

      {game.settings?.mode === 'assign' && game.phase === 'self' && <AssignmentPanel game={game} onGraded={() => setTick((x) => x + 1)} />}

      <AiInsightsPanel title={game.title} r={r} />

      {(game.settings?.integrity ?? 'off') !== 'off' && <ReportIntegrity gameId={game.id} />}

      <TableToolbar tb={tb} placeholder={t.games.player} active={res !== 'all'} onReset={() => setRes('all')}>
        <FilterSelect label={t.games.accuracy} value={res} onChange={setRes} options={[{ value: 'all', label: `${t.games.accuracy}: ${t.table.all}` }, { value: 'pass', label: '≥ 50%' }, { value: 'fail', label: '< 50%' }]} />
      </TableToolbar>
      <div className="card mb-8 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface text-[11px] text-muted">
            <tr>
              <SortTh k="rank" tb={tb}>#</SortTh><SortTh k="name" tb={tb}>{t.games.player}</SortTh><SortTh k="score" tb={tb}>{t.games.score}</SortTh><SortTh k="correct" tb={tb}>{t.games.correct}</SortTh><SortTh k="acc" tb={tb}>{t.games.accuracy}</SortTh><SortTh k="time" tb={tb}>{t.games.avgTime}</SortTh>
              {r.qstats.map((s) => (
                <th key={s.index} className="p-3 text-center">
                  {/* sütun başlığı sualın özünə aparır: ipucunda mətn, kliklə aşağıdakı analitikaya keçid */}
                  <a href={`#rq-${s.index}`} title={t.ux.qcol(s.index + 1, s.q.text)} aria-label={t.ux.qcol(s.index + 1, s.q.text)} className="rounded-md px-1.5 py-0.5 underline decoration-dotted underline-offset-4 hover:bg-white/10">S{s.index + 1}</a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tb.view.map(({ p, avgMs }) => {
              return (
                <tr key={p.uid} className="border-t border-line">
                  <td className="p-3 font-display">{p.rank}</td>
                  <td className="p-3"><span className="flex items-center gap-2"><Avatar avatar={p.avatar} size={28} /><b>{p.firstName} {p.lastName}</b></span></td>
                  <td className="p-3 font-bold">{p.score}</td>
                  <td className="p-3">{p.correctCount ?? 0} / {r.scoredCount}</td>
                  <td className="p-3">{r.scoredCount ? pct((p.correctCount ?? 0) / r.scoredCount) : '—'}</td>
                  <td className="p-3">{avgMs != null ? `${(avgMs / 1000).toFixed(1)} s` : '—'}</td>
                  {r.qstats.map((s) => {
                    const h = p.history.find((x) => x.q === s.index)
                    const scored = SCORED_TYPES.has(s.q.type)
                    return <td key={s.index} className="p-3 text-center" title={answerText(s.q, h?.answer)}>{!h || h.answer == null ? <span className="text-muted" aria-label="—">·</span> : scored
                      ? (h.correct ? <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300" aria-label="✓"><Check className="h-4 w-4" strokeWidth={3} /></span>
                        : <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-red-500/15 text-red-300" aria-label="✕"><X className="h-4 w-4" strokeWidth={3} /></span>)
                      : <MessageSquare className="mx-auto h-4 w-4 text-muted" />}</td>
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
        {tb.view.length === 0 && <p className="p-6 text-center text-sm text-muted">{t.table.none}</p>}
      </div>

      <div className="card mb-8 p-5">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Star className="h-5 w-5 text-amber-500" fill="currentColor" />{t.feedback2.title}</h2>
        {fb.rows.length === 0 ? <p className="text-sm text-muted">{t.feedback2.none}</p> : (
          <>
            <p className="mb-3 text-3xl font-black">{fb.avg.toFixed(1)} <span className="text-base font-semibold text-muted">/ 5 · {t.feedback2.count(fb.rows.length)}</span></p>
            <ul className="flex flex-col gap-2">
              {fb.rows.filter((x) => x.comment).map((x) => <li key={x.uid} className="rounded-xl bg-surface p-3 text-sm"><b>{'★'.repeat(x.rating)}</b> {x.comment} <span className="text-muted">— {x.name}</span></li>)}
            </ul>
          </>
        )}
      </div>

      <h2 className="mb-4 text-xl font-bold">{t.games.questionStats}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {r.qstats.map((s) => {
          const total = Math.max(1, s.answered)
          const scored = SCORED_TYPES.has(s.q.type)
          return (
            <div key={s.index} id={`rq-${s.index}`} className="card scroll-mt-6 p-4 target:ring-2 target:ring-brand">
              <p className="mb-1 text-xs font-extrabold text-muted">S{s.index + 1} · {t.types[s.q.type]}</p>
              <p className="mb-3 font-bold">{s.q.text}</p>
              <div className="mb-3 flex flex-wrap gap-4 text-sm">
                {scored && <span><b>{t.games.accuracy}:</b> {pct(s.accuracy)}</span>}
                <span><b>{t.games.avgTime}:</b> {(s.avgTimeMs / 1000).toFixed(1)} s</span>
                <span><b>{t.games.players}:</b> {s.answered}</span>
              </div>
              {s.q.options.length > 0 && s.q.type !== 'order' ? (
                <div className="flex flex-col gap-1.5">
                  {s.q.options.map((o, i) => {
                    const n = s.distribution[o.id] ?? 0
                    return (
                      <div key={o.id} className="flex items-center gap-2 text-sm">
                        <span className="w-40 truncate">{s.q.correct.includes(o.id) && s.q.type !== 'poll' && <Check className="mr-1 inline h-4 w-4 text-emerald-300" strokeWidth={3} />}{o.text}</span>
                        <div className="h-5 flex-1 rounded bg-surface"><div className="h-5 rounded" style={{ width: `${(n / total) * 100}%`, background: TILE_COLORS[i % 6] }} /></div>
                        <span className="w-8 text-right font-bold">{n}</span>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(s.distribution).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => <span key={k} className="rounded-lg bg-surface px-2 py-1 text-sm">{k} ×{n}</span>)}
                </div>
              )}
              {s.mostWrong && <p className="mt-3 text-sm text-red-300"><b>{t.games.mostWrong}:</b> {s.mostWrong}</p>}
              {s.q.type === 'open' && <AiGradeOpen question={s.q.text} answers={Object.keys(s.distribution)} />}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Excel (.xlsx) ixracı — Təlimçi planı və yuxarı. */
function ExcelButton({ name, sheets }: { name: string; sheets: () => import('../../lib/xlsx').Sheet[] }) {
  const allowed = useFeature('excel')
  if (!allowed) return <span className="btn btn-ghost-dark pointer-events-none opacity-70"><Download />Excel <PremiumBadge feature="excel" className="pointer-events-auto" /></span>
  return <button className="btn btn-primary" onClick={() => void import('../../lib/xlsx').then((m) => m.downloadXlsx(`${name}.xlsx`, sheets()))}><Download />Excel</button>
}


function ReportIntegrity({ gameId }: { gameId: string }) {
  const rows = useIntegrityRows(gameId)
  return <Section icon={ShieldAlert} title={t.integrity.report} sub={t.integrity.hint} className="mb-8" bodyClassName="p-0"><IntegrityTable rows={rows} /></Section>
}
