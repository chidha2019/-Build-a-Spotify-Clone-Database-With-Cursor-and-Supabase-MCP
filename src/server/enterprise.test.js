import test from 'node:test'
import assert from 'node:assert/strict'
import { compileTileSql, quoteIdent, sqlExpression } from './sql.js'
import { createEnterprise } from './enterprise.js'
import { applyCertification, certificationState, discoverSource } from '../engine/discover.js'
import { makeTile } from '../engine/layout.js'

function succeeded(columns, data) {
  return {
    status: { state: 'SUCCEEDED' },
    manifest: { schema: { columns } },
    result: { data_array: data },
  }
}

test('identifiers reject anything that is not a column name', () => {
  assert.equal(quoteIdent('amount'), '`amount`')
  assert.throws(() => quoteIdent('amount; drop table orders'), /Rejected identifier/)
  assert.throws(() => quoteIdent('../secret'), /Rejected identifier/)
})

test('tile sql is a warehouse statement', () => {
  const model = discoverSource('orders')
  const tile = makeTile({ type: 'bar', wells: { axis: 'region', values: ['amount'] } })
  const sql = compileTileSql('sample.retail.orders', tile, model)
  assert.equal(sql, 'SELECT `region`, SUM(`amount`) AS `amount` FROM `sample`.`retail`.`orders` GROUP BY `region`')
  const paid = model.measures.find((item) => item.equals === 'paid')
  assert.match(sqlExpression(paid), /CASE WHEN `status` = 'paid'/)
})

test('sample profile stays on the server and hides credentials', async () => {
  const service = createEnterprise({ env: { DATABRICKS_TOKEN: 'should-not-leak' } })
  const status = await service.handle('GET', '/status')
  assert.equal(status.body.connected, false)
  assert.equal(JSON.stringify(status.body).includes('should-not-leak'), false)
  const profile = await service.handle('POST', '/profile', { source: 'orders' })
  assert.equal(profile.body.origin, 'sample')
  assert.equal(profile.body.qualified, 'sample.retail.orders')
  assert.ok(profile.body.model.measures.some((item) => item.column === 'amount'))
  await assert.rejects(() => service.handle('POST', '/profile', { table: 'orders;drop' }), /Rejected identifier|Connect a SQL warehouse/)
})

test('a warehouse session is tested before it is kept', async () => {
  const calls = []
  const fetchImpl = async (url) => {
    calls.push(url)
    if (String(url).endsWith('/statements') && calls.length === 1) {
      return { ok: true, json: async () => ({ statement_id: 's1', status: { state: 'PENDING' } }) }
    }
    return {
      ok: true,
      json: async () => succeeded(
        [{ name: 'tableName', type_name: 'STRING' }, { name: '1', type_name: 'INT' }],
        [['deals', '1']],
      ),
    }
  }
  const service = createEnterprise({ fetchImpl })
  const connected = await service.handle('POST', '/connect', {
    host: 'adb-1.cloud.databricks.com',
    token: 'dapi-secret-token',
    warehouseId: 'wh-1',
    catalog: 'main',
    schema: 'retail',
  })
  assert.equal(connected.body.connected, true)
  assert.equal(connected.body.mode, 'session')
  assert.equal(JSON.stringify(connected.body).includes('dapi-secret-token'), false)
  const tables = await service.handle('GET', '/tables')
  assert.ok(tables.body.tables.some((item) => item.name === 'deals' && item.origin === 'warehouse'))
  const profile = await service.handle('POST', '/profile', { table: 'deals' })
  assert.equal(profile.body.origin, 'warehouse')
  assert.equal(profile.body.qualified, '`main`.`retail`.`deals`')
  assert.equal(profile.body.source, 'warehouse:deals')
})

test('certification keeps high confidence metrics and drops a hidden one', () => {
  const model = discoverSource('orders')
  const states = certificationState(model)
  states.quantity = 'hidden'
  const certified = applyCertification(model, states)
  assert.equal(certified.measures.some((item) => item.column === 'amount'), true)
  assert.equal(certified.measures.some((item) => item.column === 'quantity'), false)
  assert.equal(certified.kpis.some((item) => item.measureId === 'quantity'), false)
})
