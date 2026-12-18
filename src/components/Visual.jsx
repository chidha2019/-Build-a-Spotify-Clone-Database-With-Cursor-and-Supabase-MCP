import { useMemo } from 'react'
import { BarChart3 } from 'lucide-react'
import { dimensionName } from '../model/fields.js'
import { rowsFor } from '../engine/discover.js'
import { buildVisualData, optionsFor } from '../engine/query.js'
import { CartesianChart } from '../charts/Cartesian.jsx'
import { DonutChart, FunnelChart, GaugeChart } from '../charts/Radial.jsx'
import { ScatterChart, TreemapChart } from '../charts/Distribution.jsx'
import { CardVisual, MatrixVisual, SlicerVisual } from '../charts/Blocks.jsx'

export function Visual({ tile, page, onPick, onSlicer, onClearSlicer }) {
  const rows = useMemo(() => rowsFor(page.source), [page.source, page.lineage?.refreshed])
  const data = useMemo(
    () => buildVisualData(rows, tile, page),
    [rows, tile.type, tile.wells, tile.format, page.slicers, page.cross],
  )
  if (tile.type === 'slicer') {
    const field = tile.wells.field
    if (!field) return <EmptyVisual title="Choose a field" text="Drag a dimension onto Field." />
    const options = optionsFor(rows, field, page.slicers)
    return (
      <SlicerVisual
        fieldName={dimensionName(field)}
        options={options}
        selected={page.slicers?.[field] ?? null}
        onToggle={(value, all) => onSlicer(field, value, all)}
        onClear={() => onClearSlicer(field)}
      />
    )
  }
  if (data.empty) {
    return <EmptyVisual title={data.missing ? `Add ${data.missing}` : 'No data'} text={data.missing ? 'Drag a field onto this visual.' : 'The current filters hide every row.'} />
  }
  const pickCategory = (value, event) => {
    const field = tile.wells.axis || tile.wells.group || tile.wells.rows || tile.wells.details
    if (field) onPick(field, value, event)
  }
  const pickSeries = (value, event) => {
    if (tile.wells.legend) onPick(tile.wells.legend, value, event)
  }
  if (tile.type === 'card') return <CardVisual data={data} />
  if (tile.type === 'kpi') return <CardVisual data={data} kpi />
  if (tile.type === 'donut') return <DonutChart data={data} showLegend={tile.format.showLegend} onPick={pickCategory} />
  if (tile.type === 'funnel') return <FunnelChart data={data} onPick={pickCategory} />
  if (tile.type === 'gauge') return <GaugeChart data={data} />
  if (tile.type === 'treemap') return <TreemapChart data={data} onPick={pickCategory} />
  if (tile.type === 'scatter') return <ScatterChart data={data} onPick={pickCategory} />
  if (tile.type === 'matrix') return <MatrixVisual data={data} onPick={pickCategory} />
  return (
    <CartesianChart
      data={data}
      showLabels={tile.format.showLabels}
      showLegend={tile.format.showLegend}
      showAverage={tile.format.showAverage}
      onPickCategory={pickCategory}
      onPickSeries={pickSeries}
    />
  )
}

export function EmptyVisual({ title, text }) {
  return (
    <div className="empty-visual">
      <BarChart3 size={28} />
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  )
}
