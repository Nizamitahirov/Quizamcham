/**
 * Desktop cədvəl (≥1024px) — AG Grid (07 §3.3): hər sütunda daimi filtr sətri, başlıqda filtr menyusu gizli,
 * sətir/sütun virtualizasiyası, səhifələmə YOX (sürüşdürmə). Bu fayl ayrıca yüklənir (lazy) — yalnız cədvəl olan səhifələrdə.
 */
import { useMemo } from 'react'
import { AgGridReact } from 'ag-grid-react'
import { AllCommunityModule, ModuleRegistry, themeQuartz, type ColDef, type ICellRendererParams } from 'ag-grid-community'
import type { DataCol } from './DataView'

ModuleRegistry.registerModules([AllCommunityModule])

// tema Jabr tokenlərindən — açıq/tünd rejimdə avtomatik dəyişir (CSS dəyişənləri)
const theme = themeQuartz.withParams({
  backgroundColor: 'var(--panel)', foregroundColor: 'var(--fg)', textColor: 'var(--fg)', subtleTextColor: 'var(--muted)',
  headerBackgroundColor: 'var(--panel-2)', headerTextColor: 'var(--muted)', headerFontWeight: 600, headerFontSize: 12,
  borderColor: 'var(--line)', rowBorder: { color: 'var(--line)' }, columnBorder: false, wrapperBorder: false, wrapperBorderRadius: 16,
  accentColor: 'var(--brand)', rowHoverColor: 'color-mix(in srgb, var(--brand) 5%, transparent)', selectedRowBackgroundColor: 'color-mix(in srgb, var(--brand) 10%, transparent)',
  inputBackgroundColor: 'var(--panel)', inputBorder: { color: 'var(--line-strong)' }, inputFocusBorder: { color: 'var(--brand)' },
  fontFamily: 'inherit', fontSize: 14, rowHeight: 48, headerHeight: 42, spacing: 6, browserColorScheme: 'inherit',
})

export default function DataGrid<T>({ rows, cols, getId, onRowClick, maxHeight }: {
  rows: T[]; cols: DataCol<T>[]; getId: (r: T) => string; onRowClick?: (r: T) => void; maxHeight?: number
}) {
  // bütün sütunlar sabit enlidirsə cədvəl sağda boş qalır — onda en minimum sayılır və sütunlar genişlənir
  const allFixed = cols.every((c) => c.width && !c.flex)
  const colDefs = useMemo<ColDef<T>[]>(() => cols.map((c) => allFixed ? ({
    colId: c.id,
    headerName: c.header,
    valueGetter: (p) => (p.data ? (c.value ? c.value(p.data) : null) : null),
    ...(c.render ? { cellRenderer: (p: ICellRendererParams<T>) => (p.data ? c.render!(p.data) : null) } : {}),
    filter: c.filter === false ? false : c.filter === 'number' ? 'agNumberColumnFilter' : 'agTextColumnFilter',
    floatingFilter: c.filter !== false,
    sortable: c.sortable !== false && !!c.value,
    pinned: c.pinned ? 'left' : undefined,
    flex: c.width,
    minWidth: c.width,
    type: c.align === 'right' ? 'rightAligned' : undefined,
    cellClass: c.align === 'right' ? 'tabular' : undefined,
    resizable: true,
  }) : ({
    colId: c.id,
    headerName: c.header,
    valueGetter: (p) => (p.data ? (c.value ? c.value(p.data) : null) : null),
    ...(c.render ? { cellRenderer: (p: ICellRendererParams<T>) => (p.data ? c.render!(p.data) : null) } : {}),
    filter: c.filter === false ? false : c.filter === 'number' ? 'agNumberColumnFilter' : 'agTextColumnFilter',
    floatingFilter: c.filter !== false,
    sortable: c.sortable !== false && !!c.value,
    pinned: c.pinned ? 'left' : undefined,
    flex: c.width ? undefined : c.flex ?? 1,
    width: c.width,
    minWidth: c.minWidth ?? (c.width ? undefined : 120),
    type: c.align === 'right' ? 'rightAligned' : undefined,
    cellClass: c.align === 'right' ? 'tabular' : undefined,
    resizable: true,
  })), [cols, allFixed])
  // kiçik siyahı — hündürlük məzmuna görə; böyük — sabit hündürlük + virtual sürüşdürmə
  const auto = rows.length <= 14
  return (
    <div className="card overflow-hidden" style={auto ? undefined : { height: Math.min(maxHeight ?? 640, 56 + 42 + rows.length * 48) }}>
      <AgGridReact<T>
        theme={theme}
        rowData={rows}
        columnDefs={colDefs}
        getRowId={(p) => getId(p.data)}
        defaultColDef={{ suppressHeaderFilterButton: true, suppressHeaderMenuButton: true }}
        domLayout={auto ? 'autoHeight' : 'normal'}
        pagination={false}
        suppressCellFocus
        animateRows={false}
        onRowClicked={onRowClick ? (e) => { if (e.data) onRowClick(e.data) } : undefined}
        rowClass={onRowClick ? 'cursor-pointer' : undefined}
      />
    </div>
  )
}
