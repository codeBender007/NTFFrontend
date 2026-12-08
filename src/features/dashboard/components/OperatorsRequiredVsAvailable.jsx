import React, { useMemo, useState } from 'react'
import { Filter, Maximize2, Minimize2, MoreHorizontal, X } from 'lucide-react'

const TARGET_LEVELS = [1, 2, 3, 4]

const extractLevelNumber = (rawLevel) => {
  const str = String(rawLevel ?? '').trim()
  const match = str.match(/^(?:level\s*|lvl\s*|l[\s_-]*)?(\d+)$/i)
  return match ? Number(match[1]) : null
}

function OperatorsRequiredVsAvailable({
  skillLevelDistribution,
  dailyAbsenteeism,
  monthlyAttrition,
}) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [showDetails, setShowDetails] = useState(false)

  const { levels, isInitialLoading } = useMemo(() => {
    const rawItems = Array.isArray(skillLevelDistribution?.data)
      ? skillLevelDistribution.data
      : Array.isArray(skillLevelDistribution?.data?.items)
        ? skillLevelDistribution.data.items
        : []

    const byLevelNum = new Map(
      TARGET_LEVELS.map((num) => [num, { level: `L${num}`, actual: 0, present: 0 }])
    )

    for (let i = 0; i < rawItems.length; i += 1) {
      const row = rawItems[i]
      const num = extractLevelNumber(row?.level)
      if (num !== null && byLevelNum.has(num)) {
        const entry = byLevelNum.get(num)
        entry.actual += Number(row?.actual) || 0
        entry.present += Number(row?.present) || 0
      }
    }

    const loading = Boolean(skillLevelDistribution?.loading)
    return {
      levels: TARGET_LEVELS.map((num) => byLevelNum.get(num)),
      isInitialLoading: loading && rawItems.length === 0,
    }
  }, [skillLevelDistribution])

  const absSummary = dailyAbsenteeism?.data?.summary || null
  const attSummary = monthlyAttrition?.data?.summary || null

  const handleScrollToFilters = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const renderGrid = (compact = true) => {
    if (isInitialLoading) {
      return (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 animate-pulse">
          <div className="flex flex-col space-y-2.5">
            {TARGET_LEVELS.map((num) => (
              <div
                key={`sk-act-${num}`}
                className="bg-[#f1f5f9] border border-slate-200/80 rounded-lg py-2.5 px-2 flex flex-col items-center justify-center gap-1.5"
              >
                <div className="h-7 w-10 rounded bg-slate-200" />
                <div className="h-3 w-14 rounded bg-slate-200/80" />
              </div>
            ))}
          </div>
          <div className="flex flex-col space-y-2.5">
            {TARGET_LEVELS.map((num) => (
              <div
                key={`sk-pres-${num}`}
                className="bg-[#faf1e8] border border-[#f3d9c4] rounded-lg py-2.5 px-2 flex flex-col items-center justify-center gap-1.5"
              >
                <div className="h-7 w-10 rounded bg-amber-200/60" />
                <div className="h-3 w-14 rounded bg-amber-200/50" />
              </div>
            ))}
          </div>
        </div>
      )
    }

    return (
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {/* Left Column: Actual (L1 to L4) */}
        <div className="flex flex-col space-y-2.5">
          {levels.map((item) => (
            <div
              key={`${item.level}-actual`}
              className="bg-[#f1f5f9] border border-slate-200/80 rounded-lg py-2.5 px-2 text-center shadow-2xs transition-transform hover:-translate-y-0.5"
            >
              <div
                className={`${
                  compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                } font-extrabold text-slate-900 leading-tight`}
              >
                {item.actual}
              </div>
              <div className="text-xs font-bold text-slate-700 tracking-tight mt-1">
                {item.level} Actual
              </div>
            </div>
          ))}
        </div>

        {/* Right Column: Present (L1 to L4) */}
        <div className="flex flex-col space-y-2.5">
          {levels.map((item) => (
            <div
              key={`${item.level}-present`}
              className="bg-[#faf1e8] border border-[#f3d9c4] rounded-lg py-2.5 px-2 text-center shadow-2xs transition-transform hover:-translate-y-0.5"
            >
              <div
                className={`${
                  compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                } font-extrabold text-slate-900 leading-tight`}
              >
                {item.present}
              </div>
              <div className="text-xs font-bold text-slate-700 tracking-tight mt-1">
                {item.level} Present
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm select-none relative">
        {/* Header */}
        <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100">
          <h2 className="text-sm sm:text-base font-bold text-[#0047AB] tracking-tight">
            Skill Level Actual Vs Present
          </h2>
          <div className="w-1.5 h-4 bg-sky-500 rounded-full" />
        </div>

        {/* 2-Column Grid for Actual vs Present */}
        {renderGrid(true)}

        {/* Optional Details Popover */}
        {showDetails && (
          <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-2 text-[11px] text-slate-700 space-y-1">
            <div className="flex items-center justify-between font-semibold text-slate-800 border-b border-slate-200/80 pb-1">
              <span>Summary Context</span>
              <button
                type="button"
                onClick={() => setShowDetails(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Close summary details"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span>Absent Today:</span>
              <span className="font-bold text-rose-700">
                {absSummary?.absentCount ?? 0} ({absSummary?.absentPercentage ?? 0}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Annual Attrition:</span>
              <span className="font-bold text-[#0284c7]">
                {attSummary?.totalEmployeesLeft ?? 0} ({attSummary?.overallAttritionRate ?? 0}%)
              </span>
            </div>
          </div>
        )}

        {/* Bottom utility icons */}
        <div className="flex items-center justify-end space-x-2 pt-3 mt-1 border-t border-slate-100 text-slate-400">
          <button
            type="button"
            title="Filter"
            onClick={handleScrollToFilters}
            className="p-1 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
          >
            <Filter className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Expand"
            onClick={() => setIsExpanded(true)}
            className="p-1 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Options"
            onClick={() => setShowDetails((prev) => !prev)}
            className={`p-1 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors cursor-pointer ${
              showDetails ? 'text-sky-600 bg-sky-50' : ''
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expanded Fullscreen Modal */}
      {isExpanded && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsExpanded(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-5 bg-sky-500 rounded-full" />
                <h2 className="text-base sm:text-lg font-bold text-[#0047AB] tracking-tight">
                  Skill Level Actual Vs Present
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                title="Collapse"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>

            {renderGrid(false)}
          </div>
        </div>
      )}
    </>
  )
}

      export default React.memo(OperatorsRequiredVsAvailable)
