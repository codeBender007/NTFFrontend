import React, { useMemo } from 'react'
import { Calendar, UserMinus } from 'lucide-react'

const formatCount = (val) => {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '0'
  return Math.round(Number(val)).toLocaleString()
}

const formatPercent = (val) => {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '0.0%'
  const num = Number(val)
  return `${num.toFixed(1)}%`
}

const getAbsentRateStyle = (pct) => {
  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) {
    return {
      card: 'bg-slate-50 border-slate-200/80',
      value: 'text-slate-800',
      label: 'text-slate-700',
    }
  }
  const num = Number(pct)
  if (num >= 15) {
    return {
      card: 'bg-rose-50/80 border-rose-200/90',
      value: 'text-rose-700',
      label: 'text-rose-800',
    }
  }
  if (num >= 5) {
    return {
      card: 'bg-amber-50/80 border-amber-200/90',
      value: 'text-amber-700',
      label: 'text-amber-800',
    }
  }
  return {
    card: 'bg-emerald-50/80 border-emerald-200/90',
    value: 'text-emerald-700',
    label: 'text-emerald-800',
  }
}

function OperatorsRequiredVsAvailable({
  dailyAbsenteeism,
  monthlyAttrition,
}) {
  const {
    isInitialLoading,
    isSyncing,
    todayAbsent,
    todayAbsentPct,
    activeStrength,
    avgAbsentPct,
    monthTotalAbsent,
    totalHeadcount,
    employeesLeft,
    attritionRatePct,
    todayDate,
  } = useMemo(() => {
    const absSummary = dailyAbsenteeism?.data?.summary || null
    const attSummary = monthlyAttrition?.data?.summary || null

    const anyLoading = Boolean(
      dailyAbsenteeism?.loading || monthlyAttrition?.loading
    )
    const hasAnyData = Boolean(
      absSummary !== null ||
        (attSummary &&
          (attSummary.totalEmployeesLeft !== null ||
            attSummary.totalHeadcount !== null ||
            attSummary.overallAttritionRate !== null))
    )

    return {
      isInitialLoading: anyLoading && !hasAnyData,
      isSyncing: anyLoading && hasAnyData,
      todayAbsent: absSummary?.absentCount ?? 0,
      todayAbsentPct: absSummary?.absentPercentage ?? 0,
      activeStrength:
        absSummary?.activeUsers ?? absSummary?.totalActiveUsers ?? 0,
      avgAbsentPct: absSummary?.averageAbsentPercentage ?? 0,
      monthTotalAbsent: absSummary?.totalAbsentCount ?? 0,
      totalHeadcount: attSummary?.totalHeadcount ?? 0,
      employeesLeft: attSummary?.totalEmployeesLeft ?? 0,
      attritionRatePct: attSummary?.overallAttritionRate ?? 0,
      todayDate: absSummary?.date || null,
    }
  }, [dailyAbsenteeism, monthlyAttrition])

  const absentPctStyle = getAbsentRateStyle(todayAbsentPct)

  const rows = [
    {
      left: {
        label: 'Today Absent',
        value: formatCount(todayAbsent),
        cardClass: 'bg-rose-50/70 border-rose-200/80',
        valueClass: 'text-rose-700',
        labelClass: 'text-slate-700',
      },
      right: {
        label: 'Absenteeism %',
        value: formatPercent(todayAbsentPct),
        cardClass: absentPctStyle.card,
        valueClass: absentPctStyle.value,
        labelClass: absentPctStyle.label,
      },
    },
    {
      left: {
        label: 'Active Strength',
        value: formatCount(activeStrength),
        cardClass: 'bg-[#eff6ff] border-blue-200/80',
        valueClass: 'text-[#0b295c]',
        labelClass: 'text-slate-700',
      },
      right: {
        label: 'Avg Absent %',
        value: formatPercent(avgAbsentPct),
        cardClass: 'bg-[#faf1e8] border-[#f3d9c4]',
        valueClass: 'text-slate-900',
        labelClass: 'text-slate-700',
      },
    },
    {
      left: {
        label: 'Month Total Absent',
        value: formatCount(monthTotalAbsent),
        cardClass: 'bg-[#f1f5f9] border-slate-200/80',
        valueClass: 'text-slate-900',
        labelClass: 'text-slate-700',
      },
      right: {
        label: 'Total Headcount',
        value: formatCount(totalHeadcount),
        cardClass: 'bg-[#f1f5f9] border-slate-200/80',
        valueClass: 'text-slate-900',
        labelClass: 'text-slate-700',
      },
    },
    {
      left: {
        label: 'Employees Left',
        value: formatCount(employeesLeft),
        cardClass: 'bg-[#faf1e8] border-[#f3d9c4]',
        valueClass: 'text-slate-900',
        labelClass: 'text-slate-700',
      },
      right: {
        label: 'Attrition Rate %',
        value: formatPercent(attritionRatePct),
        cardClass: 'bg-sky-50/80 border-sky-200/90',
        valueClass: 'text-[#0284c7]',
        labelClass: 'text-slate-700',
      },
    },
  ]

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm select-none">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-100">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center shrink-0 border border-blue-100">
            <UserMinus className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#0047AB] tracking-tight leading-tight">
              Absenteeism &amp; Retention
            </h2>
            <p className="text-[11px] text-slate-500 font-medium leading-snug mt-0.5">
              Current-month absenteeism &amp; annual attrition
            </p>
          </div>
        </div>
      </div>

      {/* 2-Column Stat Grid */}
      {isInitialLoading ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 animate-pulse">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={`abs-ret-sk-${idx}`}
              className="rounded-lg border border-slate-200/70 bg-slate-50 py-3 px-2 flex flex-col items-center justify-center gap-2"
            >
              <div className="h-7 w-12 rounded bg-slate-200" />
              <div className="h-3 w-20 rounded bg-slate-200/80" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col space-y-2.5">
          {rows.map((pair, idx) => (
            <div key={`abs-ret-row-${idx}`} className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {[pair.left, pair.right].map((tile) => (
                <div
                  key={tile.label}
                  className={`${tile.cardClass} border rounded-lg py-2.5 px-2 text-center shadow-2xs transition-transform hover:-translate-y-0.5`}
                >
                  <div className={`text-2xl sm:text-[26px] font-extrabold leading-tight ${tile.valueClass}`}>
                    {tile.value}
                  </div>
                  <div className={`text-[11px] font-bold tracking-tight mt-1 ${tile.labelClass}`}>
                    {tile.label}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Footer: todayDate Status Badge */}
      <div className="flex items-center justify-between pt-3 mt-2.5 border-t border-slate-100 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
          <Calendar className="w-3.5 h-3.5 text-sky-600" />
          <span>{todayDate ? `Today: ${todayDate}` : 'Current Month'}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isSyncing ? 'bg-sky-500 animate-ping' : 'bg-emerald-500'
            }`}
          />
          <span>{isSyncing ? 'Syncing' : 'Live'}</span>
        </span>
      </div>
    </div>
  )
}

export default React.memo(OperatorsRequiredVsAvailable)
