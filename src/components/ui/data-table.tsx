import { Fragment, useMemo, useState } from 'react'
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type Row,
  type SortingState,
} from '@tanstack/react-table'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { SearchInput } from './input'
import { cn } from '@/lib/utils'

export function DataTable<T>({
  data,
  columns,
  searchPlaceholder = 'Search…',
  renderRowExtra,
  toolbarExtra,
  initialSorting = [],
  emptyMessage = 'Nothing to show for this selection.',
}: {
  data: T[]
  columns: ColumnDef<T, unknown>[]
  searchPlaceholder?: string
  /** Rendered in a full-width row beneath each data row (callout badges etc.) */
  renderRowExtra?: (row: Row<T>) => React.ReactNode
  toolbarExtra?: React.ReactNode
  initialSorting?: SortingState
  emptyMessage?: string
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting)
  const [globalFilter, setGlobalFilter] = useState('')

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: 'includesString',
  })

  const rows = table.getRowModel().rows
  const colCount = useMemo(() => table.getAllLeafColumns().length, [table])

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex items-center gap-2">
        <SearchInput
          placeholder={searchPlaceholder}
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          className="w-64"
        />
        <div className="ml-auto flex items-center gap-2">{toolbarExtra}</div>
      </div>
      <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-card">
        <table className="w-full min-w-max border-collapse text-left" style={{ tableLayout: 'auto' }}>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line-2">
                {hg.headers.map((header) => {
                  const sorted = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      className={cn(
                        'px-3 py-2.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-ink-3 uppercase select-none',
                        header.column.getCanSort() && 'cursor-pointer hover:text-ink',
                      )}
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      <span className="inline-flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === 'asc' ? (
                          <ChevronUp className="size-3" />
                        ) : sorted === 'desc' ? (
                          <ChevronDown className="size-3" />
                        ) : null}
                      </span>
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="px-3 py-10 text-center text-[13px] text-ink-3">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const extra = renderRowExtra?.(row)
                return (
                  <Fragment key={row.id}>
                    <tr
                      className={cn(
                        'transition-colors hover:bg-surface-2/60',
                        !extra && 'border-b border-line-2 last:border-b-0',
                      )}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-3 py-2.5 align-middle text-[13px]">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                    {extra ? (
                      <tr className="border-b border-line-2 last:border-b-0">
                        <td colSpan={colCount} className="px-3 pt-0 pb-2.5">
                          {extra}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
