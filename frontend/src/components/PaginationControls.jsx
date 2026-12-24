import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Lightweight client-side pagination bar for tables and student card grids.
 */
const PaginationControls = ({
  page = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 10,
  onPageChange,
  itemLabel = "items",
}) => {
  if (totalPages <= 1 || totalItems <= pageSize) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);

  return (
    <nav className="slwm-pagination-bar" aria-label={`Pagination for ${itemLabel}`}>
      <small className="slwm-pagination-meta">
        Showing <strong>{startItem}–{endItem}</strong> of <strong>{totalItems}</strong>{" "}
        {itemLabel}
      </small>

      <div className="slwm-pagination-actions">
        <button
          type="button"
          className="cancel-button slwm-pagination-btn"
          onClick={() => onPageChange?.(safePage - 1)}
          disabled={safePage <= 1}
          aria-label={`Previous ${itemLabel} page`}
        >
          <ChevronLeft size={14} aria-hidden="true" />
          <span>Prev</span>
        </button>

        <span className="slwm-pagination-status">
          Page {safePage} / {totalPages}
        </span>

        <button
          type="button"
          className="cancel-button slwm-pagination-btn"
          onClick={() => onPageChange?.(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label={`Next ${itemLabel} page`}
        >
          <span>Next</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
};

export default PaginationControls;
