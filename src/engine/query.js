import { ORDER } from '../model/sample.js'
import { STAGE_ORDER, getDimension, getMeasure, measureName } from '../model/fields.js'
import { colorFor } from '../charts/theme.js'

export function compareCategory(field, a, b) {
  if (field === 'stage') return STAGE_ORDER.indexOf(a) - STAGE_ORDER.indexOf(b)
  const map = ORDER[field]
  if (map && map.has(a) && map.has(b)) return map.get(a) - map.get(b)
  return String(a).localeCompare(String(b))
}

export function aggregate(rows, measureId) {
  const meta = getMeasure(measureId)
  if (!meta) return 0
  if (meta.agg === 'sum') {
    const column = meta.column || measureId
    let sum = 0
    rows.forEach((row) => {
      sum += row[column] || 0
    })
    return sum
  }
  if (meta.agg === 'count') return rows.length
  if (meta.agg === 'countDistinct') {
    const column = meta.column || measureId
    const seen = new Set()
    rows.forEach((row) => {
      const value = row[column]
      if (value != null && value !== '') seen.add(String(value))
    })
    return seen.size
  }
  if (meta.agg === 'share') {
    const weight = meta.weight
    let total = 0
    let hit = 0
    rows.forEach((row) => {
      const amount = weight ? (row[weight] || 0) : 1
      total += amount
      if (String(row[meta.column] ?? '') === meta.equals) hit += amount
    })
    return total ? hit / total : 0
  }
  if (meta.agg === 'ratio') {
    let num = 0
    let den = 0
    rows.forEach((row) => {
      num += row[meta.num] || 0
      den += row[meta.den] || 0
    })
    return den ? num / den : 0
  }
  if (meta.agg === 'winRate') {
    let total = 0
    let closed = 0
    rows.forEach((row) => {
      total += row.pipelineCount || 0
      if (row.stage === 'Closed') closed += row.pipelineCount || 0
    })
    return total ? closed / total : 0
  }
  return 0
}

export function measuresOf(tile) {
  const wells = tile.wells || {}
  return [wells.column, wells.line, wells.x, wells.y, wells.size, wells.target, ...(wells.values || [])].filter(Boolean)
}

export function datasetOf(tile) {
  const ids = measuresOf(tile)
  if (!ids.length) return 'sales'
  const datasets = new Set(ids.map((id) => getMeasure(id)?.dataset).filter(Boolean))
  if (datasets.size === 1) return [...datasets][0]
  return 'any'
}

export function encodedFields(tile) {
  const wells = tile.wells || {}
  return [wells.axis, wells.legend, wells.group, wells.rows, wells.details].filter(Boolean)
}

function keepBlank(row, field) {
  const value = row[field]
  return value == null || value === ''
}

export function filterRows(rows, tile, page) {
  const dataset = datasetOf(tile)
  const encoded = new Set(encodedFields(tile))
  const slicers = page?.slicers || {}
  const cross = page?.cross || []
  return rows.filter((row) => {
    if (dataset !== 'any' && row.dataset !== dataset) return false
    for (const [field, values] of Object.entries(slicers)) {
      if (!values || !values.length) continue
      if (keepBlank(row, field)) continue
      if (!values.includes(String(row[field]))) return false
    }
    for (const item of cross) {
      if (!item.values?.length) continue
      if (encoded.has(item.field)) continue
      if (dataset === 'sales' && item.field === 'stage') continue
      if (dataset === 'pipeline' && (item.field === 'product' || item.field === 'subcategory')) continue
      if (keepBlank(row, item.field)) continue
      if (!item.values.includes(String(row[item.field]))) return false
    }
    return true
  })
}

export function distinct(rows, field) {
  const values = new Set()
  rows.forEach((row) => {
    const value = row[field]
    if (value != null && value !== '') values.add(String(value))
  })
  return [...values].sort((a, b) => compareCategory(field, a, b))
}

