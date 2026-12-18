import test from 'node:test'
import assert from 'node:assert/strict'
import { publishDiscovered } from '../model/fields.js'
import { aggregate, buildVisualData } from './query.js'
import { discoverModel, discoverSource, exampleOrders, starterTiles } from './discover.js'

test('sales columns become sums and ratios, and dead columns are skipped', () => {
  const model = discoverSource('sales')
  const revenue = model.measures.find((item) => item.id === 'revenue')
  const margin = model.measures.find((item) => item.id === 'margin')
  const average = model.measures.find((item) => item.num === 'revenue' && item.den === 'orders')
  assert.equal(revenue.expression, 'SUM(revenue)')
  assert.equal(revenue.matched, true)
  assert.equal(margin.agg, 'ratio')
  assert.equal(margin.matched, true)
  assert.equal(average.id, 'avgOrder')
  assert.equal(model.measures.some((item) => item.column === 'pipelineValue'), false)
  assert.equal(model.dimensions.some((item) => item.id === 'year' && item.time), true)
  assert.equal(model.measures.some((item) => item.column === 'year'), false)
  assert.ok(model.kpis.some((item) => item.visual === 'gauge' && item.targetId === 'target'))
})

test('pipeline proposes a closed rate that matches win rate', () => {
  const model = discoverSource('pipeline')
  const win = model.measures.find((item) => item.id === 'winRate')
  assert.ok(win)
  assert.equal(win.agg, 'share')
  assert.equal(win.equals, 'Closed')
  assert.equal(win.weight, 'pipelineCount')
  assert.equal(model.dimensions.find((item) => item.id === 'stage').status, true)
})

test('a differently shaped table never sums its identifiers', () => {
  const model = discoverSource('orders')
  const amount = model.measures.find((item) => item.column === 'amount' && item.agg === 'sum')
  const customers = model.measures.find((item) => item.agg === 'countDistinct' && item.column === 'customer_id')
  const orders = model.measures.find((item) => item.agg === 'countDistinct' && item.column === 'order_id')
  const average = model.measures.find((item) => item.agg === 'ratio')
  const paid = model.measures.find((item) => item.equals === 'paid')
  assert.equal(amount.expression, 'SUM(amount)')
  assert.equal(amount.format, 'currency')
  assert.ok(customers)
  assert.ok(orders)
  assert.equal(model.measures.some((item) => item.agg === 'sum' && item.column === 'order_id'), false)
  assert.equal(average.num, 'amount')
  assert.equal(average.den, 'quantity')
  assert.equal(paid.weight, null)
  assert.equal(model.dimensions.find((item) => item.id === 'order_date').time, true)
})

test('a numeric year stays a dimension', () => {
  const model = discoverModel([
    { fiscal_year: 2024, region: 'North', revenue: 10 },
    { fiscal_year: 2025, region: 'North', revenue: 12 },
    { fiscal_year: 2024, region: 'South', revenue: 8 },
    { fiscal_year: 2025, region: 'South', revenue: 9 },
  ], { table: 'yearly', title: 'Yearly' })
  assert.equal(model.dimensions.find((item) => item.id === 'fiscal_year').time, true)
  assert.equal(model.measures.some((item) => item.column === 'fiscal_year'), false)
  assert.equal(model.skipped.some((item) => item.column === 'fiscal_year'), true)
})

test('a stored rate is not summed', () => {
  const model = discoverModel([
    { region: 'North', revenue: 10, margin_rate: 0.2 },
    { region: 'South', revenue: 14, margin_rate: 0.4 },
  ], { table: 'rates', title: 'Rates' })
  assert.equal(model.measures.some((item) => item.column === 'margin_rate'), false)
  assert.equal(model.skipped.some((item) => item.column === 'margin_rate'), true)
})

test('discovered orders metrics render a page', () => {
  const model = discoverSource('orders')
  publishDiscovered([model])
  const tiles = starterTiles(model)
  assert.ok(tiles.length >= 4)
  const page = { slicers: {}, cross: [], source: 'orders' }
  tiles.forEach((tile) => {
    const data = buildVisualData(exampleOrders(), tile, page)
    assert.equal(data.empty, false, tile.title)
  })
  assert.ok(aggregate(exampleOrders(), 'amount') > 0)
})
