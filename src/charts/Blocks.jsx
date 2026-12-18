import { TrendingDown, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatDelta, formatFull, formatMeasure } from '../engine/format.js'
import { statusColor } from './theme.js'
import { useSize } from './useSize.js'

function Spark({ values }) {
  const [ref, size] = useSize()
  if (!values || values.length < 2) return <div className="spark" ref={ref} />
  const width = Math.max(size.width, 10)
  const height = Math.max(size.height, 10)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const step = width / (values.length - 1)
  const coords = values.map((value, index) => {
    const x = step * index
    const y = height - ((value - min) / span) * (height - 4) - 2
    return [x, y]
  })
  const line = coords.map((point, index) => `${index ? 'L' : 'M'}${point[0]},${point[1]}`).join(' ')
  const area = `${line} L ${width},${height} L 0,${height} Z`
  return (
    <div className="spark" ref={ref}>
      {size.width > 0 && (
        <svg width={width} height={height} aria-hidden="true">
          <path d={area} fill="#118DFF" opacity="0.14" />
          <path d={line} fill="none" stroke="#118DFF" strokeWidth="1.75" />
        </svg>
      )}
    </div>
  )
}

export function CardVisual({ data, kpi }) {
  const card = data.card
  if (!card) return null
  const up = card.delta > 0
  const down = card.delta < 0
  return (
    <div className="card-visual">
      <div className="card-top">
        <span>{card.label}</span>
        {card.caption && <em>{card.caption}</em>}
      </div>
      <div className="card-value">{formatMeasure(card.value, card.format)}</div>
      {card.delta != null && (
        <div className={`card-delta ${up ? 'up' : ''} ${down ? 'down' : ''}`}>
          {up && <TrendingUp size={14} />}
          {down && <TrendingDown size={14} />}
          <strong>{formatDelta(card.delta)}</strong>
          <span>{card.deltaLabel}</span>
        </div>
      )}
      {kpi && card.target ? (
        <div className="kpi-block">
          <div className="kpi-track">
            <span style={{ width: `${Math.max(0, Math.min(100, card.ratio * 100))}%`, background: statusColor(card.ratio) }} />
          </div>
          <div className="kpi-meta">{formatMeasure(card.ratio, 'percent')} of {formatMeasure(card.target, card.format === 'percent' ? 'percent' : card.format)} target</div>
        </div>
      ) : (
        <Spark values={card.spark} />
      )}
    </div>
  )
}

export function MatrixVisual({ data, onPick }) {
  const highlight = data.highlight?.categories || []
  const max = Math.max(...data.table.map((row) => Math.abs(row.cells[0] || 0)), 1)
  return (
    <div className="matrix-wrap">
      <table className="matrix">
        <thead>
          <tr>
            <th />
            {data.columns.map((column) => <th key={column.id}>{column.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.table.map((row) => (
            <tr
              key={row.name}
              className={highlight.length && !highlight.includes(row.name) ? 'dim' : ''}
              onClick={(event) => onPick?.(row.name, event)}
            >
              <th>{row.name}</th>
              {row.cells.map((value, index) => {
                const column = data.columns[index]
                const percent = column.format === 'percent'
                return (
                  <td key={column.id} className={percent ? tone(value) : ''}>
                    {index === 0 && (
                      <span className="bar-fill" style={{ width: `${(Math.abs(value) / max) * 100}%` }} />
                    )}
                    <span>{formatFull(value, column.format)}</span>
                  </td>
                )
              })}
            </tr>
          ))}
          <tr className="total">
            <th>Total</th>
            {data.totals.map((value, index) => (
              <td key={data.columns[index].id}>{formatFull(value, data.columns[index].format)}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function tone(value) {
  if (value >= 0.3) return 'good'
  if (value >= 0.15) return 'mid'
  return 'bad'
}

export function SlicerVisual({ fieldName, options, selected, onToggle, onClear }) {
  const [query, setQuery] = useState('')
  const visible = useMemo(() => {
    const text = query.trim().toLowerCase()
    if (!text) return options
    return options.filter((option) => option.toLowerCase().includes(text))
  }, [options, query])
  const allOn = selected == null
  return (
    <div className="slicer">
      <div className="slicer-head">
        <strong>{fieldName}</strong>
        <button type="button" onClick={onClear}>Clear</button>
      </div>
      {options.length > 6 && (
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label={`Search ${fieldName}`} />
      )}
      <div className="slicer-list">
        {visible.map((option) => {
          const checked = allOn || selected.includes(option)
          return (
            <label key={option}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(option, options)}
              />
              <span>{option}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
