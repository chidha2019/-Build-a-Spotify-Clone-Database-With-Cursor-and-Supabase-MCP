import { ROWS } from '../model/sample.js'
import { DIMENSIONS, MEASURES, dimensionName, measureName } from '../model/fields.js'
import { aggregate } from './query.js'
import { formatMeasure } from './format.js'
import { makeTile, pack } from './layout.js'
import { critiqueSummary, reviewPlan } from './critic.js'

const MEASURE_ALIASES = [
  ['pipelineValue', ['pipeline value', 'pipeline']],
  ['pipelineCount', ['pipeline count', 'leads', 'opportunities']],
  ['winRate', ['win rate', 'close rate', 'conversion rate']],
  ['avgOrder', ['average order', 'avg order', 'aov']],
  ['revenue', ['revenue', 'sales', 'turnover']],
  ['profit', ['profit', 'profits']],
  ['margin', ['margin', 'profitability']],
  ['units', ['units', 'quantity']],
  ['orders', ['orders']],
  ['cost', ['cost', 'cogs']],
  ['discount', ['discount']],
  ['target', ['target', 'quota']],
]

const DIMENSION_ALIASES = [
  ['salesperson', ['salesperson', 'sales person', 'seller', 'reps', 'rep']],
  ['subcategory', ['subcategory', 'sub-category', 'sub category']],
  ['category', ['category', 'categories']],
  ['product', ['product', 'products', 'sku']],
  ['country', ['country', 'countries']],
  ['region', ['region', 'regions', 'geography']],
  ['segment', ['segment', 'segments']],
  ['channel', ['channel', 'channels']],
  ['quarter', ['quarter', 'quarterly']],
  ['month', ['over time', 'monthly', 'month', 'trend', 'timeline']],
  ['year', ['yearly', 'annual', 'year']],
  ['stage', ['stage', 'stages']],
]

const TYPE_RULES = [
  ['ribbon', ['ribbon']],
  ['waterfall', ['waterfall', 'bridge']],
  ['scatter', ['scatter', 'correlation']],
  ['funnel', ['funnel']],
  ['gauge', ['gauge', 'vs target', 'versus target', 'against target']],
  ['treemap', ['treemap', 'tree map']],
  ['donut', ['donut', 'pie']],
  ['matrix', ['matrix', 'table']],
  ['combo', ['combo', 'line and column', 'column and line']],
  ['hundredColumn', ['100% stacked', '100 percent']],
  ['stackedBar', ['stacked bar']],
  ['stackedColumn', ['stacked column', 'stacked']],
  ['area', ['area']],
  ['line', ['line chart', 'line', 'trend', 'over time']],
  ['bar', ['bar chart', 'bars', 'horizontal']],
  ['column', ['column']],
  ['kpi', ['kpi']],
  ['card', ['cards', 'card']],
  ['slicer', ['slicer']],
]

const TIME = new Set(['month', 'quarter', 'year'])

function indexOfAlias(text, alias) {
  if (alias.includes(' ')) return text.indexOf(alias)
  const match = new RegExp(`\\b${alias}\\b`, 'i').exec(text)
  return match ? match.index : -1
}

function matchOrdered(text, aliases) {
  const hits = []
  aliases.forEach(([id, words]) => {
    words.forEach((word) => {
      const index = indexOfAlias(text, word)
      if (index >= 0) hits.push({ id, index })
    })
  })
  hits.sort((a, b) => a.index - b.index)
  const unique = []
  hits.forEach((hit) => {
    if (!unique.includes(hit.id)) unique.push(hit.id)
  })
  return unique
}

function matchTypes(text) {
  const hits = []
  TYPE_RULES.forEach(([type, words]) => {
    words.forEach((word) => {
      const index = indexOfAlias(text, word)
      if (index >= 0) hits.push({ type, index })
    })
  })
  hits.sort((a, b) => a.index - b.index)
  const unique = []
  hits.forEach((hit) => {
    if (!unique.includes(hit.type)) unique.push(hit.type)
  })
  return unique.filter((type) => type !== 'card' && type !== 'kpi' && type !== 'slicer')
}

function themeOf(text) {
  if (/pipeline|funnel|win rate|opportunit/.test(text)) return 'pipeline'
  if (/profitability|profit margin|margin by|waterfall/.test(text)) return 'profit'
  if (/\bprofit\b/.test(text) && !/revenue|sales/.test(text)) return 'profit'
  if (/product mix|treemap/.test(text)) return 'product'
  return 'sales'
}

function isBroad(text, types, dimensions) {
  if (/dashboard|overview|executive|summary|full report/.test(text) && types.length === 0) return true
  if (types.length >= 2 && /dashboard|overview|report/.test(text)) return true
  if (types.length === 0 && dimensions.length === 0 && !/top\s+\d+/.test(text)) return true
  return false
}

