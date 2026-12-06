import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getPaginationRange } from "@/utils/paginationUtils";

export default function Pagination({
  currentPage,
  totalPages,
  totalItems,
  filteredItems,
  startIndex,
  endIndex,
  itemLabel = "records",
  onPageChange,
}) {
  const safeCurrentPage = Math.min(Math.max(1, currentPage || 1), Math.max(1, totalPages || 1));
  const totalPagesCount = Math.max(1, totalPages || 1);
  const pages = getPaginationRange(safeCurrentPage, totalPagesCount);
  const visibleCount = filteredItems ?? totalItems ?? 0;

  return (
    <div className="pt-3 border-t border-slate-100 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-600 select-none">
      <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
        Showing{" "}
        <span className="font-semibold text-slate-900">
          {visibleCount === 0 ? 0 : startIndex + 1}
        </span>{" "}
        to{" "}
        <span className="font-semibold text-slate-900">
          {endIndex}
        </span>{" "}
        of{" "}
        <span className="font-semibold text-slate-900">
          {visibleCount}
        </span>{" "}
        {itemLabel}
        {totalItems != null && visibleCount !== totalItems && (
          <span className="text-slate-400"> (filtered from {totalItems})</span>
        )}{" "}
        <span className="text-slate-400">&bull;</span> Page{" "}
        <span className="font-semibold text-slate-900">{safeCurrentPage}</span>{" "}
        of{" "}
        <span className="font-semibold text-slate-900">{totalPagesCount}</span>
      </p>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          disabled={safeCurrentPage === 1}
          onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
          className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 cursor-pointer"
        >
          <ChevronLeft size={13} />
          Previous
        </button>

        {pages.map((page, index) =>
          page === "..." ? (
            <span
              key={`ellipsis-${index}`}
              className="flex h-8 min-w-8 items-center justify-center px-1 text-xs text-slate-400"
            >
              ...
            </span>
          ) : (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold transition cursor-pointer ${
                safeCurrentPage === page
                  ? "bg-[#0b295c] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7]"
              }`}
            >
              {page}
            </button>
          )
        )}

        <button
          type="button"
          disabled={safeCurrentPage === totalPagesCount}
          onClick={() => onPageChange(Math.min(totalPagesCount, safeCurrentPage + 1))}
          className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 cursor-pointer"
        >
          Next
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}
