'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Pagination, type PaginationLabels } from '@/components/ui/Pagination';
import { cn } from '@/lib/utils';
import { Table, TableCell, TableHead } from './Table';

export function DataTable<T>({
  data,
  columns,
  label,
  pageSize = 5,
  getRowId,
  labels,
  empty,
  compact = false,
  renderMobile,
  tableClassName,
}: {
  data: T[];
  columns: ColumnDef<T>[];
  label: string;
  pageSize?: number;
  getRowId?: (row: T) => string;
  labels: PaginationLabels;
  empty: ReactNode;
  compact?: boolean;
  tableClassName?: string;
  renderMobile?: (row: T) => ReactNode;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  // TanStack Table v8 supplies a stateful instance that manages its own memoization.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId,
    initialState: { pagination: { pageIndex: 0, pageSize } },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  const rows = table.getRowModel().rows;
  if (!data.length) return empty;

  return (
    <div className="grid min-w-0 gap-3">
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className={cn(
          'overflow-x-auto rounded-lg border border-border',
          renderMobile && 'hidden lg:block',
        )}
      >
        <Table className={tableClassName}>
          <caption className="sr-only">{label}</caption>
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const Icon =
                    sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
                  const content = flexRender(header.column.columnDef.header, header.getContext());
                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      className={compact ? 'px-2' : undefined}
                      scope={header.colSpan > 1 ? 'colgroup' : 'col'}
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                    >
                      {header.isPlaceholder ? null : header.column.getCanSort() ? (
                        <button
                          type="button"
                          className={
                            compact
                              ? 'inline-flex min-h-9 items-center gap-1 rounded-sm text-start hover:text-primary'
                              : 'inline-flex min-h-9 items-center gap-2 rounded-sm whitespace-nowrap hover:text-primary'
                          }
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {content}
                          <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                        </button>
                      ) : (
                        content
                      )}
                    </TableHead>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-muted/50">
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={compact ? 'px-2 py-2 whitespace-normal wrap-anywhere' : undefined}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      {renderMobile && (
        <ul className="grid gap-2 lg:hidden">
          {rows.map((row) => (
            <li key={row.id}>{renderMobile(row.original)}</li>
          ))}
        </ul>
      )}
      {table.getPageCount() > 1 ? (
        <Pagination
          page={table.getState().pagination.pageIndex + 1}
          pageCount={table.getPageCount()}
          onPageChange={(page) => table.setPageIndex(page - 1)}
          labels={labels}
        />
      ) : null}
    </div>
  );
}