function pick(list, fallback, count) {
  const out = []
  ;[...list, ...fallback].forEach((item) => {
    if (item && !out.includes(item) && out.length < count) out.push(item)
  })
  return out
}

function card(measure, index) {
  return makeTile({
    type: 'card',
    w: 3,
    h: 4,
    wells: { values: [measure] },
    format: { showTitle: false },
    id: undefined,
    title: measureName(measure),
  })
}

function heroSize(type, alone) {
  if (type === 'matrix') return { w: 12, h: 8 }
  if (type === 'ribbon' || type === 'line' || type === 'area' || type === 'combo') return { w: alone ? 12 : 8, h: 8 }
  if (type === 'donut' || type === 'gauge') return { w: alone ? 6 : 4, h: 8 }
  if (type === 'funnel') return { w: alone ? 7 : 5, h: 9 }
  if (type === 'scatter' || type === 'treemap' || type === 'waterfall') return { w: alone ? 8 : 7, h: 9 }
  if (type === 'bar') return { w: alone ? 8 : 6, h: 8 }
  return { w: alone ? 8 : 8, h: 8 }
}

function chartTile(type, { dim, time, measures, topN, alone }) {
  const measure = measures[0] || 'revenue'
  const second = measures[1] || (measure === 'revenue' ? 'profit' : 'revenue')
  const size = heroSize(type, alone)
  const category = TIME.has(dim) ? 'category' : dim
  const axis = TIME.has(dim) ? dim : (type === 'line' || type === 'area' || type === 'combo' || type === 'ribbon' ? time : category)
  const limit = topN && !TIME.has(axis) && axis !== 'stage' ? topN : 0
  if (type === 'combo') {
    const line = measures.find((item) => item === 'margin' || item === 'winRate') || 'margin'
    const column = measures.find((item) => item !== line) || 'revenue'
    return makeTile({
      type,
      ...size,
      wells: { axis: time, column, line },
      format: { showLegend: true },
    })
  }
  if (type === 'donut' || type === 'treemap' || type === 'funnel') {
    const group = type === 'funnel' ? (dim === 'stage' ? 'stage' : dim || 'stage') : category
    const value = type === 'funnel' && measures.includes('pipelineValue') ? 'pipelineValue' : measure
    return makeTile({
      type,
      ...size,
      wells: { group, values: [value] },
      format: { showLabels: type === 'donut', topN: limit },
    })
  }
  if (type === 'gauge') {
    return makeTile({
      type,
      ...size,
      wells: { values: [measure === 'margin' || measure === 'winRate' ? measure : 'revenue'], target: 'target' },
    })
  }
  if (type === 'scatter') {
    return makeTile({
      type,
      ...size,
      wells: { x: measures.includes('units') ? 'units' : 'revenue', y: measures.includes('profit') ? 'profit' : second, details: 'product', size: 'revenue' },
    })
  }
  if (type === 'matrix') {
    return makeTile({
      type,
      ...size,
      wells: { rows: category, values: pick(measures, ['revenue', 'profit', 'margin'], 3) },
    })
  }
  if (type === 'waterfall') {
    return makeTile({
      type,
      ...size,
      wells: { axis: category, values: [measures.includes('profit') ? 'profit' : measure] },
    })
  }
  if (type === 'ribbon' || type === 'stackedColumn' || type === 'hundredColumn' || type === 'stackedBar' || type === 'hundredBar') {
    const legend = category === 'category' ? 'category' : 'channel'
    const axisField = type.includes('Bar') ? category : time
    return makeTile({
      type,
      ...size,
      wells: { axis: axisField, legend, values: [measure] },
    })
  }
  return makeTile({
    type: type === 'line' || type === 'area' || type === 'bar' || type === 'column' ? type : 'column',
    ...size,
    wells: {
      axis,
      legend: null,
      values: (type === 'line' || type === 'column' || type === 'bar') && measures.length > 1 && !topN
        ? measures.slice(0, 2)
        : [measure],
    },
    format: { topN: limit, showAverage: type === 'line', showLabels: type === 'bar' && limit > 0 && limit <= 8 },
  })
}

function complement(type, measure) {
  if (type === 'funnel') return chartTile('gauge', { dim: 'stage', time: 'month', measures: ['pipelineValue'], topN: 0, alone: false })
  if (type === 'line' || type === 'area' || type === 'combo' || type === 'ribbon') {
    return chartTile('donut', { dim: 'category', time: 'month', measures: [measure], topN: 0, alone: false })
  }
  if (type === 'donut' || type === 'treemap') {
    return chartTile('bar', { dim: 'region', time: 'month', measures: [measure], topN: 0, alone: false })
  }
  if (type === 'gauge') return chartTile('column', { dim: 'category', time: 'month', measures: [measure], topN: 0, alone: false })
  if (type === 'scatter') return chartTile('treemap', { dim: 'category', time: 'month', measures: [measure], topN: 0, alone: false })
  if (type === 'waterfall') return chartTile('bar', { dim: 'region', time: 'month', measures: [measure], topN: 0, alone: false })
  return chartTile('donut', { dim: 'category', time: 'month', measures: [measure], topN: 0, alone: false })
}

