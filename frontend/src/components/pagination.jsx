import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Picker from "./picker";

export default function Pagination({
  total = 0,
  page = 1,
  pageSize = 10,
  onPage,
  onPageSize,
  pageSizeOptions = [10, 25, 50, 100],
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(Math.max(1, page), pages);
  const canPrev = currentPage > 1;
  const canNext = currentPage < pages;

  const [jump, setJump] = useState(String(currentPage));
  useEffect(() => { setJump(String(currentPage)); }, [currentPage]);

  function goTo(value) {
    const n = value.trim() ? Number(value) : currentPage;
    const bounded = Number.isFinite(n) ? Math.min(pages, Math.max(1, Math.floor(n))) : currentPage;
    setJump(String(bounded));
    if (bounded !== currentPage) onPage?.(bounded);
  }

  return (
    <>
      <nav aria-label="Pagination" className="sticky bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 mt-2 rounded-xl border border-white/20 bg-slate-950/95 px-1 text-white/90 shadow-lg backdrop-blur md:mb-4 md:max-lg:rounded-2xl md:px-3 md:py-2 lg:py-1 lg:pointer-fine:[--field-height:2.25rem]">
        <div className="flex items-center justify-between gap-1 md:flex-wrap md:gap-3">
          <div className="sr-only text-xs md:not-sr-only">
            Page {currentPage} of {pages} - {total} item{total === 1 ? "" : "s"}
          </div>
          <div className="flex w-full min-w-0 items-center justify-end gap-0.5 md:w-auto md:flex-wrap md:gap-2">
            {onPageSize && (
              <div className="mr-auto shrink-0 md:mr-0">
                <Picker compact label="Rows per page" value={pageSize} onChange={onPageSize}
                  title={`Rows per page (${total.toLocaleString()} total)`}
                  options={pageSizeOptions.map(value => ({ value, label: `${value} rows` }))} />
              </div>
            )}
            <button
              type="button"
              aria-label="Previous page"
              disabled={!canPrev}
              onClick={() => onPage?.(currentPage - 1)}
              className="grid size-11 shrink-0 place-items-center rounded-lg hover:enabled:bg-white/10 disabled:opacity-40 md:h-auto md:w-auto md:border md:border-white/20 md:px-2.5 md:py-1.5 md:text-sm"
            >
              <ChevronLeft className="md:hidden" size={18} /><span className="hidden md:inline">Prev</span>
            </button>
            <div className="flex min-w-0 items-center gap-1 text-xs tabular-nums">
              <span className="hidden opacity-80 md:inline">Go</span>
              <input
                value={jump}
                onChange={(e) => setJump(e.target.value.replace(/[^\d]/g, ""))}
                onBlur={() => goTo(jump)}
                onKeyDown={(e) => { if (e.key === "Enter") goTo(jump); }}
                className="w-11 rounded-lg border border-white/15 bg-white/5 px-1 text-center text-xs text-white outline-none focus:border-white/40 md:w-14"
                inputMode="numeric"
                aria-label="Go to page"
              />
              <span className="truncate text-white/65 md:hidden" title={`of ${pages} pages`}>/ {pages}</span>
            </div>
            <button type="button" aria-label="Next page" disabled={!canNext} onClick={() => onPage?.(currentPage + 1)}
              className="grid size-11 shrink-0 place-items-center rounded-lg hover:enabled:bg-white/10 disabled:opacity-40 md:h-auto md:w-auto md:border md:border-white/20 md:px-2.5 md:py-1.5 md:text-sm">
              <ChevronRight className="md:hidden" size={18} /><span className="hidden md:inline">Next</span>
            </button>
          </div>
        </div>
      </nav>
      <div className="mb-[env(safe-area-inset-bottom)] h-2 md:h-16" aria-hidden="true" />
    </>
  );
}
