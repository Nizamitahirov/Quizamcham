import { confirmDialog } from '../../components/dialogs'
import { useCallback, useEffect, useState } from 'react'
import { fmtDateTime } from '../../lib/format'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { orgGamesScope, scopeUid, visibleGames } from '../../lib/access'
import { logAudit } from '../../lib/audit'
import type { AdminState } from '../../firebase/auth'
import { Link } from 'react-router-dom'
import type { Timestamp } from 'firebase/firestore'
import { deleteGame, listGames } from '../../firebase/db'
import { t } from '../../i18n/az'
import { PageHeader } from '../../components/ui'
import { EmptyState } from '../../components/kit'
import { DataView, type DataCol } from '../../components/data/DataView'
import { Badge } from '../../components/data/TileCard'
import { BarChart3, MonitorPlay, Trash2 } from 'lucide-react'
import type { Phase } from '../../types'

type Row = { id: string; hostUid?: string; title?: string; pin?: string; playerCount?: number; phase?: Phase; createdAt?: Timestamp }

export default function Games() {
  const admin = useOutletContext<AdminState>()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [msg, setMsg] = useState('')
  const reload = useCallback(() => { void listGames(100, scopeUid(admin), orgGamesScope(admin)).then((r) => setRows(visibleGames(admin, r as Row[]))).catch(() => setRows([])) }, [admin])
  useEffect(reload, [reload])
  const nav = useNavigate()
  const del = async (g: Row) => {
    if (!(await confirmDialog({ title: `${t.games.delete}?`, danger: true }))) return
    try { await deleteGame(g.id, g.pin); void logAudit('game_deleted', { target: g.id, details: { pin: g.pin } }) } catch { setMsg(t.admin.deleteFailed) }
    reload()
  }
  const actions = (g: Row) => (
    <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
      {g.phase !== 'finished' && <Link className="btn btn-soft btn-sm" to={`/host/${g.id}`}><MonitorPlay />{t.games.host}</Link>}
      <Link className="btn btn-secondary btn-sm" to={`/admin/games/${g.id}`}><BarChart3 />{t.games.open}</Link>
      <button className="btn btn-ghost-dark btn-sm btn-icon text-red-300" aria-label={t.games.delete} title={t.games.delete} onClick={() => void del(g)}><Trash2 /></button>
    </div>
  )
  const cols: DataCol<Row>[] = [
    { id: 'date', header: t.games.date, width: 180, filter: false, value: (g) => g.createdAt?.toMillis() ?? 0, render: (g) => <span className="tabular">{g.createdAt ? fmtDateTime(g.createdAt.toDate()) : ''}</span> },
    { id: 'title', header: t.games.quiz, minWidth: 220, pinned: true, value: (g) => g.title ?? '', render: (g) => <b>{g.title}</b> },
    { id: 'pin', header: 'PIN', width: 130, value: (g) => g.pin ?? '', render: (g) => <span className="font-mono">{g.pin}</span> },
    { id: 'players', header: t.games.players, width: 130, filter: 'number', align: 'right', value: (g) => g.playerCount ?? 0 },
    { id: 'phase', header: t.games.status, width: 150, value: (g) => (g.phase ? t.games.phases[g.phase] : ''), render: (g) => <Badge tone={g.phase === 'finished' ? 'neutral' : 'success'} dot={g.phase !== 'finished'}>{g.phase ? t.games.phases[g.phase] : ''}</Badge> },
    { id: 'actions', header: '', width: 290, filter: false, sortable: false, render: actions },
  ]
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <PageHeader title={t.games.title} />
      {msg && <p className="mb-4 rounded-xl bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-300" role="status">{msg}</p>}
      <DataView rows={rows ?? []} loading={!rows} cols={cols} getId={(g) => g.id} onRowClick={(g) => nav(`/admin/games/${g.id}`)}
        empty={<EmptyState icon={MonitorPlay} title={t.games.empty} />}
        tile={{
          title: (g) => g.title, badge: (g) => <Badge tone={g.phase === 'finished' ? 'neutral' : 'success'} dot={g.phase !== 'finished'}>{g.phase ? t.games.phases[g.phase] : ''}</Badge>,
          fields: (g) => [
            { label: t.games.date, value: g.createdAt ? fmtDateTime(g.createdAt.toDate()) : '—' },
            { label: 'PIN', value: <span className="font-mono">{g.pin}</span> },
            { label: t.games.players, value: g.playerCount ?? 0 },
          ],
          actions,
        }} />
    </div>
  )
}