export function optionsFor(rows, field, slicers) {
  const filtered = rows.filter((row) => {
    for (const [key, values] of Object.entries(slicers || {})) {
      if (key === field || !values?.length) continue
      if (keepBlank(row, key)) continue
      if (!values.includes(String(row[key]))) return false
    }
    return true
  })
  return distinct(filtered, field)
}

function groupBuckets(rows, field) {
  const groups = new Map()
  rows.forEach((row) => {
    const key = row[field]
    if (key == null || key === '') return
    const name = String(key)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(row)
  })
  return groups
}

function sortMode(field, sort) {
  if (sort && sort !== 'auto') return sort
  if (field === 'stage' || ORDER[field] || getDimension(field)?.time) return 'chrono'
  return 'valueDesc'
}

function sortKeys(entries, field, measureId, sort) {
  const mode = sortMode(field, sort)
  const list = entries.slice()
  if (mode === 'valueAsc') list.sort((a, b) => a.value - b.value)
  else if (mode === 'valueDesc') list.sort((a, b) => b.value - a.value)
  else if (mode === 'alpha') list.sort((a, b) => String(a.key).localeCompare(String(b.key)))
  else list.sort((a, b) => compareCategory(field, a.key, b.key))
  return list
}

function capKeys(entries, field, topN) {
  if (field === 'stage') return entries
  if (topN > 0) return entries.slice(0, topN)
  if (ORDER[field] || getDimension(field)?.time) return entries
  if (entries.length > 18) return entries.slice(0, 18)
  return entries
}

function highlightFor(tile, page) {
  const categories = []
  const series = []
  const axes = [tile.wells.axis, tile.wells.group, tile.wells.rows, tile.wells.details].filter(Boolean)
  ;(page?.cross || []).forEach((item) => {
    if (axes.includes(item.field)) categories.push(...item.values)
    if (tile.wells.legend === item.field) series.push(...item.values)
  })
  return { categories, series }
}

function yearsOf(rows) {
  return [...new Set(rows.map((row) => row.year).filter(Boolean))].sort()
}

function cardModel(rows, measureId, targetId) {
  const meta = getMeasure(measureId)
  const years = yearsOf(rows)
  let valueRows = rows
  let caption = ''
  let delta = null
  let deltaLabel = ''
  if (years.length >= 2) {
    const current = years[years.length - 1]
    const prior = years[years.length - 2]
    valueRows = rows.filter((row) => row.year === current)
    const currentValue = aggregate(valueRows, measureId)
    const priorValue = aggregate(rows.filter((row) => row.year === prior), measureId)
    caption = current
    delta = priorValue ? (currentValue - priorValue) / Math.abs(priorValue) : null
    deltaLabel = `vs ${prior}`
  } else {
    const months = distinct(rows, 'month')
    if (months.length >= 2) {
      const last = months[months.length - 1]
      const prev = months[months.length - 2]
      const currentValue = aggregate(rows.filter((row) => row.month === last), measureId)
      const priorValue = aggregate(rows.filter((row) => row.month === prev), measureId)
      delta = priorValue ? (currentValue - priorValue) / Math.abs(priorValue) : null
      deltaLabel = `vs ${prev}`
    }
  }
  const value = aggregate(valueRows, measureId)
  const spark = distinct(rows, 'month').map((month) => aggregate(rows.filter((row) => row.month === month), measureId))
  let target = 0
  let ratio = 0
  if (meta?.format === 'percent') {
    target = measureId === 'winRate' ? 0.22 : 0.3
    ratio = target ? value / target : 0
  } else if (targetId) {
    target = aggregate(valueRows, targetId)
    ratio = target ? value / target : 0
  }
  return {
    label: measureName(measureId),
    value,
    format: meta?.format || 'number',
    caption,
    delta,
    deltaLabel,
    spark,
    target,
    ratio,
  }
}

