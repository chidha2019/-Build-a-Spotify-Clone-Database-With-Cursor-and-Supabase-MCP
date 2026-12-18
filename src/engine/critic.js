import { DIMENSIONS, MEASURES } from '../model/fields.js'
import { starterTiles } from './discover.js'
import { compileTileSql, sqlExpression } from '../server/sql.js'

const DETAIL = new Set(['product', 'subcategory'])
const ID = /(^id$|_id$|id$|_key$|uuid|sku)/i
const RATE = /(rate|ratio|percent|pct|_margin$|margin_rate)/i
const AXIS = ['axis', 'group', 'rows']

function flag(mode, target, message, fix) {
  return {
    id: `${mode}:${target}`,
    mode,
    severity: fix === 'keep' ? 'open' : 'revise',
    target,
    message,
    fix,
  }
}

function columnRole(model, name) {
  return (model.columns || []).find((column) => column.key === name)?.role || ''
}

function physicalNames(model) {
  const names = new Set()
  ;(model.columns || []).forEach((column) => names.add(column.key))
  ;(model.dimensions || []).forEach((dimension) => names.add(dimension.id))
  return names
}

function citedNames(model, exceptId) {
  const names = physicalNames(model)
  ;(model.measures || []).forEach((measure) => {
    if (measure.id === exceptId) return
    names.add(measure.id)
    if (measure.column) names.add(measure.column)
  })
  return names
}

function isIdentifier(model, name) {
  if (!name) return false
  if (columnRole(model, name) === 'identifier') return true
  return ID.test(name)
}

function isRate(model, name) {
  if (!name) return false
  if (columnRole(model, name) === 'rate') return true
  return RATE.test(name) && !/^(margin|winRate|avgOrder)$/.test(name)
}

