const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/

export function quoteIdent(value) {
  const name = String(value || '')
  if (!IDENT.test(name)) {
    const error = new Error(`Rejected identifier ${name}`)
    error.status = 400
    throw error
  }
  return `\`${name}\``
}

export function qualify(parts) {
  return parts.filter(Boolean).map((part) => quoteIdent(part)).join('.')
}

function literal(value) {
  return `'${String(value).replace(/'/g, "''")}'`
}

export function sqlExpression(measure) {
  if (!measure) return 'COUNT(*)'
  if (measure.agg === 'sum') return `SUM(${quoteIdent(measure.column || measure.id)})`
  if (measure.agg === 'count') return 'COUNT(*)'
  if (measure.agg === 'countDistinct') return `COUNT(DISTINCT ${quoteIdent(measure.column)})`
  if (measure.agg === 'ratio') return `SUM(${quoteIdent(measure.num)}) / NULLIF(SUM(${quoteIdent(measure.den)}), 0)`
  if (measure.agg === 'share') {
    const match = `${quoteIdent(measure.column)} = ${literal(measure.equals)}`
    if (measure.weight) {
      return `SUM(CASE WHEN ${match} THEN ${quoteIdent(measure.weight)} ELSE 0 END) / NULLIF(SUM(${quoteIdent(measure.weight)}), 0)`
    }
    return `SUM(CASE WHEN ${match} THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0)`
  }
  if (measure.agg === 'winRate') {
    return "SUM(CASE WHEN `stage` = 'Closed' THEN `pipelineCount` ELSE 0 END) / NULLIF(SUM(`pipelineCount`), 0)"
  }
  return 'COUNT(*)'
}

export function compileTileSql(tableRef, tile, model) {
  const table = String(tableRef).split('.').map((part) => quoteIdent(part.replace(/`/g, ''))).join('.')
  const byId = new Map((model?.measures || []).map((measure) => [measure.id, measure]))
  const wells = tile.wells || {}
  const ids = [wells.column, wells.line, wells.x, wells.y, wells.size, wells.target, ...(wells.values || [])].filter(Boolean)
  const unique = [...new Set(ids)]
  const measures = unique.map((id) => `${sqlExpression(byId.get(id) || { agg: 'sum', column: id, id })} AS ${quoteIdent(id)}`)
  const dimension = wells.axis || wells.group || wells.rows || wells.details || wells.field
  if (!dimension || tile.type === 'card' || tile.type === 'kpi' || tile.type === 'gauge') {
    return `SELECT ${measures.join(', ') || 'COUNT(*)'} FROM ${table}`
  }
  return `SELECT ${quoteIdent(dimension)}, ${measures.join(', ')} FROM ${table} GROUP BY ${quoteIdent(dimension)}`
}