function matrix(dim, measures) {
  return makeTile({
    type: 'matrix',
    w: 12,
    h: 8,
    wells: { rows: TIME.has(dim) ? 'category' : dim, values: pick(measures, ['revenue', 'profit', 'margin'], 3) },
  })
}

function salesTemplate(measures, dimensions) {
  const ms = pick(measures, ['revenue', 'profit', 'margin', 'orders'], 4)
  const cats = dimensions.filter((item) => !TIME.has(item))
  const primary = cats[0] || 'category'
  const secondary = cats[1] || (primary === 'region' ? 'category' : 'region')
  const time = dimensions.find((item) => TIME.has(item)) || 'month'
  return [
    ...ms.map((measure) => card(measure)),
    chartTile('combo', { dim: primary, time, measures: ms, topN: 0, alone: false }),
    chartTile('donut', { dim: primary, time, measures: [ms[0]], topN: 0, alone: false }),
    chartTile('bar', { dim: secondary, time, measures: [ms[0]], topN: 0, alone: false }),
    chartTile('stackedColumn', { dim: 'channel', time, measures: [ms[0]], topN: 0, alone: false }),
    matrix(primary, ms),
  ]
}

function profitTemplate(measures, dimensions) {
  const ms = pick(measures, ['profit', 'margin', 'revenue', 'cost'], 4)
  const dim = dimensions.find((item) => !TIME.has(item)) || 'category'
  return [
    ...ms.map((measure) => card(measure)),
    chartTile('waterfall', { dim, time: 'month', measures: ['profit'], topN: 0, alone: false }),
    chartTile('gauge', { dim, time: 'month', measures: ['revenue'], topN: 0, alone: false }),
    chartTile('scatter', { dim: 'product', time: 'month', measures: ['profit', 'units'], topN: 0, alone: false }),
    chartTile('bar', { dim: 'region', time: 'month', measures: ['profit'], topN: 0, alone: false }),
    chartTile('line', { dim, time: 'month', measures: ['margin'], topN: 0, alone: true }),
  ]
}

function pipelineTemplate(dimensions) {
  const dim = dimensions.find((item) => !TIME.has(item) && item !== 'stage') || 'salesperson'
  return [
    card('pipelineValue'),
    card('winRate'),
    card('pipelineCount'),
    card('revenue'),
    chartTile('funnel', { dim: 'stage', time: 'month', measures: ['pipelineValue'], topN: 0, alone: false }),
    chartTile('column', { dim, time: 'month', measures: ['pipelineValue'], topN: 0, alone: false }),
    chartTile('bar', { dim, time: 'month', measures: ['pipelineValue'], topN: 0, alone: false }),
    chartTile('donut', { dim: 'region', time: 'month', measures: ['pipelineValue'], topN: 0, alone: false }),
    makeTile({
      type: 'matrix',
      w: 12,
      h: 8,
      wells: { rows: dim, values: ['pipelineValue', 'pipelineCount', 'winRate'] },
    }),
  ]
}

function productTemplate(measures) {
  const ms = pick(measures, ['revenue', 'units', 'avgOrder', 'margin'], 4)
  return [
    ...ms.map((measure) => card(measure)),
    chartTile('treemap', { dim: 'subcategory', time: 'month', measures: [ms[0]], topN: 0, alone: false }),
    chartTile('bar', { dim: 'product', time: 'month', measures: [ms[0]], topN: 8, alone: false }),
    chartTile('ribbon', { dim: 'category', time: 'month', measures: [ms[0]], topN: 0, alone: true }),
    matrix('product', ms),
  ]
}

function focusedTiles(text, measures, dimensions, types, topN) {
  const ms = pick(measures, ['revenue', 'profit', 'margin', 'orders'], 4)
  const dim = dimensions.find((item) => !TIME.has(item)) || dimensions[0] || (topN ? 'product' : 'category')
  const time = dimensions.find((item) => TIME.has(item)) || 'month'
  let chartTypes = types.slice()
  if (!chartTypes.length) {
    if (topN) chartTypes = ['bar']
    else if (TIME.has(dim) || dimensions.includes('month')) chartTypes = measures.includes('margin') ? ['combo'] : ['line']
    else if (/compare/.test(text)) chartTypes = ['bar']
    else chartTypes = ['column']
  }
  const tiles = ms.map((measure) => card(measure))
  chartTypes.forEach((type, index) => {
    tiles.push(chartTile(type, { dim, time, measures: ms, topN, alone: chartTypes.length === 1 && index === 0 }))
  })
  if (chartTypes.length === 1 && chartTypes[0] !== 'matrix') {
    tiles.push(complement(chartTypes[0], ms[0]))
  }
  if (!chartTypes.includes('matrix')) tiles.push(matrix(dim, ms))
  return tiles
}

