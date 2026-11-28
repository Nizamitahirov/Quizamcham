import { useEffect, useState } from 'react'
import { onSnapshot } from 'firebase/firestore'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { t } from '../i18n/az'
import { integrityQuery } from '../lib/gameEngine'
import { FLAG_KINDS, flagSevere, flagTotal, type FlagCounts, type FlagEvent } from '../lib/integrity'
import { DataView, type DataCol } from './data/DataView'

export interface IntegrityRow { uid: string; name: string; counts: FlagCounts; events: FlagEvent[] }

/** Oyunun dürüstlük qeydləri (canlı abunə; yalnız host oxuya bilir). */
export function useIntegrityRows(gameId: string | undefined, enabled = true) {
  const [rows, setRows] = useState<IntegrityRow[]>([])
  useEffect(() => {
    if (!gameId || !enabled) return
    return onSnapshot(integrityQuery(gameId), (s) => setRows(s.docs.map((d) => d.data() as IntegrityRow).filter((r) => flagTotal(r.counts) > 0)
      .sort((a, b) => flagSevere(b.counts) - flagSevere(a.counts) || flagTotal(b.counts) - flagTotal(a.counts))), () => setRows([]))
  }, [gameId, enabled])
  return rows
}

/** Cədvəl: hər iştirakçı üzrə hadisə sayları + son hadisələr (sual nömrəsi ilə). */
export function IntegrityTable({ rows, nameOf }: { rows: IntegrityRow[]; nameOf?: (uid: string) => string | undefined }) {
  const I = t.integrity
  if (!rows.length) return <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted"><ShieldCheck className="h-4 w-4 text-emerald-300" />{I.none}</p>
  const name = (r: IntegrityRow) => nameOf?.(r.uid) ?? r.name ?? '—'
  const timeline = (r: IntegrityRow) => <span className="flex flex-wrap gap-1 py-1">{(r.events ?? []).slice(-6).map((e, i) => <span key={i} className="chip chip-muted" title={new Date(e.at).toLocaleTimeString()}>{I.q(e.q + 1)} · {I.kinds[e.k]}</span>)}</span>
  return (
    <DataView rows={rows} getId={(r) => r.uid} maxHeight={520}
      cols={[
        { id: 'name', header: I.player, pinned: true, minWidth: 180, value: name, render: (r) => <span className="flex items-center gap-2 font-semibold">{flagSevere(r.counts) > 0 && <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" aria-label="!" />}{name(r)}</span> },
        ...FLAG_KINDS.map<DataCol<IntegrityRow>>((k) => ({ id: k, header: I.kinds[k], width: 110, filter: false, align: 'right', value: (r) => r.counts[k] ?? 0,
          render: (r) => <span className={`tabular ${(r.counts[k] ?? 0) > 0 ? 'font-bold text-amber-300' : 'text-muted'}`}>{r.counts[k] ?? 0}</span> })),
        { id: 'timeline', header: I.timeline, minWidth: 260, flex: 2, filter: false, sortable: false, render: timeline },
      ]}
      tile={{
        title: name, leading: (r) => (flagSevere(r.counts) > 0 ? <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden /> : null),
        fields: (r) => [
          ...FLAG_KINDS.filter((k) => (r.counts[k] ?? 0) > 0).slice(0, 3).map((k) => ({ label: I.kinds[k], value: <b className="text-amber-300">{r.counts[k]}</b> })),
          { label: I.timeline, value: (r.events ?? []).slice(-3).map((e) => `${I.q(e.q + 1)} ${I.kinds[e.k]}`).join(', ') || '—' },
        ],
      }} />
  )
}
