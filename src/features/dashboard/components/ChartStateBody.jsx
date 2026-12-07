import React from 'react'
import { AlertCircle, Loader2, RotateCcw } from 'lucide-react'

const SKELETON_BAR_HEIGHTS = [46, 72, 58, 86, 64, 42, 78, 54]

/**
 * Shared loading skeleton, error, and empty-state wrapper for API-backed dashboard charts.
 */
export default function ChartStateBody({
  loading = false,
  error = '',
  isEmpty = false,
  emptyMessage = 'No chart data available for selected filters.',
  onRetry,
  height = 180,
  children,
}) {
  if (error) {
    return (
      <div
        role="alert"
        style={{ minHeight: `${height}px` }}
        className="flex flex-col items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50/70 px-4 py-3 text-center my-2"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        {typeof onRetry === 'function' && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100/70 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        )}
      </div>
    )
  }

  if (loading && isEmpty) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading chart"
        style={{ minHeight: `${height}px` }}
        className="flex flex-col justify-end rounded-lg border border-slate-200/70 bg-slate-50/50 px-5 py-4 my-2 animate-pulse"
      >
        <div className="flex items-end justify-between gap-2.5 h-[126px] border-b border-slate-200 pb-1">
          {SKELETON_BAR_HEIGHTS.map((pct, idx) => (
            <div key={idx} className="flex-1 flex items-end justify-center gap-1 h-full">
              <div
                className="w-2.5 sm:w-3 rounded-t bg-slate-200"
                style={{ height: `${pct}%` }}
              />
              <div
                className="w-2.5 sm:w-3 rounded-t bg-sky-100"
                style={{ height: `${Math.max(24, pct - 18)}%` }}
              />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 pt-2">
          {SKELETON_BAR_HEIGHTS.map((_, idx) => (
            <div key={idx} className="h-2 flex-1 rounded bg-slate-200/80" />
          ))}
        </div>
      </div>
    )
  }

  if (isEmpty) {
    return (
      <div
        style={{ minHeight: `${height}px` }}
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs font-medium text-slate-500 my-2"
      >
        {emptyMessage}
      </div>
    )
  }

  return (
    <div className="relative">
      {loading && (
        <div className="absolute right-1 top-1 z-10 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-sky-700 border border-sky-200 shadow-2xs">
          <Loader2 className="w-3 h-3 animate-spin" />
          <span>Updating</span>
        </div>
      )}
      {children}
    </div>
  )
}
