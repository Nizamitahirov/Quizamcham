import { confirmDialog } from '../../components/dialogs'
import { useCallback, useEffect, useState } from 'react'
import { FilterSelect, NoMatches, SortTh, TableToolbar, useTable } from '../../components/TableTools'
import { fmtDateTime } from '../../lib/format'
import { useOutletContext } from 'react-router-dom'
import { orgGamesScope, scopeUid, visibleGames } from '../../lib/access'
import { logAudit } from '../../lib/audit'
import type { AdminState } from '../../firebase/auth'
import { Link } from 'react-router-dom'
import type { Timestamp } from 'firebase/firestore'
import { deleteGame, listGames } from '../../firebase/db'
import { t } from '../../i18n/az'
import { PageHeader, Spinner } from '../../components/ui'
import { BarChart3, MonitorPlay, Trash2 } from 'lucide-react'
import type { Phase } from '../../types'

type Row = { id: string; hostUid?: string; title?: string; pin?: string; playerCount?: number; phase?: Phase; createdAt?: Timestamp }

export default function Games() {
  const admin = useOutletContext<AdminState>()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [msg, setMsg] = useState('')
  const reload = useCallback(() => { void listGames(100, scopeUid(admin), orgGamesScope(admin)).then((r) => setRows(visibleGames(admin, r as Row[]))).catch(() => setRows([])) }, [admin])
  useEffect(reload, [reload])
  const [status, setStatus] = useState<'all' | 'active' | 'finished'>('all')
  const tb = useTable(rows, {
    search: (g) => [g.title, g.pin],
    sorters: { date: (g) => g.createdAt?.toMillis() ?? 0, quiz: (g) => g.title ?? '', players: (g) => g.playerCount ?? 0, status: (g) => (g.phase === 'finished' ? 1 : 0) },
    initial: ['date', 'desc'],
    filter: status === 'all' ? undefined : (g) => (status === 'finished') === (g.phase === 'finished'),
  })
  const T = t.table
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <PageHeader title={t.games.title} />
      {msg && <p className="mb-4 rounded-xl bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-300" role="status">{msg}</p>}
      {!rows ? <Spinner /> : rows.length === 0 ? <p className="card p-8 text-center text-muted">{t.games.empty}</p> : (
        <>
        <TableToolbar tb={tb} placeholder={`${t.games.quiz} · PIN`} active={status !== 'all'} onReset={() => setStatus('all')}>
          <FilterSelect label={T.status} value={status} onChange={setStatus} options={[{ value: 'all', label: `${T.status}: ${T.all}` }, { value: 'active', label: T.active }, { value: 'finished', label: T.finished }]} />
        </TableToolbar>
        {tb.view.length === 0 && <NoMatches onReset={() => { tb.setQ(''); setStatus('all') }} />}
        {/* telefon: kartlar (cədvəl dar ekranda sağa sürüşürdü) */}
        <ul className="space-y-3 md:hidden">
          {tb.view.map((g) => (
            <li key={g.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="break-words font-bold">{g.title}</div>
                  <div className="mt-0.5 text-xs text-muted">{g.createdAt ? fmtDateTime(g.createdAt.toDate()) : ''} · PIN <span className="font-mono">{g.pin}</span> · {g.playerCount ?? 0} {t.games.players.toLowerCase()}</div>
                </div>
                <span className={`chip shrink-0 ${g.phase === 'finished' ? 'bg-surface text-fg2' : 'bg-green-500/15 text-green-300'}`}>{g.phase ? t.games.phases[g.phase] : ''}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {g.phase !== 'finished' && <Link className="btn btn-soft btn-sm" to={`/host/${g.id}`}><MonitorPlay />{t.games.host}</Link>}
                <Link className="btn btn-secondary btn-sm" to={`/admin/games/${g.id}`}><BarChart3 />{t.games.open}</Link>
                <button className="btn btn-ghost-dark btn-sm btn-icon ml-auto text-red-300" aria-label={t.games.delete} onClick={async () => { if ((await confirmDialog({ title: `${t.games.delete}?`, danger: true }))) { try { await deleteGame(g.id, g.pin); void logAudit('game_deleted', { target: g.id, details: { pin: g.pin } }) } catch { setMsg(t.admin.deleteFailed) } reload() } }}><Trash2 /></button>
              </div>
            </li>
          ))}
        </ul>
        <div className={`card hidden overflow-x-auto ${tb.view.length ? 'md:block' : ''}`}>
          <table className="w-full text-left">
            <thead className="bg-surface text-[11px] text-muted">
              <tr><SortTh k="date" tb={tb}>{t.games.date}</SortTh><SortTh k="quiz" tb={tb}>{t.games.quiz}</SortTh><th className="p-3">PIN</th><SortTh k="players" tb={tb}>{t.games.players}</SortTh><SortTh k="status" tb={tb}>{t.games.status}</SortTh><th className="p-3" /></tr>
            </thead>
            <tbody>
              {tb.view.map((g) => (
                <tr key={g.id} className="border-t border-line text-sm hover:bg-surface/60">
                  <td className="p-3 text-sm">{g.createdAt ? fmtDateTime(g.createdAt.toDate()) : ''}</td>
                  <td className="p-3 font-bold">{g.title}</td>
                  <td className="p-3 font-mono">{g.pin}</td>
                  <td className="p-3">{g.playerCount ?? 0}</td>
                  <td className="p-3"><span className={`chip ${g.phase === 'finished' ? 'bg-surface text-fg2' : 'bg-green-500/15 text-green-300'}`}>{g.phase ? t.games.phases[g.phase] : ''}</span></td>
                  <td className="flex flex-wrap justify-end gap-2 p-3">
                    {g.phase !== 'finished' && <Link className="btn btn-soft btn-sm" to={`/host/${g.id}`}><MonitorPlay />{t.games.host}</Link>}
                    <Link className="btn btn-secondary btn-sm" to={`/admin/games/${g.id}`}><BarChart3 />{t.games.open}</Link>
                    <button className="btn btn-ghost-dark btn-sm btn-icon text-red-300" aria-label={t.games.delete} title={t.games.delete} onClick={async () => { if ((await confirmDialog({ title: `${t.games.delete}?`, danger: true }))) { try { await deleteGame(g.id, g.pin); void logAudit('game_deleted', { target: g.id, details: { pin: g.pin } }) } catch { setMsg(t.admin.deleteFailed) } reload() } }}><Trash2 /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  )
}
