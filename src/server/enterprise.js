import { discoverModel, discoverSource } from '../engine/discover.js'
import { runStatement, tableNames } from './databricks.js'
import { qualify } from './sql.js'

const SAMPLE = [
  { name: 'sales', title: 'Sales', origin: 'sample', detail: 'Certified sample fact table' },
  { name: 'pipeline', title: 'Pipeline', origin: 'sample', detail: 'Certified sample fact table' },
  { name: 'orders', title: 'Orders', origin: 'sample', detail: 'Generic column names' },
]

function publicConfig(config) {
  if (!config) return { connected: false, mode: 'sample' }
  return {
    connected: true,
    mode: config.mode,
    host: config.host,
    warehouseId: config.warehouseId,
    catalog: config.catalog || '',
    schema: config.schema || '',
  }
}

function envConfig(env) {
  const host = env.DATABRICKS_HOST
  const token = env.DATABRICKS_TOKEN
  const warehouseId = env.DATABRICKS_WAREHOUSE_ID
  if (!host || !token || !warehouseId) return null
  return {
    host,
    token,
    warehouseId,
    catalog: env.DATABRICKS_CATALOG || '',
    schema: env.DATABRICKS_SCHEMA || '',
    mode: 'env',
  }
}

function assertConnection(body) {
  const host = String(body.host || '').replace(/^https?:\/\//, '').replace(/\/$/, '')
  const token = String(body.token || '')
  const warehouseId = String(body.warehouseId || '')
  if (!/^[A-Za-z0-9.-]+$/.test(host) || host.length < 8) {
    const error = new Error('Enter the warehouse host, such as adb-0000.azuredatabricks.net')
    error.status = 400
    throw error
  }
  if (token.length < 8) {
    const error = new Error('Enter a personal access token or service-principal token')
    error.status = 400
    throw error
  }
  if (!/^[A-Za-z0-9-]+$/.test(warehouseId)) {
    const error = new Error('Enter the SQL warehouse id')
    error.status = 400
    throw error
  }
  const catalog = String(body.catalog || '')
  const schema = String(body.schema || '')
  if (catalog) qualify([catalog])
  if (schema) qualify([schema])
  return { host, token, warehouseId, catalog, schema, mode: 'session' }
}

export function createEnterprise({ env = {}, fetchImpl = fetch } = {}) {
  let session = null
  const activity = []

  function note(statement, ok) {
    activity.unshift({ at: new Date().toISOString(), statement, ok })
    activity.splice(20)
  }

  function current() {
    return session || envConfig(env)
  }

  async function query(config, statement) {
    try {
      const rows = await runStatement(config, statement, fetchImpl)
      note(statement, true)
      return rows
    } catch (error) {
      note(statement, false)
      throw error
    }
  }

  async function profile(body) {
    const source = body.source
    if (source === 'sales' || source === 'pipeline' || source === 'orders') {
      const model = discoverSource(source)
      return {
        model,
        origin: 'sample',
        qualified: `sample.retail.${source}`,
        refreshed: new Date().toISOString(),
        source,
      }
    }
    const config = current()
    if (!config) {
      const error = new Error('Connect a SQL warehouse before profiling that table')
      error.status = 400
      throw error
    }
    const table = String(body.table || '')
    const qualified = qualify([config.catalog, config.schema, table].filter(Boolean))
    const rows = await query(config, `SELECT * FROM ${qualified} LIMIT 2000`)
    const model = discoverModel(rows, { table, title: table, partitioned: false })
    return {
      model,
      rows,
      origin: 'warehouse',
      qualified,
      refreshed: new Date().toISOString(),
      source: `warehouse:${table}`,
    }
  }

  return {
    async handle(method, url, body = {}) {
      const path = String(url || '/').split('?')[0]
      const route = path.includes('/api/enterprise') ? path.slice(path.indexOf('/api/enterprise') + '/api/enterprise'.length) || '/' : path || '/'
      const config = current()
      if (method === 'GET' && (route === '/' || route === '/status')) {
        return { status: 200, body: { ...publicConfig(config), activity } }
      }
      if (method === 'POST' && route === '/disconnect') {
        session = null
        return { status: 200, body: publicConfig(envConfig(env)) }
      }
      if (method === 'POST' && route === '/connect') {
        const next = assertConnection(body)
        await query(next, 'SELECT 1')
        session = next
        return { status: 200, body: publicConfig(session) }
      }
      if (method === 'GET' && route === '/tables') {
        if (!config) return { status: 200, body: { warehouse: false, tables: SAMPLE } }
        const qualified = qualify([config.catalog, config.schema].filter(Boolean))
        const statement = qualified ? `SHOW TABLES IN ${qualified}` : 'SHOW TABLES'
        const rows = await query(config, statement)
        const tables = tableNames(rows).map((name) => ({
          name,
          title: name,
          origin: 'warehouse',
          detail: qualify([config.catalog, config.schema, name].filter(Boolean)),
        }))
        return { status: 200, body: { warehouse: true, tables: [...SAMPLE, ...tables] } }
      }
      if (method === 'POST' && route === '/profile') {
        return { status: 200, body: await profile(body) }
      }
      const error = new Error('Unknown enterprise route')
      error.status = 404
      throw error
    },
  }
}
