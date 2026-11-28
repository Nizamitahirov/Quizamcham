import { Section } from '../../components/kit'
import { DataView, type DataCol } from '../../components/data/DataView'
import { IntegrityTable, useIntegrityRows } from '../../components/IntegrityPanel'
import { ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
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
import { ArrowLeft, Download, Star } from 'lucide-react'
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

      <div className="mb-8"><PlayerResults r={r} /></div>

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
            <div key={s.index} className="card p-4">
              <p className="mb-1 text-xs font-extrabold uppercase text-muted">S{s.index + 1} · {t.types[s.q.type]}</p>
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
                        <span className="w-40 truncate">{s.q.correct.includes(o.id) && s.q.type !== 'poll' ? '✅ ' : ''}{o.text}</span>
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

type RP = GameReportData['players'][number]
const pct = (x: number) => `${Math.round(x * 100)}%`
/** Oyunçu nəticələri: desktopda cədvəl (hər sual ayrıca sütun), mobildə kart + suallar üzrə ✅/❌ sırası. */
function PlayerResults({ r }: { r: GameReportData }) {
  const acc = (p: RP) => (r.scoredCount ? p.correctCount / r.scoredCount : 0)
  const avgTime = (p: RP) => { const ts = p.history.filter((h) => h.answer != null && h.timeMs != null).map((h) => h.timeMs as number); return ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length / 1000 : null }
  const mark = (p: RP, s: GameReportData['qstats'][number]) => { const h = p.history.find((x) => x.q === s.index); return !h || h.answer == null ? '·' : SCORED_TYPES.has(s.q.type) ? (h.correct ? '✅' : '❌') : '💬' }
  const cols: DataCol<RP>[] = [
    { id: 'rank', header: '#', width: 70, pinned: true, filter: false, value: (p) => p.rank, render: (p) => <span className="font-display font-bold">{p.rank}</span> },
    { id: 'name', header: t.games.player, minWidth: 220, pinned: true, value: (p) => `${p.firstName} ${p.lastName}`, render: (p) => <span className="flex items-center gap-2"><Avatar avatar={p.avatar} size={28} /><b className="truncate">{p.firstName} {p.lastName}</b></span> },
    { id: 'score', header: t.games.score, width: 110, filter: 'number', align: 'right', value: (p) => p.score, render: (p) => <b>{p.score}</b> },
    { id: 'correct', header: t.games.correct, width: 110, filter: false, value: (p) => p.correctCount, render: (p) => `${p.correctCount} / ${r.scoredCount}` },
    { id: 'acc', header: t.games.accuracy, width: 110, filter: false, align: 'right', value: (p) => Math.round(acc(p) * 100), render: (p) => (r.scoredCount ? pct(acc(p)) : '—') },
    { id: 'time', header: t.games.avgTime, width: 120, filter: false, align: 'right', value: (p) => avgTime(p) ?? 0, render: (p) => { const a = avgTime(p); return a == null ? '—' : `${a.toFixed(1)} s` } },
    ...r.qstats.map<DataCol<RP>>((s) => ({ id: `q${s.index}`, header: `S${s.index + 1}`, width: 70, filter: false, sortable: false,
      render: (p) => <span className="block text-center" title={answerText(s.q, p.history.find((x) => x.q === s.index)?.answer)}>{mark(p, s)}</span> })),
  ]
  return (
    <DataView rows={r.players} cols={cols} getId={(p) => p.uid} maxHeight={640}
      tile={{
        leading: (p) => <Avatar avatar={p.avatar} size={36} />,
        title: (p) => `${p.rank}. ${p.firstName} ${p.lastName}`, badge: (p) => <b className="tabular">{p.score}</b>,
        fields: (p) => [
          { label: t.games.correct, value: `${p.correctCount} / ${r.scoredCount}` },
          { label: t.games.accuracy, value: r.scoredCount ? pct(acc(p)) : '—' },
          { label: t.games.avgTime, value: avgTime(p) == null ? '—' : `${avgTime(p)!.toFixed(1)} s` },
          { label: `S1–S${r.qstats.length}`, value: <span className="tracking-tight">{r.qstats.map((s) => mark(p, s)).join(' ')}</span> },
        ],
      }} />
  )
}
