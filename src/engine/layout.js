import { dimensionName, getDimension, getField, measureName } from '../model/fields.js'

const TIME = new Set(['month', 'quarter', 'year'])
const HIGH = new Set(['product', 'subcategory', 'salesperson', 'country'])

let sequence = 0

export function uid(prefix) {
  sequence += 1
  return `${prefix}-${Date.now().toString(36)}-${sequence.toString(36)}`
}

export function autoTitle(type, wells) {
  const valueName = measureName(wells.values?.[0]) || measureName(wells.column) || 'Value'
  const axisName = dimensionName(wells.axis || wells.group || wells.rows || wells.details || wells.field)
  if (type === 'card' || type === 'kpi') return valueName
  if (type === 'gauge') return `${valueName} vs target`
  if (type === 'slicer') return axisName || 'Slicer'
  if (type === 'scatter') {
    return `${measureName(wells.y) || 'Y'} vs ${measureName(wells.x) || 'X'}`
  }
  if (type === 'combo') {
    return `${measureName(wells.column) || 'Column'} and ${measureName(wells.line) || 'Line'}`
  }
  if (type === 'matrix') return axisName ? `${axisName} detail` : 'Matrix'
  if (!axisName) return valueName
  return `${valueName} by ${axisName}`
}

export function makeTile(spec) {
  const wells = {
    axis: null,
    legend: null,
    values: [],
    column: null,
    line: null,
    group: null,
    x: null,
    y: null,
    size: null,
    details: null,
    target: null,
    rows: null,
    field: null,
    ...(spec.wells || {}),
    values: spec.wells?.values ? [...spec.wells.values] : [],
  }
  const format = {
    showTitle: true,
    showLegend: true,
    showLabels: false,
    showAverage: false,
    sort: 'auto',
    topN: 0,
    ...(spec.format || {}),
  }
  return {
    id: spec.id || uid('t'),
    type: spec.type,
    titleCustom: Boolean(spec.titleCustom),
    title: spec.title || autoTitle(spec.type, wells),
    wells,
    format,
    x: spec.x ?? 0,
    y: spec.y ?? 0,
    w: spec.w ?? 6,
    h: spec.h ?? 8,
  }
}

export function pack(tiles) {
  const cols = 12
  const grid = []
  const fits = (x, y, w, h) => {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) {
        if (grid[yy] && grid[yy][xx]) return false
      }
    }
    return true
  }
  const occupy = (x, y, w, h) => {
    for (let yy = y; yy < y + h; yy += 1) {
      if (!grid[yy]) grid[yy] = Array(cols).fill(false)
      for (let xx = x; xx < x + w; xx += 1) grid[yy][xx] = true
    }
  }
  return tiles.map((tile) => {
    const w = Math.min(tile.w, cols)
    const h = tile.h
    let y = 0
    for (;;) {
      for (let x = 0; x <= cols - w; x += 1) {
        if (fits(x, y, w, h)) {
          occupy(x, y, w, h)
          return { ...tile, x, y, w }
        }
      }
      y += 1
      if (y > 160) return { ...tile, x: 0, y, w }
    }
  })
}

function retitle(tile, wells, format) {
  return {
    ...tile,
    wells,
    format: format || tile.format,
    title: tile.titleCustom ? tile.title : autoTitle(tile.type, wells),
  }
}

export function assignWell(tile, well, fieldId) {
  const wells = { ...tile.wells, values: [...(tile.wells.values || [])] }
  if (well === 'values') {
    if (!wells.values.includes(fieldId)) {
      if (wells.legend && wells.values.length >= 1) wells.values = [fieldId]
      else wells.values = [...wells.values, fieldId].slice(0, 4)
    }
  } else {
    wells[well] = fieldId
  }
  if (well === 'legend' && wells.values.length > 1) wells.values = wells.values.slice(0, 1)
  let format = tile.format
  const dimension = getDimension(fieldId)
  if (dimension?.time && (well === 'axis' || well === 'group' || well === 'rows')) {
    format = { ...tile.format, topN: 0 }
  } else if ((HIGH.has(fieldId) || dimension?.grain === 'detail') && tile.format.topN === 0 && (well === 'axis' || well === 'group' || well === 'rows')) {
    format = { ...tile.format, topN: 8 }
  }
  return retitle(tile, wells, format)
}

export function clearWell(tile, well, fieldId) {
  const wells = { ...tile.wells, values: [...(tile.wells.values || [])] }
  if (well === 'values') wells.values = wells.values.filter((id) => id !== fieldId)
  else wells[well] = null
  return retitle(tile, wells)
}

