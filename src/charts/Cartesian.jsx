import { useState } from 'react'
import { useSize } from './useSize.js'
import { Tooltip } from './Tooltip.jsx'
import { formatFull, formatMeasure } from '../engine/format.js'
import { niceDomain } from '../engine/geometry.js'
import { trimLabel } from './theme.js'

function shareSeries(series, count) {
  return series.map((item) => ({
    ...item,
    raw: item.values,
    values: Array.from({ length: count }, (_, index) => {
      const total = series.reduce((sum, seriesItem) => sum + Math.max(0, seriesItem.values[index] || 0), 0)
      return total ? Math.max(0, item.values[index] || 0) / total : 0
    }),
    format: 'percent',
  }))
}

function waterfallBars(categories, values) {
  let running = 0
  const bars = categories.map((name, index) => {
    const value = values[index] || 0
    const start = running
    running += value
    return { name, start, end: running, value, total: false }
  })
  bars.push({ name: 'Total', start: 0, end: running, value: running, total: true })
  return bars
}

function ribbonBands(categories, series) {
  const bands = series.map((item) => ({ ...item, y0: [], y1: [] }))
  categories.forEach((_, index) => {
    const order = series.slice().sort((a, b) => (b.values[index] || 0) - (a.values[index] || 0))
    let cursor = 0
    order.forEach((item) => {
      const band = bands.find((entry) => entry.name === item.name)
      const value = Math.max(0, item.values[index] || 0)
      band.y0[index] = cursor
      cursor += value
      band.y1[index] = cursor
    })
  })
  return bands
}

function stackBands(categories, series) {
  const bands = series.map((item) => ({ ...item, y0: [], y1: [] }))
  categories.forEach((_, index) => {
    let positive = 0
    let negative = 0
    series.forEach((item, seriesIndex) => {
      const value = item.values[index] || 0
      const base = value >= 0 ? positive : negative
      const next = base + value
      bands[seriesIndex].y0[index] = base
      bands[seriesIndex].y1[index] = next
      if (value >= 0) positive = next
      else negative = next
    })
  })
  return bands
}

function roundedRect(x, y, w, h, radius, flip) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2))
  if (!r) return `M ${x} ${y} h ${w} v ${h} h ${-w} Z`
  if (flip) {
    return `M ${x} ${y} H ${x + w} V ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} H ${x + r} Q ${x} ${y + h} ${x} ${y + h - r} Z`
  }
  return `M ${x} ${y + h} V ${y + r} Q ${x} ${y} ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + h} Z`
}

function opacityFor(highlight, category, seriesName) {
  let opacity = 1
  if (highlight?.categories?.length && !highlight.categories.includes(category)) opacity = 0.28
  if (highlight?.series?.length && !highlight.series.includes(seriesName)) opacity = 0.28
  return opacity
}

