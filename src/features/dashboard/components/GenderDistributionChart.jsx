import React, { useState, useMemo, useCallback } from 'react'
import { Users } from 'lucide-react'
import ScrollableChartFrame from './ScrollableChartFrame.jsx'
import ChartStateBody from './ChartStateBody.jsx'
import { computeNiceAxisScale } from '../utils/dashboardChartUtils.js'

const SERIES = [
  { key: 'female', label: 'Female', color: '#38bdf8' },
  { key: 'male', label: 'Male', color: '#1d4ed8' },
]

function GenderDistributionChart({
  data,
  breakdown,
  loading = false,
  error = '',
  onRetry,
  height = 230,
}) {
  const [hovered, setHovered] = useState(null)

  const chartData = useMemo(() => (Array.isArray(data) ? data : []), [data])
  const series = SERIES
  const clearHover = useCallback(() => setHovered(null), [])

  const padding = { top: 32, right: 16, bottom: 34, left: 8 }
  const chartHeight = height - padding.top - padding.bottom

  const { maxY, yTicks } = useMemo(() => {
    let peakVal = 0
    for (let i = 0; i < chartData.length; i += 1) {
      const d = chartData[i]
      const f = Number(d?.female) || 0
      const m = Number(d?.male) || 0
      if (f > peakVal) peakVal = f
      if (m > peakVal) peakVal = m
    }
    return computeNiceAxisScale(peakVal, 10, 5)
  }, [chartData])
  const enableBarTransition = chartData.length <= 20

  const getY = (val) => padding.top + chartHeight - (val / maxY) * chartHeight
  const getBarHeight = (val) => (val / maxY) * chartHeight

  const minPointWidth = 80
  const barWidth = 20
  const barGap = 6

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm w-full">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center shrink-0 border border-blue-100">
            <Users className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight">
              Gender Distribution
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Deployed headcount with day-over-day movement
            </p>
          </div>
        </div>
        {breakdown && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-semibold text-slate-700">
              Total: {breakdown.total}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-semibold text-sky-900">
              <span className="w-2 h-2 rounded-full bg-[#38bdf8]" />
              <span>
                Female: {breakdown.female}
                {breakdown.femalePct !== null ? ` (${breakdown.femalePct}%)` : ''}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-900">
              <span className="w-2 h-2 rounded-full bg-[#1d4ed8]" />
              <span>
                Male: {breakdown.male}
                {breakdown.malePct !== null ? ` (${breakdown.malePct}%)` : ''}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Main Content */}
      <ChartStateBody
        loading={loading}
        error={error}
        isEmpty={chartData.length === 0}
        emptyMessage="No gender distribution data available."
        onRetry={onRetry}
      >
        <ScrollableChartFrame
          height={height}
          yAxisWidth={38}
          yTicks={yTicks}
          getY={getY}
          pointCount={chartData.length}
          minPointWidth={minPointWidth}
          fallbackWidth={640}
          onClearHover={clearHover}
          tooltip={
            hovered !== null && chartData[hovered.idx]
              ? {
                  x: hovered.centerX,
                  content: (
                    <>
                      <div className="font-bold text-sky-300 border-b border-slate-700/80 pb-1.5 mb-1.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
                        <span>{chartData[hovered.idx].date}</span>
                        <span className="text-[11px] text-slate-400 font-medium">Headcount</span>
                      </div>
                      {chartData[hovered.idx].hasData === false ? (
                        <div className="text-[11px] text-slate-400 italic py-0.5">
                          No uploaded data
                        </div>
                      ) : (
                        series.map((s) => (
                          <div
                            key={s.key}
                            className="flex items-center justify-between space-x-3 text-xs py-0.5"
                          >
                            <span className="flex items-center space-x-1.5 text-slate-300 font-medium">
                              <span
                                className="w-2.5 h-2.5 rounded-full inline-block shrink-0 shadow-2xs"
                                style={{ backgroundColor: s.color }}
                              />
                              <span>{s.label}:</span>
                            </span>
                            <span className="font-bold text-white text-xs">
                              {chartData[hovered.idx][s.key] ?? '-'}
                            </span>
                          </div>
                        ))
                      )}
                    </>
                  ),
                }
              : null
          }
        >
          {(plotWidth) => {
            const innerWidth = plotWidth - padding.left - padding.right
            const groupWidth = innerWidth / Math.max(1, chartData.length)
            const totalBarsWidth = series.length * barWidth + (series.length - 1) * barGap

            return (
              <svg
                width={plotWidth}
                height={height}
                viewBox={`0 0 ${plotWidth} ${height}`}
                className="block overflow-visible cursor-pointer"
              >
                {yTicks.map((tick) => {
                  const y = getY(tick)
                  return tick > 0 ? (
                    <line
                      key={`ytick-${tick}`}
                      x1={0}
                      y1={y}
                      x2={plotWidth - padding.right}
                      y2={y}
                      stroke="#f1f5f9"
                      strokeWidth="1"
                    />
                  ) : null
                })}

                <line
                  x1={0}
                  y1={padding.top + chartHeight}
                  x2={plotWidth - padding.right}
                  y2={padding.top + chartHeight}
                  stroke="#cbd5e1"
                  strokeWidth="1.2"
                />

                {chartData.map((item, groupIdx) => {
                  const groupCenterX = padding.left + groupIdx * groupWidth + groupWidth / 2
                  const startX = groupCenterX - totalBarsWidth / 2
                  const isHovered = hovered?.idx === groupIdx
                  const hasEntryData = item?.hasData !== false

                  return (
                    <g key={`gender-grp-${groupIdx}`}>
                      {isHovered && (
                        <rect
                          x={padding.left + groupIdx * groupWidth + 3}
                          y={padding.top}
                          width={groupWidth - 6}
                          height={chartHeight}
                          fill="rgba(56, 189, 248, 0.08)"
                          rx="5"
                          className="pointer-events-none"
                        />
                      )}

                      {hasEntryData && series.map((s, seriesIdx) => {
                        const rawVal = item[s.key]
                        if (rawVal === null || rawVal === undefined) return null
                        const val = rawVal
                        const barX = startX + seriesIdx * (barWidth + barGap)
                        const bHeight = getBarHeight(val)
                        const barY = getY(val)

                        return (
                          <g key={`${s.key}-${groupIdx}`} className="pointer-events-none">
                            <text
                              x={barX + barWidth / 2}
                              y={barY - 4.5}
                              textAnchor="middle"
                              fill={isHovered ? '#0f172a' : '#1e293b'}
                              fontSize="10.5"
                              fontWeight="700"
                              className="select-none"
                            >
                              {val}
                            </text>

                            <rect
                              x={barX}
                              y={barY}
                              width={barWidth}
                              height={Math.max(bHeight, 0)}
                              fill={s.color}
                              rx="2.5"
                              opacity={hovered === null || isHovered ? 1 : 0.85}
                              className={enableBarTransition ? 'transition-opacity' : undefined}
                            />
                          </g>
                        )
                      })}

                      <text
                        x={groupCenterX}
                        y={height - 12}
                        textAnchor="middle"
                        fill={isHovered ? '#0284c7' : '#475569'}
                        fontSize="11"
                        fontWeight={isHovered ? '800' : '600'}
                        className="pointer-events-none"
                      >
                        {item.date}
                      </text>
                    </g>
                  )
                })}

                {chartData.map((_, groupIdx) => {
                  const groupCenterX = padding.left + groupIdx * groupWidth + groupWidth / 2
                  return (
                    <rect
                      key={`gender-hit-${groupIdx}`}
                      x={padding.left + groupIdx * groupWidth}
                      y={0}
                      width={groupWidth}
                      height={height}
                      fill="#ffffff"
                      fillOpacity="0"
                      style={{ pointerEvents: 'all' }}
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        setHovered((prev) =>
                          prev?.idx === groupIdx ? prev : { idx: groupIdx, centerX: groupCenterX }
                        )
                      }
                      onMouseMove={() =>
                        setHovered((prev) =>
                          prev?.idx === groupIdx ? prev : { idx: groupIdx, centerX: groupCenterX }
                        )
                      }
                    />
                  )
                })}
              </svg>
            )
          }}
        </ScrollableChartFrame>
      </ChartStateBody>

      {/* Legend */}
      <div className="flex items-center justify-center space-x-6 pt-2.5 border-t border-slate-100/90">
        {series.map((s) => (
          <div
            key={s.key}
            className="flex items-center space-x-2 text-xs sm:text-[13px] text-slate-700 font-semibold"
          >
            <span
              className="w-3 h-3 rounded-full inline-block shrink-0 shadow-2xs"
              style={{ backgroundColor: s.color }}
            />
            <span>{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default React.memo(GenderDistributionChart)
