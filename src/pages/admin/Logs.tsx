import { confirmDialog } from '../../components/dialogs'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bug, RefreshCw, ScrollText, Search, Trash2 } from 'lucide-react'
import { t } from '../../i18n/az'
import { fmtDateTime } from '../../lib/format'
import { listAudit, logAudit, type AuditRow } from '../../lib/audit'
import { clearErrors, listErrors } from '../../lib/dataAdmin'
import { PageHeader, Spinner } from '../../components/ui'
import { Section, Segmented } from '../../components/kit'
import { DataView } from '../../components/data/DataView'
import { Badge, type Tone } from '../../components/data/TileCard'

const L = t.logs
type Tab = 'audit' | 'errors'

/** Yalnız super admin: audit jurnalı (kim nə etdi) və klient xəta jurnalı. */
export default function Logs() {
  const [tab, setTab] = useState<Tab>('audit')
  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-8">
      <PageHeader title={L.title} sub={L.sub}>
        <Segmented value={tab} options={[{ value: 'audit', label: L.audit }, { value: 'errors', label: L.errors }]} onChange={setTab} />
      </PageHeader>
      {tab === 'audit' ? <AuditLog /> : <ErrorLog />}
    </div>
  )
}

const ACTION_TONE: Record<string, Tone> = {
  member_restricted: 'danger', member_removed: 'danger', quiz_deleted: 'danger', game_deleted: 'danger', data_cleanup: 'danger', logs_cleared: 'danger',
  member_created: 'success', member_unrestricted: 'success',
  member_role: 'warning', password_reset_sent: 'warning', settings_saved: 'warning', sounds_saved: 'warning',
}
const detailsOf = (r: AuditRow) => (r.details && Object.keys(r.details).length ? Object.entries(r.details).map(([k, v]) => `${k}: ${String(v)}`).join(' · ') : '')

function AuditLog() {
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [q, setQ] = useState('')
  const [action, setAction] = useState('')
  const load = useCallback(() => { setRows(null); void listAudit(500).then(setRows).catch(() => setRows([])) }, [])
  useEffect(load, [load])
  const shown = useMemo(() => (rows ?? []).filter((r) =>
    (!action || r.action === action)
    && (!q || `${r.actorEmail} ${r.targetEmail ?? ''} ${L.actions[r.action] ?? r.action}`.toLowerCase().includes(q.toLowerCase()))), [rows, q, action])
  const actions = useMemo(() => [...new Set((rows ?? []).map((r) => r.action))].sort(), [rows])
  return (
    <Section icon={ScrollText} title={L.audit} actions={<button className="btn btn-ghost-dark btn-sm" onClick={load}><RefreshCw />{L.refresh}</button>}>
      <div className="mb-3 flex flex-wrap gap-2">
        <label className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder={L.search} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="input w-auto" value={action} onChange={(e) => setAction(e.target.value)} aria-label={L.what}>
          <option value="">{L.all}</option>
          {actions.map((a) => <option key={a} value={a}>{L.actions[a] ?? a}</option>)}
        </select>
      </div>
      <DataView rows={shown} loading={!rows} getId={(r) => r.id} maxHeight={640}
        empty={<p className="text-sm text-muted">{L.empty}</p>}
        cols={[
          { id: 'at', header: L.when, width: 180, filter: false, value: (r) => r.at?.toDate().getTime() ?? 0, render: (r) => <span className="tabular text-muted">{r.at ? fmtDateTime(r.at.toDate()) : '…'}</span> },
          { id: 'who', header: L.who, minWidth: 200, value: (r) => r.actorEmail || r.actor },
          { id: 'what', header: L.what, width: 230, value: (r) => L.actions[r.action] ?? r.action, render: (r) => <Badge tone={ACTION_TONE[r.action] ?? 'neutral'}>{L.actions[r.action] ?? r.action}</Badge> },
          { id: 'target', header: L.target, minWidth: 240, flex: 2, value: (r) => `${r.targetEmail || r.target || '—'} ${detailsOf(r)}`,
            render: (r) => <span className="truncate text-muted" title={detailsOf(r)}>{r.targetEmail || r.target || '—'}{detailsOf(r) && <span className="ml-2 text-meta">{detailsOf(r)}</span>}</span> },
        ]}
        tile={{
          title: (r) => L.actions[r.action] ?? r.action, subtitle: (r) => r.actorEmail || r.actor,
          badge: (r) => <Badge tone={ACTION_TONE[r.action] ?? 'neutral'} dot> </Badge>,
          fields: (r) => [{ label: L.when, value: r.at ? fmtDateTime(r.at.toDate()) : '…' }, { label: L.target, value: r.targetEmail || r.target || '—' }, ...(detailsOf(r) ? [{ label: '·', value: detailsOf(r) }] : [])],
        }} />
    </Section>
  )
}

function ErrorLog() {
  const D = t.data
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listErrors>> | null>(null)
  const load = useCallback(() => { setRows(null); void listErrors(200).then(setRows).catch(() => setRows([])) }, [])
  useEffect(load, [load])
  const clear = async () => { if (!(await confirmDialog({ title: D.clearErrors + '?', danger: true }))) return; await clearErrors(); void logAudit('logs_cleared'); load() }
  return (
    <Section icon={Bug} title={L.errors} actions={
      <div className="flex gap-2">
        <button className="btn btn-ghost-dark btn-sm" onClick={load}><RefreshCw />{L.refresh}</button>
        {!!rows?.length && <button className="btn btn-ghost-dark btn-sm text-red-300" onClick={() => void clear()}><Trash2 />{D.clearErrors}</button>}
      </div>}>
      {!rows ? <Spinner /> : rows.length === 0 ? <p className="text-sm text-muted">{D.noErrors}</p> : (
        <ul className="scrollbar-thin flex max-h-[65vh] flex-col gap-2 overflow-auto">
          {rows.map((r) => (
            <li key={r.id} className="rounded-xl bg-surface p-3 text-xs">
              <div className="font-bold text-red-300">{r.message}</div>
              <div className="mt-1 break-all text-muted">{(r.at ? fmtDateTime(r.at.toDate()) : '')} · {r.url} · {r.context}</div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
