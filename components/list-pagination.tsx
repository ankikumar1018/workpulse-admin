import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMetadata } from "@/types/api";

type Props = {
  pagination: PaginationMetadata;
  onOffsetChange: (offset: number) => void;
  label: string;
};

export function ListPagination({ pagination, onOffsetChange, label }: Props) {
  const start = pagination.total === 0 ? 0 : Math.min(pagination.offset + 1, pagination.total);
  const end = pagination.total === 0 ? 0 : Math.min(pagination.offset + pagination.limit, pagination.total);

  return (
    <nav className="list-pagination" aria-label={`${label} pages`}>
      <span className="list-pagination-range" aria-live="polite">
        {start}-{end} of {pagination.total}
      </span>
      <div className="list-pagination-actions">
        <button
          type="button"
          className="icon-button"
          aria-label={`Previous ${label} page`}
          disabled={pagination.offset === 0}
          onClick={() => onOffsetChange(Math.max(0, pagination.offset - pagination.limit))}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={`Next ${label} page`}
          disabled={!pagination.hasMore}
          onClick={() => onOffsetChange(pagination.offset + pagination.limit)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </nav>
  );
}
