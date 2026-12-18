import { ROWS } from '../model/sample.js'
import { DIMENSIONS, MEASURES } from '../model/fields.js'
import { makeTile, pack } from './layout.js'

const MONEY = /(revenue|sales|amount|price|cost|profit|discount|target|quota|goal|value|gmv|spend|fee)/i
const COUNT = /(count|qty|quantity|units|orders|volume)/i
const RATE = /(rate|ratio|percent|pct|margin|share)/i
const TIME = /(date|time|month|quarter|year|day|week)/i
const ID = /(^id$|_id$|id$|_key$|uuid|sku)/i
const STATUS = /(status|stage|state)/i
const POSITIVE = /^(won|closed|complete|completed|success|successful|paid|active|delivered|accepted)$/i
const TARGET = /^(target|quota|goal)$|target|quota|goal/i

const PAIRS = [
  { num: /profit/i, den: /revenue|sales|amount|gmv/i, name: 'Margin %', format: 'percent' },
  { num: /cost/i, den: /revenue|sales|amount/i, name: 'Cost ratio', format: 'percent' },
  { num: /discount/i, den: /revenue|sales|amount/i, name: 'Discount rate', format: 'percent' },
  { num: /revenue|sales|amount|gmv|price/i, den: /orders|quantity|qty|units/i, name: 'Average value', format: 'currency' },
]

export function exampleOrders() {
  let seed = 11
  const rand = () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const regions = ['North', 'South', 'East', 'West']
  const statuses = ['paid', 'paid', 'paid', 'open', 'refunded']
  const customers = ['C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08']
  const rows = []
  for (let index = 0; index < 48; index += 1) {
    const month = String((index % 6) + 1).padStart(2, '0')
    const day = String((index % 27) + 1).padStart(2, '0')
    const quantity = 1 + Math.floor(rand() * 5)
    const price = 20 + Math.floor(rand() * 180)
    rows.push({
      order_id: `O${1000 + index}`,
      customer_id: customers[index % customers.length],
      order_date: `2026-${month}-${day}`,
      region: regions[index % regions.length],
      status: statuses[Math.floor(rand() * statuses.length)],
      amount: quantity * price,
      quantity,
    })
  }
  return rows
}

const registry = new Map()

export function registerRows(source, rows) {
  registry.set(source, rows)
}

export function rowsFor(source) {
  if (source && registry.has(source)) return registry.get(source)
  if (source === 'orders') return exampleOrders()
  if (source === 'sales' || source === 'pipeline') return ROWS.filter((row) => row.dataset === source)
  if (!source) return ROWS
  return []
}

export function certificationState(model) {
  const states = {}
  model.measures.forEach((item) => {
    states[item.id] = item.matched || item.confidence === 'high' ? 'certified' : 'proposed'
  })
  model.dimensions.forEach((item) => {
    states[item.id] = 'certified'
  })
  return states
}

export function applyCertification(model, states) {
  const measures = model.measures.filter((item) => states[item.id] === 'certified')
  const dimensions = model.dimensions.filter((item) => states[item.id] !== 'hidden')
  const ids = new Set(measures.map((item) => item.id))
  const kpis = model.kpis.filter((item) => ids.has(item.measureId) && (!item.targetId || ids.has(item.targetId)))
  return {
    ...model,
    measures,
    dimensions,
    kpis,
    filters: dimensions.filter((item) => item.grain !== 'detail').slice(0, 6).map((item) => item.id),
  }
}

export function discoverSource(id) {
  if (id === 'orders') return discoverModel(exampleOrders(), { table: 'orders', title: 'Orders', partitioned: false })
  const title = id === 'pipeline' ? 'Pipeline' : 'Sales'
  return discoverModel(rowsFor(id), { table: id, title, partitioned: true })
}

export const DISCOVER_SOURCES = [
  { id: 'sales', title: 'Sales', detail: 'Sample fact table' },
  { id: 'pipeline', title: 'Pipeline', detail: 'Sample fact table' },
  { id: 'orders', title: 'Orders', detail: 'Different column names' },
]

function columnLabel(column) {
  return String(column)
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48)
}