function paint(series) {
  return series.map((item, index) => ({ ...item, color: colorFor(item.name, index) }))
}

function cartesian(rows, tile, mode, horizontal) {
  const wells = tile.wells
  const measureIds = mode === 'combo'
    ? [wells.column, wells.line].filter(Boolean)
    : (wells.values || []).slice(0, wells.legend ? 1 : 4)
  const primary = measureIds[0]
  if (!wells.axis || !primary) return { empty: true, missing: !wells.axis ? 'Axis' : 'Values' }
  const buckets = groupBuckets(rows, wells.axis)
  let entries = [...buckets.entries()].map(([key, bucket]) => ({ key, value: aggregate(bucket, primary) }))
  entries = entries.filter((entry) => entry.value !== 0 || mode === 'waterfall')
  entries = sortKeys(entries, wells.axis, primary, tile.format.sort)
  entries = capKeys(entries, wells.axis, tile.format.topN)
  const categories = entries.map((entry) => entry.key)
  let series = []
  if (mode === 'combo') {
    series = measureIds.map((id, index) => {
      const meta = getMeasure(id)
      const values = categories.map((category) => aggregate(buckets.get(category) || [], id))
      return { name: measureName(id), values, format: meta?.format || 'number', role: index === 0 ? 'column' : 'line' }
    })
  } else if (wells.legend) {
    const legends = distinct(rows, wells.legend)
    const meta = getMeasure(primary)
    series = legends.map((legend) => {
      const values = categories.map((category) => {
        const bucket = (buckets.get(category) || []).filter((row) => String(row[wells.legend]) === legend)
        return aggregate(bucket, primary)
      })
      return { name: legend, values, format: meta?.format || 'number', role: 'column' }
    }).filter((item) => item.values.some((value) => value !== 0))
  } else {
    series = measureIds.map((id) => {
      const meta = getMeasure(id)
      return {
        name: measureName(id),
        values: categories.map((category) => aggregate(buckets.get(category) || [], id)),
        format: meta?.format || 'number',
        role: 'column',
      }
    })
  }
  if (!categories.length || !series.length) return { empty: true }
  return {
    empty: false,
    categories,
    series: paint(series),
    mode,
    horizontal,
    categoryField: wells.axis,
  }
}

function partToWhole(rows, tile) {
  const field = tile.wells.group
  const measureId = tile.wells.values?.[0]
  if (!field || !measureId) return { empty: true, missing: !field ? 'Category' : 'Values' }
  const buckets = groupBuckets(rows, field)
  let entries = [...buckets.entries()].map(([key, bucket]) => ({ key, value: aggregate(bucket, measureId) }))
  entries = entries.filter((entry) => entry.value > 0)
  const sort = field === 'stage' ? 'chrono' : tile.format.sort === 'auto' ? 'valueDesc' : tile.format.sort
  entries = sortKeys(entries, field, measureId, sort)
  entries = capKeys(entries, field, tile.format.topN)
  const meta = getMeasure(measureId)
  const slices = paint(entries.map((entry) => ({
    name: entry.key,
    value: entry.value,
    format: meta?.format || 'number',
  })))
  if (!slices.length) return { empty: true }
  return { empty: false, slices, format: meta?.format || 'number' }
}

function scatterModel(rows, tile) {
  const wells = tile.wells
  if (!wells.details || !wells.x || !wells.y) return { empty: true, missing: 'Details' }
  const buckets = groupBuckets(rows, wells.details)
  let entries = [...buckets.entries()].map(([key, bucket]) => ({
    name: key,
    group: bucket[0]?.category || bucket[0]?.region || key,
    x: aggregate(bucket, wells.x),
    y: aggregate(bucket, wells.y),
    size: wells.size ? aggregate(bucket, wells.size) : 1,
  }))
  entries = entries.filter((entry) => entry.x !== 0 || entry.y !== 0)
  entries.sort((a, b) => b.size - a.size)
  if (tile.format.topN > 0) entries = entries.slice(0, tile.format.topN)
  if (!entries.length) return { empty: true }
  const xMeta = getMeasure(wells.x)
  const yMeta = getMeasure(wells.y)
  return {
    empty: false,
    points: entries.map((entry, index) => ({ ...entry, color: colorFor(entry.group, index) })),
    xName: measureName(wells.x),
    yName: measureName(wells.y),
    xFormat: xMeta?.format || 'number',
    yFormat: yMeta?.format || 'number',
  }
}

