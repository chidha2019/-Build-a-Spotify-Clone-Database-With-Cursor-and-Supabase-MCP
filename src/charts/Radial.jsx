import { useState } from 'react'
import { useSize } from './useSize.js'
import { Tooltip } from './Tooltip.jsx'
import { arcPath } from '../engine/geometry.js'
import { formatFull, formatMeasure } from '../engine/format.js'
import { statusColor } from './theme.js'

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

export function DonutChart({ data, showLegend, onPick }) {
  const { ref, size, tip, show, clear } = useTip()
  const slices = data.slices || []
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  const highlight = data.highlight?.categories || []
  const side = Math.min(size.width, size.height)
  const legendRight = showLegend && size.width > 340
  const cx = legendRight ? Math.min(size.width * 0.34, side * 0.42) : size.width / 2
  const cy = legendRight ? size.height / 2 : size.height * 0.4
  const outer = Math.max(24, Math.min(cx - 8, cy - 8, (legendRight ? size.height : size.height * 0.62) / 2 - 8))
  const inner = outer * 0.62
  let angle = -Math.PI / 2
  const arcs = slices.map((slice) => {
    const span = total ? (slice.value / total) * Math.PI * 2 : 0
    const gap = span > 0.08 ? 0.012 : 0
    const start = angle + gap
    const end = angle + span - gap
    angle += span
    return { ...slice, start, end, share: total ? slice.value / total : 0 }
  })
  return (
    <div className="plot" ref={ref} onMouseLeave={clear}>
      {size.width > 20 && (
        <svg width={size.width} height={size.height} role="img">
          {arcs.map((slice) => (
            <path
              key={slice.name}
              d={arcPath(cx, cy, outer, inner, slice.start, slice.end)}
              fill={slice.color}
              opacity={!highlight.length || highlight.includes(slice.name) ? 1 : 0.28}
              onMouseMove={(event) => show(event, slice.name, [{ name: 'Share', color: slice.color, value: formatMeasure(slice.share, 'percent') }, { name: 'Value', color: slice.color, value: formatFull(slice.value, slice.format) }])}
              onClick={(event) => onPick?.(slice.name, event)}
            />
          ))}
          <text x={cx} y={cy - 2} textAnchor="middle" className="donut-total">{formatMeasure(total, slices[0]?.format || 'number')}</text>
          <text x={cx} y={cy + 16} textAnchor="middle" className="donut-caption">Total</text>
        </svg>
      )}
      {showLegend && (
        <div className={legendRight ? 'legend side' : 'legend bottom'}>
          {slices.map((slice) => (
            <button key={slice.name} type="button" onClick={(event) => onPick?.(slice.name, event)}>
              <i style={{ background: slice.color }} />
              <span>{slice.name}</span>
              <strong>{formatMeasure(total ? slice.value / total : 0, 'percent')}</strong>
            </button>
          ))}
        </div>
      )}
      <Tooltip tip={tip} bounds={size} />
    </div>
  )
}

export function FunnelChart({ data, onPick }) {
  const { ref, size, tip, show, clear } = useTip()
  const slices = data.slices || []
  const first = slices[0]?.value || 1
  const highlight = data.highlight?.categories || []
  const rowH = slices.length ? Math.min(46, (size.height - 8) / slices.length) : 0
  return (
    <div className="plot funnel" ref={ref} onMouseLeave={clear}>
      <div className="funnel-list">
        {slices.map((slice, index) => {
          const width = Math.max(8, (slice.value / first) * 100)
          const previous = index === 0 ? null : slice.value / (slices[index - 1].value || 1)
          return (
            <button
              key={slice.name}
              type="button"
              className="funnel-row"
              style={{ height: rowH }}
              onMouseMove={(event) => show(event, slice.name, [
                { name: 'Value', color: slice.color, value: formatFull(slice.value, slice.format) },
                { name: 'Of first', color: slice.color, value: formatMeasure(slice.value / first, 'percent') },
              ])}
              onClick={(event) => onPick?.(slice.name, event)}
            >
              <span className="funnel-name">{slice.name}</span>
              <span className="funnel-track">
                <span
                  style={{
                    width: `${width}%`,
                    background: slice.color,
                    opacity: !highlight.length || highlight.includes(slice.name) ? 1 : 0.35,
                  }}
                />
              </span>
              <span className="funnel-value">
                {formatMeasure(slice.value, slice.format)}
                {previous != null && <small>{formatMeasure(previous, 'percent')}</small>}
              </span>
            </button>
          )
        })}
      </div>
      <Tooltip tip={tip} bounds={size} />
    </div>
  )
}

export function GaugeChart({ data }) {
  const { ref, size } = useTip()
  const gauge = data.gauge
  if (!gauge) return <div className="plot" ref={ref} />
  const cx = size.width / 2
  const cy = size.height * 0.62
  const radius = Math.max(20, Math.min(size.width * 0.36, size.height * 0.34))
  const ratio = Math.max(0, gauge.ratio || 0)
  const shown = Math.min(ratio, 1)
  const start = Math.PI
  const end = Math.PI + Math.PI * shown
  const color = statusColor(ratio || 0)
  const needle = Math.PI + Math.PI * shown
  const nx = cx + Math.cos(needle) * (radius - 6)
  const ny = cy + Math.sin(needle) * (radius - 6)
  return (
    <div className="plot" ref={ref}>
      {size.width > 20 && (
        <svg width={size.width} height={size.height} role="img" aria-label={`${gauge.label} ${formatMeasure(ratio, 'percent')} of target`}>
          <path d={describe(cx, cy, radius, radius - 14, start, Math.PI * 2)} fill="#E6E6E6" />
          <path d={describe(cx, cy, radius, radius - 14, start, end)} fill={color} />
          <circle cx={nx} cy={ny} r="5" fill={color} />
          <text x={cx} y={cy - 8} textAnchor="middle" className="gauge-value">{formatMeasure(ratio, 'percent')}</text>
          <text x={cx} y={cy + 14} textAnchor="middle" className="donut-caption">of target</text>
          <text x={cx} y={cy + radius * 0.42} textAnchor="middle" className="axis-label">
            {formatMeasure(gauge.value, gauge.format)} / {formatMeasure(gauge.target, gauge.format === 'percent' ? 'percent' : gauge.format)}
          </text>
        </svg>
      )}
    </div>
  )
}

function describe(cx, cy, outer, inner, start, end) {
  return arcPath(cx, cy, outer, inner, start, end)
}