function profileColumn(rows, key) {
  let numeric = 0
  let text = 0
  let blank = 0
  let isoDates = 0
  let min = Infinity
  let max = -Infinity
  const values = new Set()
  rows.forEach((row) => {
    const value = row[key]
    if (value == null || value === '') {
      blank += 1
      return
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      numeric += 1
      if (value < min) min = value
      if (value > max) max = value
      values.add(value)
      return
    }
    const textValue = String(value)
    text += 1
    if (/^\d{4}-\d{2}-\d{2}/.test(textValue)) isoDates += 1
    values.add(textValue)
  })
  const levels = values.size <= 24 ? [...values].map(String) : [...values].slice(0, 8).map(String)
  return {
    key,
    present: rows.length - blank,
    blank,
    numeric,
    text,
    distinct: values.size,
    min,
    max,
    isoDates,
    levels,
  }
}

function classify(stat) {
  const name = stat.key
  const density = stat.distinct / Math.max(stat.present, 1)
  if (stat.present === 0) return { role: 'empty', reason: `${columnLabel(name)} is empty.` }
  if (stat.distinct <= 1) return { role: 'constant', reason: `${columnLabel(name)} has a single value, so it cannot group or measure anything.` }
  if (stat.numeric > stat.text) {
    if (TIME.test(name) && stat.min >= 1900 && stat.max <= 2100 && stat.distinct <= 40) {
      return { role: 'time', reason: `${columnLabel(name)} is a time grain, so it is a dimension and is not summed.` }
    }
    if (ID.test(name)) return { role: 'identifier', reason: `${columnLabel(name)} is an identifier. The metric counts distinct values and is not summed.` }
    if (RATE.test(name) && stat.min >= -1.5 && stat.max <= 1.5) {
      return { role: 'rate', reason: `${columnLabel(name)} is already a rate. It is left out so it cannot be summed.` }
    }
    if (RATE.test(name) && /pct|percent/i.test(name) && stat.min >= 0 && stat.max <= 100) {
      return { role: 'rate', reason: `${columnLabel(name)} is already a percent. It is left out so it cannot be summed.` }
    }
    return { role: 'measure', reason: '' }
  }
  if (stat.isoDates > stat.present * 0.7 || TIME.test(name)) {
    return { role: 'time', reason: `${columnLabel(name)} is a date, so charts can trend by it.` }
  }
  if (ID.test(name)) return { role: 'identifier', reason: `${columnLabel(name)} is an identifier. The metric counts distinct values and is not summed.` }
  if (stat.distinct <= 24 || density < 0.3) return { role: 'dimension', reason: `${columnLabel(name)} repeats ${stat.distinct} values, so it can slice a metric.` }
  return { role: 'attribute', reason: `${columnLabel(name)} has many values. Charts will show the top of the list.` }
}

function matchCertified(candidate) {
  return MEASURES.find((item) => {
    if (item.dataset !== candidate.dataset && candidate.dataset !== 'any') return false
    if (candidate.agg === 'sum' && item.agg === 'sum') return item.id === candidate.column
    if (candidate.agg === 'ratio' && item.agg === 'ratio') return item.num === candidate.num && item.den === candidate.den
    if (candidate.agg === 'share' && item.agg === 'winRate') return candidate.equals === 'Closed' && candidate.weight === 'pipelineCount'
    return false
  }) || null
}

function adopt(candidate) {
  const found = matchCertified(candidate)
  if (!found) return { ...candidate, matched: false }
  return { ...candidate, id: found.id, name: found.name, matched: true }
}

function kpiRank(item) {
  const column = item.column || ''
  if (item.agg === 'sum' && item.format === 'currency' && /revenue|sales|amount|gmv|pipeline/.test(column) && !TARGET.test(column)) return 0
  if (item.agg === 'sum' && /profit/.test(column)) return 1
  if (item.agg === 'ratio' && /profit/.test(item.num || '')) return 2
  if (item.agg === 'share' && POSITIVE.test(item.equals || '')) return 3
  if (item.agg === 'sum' && /orders|quantity|units|count/.test(column)) return 4
  if (item.agg === 'ratio') return 5
  if (item.agg === 'countDistinct') return 6
  if (item.agg === 'sum' && !TARGET.test(column)) return 7
  return 8
}

function timeRank(id) {
  if (/day|date|month/.test(id)) return 0
  if (/quarter/.test(id)) return 1
  if (/year/.test(id)) return 2
  return 3
}

