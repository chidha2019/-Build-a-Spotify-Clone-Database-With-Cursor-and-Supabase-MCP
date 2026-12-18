import test from 'node:test'
import assert from 'node:assert/strict'
import { ROWS } from '../model/sample.js'
import { aggregate, buildVisualData } from './query.js'
import { planDashboard } from './agent.js'
import { presetPages } from './presets.js'
import { makeTile } from './layout.js'
import { squarify, niceDomain } from './geometry.js'

const page = { slicers: {}, cross: [] }

test('sales revenue sits in a company range', () => {
  const sales = ROWS.filter((row) => row.dataset === 'sales')
  const revenue = aggregate(sales, 'revenue')
  const profit = aggregate(sales, 'profit')
  const margin = aggregate(sales, 'margin')
  assert.ok(revenue > 50_000_000 && revenue < 2_000_000_000)
  assert.ok(profit > 0 && profit < revenue)
  assert.ok(margin > 0.08 && margin < 0.55)
})

test('year filter reduces revenue', () => {
  const sales = ROWS.filter((row) => row.dataset === 'sales')
  const all = aggregate(sales, 'revenue')
  const current = aggregate(sales.filter((row) => row.year === '2026'), 'revenue')
  assert.ok(current < all)
  assert.ok(current > all * 0.4)
})

test('preset pages render every visual', () => {
  const pages = presetPages()
  assert.equal(pages.length, 4)
  pages.forEach((preset) => {
    preset.tiles.forEach((tile) => {
      const data = buildVisualData(ROWS, tile, preset)
      assert.equal(data.empty, false, `${preset.name} / ${tile.title}`)
    })
  })
})

test('donut slices are categories', () => {
  const tile = makeTile({
    type: 'donut',
    w: 4,
    h: 8,
    wells: { group: 'category', values: ['revenue'] },
  })
  const data = buildVisualData(ROWS, tile, page)
  assert.equal(data.slices.length, 6)
  const total = data.slices.reduce((sum, slice) => sum + slice.value, 0)
  assert.ok(Math.abs(total - aggregate(ROWS.filter((row) => row.dataset === 'sales'), 'revenue')) / total < 0.001)
})

test('funnel keeps stage order', () => {
  const tile = makeTile({
    type: 'funnel',
    w: 5,
    h: 8,
    wells: { group: 'stage', values: ['pipelineValue'] },
  })
  const data = buildVisualData(ROWS, tile, page)
  assert.deepEqual(data.slices.map((slice) => slice.name), ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Closed'])
  assert.ok(data.slices[0].value > data.slices[4].value)
})

test('card uses the latest year', () => {
  const tile = makeTile({ type: 'card', w: 3, h: 4, wells: { values: ['revenue'] } })
  const data = buildVisualData(ROWS, tile, page)
  assert.equal(data.card.caption, '2026')
  assert.ok(data.card.spark.length >= 12)
  assert.ok(data.card.delta != null)
})

test('agent builds an executive page', () => {
  const plan = planDashboard('Build an executive overview of revenue and profit')
  assert.ok(plan.tiles.length >= 7)
  assert.equal(plan.trace.length, 6)
  assert.equal(plan.trace.some((step) => step.tool === 'critique'), true)
  plan.tiles.forEach((tile) => {
    assert.ok(tile.x >= 0 && tile.x + tile.w <= 12)
  })
})

test('agent builds a top products bar', () => {
  const plan = planDashboard('Top 5 products by revenue as a bar chart')
  const bar = plan.tiles.find((tile) => tile.type === 'bar')
  assert.ok(bar)
  assert.equal(bar.wells.axis, 'product')
  assert.equal(bar.format.topN, 5)
  assert.equal(bar.wells.values[0], 'revenue')
})

test('agent builds a pipeline funnel', () => {
  const plan = planDashboard('Pipeline conversion funnel by stage')
  assert.ok(plan.tiles.some((tile) => tile.type === 'funnel' && tile.wells.group === 'stage'))
})

test('squarify fills the bounds', () => {
  const rects = squarify(
    [
      { name: 'A', value: 50 },
      { name: 'B', value: 25 },
      { name: 'C', value: 15 },
      { name: 'D', value: 10 },
    ],
    { x: 0, y: 0, w: 200, h: 100 },
  )
  assert.equal(rects.length, 4)
  const area = rects.reduce((sum, rect) => sum + rect.w * rect.h, 0)
  assert.ok(Math.abs(area - 200 * 100) / 20000 < 0.02)
  rects.forEach((rect) => {
    assert.ok(rect.x >= -0.01 && rect.y >= -0.01)
    assert.ok(rect.x + rect.w <= 200.01)
    assert.ok(rect.y + rect.h <= 100.01)
  })
})

test('nice domain covers the data and zero', () => {
  const domain = niceDomain(0, 980000, 4)
  assert.ok(domain.min <= 0)
  assert.ok(domain.max >= 980000)
  assert.ok(domain.ticks.length >= 2)
})
