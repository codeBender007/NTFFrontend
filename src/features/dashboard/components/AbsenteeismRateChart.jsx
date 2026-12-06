import React, { useState } from 'react'
import { CalendarCheck } from 'lucide-react'
import ScrollableChartFrame from './ScrollableChartFrame.jsx'

const DEFAULT_ABSENTEEISM_DATA = [
  { date: '01 May', value: 45 },
  { date: '02 May', value: 55 },
  { date: '03 May', value: 40 },
  { date: '04 May', value: 60 },
  { date: '05 May', value: 50 },
  { date: '06 May', value: 34 },
  { date: '07 May', value: 60 },
  { date: '08 May', value: 45 },
]

export default function AbsenteeismRateChart({ data, height = 230 }) {
  const [hovered, setHovered] = useState(null)

  const chartData =
    data === undefined || data === null
      ? DEFAULT_ABSENTEEISM_DATA
      : Array.isArray(data)
        ? data
        : []

  const padding = { top: 32, right: 16, bottom: 34, left: 8 }
  const chartHeight = height - padding.top - padding.bottom

  const peakValue = Math.max(0, ...chartData.map((d) => Number(d?.value) || 0))
  const maxY =
    peakValue === 0
      ? 10
      : peakValue <= 10
        ? 10
        : peakValue <= 20
          ? 20
          : peakValue <= 40
            ? 40
            : peakValue <= 80
              ? 80
              : 100
  const yTicks =
    maxY === 80
      ? [80, 60, 40, 20, 0]
      : maxY === 100
        ? [100, 80, 60, 40, 20, 0]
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

  const minPointWidth = 72
  const barWidth = 36

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between pb-2.5 border-b border-slate-100">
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
      </div>

      {/* Main Content */}
      {chartData.length === 0 ? (
        <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 my-2">
          No matched absenteeism data available for selected filters.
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
          onClearHover={() => setHovered(null)}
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
                      <div className="flex items-center justify-between space-x-3 text-xs py-0.5">
                        <span className="flex items-center space-x-1.5 text-slate-300 font-medium">
                          <span className="w-2.5 h-2.5 rounded-full inline-block bg-[#0284c7] shrink-0 shadow-2xs" />
                          <span>Absent Count:</span>
                        </span>
                        <span className="font-bold text-white text-xs">
                          {chartData[hovered.idx].value}
                        </span>
                      </div>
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
                  const barX = centerX - effectiveBarWidth / 2
                  const barY = getY(d.value)
                  const barHeight = getBarHeight(d.value)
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

                      <rect
                        x={barX}
                        y={barY}
                        width={effectiveBarWidth}
                        height={Math.max(barHeight, 0)}
                        fill={isHovered ? '#0369a1' : 'url(#absenteeismBarGrad)'}
                        rx="4.5"
                        opacity={hovered === null || isHovered ? 1 : 0.82}
                        className="transition-all"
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
                      onMouseEnter={() => setHovered({ idx: i, centerX })}
                      onMouseMove={() => setHovered({ idx: i, centerX })}
                    />
                  )
                })}
              </svg>
            )
          }}
        </ScrollableChartFrame>
      )}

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
