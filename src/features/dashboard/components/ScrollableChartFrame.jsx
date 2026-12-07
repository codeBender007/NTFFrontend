import React, { useEffect, useRef, useState } from 'react'

/**
 * Shared responsive chart layout with a pinned left Y-axis, horizontal
 * scrollable plot area scaled by data length (1:1 pixel SVG coordinates),
 * and an unclipped floating tooltip.
 */
const ScrollableChartFrame = React.memo(function ScrollableChartFrame({
  height = 220,
  yAxisWidth = 38,
  yTicks = [],
  getY,
  pointCount = 1,
  minPointWidth = 72,
  fallbackWidth = 480,
  onClearHover,
  tooltip = null,
  children,
}) {
  const scrollRef = useRef(null)
  const scrollLeftRef = useRef(0)
  const [viewportWidth, setViewportWidth] = useState(fallbackWidth)
  const [scrollLeft, setScrollLeft] = useState(0)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined

    const measure = () => {
      if (el.clientWidth > 0) {
        const nextWidth = el.clientWidth
        setViewportWidth((prev) => (prev === nextWidth ? prev : nextWidth))
      }
    }

    const frame = requestAnimationFrame(measure)

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => {
        cancelAnimationFrame(frame)
        window.removeEventListener('resize', measure)
      }
    }

    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  const plotWidth = Math.max(
    viewportWidth || fallbackWidth,
    Math.max(1, pointCount) * minPointWidth
  )

  const handleScroll = (e) => {
    const nextScrollLeft = e.currentTarget.scrollLeft
    scrollLeftRef.current = nextScrollLeft
    if (tooltip) {
      setScrollLeft((prev) => (prev === nextScrollLeft ? prev : nextScrollLeft))
    }
  }

  const activeScrollLeft = tooltip ? scrollLeftRef.current || scrollLeft : scrollLeft
  const totalWidth = (viewportWidth || fallbackWidth) + yAxisWidth
  const rawLeft = tooltip ? yAxisWidth + tooltip.x - activeScrollLeft : 0
  const clampedLeft = Math.max(88, Math.min(Math.max(180, totalWidth - 88), rawLeft))

  return (
    <div
      className="relative w-full select-none my-1"
      onMouseLeave={onClearHover}
    >
      <div className="flex items-stretch w-full">
        {/* Pinned left Y-axis */}
        <div
          className="shrink-0 bg-white z-10"
          style={{ width: `${yAxisWidth}px`, height: `${height}px` }}
        >
          <svg
            width={yAxisWidth}
            height={height}
            viewBox={`0 0 ${yAxisWidth} ${height}`}
            className="block overflow-visible"
          >
            {yTicks.map((tick, idx) => {
              const val = typeof tick === 'object' ? tick.val : tick
              const label = typeof tick === 'object' ? tick.label : tick
              const y = getY(val)
              return (
                <text
                  key={`y-axis-tick-${idx}`}
                  x={yAxisWidth - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="11"
                  fontWeight="600"
                >
                  {label}
                </text>
              )
            })}
          </svg>
        </div>

        {/* Scrollable Plot Area */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden chart-scrollbar pb-1"
        >
          <div style={{ width: `${plotWidth}px`, height: `${height}px` }}>
            {typeof children === 'function' ? children(plotWidth) : children}
          </div>
        </div>
      </div>

      {/* Unclipped Floating Tooltip */}
      {tooltip && (
        <div
          className="absolute pointer-events-none z-30 bg-slate-900/95 text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-700/80 backdrop-blur-md transition-all duration-75"
          style={{
            left: `${clampedLeft}px`,
            top: '6px',
            transform: 'translateX(-50%)',
            minWidth: '155px',
          }}
        >
          {tooltip.content}
        </div>
      )}
    </div>
  )
})

export default ScrollableChartFrame