export function smartDrop(tile, fieldId) {
  const field = getField(fieldId)
  if (!field) return tile
  if (field.kind === 'measure') {
    if (tile.type === 'slicer') return tile
    if (tile.type === 'combo') {
      if (!tile.wells.column) return assignWell(tile, 'column', fieldId)
      return assignWell(tile, 'line', fieldId)
    }
    if (tile.type === 'scatter') {
      if (!tile.wells.x) return assignWell(tile, 'x', fieldId)
      if (!tile.wells.y) return assignWell(tile, 'y', fieldId)
      return assignWell(tile, 'size', fieldId)
    }
    if (tile.type === 'gauge' && tile.wells.values.length) return assignWell(tile, 'target', fieldId)
    return assignWell(tile, 'values', fieldId)
  }
  if (tile.type === 'slicer') return assignWell(tile, 'field', fieldId)
  if (tile.type === 'matrix') return assignWell(tile, 'rows', fieldId)
  if (tile.type === 'scatter') return assignWell(tile, 'details', fieldId)
  if (tile.type === 'donut' || tile.type === 'treemap' || tile.type === 'funnel') {
    return assignWell(tile, 'group', fieldId)
  }
  if (tile.type === 'card' || tile.type === 'kpi' || tile.type === 'gauge') return tile
  if (tile.wells.axis && !tile.wells.legend && tile.type !== 'waterfall') {
    return assignWell(tile, 'legend', fieldId)
  }
  return assignWell(tile, 'axis', fieldId)
}

const TYPE_DEFAULTS = {
  card: { w: 3, h: 4, wells: { values: ['revenue'] }, format: { showTitle: false } },
  kpi: { w: 3, h: 4, wells: { values: ['revenue'], target: 'target' }, format: { showTitle: false } },
  column: { w: 6, h: 8, wells: { axis: 'category', values: ['revenue'] } },
  stackedColumn: { w: 6, h: 8, wells: { axis: 'month', legend: 'channel', values: ['revenue'] } },
  hundredColumn: { w: 6, h: 8, wells: { axis: 'quarter', legend: 'channel', values: ['revenue'] } },
  bar: { w: 6, h: 8, wells: { axis: 'region', values: ['revenue'] } },
  stackedBar: { w: 6, h: 8, wells: { axis: 'region', legend: 'segment', values: ['revenue'] } },
  hundredBar: { w: 6, h: 8, wells: { axis: 'region', legend: 'channel', values: ['revenue'] } },
  line: { w: 8, h: 8, wells: { axis: 'month', values: ['revenue'] }, format: { showAverage: true } },
  area: { w: 8, h: 8, wells: { axis: 'month', values: ['revenue'] } },
  combo: { w: 8, h: 8, wells: { axis: 'month', column: 'revenue', line: 'margin' } },
  ribbon: { w: 8, h: 8, wells: { axis: 'month', legend: 'category', values: ['revenue'] } },
  waterfall: { w: 7, h: 8, wells: { axis: 'category', values: ['profit'] } },
  donut: { w: 4, h: 8, wells: { group: 'category', values: ['revenue'] }, format: { showLabels: true } },
  treemap: { w: 6, h: 8, wells: { group: 'subcategory', values: ['revenue'] } },
  funnel: { w: 5, h: 9, wells: { group: 'stage', values: ['pipelineValue'] } },
  gauge: { w: 4, h: 8, wells: { values: ['revenue'], target: 'target' } },
  scatter: { w: 6, h: 8, wells: { x: 'units', y: 'profit', details: 'product', size: 'revenue' } },
  matrix: { w: 12, h: 8, wells: { rows: 'category', values: ['revenue', 'profit', 'margin'] } },
  slicer: { w: 3, h: 8, wells: { field: 'region' }, format: { showTitle: false } },
}

export function createVisual(type, position = {}) {
  const defaults = TYPE_DEFAULTS[type] || TYPE_DEFAULTS.column
  return makeTile({
    type,
    w: defaults.w,
    h: defaults.h,
    wells: defaults.wells,
    format: defaults.format,
    x: position.x ?? 0,
    y: position.y ?? 0,
  })
}

