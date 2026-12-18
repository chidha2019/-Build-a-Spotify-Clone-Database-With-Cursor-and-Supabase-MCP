import test from 'node:test'
import assert from 'node:assert/strict'
import { makeTile } from './layout.js'
import { planDashboard } from './agent.js'
import { applyCertification, certificationState, discoverSource } from './discover.js'
import { critiqueTiles, reviewPlan, reviewPublication } from './critic.js'

test('critic caps a product matrix and leaves an explicit top 5', () => {
  const plan = planDashboard('Top 5 products by revenue as a bar chart')
  const bar = plan.tiles.find((tile) => tile.type === 'bar')
  const matrix = plan.tiles.find((tile) => tile.type === 'matrix')
  assert.equal(bar.format.topN, 5)
  assert.equal(matrix.wells.rows, 'product')
  assert.equal(matrix.format.topN, 8)
  assert.ok(plan.critique.resolved.some((item) => item.mode === 'missing-topn' && item.status === 'resolved'))
  assert.equal(plan.critique.open.length, 0)
})

test('critic leaves salesperson, country, stage, and time uncapped', () => {
  const tiles = [
    makeTile({ type: 'bar', wells: { axis: 'salesperson', values: ['revenue'] } }),
    makeTile({ type: 'column', wells: { axis: 'country', values: ['revenue'] } }),
    makeTile({ type: 'column', wells: { axis: 'month', values: ['revenue'] } }),
    makeTile({ type: 'funnel', wells: { group: 'stage', values: ['pipelineValue'] } }),
  ]
  const review = reviewPlan(tiles)
  assert.equal(review.resolved.length, 0)
  assert.equal(review.open.length, 0)
  review.tiles.forEach((tile) => assert.equal(tile.format.topN, 0))
})

test('critic revises unsafe measures once and keeps a low-confidence metric for a person', () => {
  const model = {
    table: 'deals',
    title: 'Deals',
    dataset: 'any',
    columns: [
      { key: 'deal_id', role: 'identifier' },
      { key: 'region', role: 'dimension' },
      { key: 'amount', role: 'measure' },
      { key: 'margin_rate', role: 'rate' },
      { key: 'revenue', role: 'measure' },
      { key: 'pipelineValue', role: 'measure' },
    ],
    dimensions: [{ id: 'region', name: 'Region', grain: 'category' }],
    measures: [
      { id: 'deal_id', name: 'Deal Id', agg: 'sum', column: 'deal_id', format: 'number', expression: 'SUM(deal_id)', confidence: 'high', dataset: 'any' },
      { id: 'amount', name: 'Amount', agg: 'sum', column: 'amount', format: 'currency', expression: 'SUM(amount)', confidence: 'high', dataset: 'any' },
      { id: 'margin_rate', name: 'Margin Rate', agg: 'avg', column: 'margin_rate', format: 'percent', expression: 'AVG(margin_rate)', confidence: 'high', dataset: 'any' },
      { id: 'bad_ratio', name: 'Bad Ratio', agg: 'ratio', num: 'amount', den: 'deal_id', expression: 'SUM(amount) / SUM(deal_id)', confidence: 'high', dataset: 'any' },
      { id: 'revenue', name: 'Revenue', agg: 'sum', column: 'revenue', format: 'currency', expression: 'SUM(revenue)', confidence: 'high', dataset: 'sales' },
      { id: 'pipelineValue', name: 'Pipeline value', agg: 'sum', column: 'pipelineValue', format: 'currency', expression: 'SUM(pipelineValue)', confidence: 'high', dataset: 'pipeline' },
      { id: 'mix', name: 'Mix', agg: 'ratio', num: 'revenue', den: 'pipelineValue', expression: 'SUM(revenue) / SUM(pipelineValue)', confidence: 'high', dataset: 'sales' },
      { id: 'soft', name: 'Soft Amount', agg: 'sum', column: 'amount', format: 'currency', expression: 'AVG(amount)', confidence: 'medium', dataset: 'any' },
      { id: 'ghost', name: 'Ghost', agg: 'sum', column: 'ghost', format: 'number', expression: 'SUM(ghost)', confidence: 'high', dataset: 'any' },
    ],
    kpis: [
      { measureId: 'amount', name: 'Amount', visual: 'card' },
      { measureId: 'deal_id', name: 'Deal Id', visual: 'card' },
      { measureId: 'margin_rate', name: 'Margin Rate', visual: 'card' },
      { measureId: 'soft', name: 'Soft Amount', visual: 'card' },
    ],
    filters: ['region'],
  }
  const review = reviewPublication(model, 'sample.retail.deals')
  const distinct = review.model.measures.find((item) => item.id === 'deal_id')
  const soft = review.model.measures.find((item) => item.id === 'soft')
  assert.equal(distinct.agg, 'countDistinct')
  assert.match(distinct.name, /Distinct/)
  assert.match(distinct.expression, /COUNT\(DISTINCT/)
  assert.equal(review.model.measures.some((item) => item.id === 'margin_rate'), false)
  assert.equal(review.model.measures.some((item) => item.id === 'bad_ratio'), false)
  assert.equal(review.model.measures.some((item) => item.id === 'mix'), false)
  assert.equal(review.model.measures.some((item) => item.id === 'ghost'), false)
  assert.equal(soft.agg, 'sum')
  assert.match(soft.expression, /SUM\(/)
  assert.ok(review.open.some((item) => item.mode === 'needs-review' && item.target === 'soft' && item.status === 'open'))
  assert.ok(review.resolved.some((item) => item.mode === 'summed-identifier' && item.status === 'resolved'))
  assert.ok(review.resolved.some((item) => item.mode === 'averaged-rate'))
  assert.ok(review.resolved.some((item) => item.mode === 'ratio-grain'))
  assert.ok(review.resolved.some((item) => item.mode === 'ungrounded'))
  assert.ok(review.resolved.some((item) => item.mode === 'sql-mismatch' && item.target === 'soft'))
  review.tiles.forEach((tile) => assert.match(tile.sql, /`sample`\.`retail`\.`deals`/))
  assert.equal(review.model.kpis.some((item) => item.measureId === 'margin_rate'), false)
})

test('a certified orders page is cleared and a mismatched tile sql stays open', () => {
  const certified = applyCertification(discoverSource('orders'), certificationState(discoverSource('orders')))
  const review = reviewPublication(certified, 'sample.retail.orders')
  assert.equal(review.open.length, 0)
  assert.ok(review.tiles.length >= 4)
  assert.ok(review.tiles.every((tile) => tile.sql.includes('`orders`')))
  const tile = makeTile({ type: 'bar', wells: { axis: 'region', values: ['revenue'] } })
  tile.sql = 'SELECT 1'
  const flagged = critiqueTiles([tile], { dimensions: [{ id: 'region', grain: 'category' }] })
  assert.equal(flagged[0].mode, 'sql-mismatch')
  const kept = reviewPlan([tile])
  assert.ok(kept.open.some((item) => item.mode === 'sql-mismatch' && item.status === 'open'))
})

test('an executive draft is cleared without capping country or salesperson', () => {
  const plan = planDashboard('Build an executive overview of revenue and profit')
  assert.equal(plan.critique.open.length, 0)
  assert.equal(plan.critique.resolved.length, 0)
  assert.equal(plan.trace.find((step) => step.tool === 'critique').detail.includes('cleared'), true)
})
