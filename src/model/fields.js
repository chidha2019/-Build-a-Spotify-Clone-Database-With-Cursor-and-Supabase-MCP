export const DIMENSIONS = [
  { id: 'month', name: 'Month', kind: 'dimension', time: true },
  { id: 'quarter', name: 'Quarter', kind: 'dimension', time: true },
  { id: 'year', name: 'Year', kind: 'dimension', time: true },
  { id: 'category', name: 'Category', kind: 'dimension' },
  { id: 'subcategory', name: 'Subcategory', kind: 'dimension' },
  { id: 'product', name: 'Product', kind: 'dimension' },
  { id: 'region', name: 'Region', kind: 'dimension' },
  { id: 'country', name: 'Country', kind: 'dimension' },
  { id: 'segment', name: 'Segment', kind: 'dimension' },
  { id: 'channel', name: 'Channel', kind: 'dimension' },
  { id: 'salesperson', name: 'Salesperson', kind: 'dimension' },
  { id: 'stage', name: 'Stage', kind: 'dimension' },
]

export const MEASURES = [
  { id: 'revenue', name: 'Revenue', kind: 'measure', format: 'currency', agg: 'sum', dataset: 'sales' },
  { id: 'profit', name: 'Profit', kind: 'measure', format: 'currency', agg: 'sum', dataset: 'sales' },
  { id: 'cost', name: 'Cost', kind: 'measure', format: 'currency', agg: 'sum', dataset: 'sales' },
  { id: 'units', name: 'Units', kind: 'measure', format: 'number', agg: 'sum', dataset: 'sales' },
  { id: 'orders', name: 'Orders', kind: 'measure', format: 'number', agg: 'sum', dataset: 'sales' },
  { id: 'discount', name: 'Discount', kind: 'measure', format: 'currency', agg: 'sum', dataset: 'sales' },
  { id: 'target', name: 'Target', kind: 'measure', format: 'currency', agg: 'sum', dataset: 'sales' },
  { id: 'margin', name: 'Margin %', kind: 'measure', format: 'percent', agg: 'ratio', num: 'profit', den: 'revenue', dataset: 'sales' },
  { id: 'avgOrder', name: 'Avg Order', kind: 'measure', format: 'currency', agg: 'ratio', num: 'revenue', den: 'orders', dataset: 'sales' },
  { id: 'pipelineValue', name: 'Pipeline value', kind: 'measure', format: 'currency', agg: 'sum', dataset: 'pipeline' },
  { id: 'pipelineCount', name: 'Pipeline count', kind: 'measure', format: 'number', agg: 'sum', dataset: 'pipeline' },
  { id: 'winRate', name: 'Win rate', kind: 'measure', format: 'percent', agg: 'winRate', dataset: 'pipeline' },
]

export const STAGE_ORDER = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Closed']

export const FILTER_FIELDS = ['year', 'region', 'country', 'category', 'segment', 'channel']

export function getMeasure(id) {
  return MEASURES.find((measure) => measure.id === id) || null
}

export function getDimension(id) {
  return DIMENSIONS.find((dimension) => dimension.id === id) || null
}

export function getField(id) {
  return getMeasure(id) || getDimension(id)
}

export function measureName(id) {
  return getMeasure(id)?.name || ''
}

export function dimensionName(id) {
  return getDimension(id)?.name || ''
}