function operatorAgrees(measure) {
  const expression = measure.expression || ''
  if (!expression) return true
  if (measure.agg === 'sum') return /\bSUM\s*\(/i.test(expression) && !/\bAVG\s*\(/i.test(expression)
  if (measure.agg === 'ratio') return /\/|\bover\b/i.test(expression)
  if (measure.agg === 'share' || measure.agg === 'winRate') return /CASE|WHERE|share|rate/i.test(expression)
  if (measure.agg === 'countDistinct') return /DISTINCT|distinct/i.test(expression)
  if (measure.agg === 'count') return /COUNT/i.test(expression)
  return true
}

export function critiqueMeasures(model) {
  const flags = []
  const checkKnown = (model.columns || []).length > 0
  ;(model.measures || []).forEach((measure) => {
    const column = measure.column || measure.id
    if ((measure.agg === 'sum' || measure.agg === 'avg') && isIdentifier(model, column)) {
      flags.push(flag('summed-identifier', measure.id, `${measure.name} sums ${column}, which is an identifier.`, 'countDistinct'))
    }
    if ((measure.agg === 'sum' || measure.agg === 'avg') && isRate(model, column)) {
      flags.push(flag('averaged-rate', measure.id, `${measure.name} aggregates ${column}, which is already a rate.`, 'remove'))
    }
    if (measure.agg === 'ratio') {
      const numMeasure = (model.measures || []).find((item) => item.column === measure.num || item.id === measure.num)
      const denMeasure = (model.measures || []).find((item) => item.column === measure.den || item.id === measure.den)
      const badNum = !measure.num || isIdentifier(model, measure.num) || isRate(model, measure.num)
      const badDen = !measure.den || isIdentifier(model, measure.den) || isRate(model, measure.den) || measure.den === measure.num
      const split = Boolean(numMeasure?.dataset && denMeasure?.dataset && numMeasure.dataset !== denMeasure.dataset)
      if (badNum || badDen || split) {
        flags.push(flag('ratio-grain', measure.id, `${measure.name} divides ${measure.num || '?'} by ${measure.den || '?'} at the wrong grain.`, 'remove'))
      }
    }
    if (checkKnown && measure.agg !== 'winRate') {
      const known = measure.agg === 'ratio' || measure.agg === 'share' ? citedNames(model, measure.id) : physicalNames(model)
      const cited = measure.agg === 'ratio' ? [measure.num, measure.den] : [column]
      const missing = cited.filter((name) => name && !known.has(name))
      if (missing.length) {
        flags.push(flag('ungrounded', measure.id, `${measure.name} cites ${missing.join(', ')}, which is not on this table.`, 'remove'))
      }
    }
    if (!operatorAgrees(measure)) {
      flags.push(flag('sql-mismatch', measure.id, `${measure.name} says “${measure.expression}”, which does not match ${sqlExpression(measure)}.`, 'rewrite'))
    }
    if (measure.confidence && measure.confidence !== 'high' && !measure.matched) {
      flags.push(flag('needs-review', measure.id, `${measure.name} is ${measure.confidence} confidence. Confirm it before you rely on it.`, 'keep'))
    }
  })
  return flags
}

function crowded(model, field) {
  if (!field || field === 'stage') return false
  const dimension = (model.dimensions || DIMENSIONS).find((item) => item.id === field)
  if (dimension?.time) return false
  if (dimension?.grain === 'detail') return true
  if ((dimension?.distinct || 0) > 12) return true
  if (DETAIL.has(field) || ID.test(field)) return true
  return false
}

export function critiqueTiles(tiles, model = {}) {
  const flags = []
  ;(tiles || []).forEach((tile) => {
    if (['card', 'kpi', 'gauge', 'slicer', 'scatter'].includes(tile.type)) return
    AXIS.forEach((well) => {
      const field = tile.wells?.[well]
      if (crowded(model, field) && !(tile.format?.topN > 0)) {
        flags.push(flag('missing-topn', tile.id, `${tile.title} plots every ${field} and has no top N.`, 'cap'))
      }
    })
    if (tile.sql) {
      const ids = [tile.wells?.column, tile.wells?.line, ...(tile.wells?.values || [])].filter(Boolean)
      const missing = ids.filter((id) => !tile.sql.includes(`\`${id}\``))
      if (missing.length) {
        flags.push(flag('sql-mismatch', tile.id, `${tile.title} SQL does not project ${missing.join(', ')}.`, 'resql'))
      }
    }
  })
  return flags
}

function dropMeasure(model, id) {
  return {
    ...model,
    measures: (model.measures || []).filter((measure) => measure.id !== id),
    kpis: (model.kpis || []).filter((item) => item.measureId !== id && item.targetId !== id),
  }
}

export function reviseMeasures(model, flags) {
  let next = model
  flags.forEach((item) => {
    if (item.fix === 'remove') next = dropMeasure(next, item.target)
    if (item.fix === 'countDistinct') {
      next = {
        ...next,
        measures: next.measures.map((measure) => (
          measure.id === item.target
            ? {
              ...measure,
              agg: 'countDistinct',
              format: 'number',
              name: measure.name.startsWith('Distinct') ? measure.name : `Distinct ${measure.name}`,
              expression: `COUNT(DISTINCT ${measure.column || measure.id})`,
            }
            : measure
        )),
      }
    }
    if (item.fix === 'rewrite') {
      next = {
        ...next,
        measures: next.measures.map((measure) => (
          measure.id === item.target ? { ...measure, expression: sqlExpression(measure).replace(/`/g, '') } : measure
        )),
      }
    }
  })
  return next
}

export function reviseTiles(tiles, flags) {
  const caps = new Set(flags.filter((item) => item.fix === 'cap').map((item) => item.target))
  return (tiles || []).map((tile) => (
    caps.has(tile.id)
      ? { ...tile, format: { ...tile.format, topN: 8 } }
      : tile
  ))
}

function stillOpen(flags, again) {
  const openIds = new Set(again.map((item) => item.id))
  return {
    resolved: flags.filter((item) => !openIds.has(item.id)).map((item) => ({ ...item, status: 'resolved' })),
    open: again.map((item) => ({ ...item, status: 'open' })),
  }
}

export function reviewPlan(tiles) {
  const model = { measures: MEASURES, dimensions: DIMENSIONS, columns: [] }
  const flags = critiqueTiles(tiles, model)
  const revised = reviseTiles(tiles, flags)
  return { tiles: revised, ...stillOpen(flags, critiqueTiles(revised, model)) }
}

export function reviewPublication(model, qualified) {
  const draftFlags = critiqueMeasures(model)
  const revisedModel = reviseMeasures(model, draftFlags)
  let tiles = starterTiles(revisedModel).map((tile) => ({
    ...tile,
    sql: compileTileSql(qualified, tile, revisedModel),
  }))
  const tileFlags = critiqueTiles(tiles, revisedModel)
  tiles = reviseTiles(tiles, tileFlags).map((tile) => ({
    ...tile,
    sql: compileTileSql(qualified, tile, revisedModel),
  }))
  const open = [
    ...critiqueMeasures(revisedModel),
    ...critiqueTiles(tiles, revisedModel),
  ]
  return { model: revisedModel, tiles, ...stillOpen([...draftFlags, ...tileFlags], open) }
}

export function critiqueSummary(review) {
  const open = review?.open || []
  const resolved = review?.resolved || []
  if (open.length) return `${open.length} critic ${open.length === 1 ? 'flag remains' : 'flags remain'} for you to accept or change.`
  if (resolved.length) return `Critic revised ${resolved.length} ${resolved.length === 1 ? 'issue' : 'issues'} before this draft reached you.`
  return 'Critic cleared this draft. You still approve what gets published.'
}