const PLURAL = {
  product: 'products',
  category: 'categories',
  subcategory: 'subcategories',
  region: 'regions',
  country: 'countries',
  salesperson: 'salespeople',
  segment: 'segments',
  channel: 'channels',
  stage: 'stages',
  month: 'months',
}

function pageName(text, theme, dim, measure, topN) {
  if (/executive/.test(text)) return 'Executive overview'
  if (topN && dim) return `Top ${topN} ${PLURAL[dim] || dimensionName(dim).toLowerCase()}`
  const clean = text.replace(/[^\w\s%+-]/g, ' ').replace(/\s+/g, ' ').trim()
  if (clean && clean.length <= 28) return clean.charAt(0).toUpperCase() + clean.slice(1)
  if (theme === 'pipeline') return 'Pipeline'
  if (theme === 'profit') return 'Profitability'
  if (theme === 'product') return 'Product mix'
  if (measure && dim) return `${measureName(measure)} by ${dimensionName(dim).toLowerCase()}`
  return 'Custom report'
}

export function planDashboard(prompt) {
  const text = (prompt || '').trim().toLowerCase()
  const measures = matchOrdered(text, MEASURE_ALIASES).filter((id) => id !== 'target')
  const dimensions = matchOrdered(text, DIMENSION_ALIASES)
  const types = matchTypes(text)
  const topMatch = text.match(/top\s+(\d+)/)
  const topN = topMatch ? Math.max(1, Math.min(20, Number(topMatch[1]))) : 0
  const theme = themeOf(text)
  const broad = !text || isBroad(text, types, dimensions)
  let tiles
  if (!broad && types.length) tiles = focusedTiles(text, measures, dimensions, types, topN)
  else if (!broad) tiles = focusedTiles(text, measures, dimensions, types, topN)
  else if (types.length) tiles = focusedTiles(text, measures, dimensions, types, topN)
  else if (theme === 'pipeline') tiles = pipelineTemplate(dimensions)
  else if (theme === 'profit') tiles = profitTemplate(measures, dimensions)
  else if (theme === 'product') tiles = productTemplate(measures)
  else tiles = salesTemplate(measures, dimensions)

  const placed = pack(tiles)
  const review = reviewPlan(placed)
  const primary = measures[0] || (theme === 'pipeline' ? 'pipelineValue' : theme === 'profit' ? 'profit' : 'revenue')
  const total = aggregate(ROWS.filter((row) => row.dataset === (theme === 'pipeline' ? 'pipeline' : 'sales')), primary)
  const meta = MEASURES.find((item) => item.id === primary)
  const dim = dimensions.find((item) => !TIME.has(item)) || (theme === 'pipeline' ? 'stage' : 'category')
  const name = pageName(text, theme, dim, primary, topN)
  const fieldSummary = [
    measures.length ? measures.map(measureName).join(', ') : measureName(primary),
    dimensions.length ? dimensions.map(dimensionName).join(', ') : dimensionName(dim),
  ].join(' by ')
  const trace = [
    {
      tool: 'list_fields',
      title: 'Read the semantic model',
      detail: `${DIMENSIONS.length} dimensions and ${MEASURES.length} measures on the sample retail model.`,
    },
    {
      tool: 'match_intent',
      title: 'Matched the request',
      detail: broad
        ? `A ${theme} overview using ${fieldSummary}.`
        : `A focused page using ${fieldSummary}.`,
    },
    {
      tool: 'preview_query',
      title: 'Previewed the measure',
      detail: `${measureName(primary)} totals ${formatMeasure(total, meta?.format || 'number')} before page filters.`,
    },
    {
      tool: 'compose_layout',
      title: 'Placed the visuals',
      detail: `${review.tiles.length} visuals on a 12-column page: ${review.tiles.map((tile) => tile.title).slice(0, 6).join(', ')}.`,
    },
    {
      tool: 'critique',
      title: 'Critic reviewed the draft',
      detail: critiqueSummary(review),
    },
    {
      tool: 'save_dashboard',
      title: 'Saved the page',
      detail: `Added “${name}”. You approve the page. Drag any tile, or drop fields onto its wells.`,
    },
  ]
  return {
    name,
    tiles: review.tiles,
    critique: { open: review.open, resolved: review.resolved },
    trace,
    summary: `Built ${name} with ${placed.length} visuals from the sample retail model.`,
  }
}
