import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from './Button';

export type PaginationLabels = {
  label: string;
  previous: string;
  next: string;
  summary: (page: number, pageCount: number) => string;
};

export function Pagination({
  page,
  pageCount,
  onPageChange,
  labels,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  labels: PaginationLabels;
}) {
  return (
    <nav aria-label={labels.label} className="flex flex-wrap items-center gap-2">
      <IconButton
        variant="outline"
        label={labels.previous}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft aria-hidden="true" />
      </IconButton>
      <output className="text-sm tabular-nums text-muted-foreground">
        {labels.summary(page, pageCount)}
      </output>
      <IconButton
        variant="outline"
        label={labels.next}
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight aria-hidden="true" />
      </IconButton>
    </nav>
  );
}
