/**
 * Eyni data — iki görünüş (07 §3): ≥1024px AG Grid cədvəli, kiçik ekranda tile kart siyahısı.
 * Şərti render: mobildə cədvəlin DOM-u ümumiyyətlə qurulmur. Yüklənmə — skeleton, boş — EmptyState.
 */
import { lazy, Suspense, type ReactNode } from 'react'
import { useIsDesktop } from '../../lib/useMediaQuery'
import { SkeletonCard, SkeletonRows, TileCard, TileCardList, type TileField } from './TileCard'

type GridProps<T> = { rows: T[]; cols: DataCol<T>[]; getId: (r: T) => string; onRowClick?: (r: T) => void; maxHeight?: number }
// React.lazy generik tipi saxlamır — cədvəl komponenti tipli şəkildə verilir
const DataGrid = lazy(() => import('./DataGrid')) as unknown as <T>(p: GridProps<T>) => ReactNode

export interface DataCol<T> {
  id: string
  header: string
  /** sıralama, filtr və (render yoxdursa) göstərilən dəyər */
  value?: (r: T) => string | number | null
  render?: (r: T) => ReactNode
  filter?: 'text' | 'number' | false
  sortable?: boolean
  pinned?: boolean
  width?: number
  minWidth?: number
  flex?: number
  align?: 'right'
}
export interface TileSpec<T> {
  title: (r: T) => ReactNode
  subtitle?: (r: T) => ReactNode
  leading?: (r: T) => ReactNode
  fields?: (r: T) => TileField[]
  badge?: (r: T) => ReactNode
  actions?: (r: T) => ReactNode
}

export function DataView<T>({ rows, cols, tile, getId, onRowClick, loading, empty, maxHeight, mobileToolbar }: {
  rows: T[]; cols: DataCol<T>[]; tile: TileSpec<T>; getId: (r: T) => string
  onRowClick?: (r: T) => void; loading?: boolean; empty?: ReactNode; maxHeight?: number
  /** mobildə sütun başlığı olmadığı üçün sıralama/filtr paneli (07 §3.4) */
  mobileToolbar?: ReactNode
}) {
  const desktop = useIsDesktop()
  if (loading) return desktop ? <SkeletonRows /> : <TileCardList><SkeletonCard /><SkeletonCard /><SkeletonCard /></TileCardList>
  if (!rows.length && empty) return <>{empty}</>
  if (desktop) {
    return (
      <Suspense fallback={<SkeletonRows />}>
        <DataGrid rows={rows} cols={cols} getId={getId} onRowClick={onRowClick} maxHeight={maxHeight} />
      </Suspense>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {mobileToolbar}
      <TileCardList>
        {rows.map((r) => (
          <TileCard key={getId(r)} title={tile.title(r)} subtitle={tile.subtitle?.(r)} leading={tile.leading?.(r)}
            fields={tile.fields?.(r)} badge={tile.badge?.(r)} actions={tile.actions?.(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} />
        ))}
      </TileCardList>
    </div>
  )
}
