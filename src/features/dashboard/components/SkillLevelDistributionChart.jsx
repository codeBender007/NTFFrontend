import React, { useState } from 'react'
import { BarChart2 } from 'lucide-react'
import ScrollableChartFrame from './ScrollableChartFrame.jsx'

const DEFAULT_SKILL_DATA = [
  { level: 'L 0', actual: 80, present: 65 },
  { level: 'L 1', actual: 65, present: 50 },
  { level: 'L 2', actual: 90, present: 72 },
  { level: 'L 3', actual: 70, present: 58 },
]

export default function SkillLevelDistributionChart({ data, height = 230 }) {
  const [hovered, setHovered] = useState(null)

  const chartData =
    data === undefined || data === null
      ? DEFAULT_SKILL_DATA
      : Array.isArray(data)
        ? data
        : []

  const series = [
    { key: 'actual', label: 'Actual', color: '#1d4ed8' },
    { key: 'present', label: 'Present', color: '#38bdf8' },
  ]

  const padding = { top: 32, right: 16, bottom: 34, left: 8 }
  const chartHeight = height - padding.top - padding.bottom

  const maxY = 100
  const yTicks = [100, 80, 60, 40, 20, 0]

  const getY = (val) => padding.top + chartHeight - (val / maxY) * chartHeight
  const getBarHeight = (val) => (val / maxY) * chartHeight

  const minPointWidth = 115
  const barWidth = 30
  const barGap = 8

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between pb-2.5 border-b border-slate-100">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center shrink-0 border border-blue-100">
            <BarChart2 className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight">
              Skill Level Distribution
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Required vs allocation vs actual present by skill level
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {chartData.length === 0 ? (
        <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 my-2">
          No skill level distribution data available.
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
                        <span>{chartData[hovered.idx].level}</span>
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
                            {chartData[hovered.idx][s.key]}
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
                  const groupCenterX = padding.left + groupIdx * groupWidth + groupWidth / 2
                  const startX = groupCenterX - totalBarsWidth / 2
                  const isHovered = hovered?.idx === groupIdx

                  return (
                    <g key={`skill-grp-${groupIdx}`}>
                      {isHovered && (
                        <rect
                          x={padding.left + groupIdx * groupWidth + 4}
                          y={padding.top}
                          width={groupWidth - 8}
                          height={chartHeight}
                          fill="rgba(56, 189, 248, 0.08)"
                          rx="6"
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
                              fontSize="11"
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
                              rx="3"
                              opacity={hovered === null || isHovered ? 1 : 0.85}
                              className="transition-opacity"
                            />
                          </g>
                        )
                      })}

                      <text
                        x={groupCenterX}
                        y={height - 12}
                        textAnchor="middle"
                        fill={isHovered ? '#0284c7' : '#334155'}
                        fontSize="12.5"
                        fontWeight={isHovered ? '800' : '700'}
                        className="pointer-events-none"
                      >
                        {item.level}
                      </text>
                    </g>
                  )
                })}

                {chartData.map((_, groupIdx) => {
                  const groupCenterX = padding.left + groupIdx * groupWidth + groupWidth / 2
                  return (
                    <rect
                      key={`skill-hit-${groupIdx}`}
                      x={padding.left + groupIdx * groupWidth}
                      y={0}
                      width={groupWidth}
                      height={height}
                      fill="#ffffff"
                      fillOpacity="0"
                      style={{ pointerEvents: 'all' }}
                      className="cursor-pointer"
                      onMouseEnter={() => setHovered({ idx: groupIdx, centerX: groupCenterX })}
                      onMouseMove={() => setHovered({ idx: groupIdx, centerX: groupCenterX })}
                    />
                  )
                })}
              </svg>
            )
          }}
        </ScrollableChartFrame>
      )}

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
