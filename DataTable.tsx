import { clsx } from 'clsx'
import { ChevronUp, ChevronDown } from 'lucide-react'

interface Column<T> {
  key: keyof T | 'actions'
  header: string
  className?: string
  render?: (row: T, index: number) => React.ReactNode
  sortable?: boolean
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  isLoading?: boolean
  emptyMessage?: string
  rowKey: keyof T
  onRowClick?: (row: T) => void
  striped?: boolean
  hoverable?: boolean
}

export function DataTable<T>({
  columns,
  data,
  isLoading = false,
  emptyMessage = 'No data available',
  rowKey,
  onRowClick,
  striped = true,
  hoverable = true,
}: DataTableProps<T>) {
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null)

  const sortedData = data // Sorting handled server-side in this implementation

  const handleSort = (key: string) => {
    setSortConfig(current => {
      if (current?.key === key) {
        return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
      }
      return { key, direction: 'asc' }
    })
  }

  if (isLoading) {
    return (
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={String(col.key)} className={col.className}>{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4, 5].map((i) => (
              <tr key={i}>
                {columns.map((col) => (
                  <td key={String(col.key)} className={col.className}>
                    <div className="skeleton h-4 w-3/4" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  if (data.length === 0) {
    return (
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={String(col.key)} className={col.className}>{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={columns.length} className="text-center py-12 text-navy-500">
                {emptyMessage}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="table-container">
      <table className="table" role="grid">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={String(col.key)}
                className={clsx(col.className, col.sortable && 'cursor-pointer select-none')}
                onClick={() => col.sortable && handleSort(String(col.key))}
                scope="col"
              >
                <div className="flex items-center gap-1">
                  <span>{col.header}</span>
                  {col.sortable && sortConfig?.key === String(col.key) && (
                    sortConfig.direction === 'asc' ? (
                      <ChevronUp className="w-4 h-4 text-gold-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-gold-500" />
                    )
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedData.map((row, rowIndex) => (
            <tr
              key={String(row[rowKey])}
              className={clsx(
                hoverable && 'hover:bg-navy-50',
                striped && rowIndex % 2 === 1 && 'bg-navy-50/50',
                onRowClick && 'cursor-pointer'
              )}
              onClick={() => onRowClick?.(row)}
            >
              {columns.map((col) => (
                <td key={String(col.key)} className={col.className}>
                  {col.key === 'actions' ? (
                    col.render?.(row, rowIndex)
                  ) : (
                    col.render ? (
                      col.render(row, rowIndex)
                    ) : (
                      String(row[col.key as keyof T] ?? '')
                    )
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Need to import useState
import { useState } from 'react'