function gaugeModel(rows, tile) {
  const measureId = tile.wells.values?.[0]
  if (!measureId) return { empty: true, missing: 'Value' }
  const model = cardModel(rows, measureId, tile.wells.target || 'target')
  return {
    empty: false,
    gauge: {
      label: model.label,
      value: model.value,
      target: model.target,
      ratio: model.ratio,
      format: model.format,
      caption: model.caption,
    },
  }
}

function matrixModel(rows, tile) {
  const field = tile.wells.rows
  const measureIds = (tile.wells.values || []).slice(0, 4)
  if (!field || !measureIds.length) return { empty: true, missing: !field ? 'Rows' : 'Values' }
  const primary = measureIds[0]
  const buckets = groupBuckets(rows, field)
  let entries = [...buckets.entries()].map(([key, bucket]) => ({
    key,
    bucket,
    value: aggregate(bucket, primary),
  }))
  entries = sortKeys(entries, field, primary, tile.format.sort === 'auto' ? 'valueDesc' : tile.format.sort)
  entries = capKeys(entries, field, tile.format.topN)
  const columns = measureIds.map((id) => {
    const meta = getMeasure(id)
    return { id, name: measureName(id), format: meta?.format || 'number' }
  })
  const table = entries.map((entry) => ({
    name: entry.key,
    cells: measureIds.map((id) => aggregate(entry.bucket, id)),
  }))
  const totals = measureIds.map((id) => aggregate(rows, id))
  if (!table.length) return { empty: true }
  return { empty: false, columns, table, totals, rowField: field }
}

export function buildVisualData(allRows, tile, page) {
  const rows = filterRows(allRows, tile, page)
  const highlight = highlightFor(tile, page)
  const type = tile.type
  let data
  if (type === 'card' || type === 'kpi') {
    const measureId = tile.wells.values?.[0]
    if (!measureId) data = { empty: true, missing: 'Values' }
    else data = { empty: rows.length === 0, card: cardModel(rows, measureId, tile.wells.target || 'target') }
  } else if (type === 'gauge') data = gaugeModel(rows, tile)
  else if (type === 'donut' || type === 'treemap' || type === 'funnel') data = partToWhole(rows, tile)
  else if (type === 'scatter') data = scatterModel(rows, tile)
  else if (type === 'matrix') data = matrixModel(rows, tile)
  else if (type === 'slicer') data = { empty: false }
  else if (type === 'combo') data = cartesian(rows, tile, 'combo', false)
  else if (type === 'waterfall') data = cartesian(rows, tile, 'waterfall', false)
  else if (type === 'ribbon') data = cartesian(rows, tile, 'ribbon', false)
  else if (type === 'line') data = cartesian(rows, tile, 'line', false)
  else if (type === 'area') data = cartesian(rows, tile, tile.wells.legend ? 'stackArea' : 'area', false)
  else if (type === 'stackedColumn') data = cartesian(rows, tile, 'stack', false)
  else if (type === 'stackedBar') data = cartesian(rows, tile, 'stack', true)
  else if (type === 'hundredColumn') data = cartesian(rows, tile, 'hundred', false)
  else if (type === 'hundredBar') data = cartesian(rows, tile, 'hundred', true)
  else if (type === 'bar') data = cartesian(rows, tile, 'group', true)
  else data = cartesian(rows, tile, 'group', false)
  return { ...data, highlight, type }
}