export function CartesianChart({ data, showLabels, showLegend, showAverage, onPickCategory, onPickSeries }) {
  const [ref, size] = useSize()
  const [tip, setTip] = useState(null)
  const [hidden, setHidden] = useState({})
  if (!data || data.empty) return <div className="plot" ref={ref} />
  const categories = data.categories
  const visible = data.series.filter((item) => !hidden[item.name])
  const mode = data.mode
  const horizontal = data.horizontal
  const source = mode === 'hundred' ? shareSeries(visible, categories.length) : visible
  const highlight = data.highlight || { categories: [], series: [] }
  const legendOn = showLegend && data.series.length > 1
  const rotate = !horizontal && categories.length > 7
  const longest = categories.reduce((max, item) => Math.max(max, String(item).length), 0)
  const padLeft = horizontal ? Math.min(132, Math.max(72, longest * 6.6 + 12)) : 54
  const padRight = mode === 'combo' ? 52 : 14
  const padTop = 10 + (legendOn ? 26 : 0)
  const padBottom = horizontal ? 28 : rotate ? 52 : 28
  const plotW = Math.max(0, size.width - padLeft - padRight)
  const plotH = Math.max(0, size.height - padTop - padBottom)

  let domainMin = 0
  let domainMax = 1
  let rightDomain = null
  let bars = []
  let bands = []
  if (mode === 'waterfall') {
    bars = waterfallBars(categories, source[0]?.values || [])
    domainMin = Math.min(0, ...bars.flatMap((bar) => [bar.start, bar.end]))
    domainMax = Math.max(0, ...bars.flatMap((bar) => [bar.start, bar.end]))
  } else if (mode === 'ribbon') {
    bands = ribbonBands(categories, source)
    domainMax = Math.max(1, ...bands.flatMap((band) => band.y1))
  } else if (mode === 'stack' || mode === 'stackArea' || mode === 'hundred') {
    bands = mode === 'hundred' ? stackBands(categories, source) : stackBands(categories, source)
    const highs = bands.flatMap((band) => band.y1)
    const lows = bands.flatMap((band) => band.y0)
    domainMin = mode === 'hundred' ? 0 : Math.min(0, ...lows, ...highs)
    domainMax = mode === 'hundred' ? 1 : Math.max(1, ...highs)
  } else if (mode === 'combo') {
    const columns = source.filter((item) => item.role !== 'line')
    const lines = source.filter((item) => item.role === 'line')
    const columnValues = columns.flatMap((item) => item.values)
    const lineValues = lines.flatMap((item) => item.values)
    domainMin = Math.min(0, ...columnValues)
    domainMax = Math.max(1, ...columnValues)
    const lineMin = Math.min(...lineValues, 0)
    const lineMax = Math.max(...lineValues, 0)
    rightDomain = niceDomain(lineMin, lineMax, 4)
  } else {
    const values = source.flatMap((item) => item.values)
    const min = Math.min(...values, 0)
    const max = Math.max(...values, 0)
    if (mode === 'line' && min > 0 && source[0]?.format === 'percent') {
      domainMin = min
      domainMax = max
    } else {
      domainMin = Math.min(0, min)
      domainMax = Math.max(0, max)
    }
  }
  const domain = mode === 'hundred'
    ? { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] }
    : niceDomain(domainMin, domainMax, 4)
  const span = domain.max - domain.min || 1
  const yOf = (value) => padTop + ((domain.max - value) / span) * plotH
  const xOfValue = (value) => padLeft + ((value - domain.min) / span) * plotW
  const bandW = categories.length ? plotW / categories.length : plotW
  const bandH = categories.length ? plotH / categories.length : plotH
  const xCenter = (index) => padLeft + bandW * index + bandW / 2
  const yCenter = (index) => padTop + bandH * index + bandH / 2
  const rightSpan = rightDomain ? rightDomain.max - rightDomain.min || 1 : 1
  const yOfRight = (value) => padTop + ((rightDomain.max - value) / rightSpan) * plotH
  const formatLeft = mode === 'hundred' ? 'percent' : (source.find((item) => item.role !== 'line') || source[0])?.format || 'number'
  const labelStep = Math.max(1, Math.ceil(categories.length / Math.max(1, Math.floor(plotW / (rotate ? 48 : 64)))))

  function showTip(event, title, rows) {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    setTip({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      title,
      rows,
    })
  }

  function categoryRows(index) {
    return source.map((item) => ({
      name: item.name,
      color: item.color,
      value: formatFull(mode === 'hundred' ? item.raw[index] : item.values[index], mode === 'hundred' ? data.series.find((entry) => entry.name === item.name)?.format || 'number' : item.format),
    }))
  }

  const marks = []
  if (size.width > 40 && size.height > 40 && plotW > 8 && plotH > 8) {
    if (mode === 'group' && !horizontal) {
      const inner = bandW * 0.74
      const barW = inner / Math.max(1, source.length)
      source.forEach((item, seriesIndex) => {
        item.values.forEach((value, index) => {
          const x = padLeft + bandW * index + (bandW - inner) / 2 + barW * seriesIndex + 1
          const y = Math.min(yOf(0), yOf(value))
          const height = Math.max(1, Math.abs(yOf(value) - yOf(0)))
          marks.push({
            key: `${item.name}-${index}`,
            d: roundedRect(x, y, Math.max(1, barW - 2), height, 3, value < 0),
            color: item.color,
            opacity: opacityFor(highlight, categories[index], item.name),
            category: categories[index],
            series: item.name,
            value,
            format: item.format,
          })
        })
      })
    } else if (mode === 'group' && horizontal) {
      const inner = bandH * 0.7
      const barH = inner / Math.max(1, source.length)
      source.forEach((item, seriesIndex) => {
        item.values.forEach((value, index) => {
          const y = padTop + bandH * index + (bandH - inner) / 2 + barH * seriesIndex + 1
          const x = Math.min(xOfValue(0), xOfValue(value))
          const width = Math.max(1, Math.abs(xOfValue(value) - xOfValue(0)))
          marks.push({
            key: `${item.name}-${index}`,
            d: `M ${x} ${y} h ${width} v ${Math.max(1, barH - 2)} h ${-width} Z`,
            color: item.color,
            opacity: opacityFor(highlight, categories[index], item.name),
            category: categories[index],
            series: item.name,
            value,
            format: item.format,
          })
        })
      })
    } else if ((mode === 'stack' || mode === 'hundred') && !horizontal) {
      const barW = bandW * 0.62
      bands.forEach((band) => {
        categories.forEach((category, index) => {
          const y = Math.min(yOf(band.y0[index]), yOf(band.y1[index]))
          const height = Math.max(0.5, Math.abs(yOf(band.y1[index]) - yOf(band.y0[index])))
          marks.push({
            key: `${band.name}-${index}`,
            d: `M ${xCenter(index) - barW / 2} ${y} h ${barW} v ${height} h ${-barW} Z`,
            color: band.color,
            opacity: opacityFor(highlight, category, band.name),
            category,
            series: band.name,
            value: source.find((item) => item.name === band.name)?.values[index],
            format: band.format,
          })
        })
      })
    } else if ((mode === 'stack' || mode === 'hundred') && horizontal) {
      const barH = bandH * 0.58
      bands.forEach((band) => {
        categories.forEach((category, index) => {
          const x = Math.min(xOfValue(band.y0[index]), xOfValue(band.y1[index]))
          const width = Math.max(0.5, Math.abs(xOfValue(band.y1[index]) - xOfValue(band.y0[index])))
          marks.push({
            key: `${band.name}-${index}`,
            d: `M ${x} ${yCenter(index) - barH / 2} h ${width} v ${barH} h ${-width} Z`,
            color: band.color,
            opacity: opacityFor(highlight, category, band.name),
            category,
            series: band.name,
            value: source.find((item) => item.name === band.name)?.values[index],
            format: band.format,
          })
        })
      })
    }
  }

  const lineSeries = mode === 'line' || mode === 'area' || mode === 'combo'
    ? source.filter((item) => mode !== 'combo' || item.role === 'line')
    : []
  const columnSeries = mode === 'combo' ? source.filter((item) => item.role !== 'line') : []

  function linePath(values, scaler) {
    return values.map((value, index) => `${index ? 'L' : 'M'} ${xCenter(index)} ${scaler(value)}`).join(' ')
  }

  function areaPath(values, scaler) {
    if (!values.length) return ''
    const baseline = scaler(mode === 'line' ? domain.min : 0)
    return `${linePath(values, scaler)} L ${xCenter(values.length - 1)} ${baseline} L ${xCenter(0)} ${baseline} Z`
  }

  let average = null
  if (showAverage && (mode === 'group' || mode === 'line' || mode === 'area') && source[0]) {
    const totals = categories.map((_, index) => source.reduce((sum, item) => sum + (item.values[index] || 0), 0) / source.length)
    average = totals.reduce((sum, value) => sum + value, 0) / Math.max(1, totals.length)
  }

  const canLabel = showLabels && categories.length <= 10 && (mode === 'group' || mode === 'waterfall')

  return (
    <div className="plot" ref={ref} onMouseLeave={() => setTip(null)}>
      {legendOn && (
        <div className="legend">
          {data.series.map((item) => (
            <button
              key={item.name}
              type="button"
              className={hidden[item.name] ? 'off' : ''}
              onClick={(event) => {
                if (event.altKey) {
                  setHidden((current) => ({ ...current, [item.name]: !current[item.name] }))
                  return
                }
                onPickSeries?.(item.name, event)
              }}
            >
              <i style={{ background: item.color }} />
              {item.name}
            </button>
          ))}
        </div>
      )}
      {size.width > 40 && size.height > 40 && (
        <svg width={size.width} height={size.height} role="img">
          {domain.ticks.map((tick) => {
            const y = horizontal ? null : yOf(tick)
            const x = horizontal ? xOfValue(tick) : null
            return horizontal ? (
              <g key={tick}>
                <line x1={x} x2={x} y1={padTop} y2={padTop + plotH} className="grid-line" />
                <text x={x} y={padTop + plotH + 16} textAnchor="middle" className="axis-label">{formatMeasure(tick, formatLeft)}</text>
              </g>
            ) : (
              <g key={tick}>
                <line x1={padLeft} x2={padLeft + plotW} y1={y} y2={y} className="grid-line" />
                <text x={padLeft - 6} y={y + 3} textAnchor="end" className="axis-label">{formatMeasure(tick, formatLeft)}</text>
              </g>
            )
          })}
          {rightDomain && rightDomain.ticks.map((tick) => (
            <text key={`r-${tick}`} x={padLeft + plotW + 8} y={yOfRight(tick) + 3} className="axis-label">
              {formatMeasure(tick, source.find((item) => item.role === 'line')?.format || 'number')}
            </text>
          ))}
          {!horizontal && mode !== 'waterfall' && categories.map((category, index) => (
            index % labelStep === 0 ? (
              <text
                key={category}
                x={xCenter(index)}
                y={rotate ? padTop + plotH + 12 : padTop + plotH + 16}
                textAnchor={rotate ? 'end' : 'middle'}
                className="axis-label"
                transform={rotate ? `rotate(-40 ${xCenter(index)} ${padTop + plotH + 12})` : undefined}
              >
                {trimLabel(category, rotate ? 14 : 12)}
              </text>
            ) : null
          ))}
          {horizontal && categories.map((category, index) => (
            <text key={category} x={padLeft - 8} y={yCenter(index) + 4} textAnchor="end" className="axis-label">
              {trimLabel(category, 18)}
            </text>
          ))}
          {mode === 'combo' && columnSeries.map((item) => {
            const barW = bandW * 0.56
            return item.values.map((value, index) => {
              const y = Math.min(yOf(0), yOf(value))
              const height = Math.max(1, Math.abs(yOf(value) - yOf(0)))
              return (
                <path
                  key={`${item.name}-${index}`}
                  d={roundedRect(xCenter(index) - barW / 2, y, barW, height, 3, value < 0)}
                  fill={item.color}
                  opacity={opacityFor(highlight, categories[index], item.name)}
                  onMouseMove={(event) => showTip(event, categories[index], categoryRows(index))}
                  onClick={(event) => onPickCategory?.(categories[index], event)}
                />
              )
            })
          })}
          {marks.map((mark) => (
            <path
              key={mark.key}
              d={mark.d}
              fill={mark.color}
              opacity={mark.opacity}
              onMouseMove={(event) => showTip(event, mark.category, [{ name: mark.series, color: mark.color, value: formatFull(mark.value, mark.format) }])}
              onClick={(event) => onPickCategory?.(mark.category, event)}
            />
          ))}
          {mode === 'waterfall' && bars.map((bar, index) => {
            const slot = plotW / bars.length
            const barW = slot * 0.62
            const x = padLeft + slot * index + (slot - barW) / 2
            const y = Math.min(yOf(bar.start), yOf(bar.end))
            const height = Math.max(1, Math.abs(yOf(bar.end) - yOf(bar.start)))
            const color = bar.total ? '#12239E' : bar.value >= 0 ? '#118DFF' : '#D64550'
            const next = bars[index + 1]
            return (
              <g key={bar.name}>
                {next && (
                  <line x1={x + barW} x2={padLeft + slot * (index + 1) + (slot - barW) / 2} y1={yOf(bar.end)} y2={yOf(bar.end)} className="connector" />
                )}
                <path
                  d={roundedRect(x, y, barW, height, 3, bar.value < 0 && !bar.total)}
                  fill={color}
                  opacity={bar.total ? 1 : opacityFor(highlight, bar.name, bar.name)}
                  onMouseMove={(event) => showTip(event, bar.name, [{ name: bar.total ? 'Total' : source[0]?.name || 'Value', color, value: formatFull(bar.value, source[0]?.format || 'number') }])}
                  onClick={(event) => { if (!bar.total) onPickCategory?.(bar.name, event) }}
                />
                {canLabel && (
                  <text x={x + barW / 2} y={y - 4} textAnchor="middle" className="data-label">
                    {formatMeasure(bar.value, source[0]?.format || 'number')}
                  </text>
                )}
                <text x={x + barW / 2} y={padTop + plotH + 16} textAnchor="middle" className="axis-label">{trimLabel(bar.name, 12)}</text>
              </g>
            )
          })}
          {(mode === 'line' || mode === 'area') && source.map((item) => (
            <g key={item.name} opacity={highlight.series?.length && !highlight.series.includes(item.name) ? 0.28 : 1}>
              {mode === 'area' && <path d={areaPath(item.values, yOf)} fill={item.color} opacity="0.16" />}
              {mode === 'line' && source.length === 1 && <path d={areaPath(item.values, yOf)} fill={item.color} opacity="0.12" />}
              <path d={linePath(item.values, yOf)} fill="none" stroke={item.color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
              {categories.length <= 18 && item.values.map((value, index) => (
                <circle
                  key={categories[index]}
                  cx={xCenter(index)}
                  cy={yOf(value)}
                  r="3.2"
                  fill="#fff"
                  stroke={item.color}
                  strokeWidth="2"
                  opacity={opacityFor(highlight, categories[index], item.name)}
                  onMouseMove={(event) => showTip(event, categories[index], categoryRows(index))}
                  onClick={(event) => onPickCategory?.(categories[index], event)}
                />
              ))}
            </g>
          ))}
          {mode === 'stackArea' && bands.map((band) => {
            const top = categories.map((_, index) => `${index ? 'L' : 'M'} ${xCenter(index)} ${yOf(band.y1[index])}`).join(' ')
            const bottom = categories.map((_, index) => {
              const mirror = categories.length - 1 - index
              return `L ${xCenter(mirror)} ${yOf(band.y0[mirror])}`
            }).join(' ')
            return <path key={band.name} d={`${top} ${bottom} Z`} fill={band.color} opacity={highlight.series?.length && !highlight.series.includes(band.name) ? 0.2 : 0.78} />
          })}
          {mode === 'ribbon' && bands.map((band) => {
            const top = categories.map((_, index) => `${index ? 'L' : 'M'} ${xCenter(index)} ${yOf(band.y1[index])}`).join(' ')
            const bottom = categories.map((_, index) => {
              const mirror = categories.length - 1 - index
              return `L ${xCenter(mirror)} ${yOf(band.y0[mirror])}`
            }).join(' ')
            return (
              <path
                key={band.name}
                d={`${top} ${bottom} Z`}
                fill={band.color}
                opacity={highlight.series?.length && !highlight.series.includes(band.name) ? 0.18 : 0.86}
                stroke="#fff"
                strokeWidth="1"
                onClick={(event) => onPickSeries?.(band.name, event)}
              />
            )
          })}
          {mode === 'combo' && lineSeries.map((item) => (
            <g key={item.name}>
              <path d={linePath(item.values, yOfRight)} fill="none" stroke={item.color} strokeWidth="2.4" strokeLinejoin="round" />
              {item.values.map((value, index) => (
                <circle
                  key={categories[index]}
                  cx={xCenter(index)}
                  cy={yOfRight(value)}
                  r="3.2"
                  fill="#fff"
                  stroke={item.color}
                  strokeWidth="2"
                  onMouseMove={(event) => showTip(event, categories[index], categoryRows(index))}
                  onClick={(event) => onPickCategory?.(categories[index], event)}
                />
              ))}
            </g>
          ))}
          {average != null && !horizontal && (
            <g>
              <line x1={padLeft} x2={padLeft + plotW} y1={yOf(average)} y2={yOf(average)} className="avg-line" />
              <text x={padLeft + plotW} y={yOf(average) - 4} textAnchor="end" className="avg-label">Avg</text>
            </g>
          )}
          {canLabel && mode === 'group' && !horizontal && source.length === 1 && source[0].values.map((value, index) => (
            <text key={`label-${categories[index]}`} x={xCenter(index)} y={yOf(value) - 4} textAnchor="middle" className="data-label">
              {formatMeasure(value, source[0].format)}
            </text>
          ))}
          {canLabel && mode === 'group' && horizontal && source.length === 1 && source[0].values.map((value, index) => {
            const end = xOfValue(value)
            const start = xOfValue(0)
            if (end - start < 56) return null
            return (
              <text key={`label-${categories[index]}`} x={end - 6} y={yCenter(index) + 4} textAnchor="end" className="data-label inside">
                {formatMeasure(value, source[0].format)}
              </text>
            )
          })}
          {(mode === 'line' || mode === 'area' || mode === 'ribbon' || mode === 'stackArea' || mode === 'combo') && categories.map((category, index) => (
            <rect
              key={`hit-${category}`}
              x={padLeft + bandW * index}
              y={padTop}
              width={bandW}
              height={plotH}
              fill="transparent"
              onMouseMove={(event) => showTip(event, category, categoryRows(index))}
              onClick={(event) => onPickCategory?.(category, event)}
            />
          ))}
        </svg>
      )}
      <Tooltip tip={tip} bounds={size} />
    </div>
  )
}
