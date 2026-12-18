function hostOf(host) {
  return String(host || '').replace(/^https?:\/\//, '').replace(/\/$/, '')
}

function rowsFrom(payload) {
  const columns = payload.manifest?.schema?.columns || []
  const data = payload.result?.data_array || []
  return data.map((row) => {
    const record = {}
    columns.forEach((column, index) => {
      const raw = row[index]
      if (raw == null) record[column.name] = null
      else if (/INT|DECIMAL|DOUBLE|FLOAT|LONG|SHORT|BYTE/.test(column.type_name || '')) record[column.name] = Number(raw)
      else record[column.name] = raw
    })
    return record
  })
}

export async function runStatement(config, statement, fetchImpl = fetch) {
  const host = hostOf(config.host)
  if (!host || !config.token || !config.warehouseId) {
    const error = new Error('Warehouse is not connected')
    error.status = 400
    throw error
  }
  const headers = {
    Authorization: `Bearer ${config.token}`,
    'Content-Type': 'application/json',
  }
  let response = await fetchImpl(`https://${host}/api/2.0/sql/statements`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      warehouse_id: config.warehouseId,
      catalog: config.catalog || undefined,
      schema: config.schema || undefined,
      statement,
      wait_timeout: '30s',
      disposition: 'INLINE',
      format: 'JSON_ARRAY',
    }),
  })
  let payload = await response.json()
  if (!response.ok) {
    const error = new Error(payload.message || 'Warehouse request failed')
    error.status = response.status
    throw error
  }
  let guard = 0
  while ((payload.status?.state === 'PENDING' || payload.status?.state === 'RUNNING') && guard < 6) {
    guard += 1
    await new Promise((resolve) => { setTimeout(resolve, 400) })
    response = await fetchImpl(`https://${host}/api/2.0/sql/statements/${payload.statement_id}`, { headers })
    payload = await response.json()
    if (!response.ok) {
      const error = new Error(payload.message || 'Warehouse request failed')
      error.status = response.status
      throw error
    }
  }
  if (payload.status?.state !== 'SUCCEEDED') {
    const error = new Error(payload.status?.error?.message || 'Statement failed')
    error.status = 502
    throw error
  }
  return rowsFrom(payload)
}

export function tableNames(rows) {
  return rows.map((row) => {
    const entry = Object.entries(row).find(([key]) => ['tablename', 'table_name', 'name'].includes(key.toLowerCase()))
    return entry ? String(entry[1]) : ''
  }).filter(Boolean)
}
