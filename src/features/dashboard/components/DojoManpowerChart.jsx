import React, { useState, useMemo, useCallback } from 'react'
import { Lightbulb } from 'lucide-react'
import ScrollableChartFrame from './ScrollableChartFrame.jsx'

const DEFAULT_DOJO_DATA = [
  { date: '01 May', planned: 70, deployed: 55, optimal: 45 },
  { date: '02 May', planned: 75, deployed: 62, optimal: 52 },
  { date: '03 May', planned: 68, deployed: 50, optimal: 40 },
  { date: '04 May', planned: 80, deployed: 66, optimal: 58 },
  { date: '05 May', planned: 74, deployed: 58, optimal: 48 },
  { date: '06 May', planned: 60, deployed: 44, optimal: 36 },
  { date: '07 May', planned: 78, deployed: 60, optimal: 54 },
  { date: '08 May', planned: 70, deployed: 52, optimal: 44 },
  { date: '09 May', planned: 75, deployed: 62, optimal: 52 },
  { date: '10 May', planned: 68, deployed: 50, optimal: 40 },
  { date: '11 May', planned: 80, deployed: 66, optimal: 58 },
  { date: '12 May', planned: 74, deployed: 58, optimal: 48 },
  { date: '13 May', planned: 60, deployed: 44, optimal: 36 },
  { date: '14 May', planned: 78, deployed: 60, optimal: 54 },
  { date: '15 May', planned: 74, deployed: 58, optimal: 48 },
  { date: '16 May', planned: 72, deployed: 55, optimal: 46 },
]

const DOJO_SERIES = [
  { key: 'planned', label: 'Planned', color: '#38bdf8', fillColor: '#38bdf8', opacity: 0.35 },
  { key: 'deployed', label: 'Deployed', color: '#1d4ed8', fillColor: '#1d4ed8', opacity: 0.25 },
  { key: 'optimal', label: 'Optimal', color: '#0b295c', fillColor: '#0b295c', opacity: 0.2 },
]

const DOJO_PADDING = { top: 32, right: 24, bottom: 34, left: 24 }
const DOJO_Y_TICKS = [100, 80, 60, 40, 20, 0]

function DojoManpowerChart({ data, height = 230 }) {
  const [hovered, setHovered] = useState(null)
  const clearHover = useCallback(() => setHovered(null), [])

  const chartData = useMemo(
    () =>
      data === undefined || data === null
        ? DEFAULT_DOJO_DATA
        : Array.isArray(data)
          ? data
          : [],
    [data]
  )

  const series = DOJO_SERIES
  const padding = DOJO_PADDING
  const chartHeight = height - padding.top - padding.bottom

  const maxY = 100
  const yTicks = DOJO_Y_TICKS

  const getY = (val) => padding.top + chartHeight - (val / maxY) * chartHeight
  const minPointWidth = 70

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between transition-all hover:shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between pb-2.5 border-b border-slate-100">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center shrink-0 border border-blue-100">
            <Lightbulb className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight">
              Dojo Manpower Trend
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Planned vs deployed vs optimal manpower movement
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {chartData.length === 0 ? (
        <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 my-2">
          No Dojo manpower trend data available.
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
            const getX = (idx) =>
              chartData.length <= 1
                ? padding.left + innerWidth / 2
                : padding.left + (idx / (chartData.length - 1)) * innerWidth

            const paths = series.map((s) => {
              const points = chartData.map((d, i) => ({
                x: getX(i),
                y: getY(d[s.key] || 0),
                val: d[s.key] || 0,
                date: d.date,
              }))

              const linePath = points.reduce(
                (acc, pt, i) => (i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`),
                ''
              )

              const areaPath =
                points.length > 0
                  ? `${linePath} L ${points[points.length - 1].x} ${
                      padding.top + chartHeight
                    } L ${points[0].x} ${padding.top + chartHeight} Z`
                  : ''

              return { ...s, points, linePath, areaPath }
            })

            return (
              <svg
                width={plotWidth}
                height={height}
                viewBox={`0 0 ${plotWidth} ${height}`}
                className="block overflow-visible cursor-pointer"
              >
                <defs>
                  {series.map((s) => (
                    <linearGradient
                      key={s.key}
                      id={`dojo-area-${s.key}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={s.fillColor} stopOpacity={s.opacity} />
                      <stop offset="100%" stopColor={s.fillColor} stopOpacity="0.03" />
                    </linearGradient>
                  ))}
                </defs>

                {yTicks.map((tick) => {
                  const y = getY(tick)
                  return tick > 0 ? (
                    <line
                      key={`ytick-${tick}`}
                      x1={0}
                      y1={y}
                      x2={plotWidth - padding.right / 2}
                      y2={y}
                      stroke="#f1f5f9"
                      strokeWidth="1"
                    />
                  ) : null
                })}

                {chartData.map((_, idx) => (
                  <line
                    key={`vert-${idx}`}
                    x1={getX(idx)}
                    y1={padding.top}
                    x2={getX(idx)}
                    y2={padding.top + chartHeight}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                  />
                ))}

                <line
                  x1={0}
                  y1={padding.top + chartHeight}
                  x2={plotWidth - padding.right / 2}
                  y2={padding.top + chartHeight}
                  stroke="#cbd5e1"
                  strokeWidth="1.2"
                />

                {paths.map((s) => (
                  <path
                    key={`area-${s.key}`}
                    d={s.areaPath}
                    fill={`url(#dojo-area-${s.key})`}
                  />
                ))}

                {paths.map((s) => (
                  <path
                    key={`line-${s.key}`}
                    d={s.linePath}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}

                {paths[0].points.map((pt, i) => {
                  const isHovered = hovered?.idx === i
                  return (
                    <g key={`dojo-pt-${i}`} className="pointer-events-none">
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 5.5 : 4}
                        fill="#38bdf8"
                        stroke="#ffffff"
                        strokeWidth="2"
                        className="transition-all"
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 8}
                        textAnchor="middle"
                        fill={isHovered ? '#0284c7' : '#0f172a'}
                        fontSize="10.5"
                        fontWeight={isHovered ? '800' : '700'}
                        className="select-none"
                      >
                        {pt.val}
                      </text>
                    </g>
                  )
                })}

                {chartData.map((d, idx) => {
                  const isHovered = hovered?.idx === idx
                  return (
                    <text
                      key={`xtick-${idx}`}
                      x={getX(idx)}
                      y={height - 12}
                      textAnchor="middle"
                      fill={isHovered ? '#0284c7' : '#475569'}
                      fontSize="11"
                      fontWeight={isHovered ? '800' : '600'}
                      className="pointer-events-none"
                    >
                      {d.date}
                    </text>
                  )
                })}

                {chartData.map((_, i) => {
                  const cx = getX(i)
                  const prevX = i === 0 ? 0 : (getX(i - 1) + cx) / 2
                  const nextX = i === chartData.length - 1 ? plotWidth : (cx + getX(i + 1)) / 2
                  const hitWidth = Math.max(nextX - prevX, 16)

                  return (
                    <rect
                      key={`hit-${i}`}
                      x={prevX}
                      y={0}
                      width={hitWidth}
                      height={height}
                      fill="#ffffff"
                      fillOpacity="0"
                      style={{ pointerEvents: 'all' }}
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        setHovered((prev) => (prev?.idx === i ? prev : { idx: i, centerX: cx }))
                      }
                      onMouseMove={() =>
                        setHovered((prev) => (prev?.idx === i ? prev : { idx: i, centerX: cx }))
                      }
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

export default React.memo(DojoManpowerChart)