export function discoverModel(rows, options = {}) {
  const table = options.table || 'table'
  const title = options.title || columnLabel(table)
  const dataset = options.partitioned ? table : 'any'
  const keys = rows[0] ? Object.keys(rows[0]) : []
  const columns = keys.map((key) => {
    const stat = profileColumn(rows, key)
    const classified = classify(stat)
    return { ...stat, ...classified }
  })
  const dimensions = columns
    .filter((column) => column.role === 'time' || column.role === 'dimension' || column.role === 'attribute')
    .map((column) => {
      const known = DIMENSIONS.find((item) => item.id === column.key)
      const grain = column.role === 'attribute' || column.distinct > 12 ? 'detail' : 'category'
      return {
        id: column.key,
        name: known?.name || columnLabel(column.key),
        kind: 'dimension',
        time: column.role === 'time',
        status: STATUS.test(column.key),
        grain: column.role === 'time' ? 'time' : grain,
        dataset,
        confidence: column.role === 'attribute' ? 'medium' : 'high',
        reason: column.reason,
        matched: Boolean(known),
      }
    })
    .sort((a, b) => timeRank(a.id) - timeRank(b.id) || a.grain.localeCompare(b.grain) || a.name.localeCompare(b.name))

  const sums = columns.filter((column) => column.role === 'measure').map((column) => {
    const count = COUNT.test(column.key) && !MONEY.test(column.key)
    const money = !count && (MONEY.test(column.key) || column.max >= 100)
    const measure = adopt({
      id: column.key,
      name: columnLabel(column.key),
      kind: 'measure',
      format: money ? 'currency' : 'number',
      agg: 'sum',
      column: column.key,
      dataset,
      confidence: MONEY.test(column.key) || COUNT.test(column.key) ? 'high' : 'medium',
      reason: money
        ? `${columnLabel(column.key)} is numeric and reads as an amount, so the metric is SUM(${column.key}).`
        : `${columnLabel(column.key)} is numeric, so the metric is SUM(${column.key}).`,
      expression: `SUM(${column.key})`,
    })
    return measure
  })

  const measures = [...sums]
  PAIRS.forEach((pair) => {
    const num = sums.find((item) => pair.num.test(item.column))
    const dens = sums.filter((item) => pair.den.test(item.column) && item.column !== num?.column)
    const den = dens.find((item) => /orders|quantity|qty/.test(item.column)) || dens[0]
    if (!num || !den) return
    if (measures.some((item) => item.agg === 'ratio' && item.num === num.column && item.den === den.column)) return
    measures.push(adopt({
      id: slug(pair.name),
      name: pair.name,
      kind: 'measure',
      format: pair.format,
      agg: 'ratio',
      num: num.column,
      den: den.column,
      dataset,
      confidence: 'high',
      reason: `${num.name} over ${den.name} is a ratio of two sums, so a row-level rate is never averaged.`,
      expression: `SUM(${num.column}) / SUM(${den.column})`,
    }))
  })

  const uniqueId = columns.find((column) => column.role === 'identifier' && column.distinct === column.present)
  const weightColumn = uniqueId ? null : sums.find((item) => COUNT.test(item.column))?.column || null
  columns.filter((column) => column.role === 'identifier').forEach((column) => {
    measures.push({
      id: `distinct_${slug(column.key)}`,
      name: `Distinct ${columnLabel(column.key)}`,
      kind: 'measure',
      format: 'number',
      agg: 'countDistinct',
      column: column.key,
      dataset,
      confidence: 'high',
      matched: false,
      reason: column.reason,
      expression: `COUNT(DISTINCT ${column.key})`,
    })
  })

  const status = columns.find((column) => (column.role === 'dimension' || column.role === 'attribute') && STATUS.test(column.key))
  if (status) {
    status.levels.forEach((value) => {
      const weighted = weightColumn ? `SUM(${weightColumn})` : 'rows'
      measures.push(adopt({
        id: `${slug(status.key)}_${slug(value)}_rate`,
        name: `${columnLabel(value)} rate`,
        kind: 'measure',
        format: 'percent',
        agg: 'share',
        column: status.key,
        equals: value,
        weight: weightColumn,
        dataset,
        confidence: POSITIVE.test(value) ? 'high' : 'medium',
        reason: weightColumn
          ? `Share of ${weightColumn} where ${status.key} is ${value}.`
          : `Share of rows where ${status.key} is ${value}.`,
        expression: weightColumn
          ? `SUM(${weightColumn}) WHERE ${status.key} = '${value}' / SUM(${weightColumn})`
          : `COUNT WHERE ${status.key} = '${value}' / ${weighted}`,
      }))
    })
  }

  const skipped = columns
    .filter((column) => column.role === 'empty' || column.role === 'constant' || column.role === 'rate' || (column.role === 'time' && column.numeric > column.text))
    .map((column) => ({ column: column.key, name: columnLabel(column.key), role: column.role, reason: column.reason }))

  const cardMeasures = [...measures].sort((a, b) => kpiRank(a) - kpiRank(b))
  const seen = new Set()
  const kpis = []
  cardMeasures.forEach((item) => {
    if (seen.has(item.id) || kpis.length >= 4) return
    seen.add(item.id)
    kpis.push({ measureId: item.id, name: item.name, expression: item.expression, visual: 'card', confidence: item.confidence })
  })
  const target = measures.find((item) => item.agg === 'sum' && TARGET.test(item.column || ''))
  const primary = measures.find((item) => item.agg === 'sum' && item.format === 'currency' && !TARGET.test(item.column || ''))
  if (target && primary) {
    kpis.push({
      measureId: primary.id,
      targetId: target.id,
      name: `${primary.name} vs ${target.name}`,
      expression: `SUM(${primary.column}) / SUM(${target.column})`,
      visual: 'gauge',
      confidence: 'high',
    })
  }

  const filters = dimensions.filter((item) => item.grain !== 'detail').slice(0, 6).map((item) => item.id)

  return {
    table,
    title,
    dataset,
    rowCount: rows.length,
    columns,
    dimensions,
    measures,
    kpis,
    skipped,
    filters,
  }
}