export function changeType(tile, type) {
  const defaults = TYPE_DEFAULTS[type] || TYPE_DEFAULTS.column
  const wells = { ...tile.wells, values: [...(tile.wells.values || [])] }
  if ((type === 'donut' || type === 'treemap' || type === 'funnel') && !wells.group) {
    wells.group = wells.axis || wells.rows || defaults.wells.group
  }
  const cartesian = ['column', 'bar', 'line', 'area', 'stackedColumn', 'stackedBar', 'hundredColumn', 'hundredBar', 'ribbon', 'waterfall']
  if (cartesian.includes(type) && !wells.axis) wells.axis = wells.group || wells.rows || defaults.wells.axis
  if ((type === 'stackedColumn' || type === 'stackedBar' || type === 'hundredColumn' || type === 'hundredBar' || type === 'ribbon') && !wells.legend) {
    wells.legend = defaults.wells.legend
  }
  if (type === 'combo') {
    wells.column = wells.column || wells.values[0] || 'revenue'
    wells.line = wells.line || wells.values[1] || 'margin'
    wells.axis = wells.axis || 'month'
  }
  if ((type === 'card' || type === 'kpi' || type === 'gauge') && !wells.values.length) wells.values = ['revenue']
  if ((type === 'gauge' || type === 'kpi') && !wells.target) wells.target = 'target'
  if (type === 'scatter') {
    wells.x = wells.x || 'units'
    wells.y = wells.y || 'profit'
    wells.details = wells.details || wells.axis || 'product'
    wells.size = wells.size || 'revenue'
  }
  if (type === 'matrix') {
    wells.rows = wells.rows || wells.axis || wells.group || 'category'
    if (wells.values.length < 2) wells.values = ['revenue', 'profit', 'margin']
  }
  if (type === 'slicer') wells.field = wells.field || wells.axis || 'region'
  if (!wells.values.length && defaults.wells.values) wells.values = [...defaults.wells.values]
  return makeTile({
    id: tile.id,
    type,
    wells,
    format: { ...tile.format, ...(defaults.format || {}) },
    title: tile.titleCustom ? tile.title : undefined,
    titleCustom: tile.titleCustom,
    x: tile.x,
    y: tile.y,
    w: tile.w,
    h: tile.h,
  })
}

export const VISUAL_CATALOG = [
  { type: 'column', name: 'Clustered column', group: 'Comparison' },
  { type: 'stackedColumn', name: 'Stacked column', group: 'Comparison' },
  { type: 'hundredColumn', name: '100% stacked column', group: 'Comparison' },
  { type: 'bar', name: 'Clustered bar', group: 'Comparison' },
  { type: 'stackedBar', name: 'Stacked bar', group: 'Comparison' },
  { type: 'hundredBar', name: '100% stacked bar', group: 'Comparison' },
  { type: 'line', name: 'Line', group: 'Trend' },
  { type: 'area', name: 'Area', group: 'Trend' },
  { type: 'combo', name: 'Line and column', group: 'Trend' },
  { type: 'ribbon', name: 'Ribbon', group: 'Trend' },
  { type: 'waterfall', name: 'Waterfall', group: 'Part' },
  { type: 'donut', name: 'Donut', group: 'Part' },
  { type: 'treemap', name: 'Treemap', group: 'Part' },
  { type: 'funnel', name: 'Funnel', group: 'Part' },
  { type: 'scatter', name: 'Scatter', group: 'Distribution' },
  { type: 'gauge', name: 'Gauge', group: 'KPI' },
  { type: 'card', name: 'Card', group: 'KPI' },
  { type: 'kpi', name: 'KPI', group: 'KPI' },
  { type: 'matrix', name: 'Matrix', group: 'Table' },
  { type: 'slicer', name: 'Slicer', group: 'Filter' },
]

export const WELL_LABELS = {
  column: [['axis', 'X-axis'], ['legend', 'Legend'], ['values', 'Values']],
  stackedColumn: [['axis', 'X-axis'], ['legend', 'Legend'], ['values', 'Values']],
  hundredColumn: [['axis', 'X-axis'], ['legend', 'Legend'], ['values', 'Values']],
  bar: [['axis', 'Y-axis'], ['legend', 'Legend'], ['values', 'Values']],
  stackedBar: [['axis', 'Y-axis'], ['legend', 'Legend'], ['values', 'Values']],
  hundredBar: [['axis', 'Y-axis'], ['legend', 'Legend'], ['values', 'Values']],
  line: [['axis', 'X-axis'], ['legend', 'Legend'], ['values', 'Values']],
  area: [['axis', 'X-axis'], ['legend', 'Legend'], ['values', 'Values']],
  combo: [['axis', 'X-axis'], ['column', 'Column'], ['line', 'Line']],
  ribbon: [['axis', 'X-axis'], ['legend', 'Legend'], ['values', 'Values']],
  waterfall: [['axis', 'Category'], ['values', 'Values']],
  donut: [['group', 'Legend'], ['values', 'Values']],
  treemap: [['group', 'Group'], ['values', 'Values']],
  funnel: [['group', 'Group'], ['values', 'Values']],
  scatter: [['details', 'Details'], ['x', 'X axis'], ['y', 'Y axis'], ['size', 'Size']],
  gauge: [['values', 'Value'], ['target', 'Target']],
  card: [['values', 'Value']],
  kpi: [['values', 'Value'], ['target', 'Target']],
  matrix: [['rows', 'Rows'], ['values', 'Values']],
  slicer: [['field', 'Field']],
}
