import { useState } from 'react'
import { useSize } from './useSize.js'
import { Tooltip } from './Tooltip.jsx'
import { squarify, niceDomain } from '../engine/geometry.js'
import { formatFull, formatMeasure } from '../engine/format.js'
import { inkFor, trimLabel } from './theme.js'

function useTip() {
  const [ref, size] = useSize()
  const [tip, setTip] = useState(null)
  function show(event, title, rows) {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    setTip({ x: event.clientX - rect.left, y: event.clientY - rect.top, title, rows })
  }
  return { ref, size, tip, show, clear: () => setTip(null) }
}

export function TreemapChart({ data, onPick }) {
  const { ref, size, tip, show, clear } = useTip()
  const slices = data.slices || []
  const highlight = data.highlight?.categories || []
  const rects = squarify(slices.map((slice) => ({ ...slice, value: slice.value })), { x: 0, y: 0, w: size.width, h: size.height })
  return (
    <div className="plot" ref={ref} onMouseLeave={clear}>
      {size.width > 20 && (
        <svg width={size.width} height={size.height} role="img">
          {rects.map((rect) => {
            const width = Math.max(0, rect.w - 3)
            const height = Math.max(0, rect.h - 3)
            return (
              <g key={rect.name} opacity={!highlight.length || highlight.includes(rect.name) ? 1 : 0.35}>
                <rect x={rect.x + 1.5} y={rect.y + 1.5} width={width} height={height} rx="4" fill={rect.color} onClick={(event) => onPick?.(rect.name, event)} onMouseMove={(event) => show(event, rect.name, [{ name: 'Value', color: rect.color, value: formatFull(rect.value, rect.format) }])} />
                {width > 64 && height > 32 && (
                  <text x={rect.x + 10} y={rect.y + 20} fill={inkFor(rect.color)} className="tree-label">{trimLabel(rect.name, Math.floor(width / 7))}</text>
                )}
                {width > 64 && height > 48 && (
                  <text x={rect.x + 10} y={rect.y + 38} fill={inkFor(rect.color)} className="tree-value">{formatMeasure(rect.value, rect.format)}</text>
                )}
              </g>
            )
          })}
        </svg>
      )}
      <Tooltip tip={tip} bounds={size} />
    </div>
  )
}

export function ScatterChart({ data, onPick }) {
  const { ref, size, tip, show, clear } = useTip()
  const points = data.points || []
  const highlight = data.highlight?.categories || []
  const pad = { l: 52, r: 16, t: 12, b: 32 }
  const plotW = Math.max(0, size.width - pad.l - pad.r)
  const plotH = Math.max(0, size.height - pad.t - pad.b)
  const xDomain = niceDomain(Math.min(0, ...points.map((point) => point.x)), Math.max(0, ...points.map((point) => point.x)), 4)
  const yDomain = niceDomain(Math.min(0, ...points.map((point) => point.y)), Math.max(0, ...points.map((point) => point.y)), 4)
  const xSpan = xDomain.max - xDomain.min || 1
  const ySpan = yDomain.max - yDomain.min || 1
  const maxSize = Math.max(...points.map((point) => point.size), 1)
  const xOf = (value) => pad.l + ((value - xDomain.min) / xSpan) * plotW
  const yOf = (value) => pad.t + ((yDomain.max - value) / ySpan) * plotH
  return (
    <div className="plot" ref={ref} onMouseLeave={clear}>
      {size.width > 40 && (
        <svg width={size.width} height={size.height} role="img">
          {yDomain.ticks.map((tick) => (
            <g key={`y-${tick}`}>
              <line x1={pad.l} x2={pad.l + plotW} y1={yOf(tick)} y2={yOf(tick)} className="grid-line" />
              <text x={pad.l - 6} y={yOf(tick) + 3} textAnchor="end" className="axis-label">{formatMeasure(tick, data.yFormat)}</text>
            </g>
          ))}
          {xDomain.ticks.map((tick) => (
            <text key={`x-${tick}`} x={xOf(tick)} y={pad.t + plotH + 16} textAnchor="middle" className="axis-label">{formatMeasure(tick, data.xFormat)}</text>
          ))}
          <text x={pad.l + plotW} y={pad.t + plotH + 28} textAnchor="end" className="axis-label">{data.xName}</text>
          {points.map((point) => {
            const radius = 5 + Math.sqrt(point.size / maxSize) * 14
            return (
              <circle
                key={point.name}
                cx={xOf(point.x)}
                cy={yOf(point.y)}
                r={radius}
                fill={point.color}
                opacity={!highlight.length || highlight.includes(point.name) ? 0.88 : 0.25}
                stroke="#fff"
                strokeWidth="1"
                onClick={(event) => onPick?.(point.name, event)}
                onMouseMove={(event) => show(event, point.name, [
                  { name: data.xName, color: point.color, value: formatFull(point.x, data.xFormat) },
                  { name: data.yName, color: point.color, value: formatFull(point.y, data.yFormat) },
                ])}
              />
            )
          })}
        </svg>
      )}
      <Tooltip tip={tip} bounds={size} />
    </div>
  )
}