export function starterTiles(model) {
  const tiles = []
  const cards = model.kpis.filter((item) => item.visual === 'card')
  const cardWidth = cards.length > 0 && 12 % cards.length === 0 ? 12 / cards.length : 3
  cards.forEach((kpi) => {
    tiles.push(makeTile({
      type: 'card',
      w: cardWidth,
      h: 4,
      wells: { values: [kpi.measureId] },
      format: { showTitle: false },
    }))
  })
  const primary = model.kpis.find((item) => item.visual === 'card')?.measureId
  const ratio = model.measures.find((item) => item.agg === 'ratio')
  const time = model.dimensions.find((item) => item.time && !/year|quarter/.test(item.id)) || model.dimensions.find((item) => item.time)
  const category = model.dimensions.find((item) => !item.time && item.grain !== 'detail' && !item.status)
  const detail = model.dimensions.find((item) => item.grain === 'detail')
  const status = model.dimensions.find((item) => item.status)
  const amount = model.measures.find((item) => item.agg === 'sum' && item.format === 'currency' && !TARGET.test(item.column || ''))
  if (time && primary) {
    tiles.push(makeTile({
      type: ratio ? 'combo' : 'column',
      w: 8,
      h: 8,
      wells: ratio ? { axis: time.id, column: primary, line: ratio.id } : { axis: time.id, values: [primary] },
    }))
  }
  if (category && primary) {
    tiles.push(makeTile({
      type: 'bar',
      w: 4,
      h: 8,
      wells: { axis: category.id, values: [primary] },
    }))
  }
  if (status && amount) {
    tiles.push(makeTile({
      type: 'funnel',
      w: 5,
      h: 8,
      wells: { group: status.id, values: [amount.id] },
    }))
  }
  if (detail && primary) {
    tiles.push(makeTile({
      type: 'bar',
      w: 7,
      h: 8,
      wells: { axis: detail.id, values: [primary] },
      format: { topN: 8, showLabels: true },
    }))
  }
  const gauge = model.kpis.find((item) => item.visual === 'gauge')
  if (gauge) {
    tiles.push(makeTile({
      type: 'gauge',
      w: 4,
      h: 8,
      wells: { values: [gauge.measureId], target: gauge.targetId },
    }))
  }
  return pack(tiles)
}
