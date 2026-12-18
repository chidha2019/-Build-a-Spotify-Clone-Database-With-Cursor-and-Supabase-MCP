import {
  BetweenVerticalEnd,
  ChartArea,
  ChartBar,
  ChartColumn,
  ChartLine,
  ChartNoAxesCombined,
  ChartPie,
  ChartScatter,
  CreditCard,
  Filter,
  Gauge,
  LayoutGrid,
  ListFilter,
  Percent,
  Table2,
  Target,
  Waves,
} from 'lucide-react'

const ICONS = {
  column: ChartColumn,
  stackedColumn: ChartColumn,
  hundredColumn: Percent,
  bar: ChartBar,
  stackedBar: ChartBar,
  hundredBar: Percent,
  line: ChartLine,
  area: ChartArea,
  combo: ChartNoAxesCombined,
  ribbon: Waves,
  waterfall: BetweenVerticalEnd,
  donut: ChartPie,
  treemap: LayoutGrid,
  funnel: Filter,
  scatter: ChartScatter,
  gauge: Gauge,
  card: CreditCard,
  kpi: Target,
  matrix: Table2,
  slicer: ListFilter,
}

export function VisualIcon({ type, size = 16 }) {
  const Icon = ICONS[type] || ChartColumn
  return <Icon size={size} strokeWidth={1.75} />
}
