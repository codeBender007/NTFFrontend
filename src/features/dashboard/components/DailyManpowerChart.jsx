import React, { useState } from 'react'
import { UserCheck } from 'lucide-react'
import ScrollableChartFrame from './ScrollableChartFrame.jsx'

const DEFAULT_DAILY_MANPOWER_DATA = [
  { date: '01 May', actual: 45, present: 25, requirement: 70 },
  { date: '02 May', actual: 60, present: 35, requirement: 95 },
  { date: '03 May', actual: 32, present: 18, requirement: 50 },
  { date: '04 May', actual: 58, present: 40, requirement: 98 },
  { date: '05 May', actual: 48, present: 28, requirement: 76 },
  { date: '06 May', actual: 25, present: 15, requirement: 40 },
  { date: '07 May', actual: 62, present: 30, requirement: 92 },
  { date: '08 May', actual: 40, present: 22, requirement: 62 },
  { date: '09 May', actual: 55, present: 32, requirement: 87 },
  { date: '10 May', actual: 28, present: 20, requirement: 48 },
]

export default function DailyManpowerChart({
  title = 'Daily Manpower',
  data,
  height = 230,
}) {
  const [hoveredIndex, setHoveredIndex] = useState(null)

  const chartData =
    data === undefined || data === null
      ? DEFAULT_DAILY_MANPOWER_DATA
      : Array.isArray(data)
        ? data
        : []

  const series = [
    { key: 'actual', label: 'Actual', color: '#38bdf8' },
    { key: 'present', label: 'Present', color: '#1d4ed8' },
    { key: 'requirement', label: 'Requirement', color: '#0b295c' },
  ]

  const padding = { top: 32, right: 16, bottom: 34, left: 8 }
  const chartHeight = height - padding.top - padding.bottom

  const peakVal = Math.max(
    0,
    ...chartData.flatMap((d) => [d?.actual || 0, d?.present || 0, d?.requirement || 0])
  )
  const maxY =
    peakVal === 0
      ? 10
      : peakVal <= 10
        ? 10
        : peakVal <= 20
          ? 20
          : peakVal <= 40
            ? 40
            : peakVal <= 80
              ? 80
              : Math.max(120, Math.ceil(peakVal / 20) * 20)

  const yTicks =
    maxY === 120
      ? [120, 100, 80, 60, 40, 20, 0]
      : [
          maxY,
          Math.round((maxY * 4) / 5),
          Math.round((maxY * 3) / 5),
          Math.round((maxY * 2) / 5),
          Math.round(maxY / 5),
          0,
        ]

  const getY = (val) => padding.top + chartHeight - (val / maxY) * chartHeight
  const getBarHeight = (val) => (val / maxY) * chartHeight

  const minPointWidth = 88
  const barWidth = 16
  const barGap = 5

  const getGroupCenterX = (plotWidth, groupIdx) => {
    const innerWidth = plotWidth - padding.left - padding.right
    const groupWidth = innerWidth / Math.max(1, chartData.length)
    return padding.left + groupIdx * groupWidth + groupWidth / 2
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm relative">
      {/* Header */}
      <div className="flex items-start justify-between pb-2.5 border-b border-slate-100">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center shrink-0 border border-blue-100">
            <UserCheck className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight">
              {title}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Tracking operator requirement, present vs actual deployment
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {chartData.length === 0 ? (
        <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 my-2">
          No matched attendance data available for selected filters.
        </div>
      ) : (
        <ScrollableChartFrame
          height={height}
          yAxisWidth={38}
          yTicks={yTicks}
          getY={getY}
          pointCount={chartData.length}
          minPointWidth={minPointWidth}
          fallbackWidth={460}
          onClearHover={() => setHoveredIndex(null)}
          tooltip={
            hoveredIndex !== null && chartData[hoveredIndex]
              ? {
                  x: hoveredIndex.centerX,
                  content: (
                    <>
                      <div className="font-bold text-sky-300 border-b border-slate-700/80 pb-1.5 mb-1.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
                        <span>{chartData[hoveredIndex.idx].date}</span>
                        <span className="text-[11px] text-slate-400 font-medium">Headcount</span>
                      </div>
                      {series.map((s) => (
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
                            {chartData[hoveredIndex.idx][s.key]}
                          </span>
                        </div>
                      ))}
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
                  const groupCenterX = getGroupCenterX(plotWidth, groupIdx)
                  const startX = groupCenterX - totalBarsWidth / 2
                  const isHovered = hoveredIndex?.idx === groupIdx

                  return (
                    <g key={`group-${groupIdx}`}>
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

                      {series.map((s, seriesIdx) => {
                        const val = item[s.key] || 0
                        const barX = startX + seriesIdx * (barWidth + barGap)
                        const bHeight = getBarHeight(val)
                        const barY = getY(val)

                        return (
                          <g key={`${s.key}-${groupIdx}`} className="pointer-events-none">
                            <text
                              x={barX + barWidth / 2}
                              y={barY - 5}
                              textAnchor="middle"
                              fill={isHovered ? '#0f172a' : '#1e293b'}
                              fontSize="10"
                              fontWeight="700"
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
                              opacity={hoveredIndex === null || isHovered ? 1 : 0.82}
                              className="transition-opacity"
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
                  const groupCenterX = getGroupCenterX(plotWidth, groupIdx)
                  return (
                    <rect
                      key={`hit-${groupIdx}`}
                      x={padding.left + groupIdx * groupWidth}
                      y={0}
                      width={groupWidth}
                      height={height}
                      fill="#ffffff"
                      fillOpacity="0"
                      style={{ pointerEvents: 'all' }}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIndex({ idx: groupIdx, centerX: groupCenterX })}
                      onMouseMove={() => setHoveredIndex({ idx: groupIdx, centerX: groupCenterX })}
                    />
                  )
                })}
              </svg>
            )
          }}
        </ScrollableChartFrame>
      )}

      {/* X-Axis Categories Legend */}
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
