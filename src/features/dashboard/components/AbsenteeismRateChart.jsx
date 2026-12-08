import React, { useState, useMemo, useCallback } from 'react'
import { CalendarCheck } from 'lucide-react'
import ScrollableChartFrame from './ScrollableChartFrame.jsx'
import ChartStateBody from './ChartStateBody.jsx'
import { computeNiceAxisScale } from '../utils/dashboardChartUtils.js'

function AbsenteeismRateChart({
  data,
  summary,
  loading = false,
  error = '',
  onRetry,
  height = 230,
}) {
  const [hovered, setHovered] = useState(null)

  const chartData = useMemo(() => (Array.isArray(data) ? data : []), [data])
  const clearHover = useCallback(() => setHovered(null), [])

  const padding = { top: 32, right: 16, bottom: 34, left: 8 }
  const chartHeight = height - padding.top - padding.bottom

  const { maxY, yTicks } = useMemo(() => {
    let peakValue = 0
    for (let i = 0; i < chartData.length; i += 1) {
      const v = Number(chartData[i]?.value) || 0
      if (v > peakValue) peakValue = v
    }
    return computeNiceAxisScale(peakValue, 10, 5)
  }, [chartData])
  const enableBarTransition = chartData.length <= 20

  const getY = (val) => padding.top + chartHeight - (val / maxY) * chartHeight
  const getBarHeight = (val) => (val / maxY) * chartHeight

  const minPointWidth = 72
  const barWidth = 36

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center shrink-0 border border-blue-100">
            <CalendarCheck className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight">
              Daily Absenteeism
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Tracking planned vs unplanned absenteeism movement
            </p>
          </div>
        </div>
        {summary && (summary.absentCount !== null || summary.absentPercentage !== null) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-semibold text-sky-900">
              <span>Today:</span>
              {summary.absentCount !== null && (
                <span>{summary.absentCount} absent</span>
              )}
              {summary.absentPercentage !== null && (
                <span className="text-sky-700">({summary.absentPercentage}%)</span>
              )}
            </span>
            {summary.activeUsers !== null && (
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600">
                {summary.activeUsers} active
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main Content */}
      <ChartStateBody
        loading={loading}
        error={error}
        isEmpty={chartData.length === 0}
        emptyMessage="No matched absenteeism data available for selected filters."
        onRetry={onRetry}
      >
        <ScrollableChartFrame
          height={height}
          yAxisWidth={38}
          yTicks={yTicks}
          getY={getY}
          pointCount={chartData.length}
          minPointWidth={minPointWidth}
          fallbackWidth={460}
          onClearHover={clearHover}
          tooltip={
            hovered !== null && chartData[hovered.idx]
              ? {
                  x: hovered.centerX,
                  content: (
                    <>
                      <div className="font-bold text-sky-300 border-b border-slate-700/80 pb-1.5 mb-1.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
                        <span>{chartData[hovered.idx].date}</span>
                        <span className="text-[11px] text-slate-400 font-medium">
                          Daily Movement
                        </span>
                      </div>
                      {chartData[hovered.idx].hasData === false ||
                      chartData[hovered.idx].value === null ||
                      chartData[hovered.idx].value === undefined ? (
                        <div className="text-[11px] text-slate-400 italic py-0.5">
                          No uploaded data
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between space-x-3 text-xs py-0.5">
                            <span className="flex items-center space-x-1.5 text-slate-300 font-medium">
                              <span className="w-2.5 h-2.5 rounded-full inline-block bg-[#0284c7] shrink-0 shadow-2xs" />
                              <span>Absent Count:</span>
                            </span>
                            <span className="font-bold text-white text-xs">
                              {chartData[hovered.idx].value}
                            </span>
                          </div>
                          {chartData[hovered.idx].percentage !== null &&
                            chartData[hovered.idx].percentage !== undefined && (
                              <div className="flex items-center justify-between space-x-3 text-xs py-0.5">
                                <span className="text-slate-300 font-medium">Absent %:</span>
                                <span className="font-bold text-sky-300 text-xs">
                                  {chartData[hovered.idx].percentage}%
                                </span>
                              </div>
                            )}
                        </>
                      )}
                    </>
                  ),
                }
              : null
          }
        >
          {(plotWidth) => {
            const innerWidth = plotWidth - padding.left - padding.right
            const slotWidth = innerWidth / Math.max(1, chartData.length)
            const effectiveBarWidth = Math.min(barWidth, Math.max(24, slotWidth * 0.56))

            return (
              <svg
                width={plotWidth}
                height={height}
                viewBox={`0 0 ${plotWidth} ${height}`}
                className="block overflow-visible cursor-pointer"
              >
                <defs>
                  <linearGradient id="absenteeismBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0284c7" />
                    <stop offset="100%" stopColor="#38bdf8" />
                  </linearGradient>
                </defs>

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

                {chartData.map((d, i) => {
                  const centerX = padding.left + i * slotWidth + slotWidth / 2
                  const hasEntryData =
                    d?.hasData !== false && d?.value !== null && d?.value !== undefined
                  const barX = centerX - effectiveBarWidth / 2
                  const barY = hasEntryData ? getY(d.value) : padding.top + chartHeight
                  const barHeight = hasEntryData ? getBarHeight(d.value) : 0
                  const isHovered = hovered?.idx === i

                  return (
                    <g key={`absent-bar-${i}`} className="pointer-events-none">
                      {isHovered && (
                        <rect
                          x={padding.left + i * slotWidth + 3}
                          y={padding.top}
                          width={slotWidth - 6}
                          height={chartHeight}
                          fill="rgba(2, 132, 199, 0.08)"
                          rx="5"
                        />
                      )}

                      {hasEntryData && (
                        <>
                          <rect
                            x={barX}
                            y={barY}
                            width={effectiveBarWidth}
                            height={Math.max(barHeight, 0)}
                            fill={isHovered ? '#0369a1' : 'url(#absenteeismBarGrad)'}
                            rx="4.5"
                            opacity={hovered === null || isHovered ? 1 : 0.82}
                            className={enableBarTransition ? 'transition-all' : undefined}
                          />

                          <text
                            x={centerX}
                            y={barY - 6}
                            textAnchor="middle"
                            fill={isHovered ? '#0284c7' : '#0f172a'}
                            fontSize="11"
                            fontWeight={isHovered ? '800' : '700'}
                            className="select-none"
                          >
                            {d.value}
                          </text>
                        </>
                      )}

                      <text
                        x={centerX}
                        y={height - 12}
                        textAnchor="middle"
                        fill={isHovered ? '#0284c7' : '#475569'}
                        fontSize="11"
                        fontWeight={isHovered ? '800' : '600'}
                      >
                        {d.date}
                      </text>
                    </g>
                  )
                })}

                {chartData.map((_, i) => {
                  const centerX = padding.left + i * slotWidth + slotWidth / 2
                  return (
                    <rect
                      key={`absent-hit-${i}`}
                      x={padding.left + i * slotWidth}
                      y={0}
                      width={slotWidth}
                      height={height}
                      fill="#ffffff"
                      fillOpacity="0"
                      style={{ pointerEvents: 'all' }}
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        setHovered((prev) => (prev?.idx === i ? prev : { idx: i, centerX }))
                      }
                      onMouseMove={() =>
                        setHovered((prev) => (prev?.idx === i ? prev : { idx: i, centerX }))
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
      <div className="flex items-center justify-center space-x-2 pt-2.5 border-t border-slate-100/90">
        <span className="w-3 h-3 rounded-full inline-block bg-[#0284c7] shrink-0 shadow-2xs" />
        <span className="text-xs sm:text-[13px] font-semibold text-slate-700">
          Absent Count
        </span>
      </div>
    </div>
  )
}

export default React.memo(AbsenteeismRateChart)
