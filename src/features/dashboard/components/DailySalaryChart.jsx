import React, { useState } from 'react'
import { Banknote } from 'lucide-react'
import ScrollableChartFrame from './ScrollableChartFrame.jsx'

const DEFAULT_SALARY_DATA = [
  { date: '01 May', value: 121.5, label: '₹121.5k' },
  { date: '02 May', value: 134.2, label: '₹134.2k' },
  { date: '03 May', value: 118.6, label: '₹118.6k' },
  { date: '04 May', value: 142.8, label: '₹142.8k' },
  { date: '05 May', value: 129.4, label: '₹129.4k' },
  { date: '06 May', value: 96.3, label: '₹96.3k' },
  { date: '07 May', value: 155.1, label: '₹155.1k' },
  { date: '08 May', value: 127.7, label: '₹127.7k' },
  { date: '09 May', value: 138.5, label: '₹138.5k' },
  { date: '10 May', value: 122.9, label: '₹122.9k' },
]

export default function DailySalaryChart({ data, height = 230 }) {
  const [hovered, setHovered] = useState(null)

  const chartData =
    data === undefined || data === null
      ? DEFAULT_SALARY_DATA
      : Array.isArray(data)
        ? data
        : []

  const padding = { top: 32, right: 16, bottom: 34, left: 8 }
  const chartHeight = height - padding.top - padding.bottom

  const maxY = 200
  const yTicks = [
    { val: 200, label: '₹200k' },
    { val: 150, label: '₹150k' },
    { val: 100, label: '₹100k' },
    { val: 50, label: '₹50k' },
    { val: 0, label: '₹0k' },
  ]

  const getY = (val) => padding.top + chartHeight - (val / maxY) * chartHeight
  const getBarHeight = (val) => (val / maxY) * chartHeight

  const minPointWidth = 76
  const barWidth = 34
  const barColor = '#38bdf8'

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between pb-2.5 border-b border-slate-100">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center shrink-0 border border-blue-100">
            <Banknote className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight">
              Daily Salary Distribution
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Daily wage expenses and overtime payout tracking
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {chartData.length === 0 ? (
        <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 my-2">
          No salary distribution data available for selected filters.
        </div>
      ) : (
        <ScrollableChartFrame
          height={height}
          yAxisWidth={48}
          yTicks={yTicks}
          getY={getY}
          pointCount={chartData.length}
          minPointWidth={minPointWidth}
          fallbackWidth={450}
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
                          Daily Payout
                        </span>
                      </div>
                      <div className="flex items-center justify-between space-x-3 text-xs py-0.5">
                        <span className="flex items-center space-x-1.5 text-slate-300 font-medium">
                          <span className="w-2.5 h-2.5 rounded-full inline-block bg-[#38bdf8] shrink-0 shadow-2xs" />
                          <span>Salary Exp:</span>
                        </span>
                        <span className="font-bold text-white text-xs">
                          {chartData[hovered.idx].label}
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
                  <linearGradient id="salaryBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0ea5e9" />
                    <stop offset="100%" stopColor={barColor} />
                  </linearGradient>
                </defs>

                {yTicks.map((tick) => {
                  const y = getY(tick.val)
                  return tick.val > 0 ? (
                    <line
                      key={`ytick-${tick.val}`}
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
                    <g key={`sal-bar-${i}`} className="pointer-events-none">
                      {isHovered && (
                        <rect
                          x={padding.left + i * slotWidth + 2}
                          y={padding.top}
                          width={slotWidth - 4}
                          height={chartHeight}
                          fill="rgba(56, 189, 248, 0.1)"
                          rx="4"
                        />
                      )}

                      <rect
                        x={barX}
                        y={barY}
                        width={effectiveBarWidth}
                        height={Math.max(barHeight, 0)}
                        fill={isHovered ? '#0284c7' : 'url(#salaryBarGrad)'}
                        rx="4"
                        opacity={hovered === null || isHovered ? 1 : 0.82}
                        className="transition-all"
                      />

                      <text
                        x={centerX}
                        y={barY - 6}
                        textAnchor="middle"
                        fill={isHovered ? '#0284c7' : '#0f172a'}
                        fontSize="10"
                        fontWeight={isHovered ? '800' : '700'}
                        className="select-none"
                      >
                        {d.label}
                      </text>

                      <text
                        x={centerX}
                        y={height - 12}
                        textAnchor="middle"
                        fill={isHovered ? '#0284c7' : '#475569'}
                        fontSize="10.5"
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
                      key={`hit-${i}`}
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
        <span className="w-3 h-3 rounded-full inline-block bg-[#38bdf8] shrink-0 shadow-2xs" />
        <span className="text-xs sm:text-[13px] font-semibold text-slate-700">
          Salary Disbursed
        </span>
      </div>
    </div>
  )
}
