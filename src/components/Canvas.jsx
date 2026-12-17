import { useEffect, useRef, useState } from 'react'
import GridLayout from 'react-grid-layout'
import { GripVertical, Trash2 } from 'lucide-react'
import { createVisual } from '../engine/layout.js'
import { Visual } from './Visual.jsx'

const ROW = 34
const MARGIN = 12
const PAD = 12

function pointToCell(px, py, width) {
  const inner = Math.max(1, width - PAD * 2)
  const column = (inner - MARGIN * 11) / 12
  const x = Math.floor((px - PAD) / (column + MARGIN))
  const y = Math.floor((py - PAD) / (ROW + MARGIN))
  return {
    x: Math.max(0, Math.min(11, Number.isFinite(x) ? x : 0)),
    y: Math.max(0, Number.isFinite(y) ? y : 0),
  }
}

export function Canvas({
  page,
  edit,
  selectedId,
  onSelect,
  onLayout,
  onRemove,
  onCreate,
  onFieldDrop,
  onPick,
  onSlicer,
  onClearSlicer,
}) {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const element = ref.current
    if (!element) return undefined
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    setWidth(element.clientWidth)
    return () => observer.disconnect()
  }, [])

  const layout = page.tiles.map((tile) => ({
    i: tile.id,
    x: tile.x,
    y: tile.y,
    w: tile.w,
    h: tile.h,
    minW: tile.type === 'card' || tile.type === 'kpi' ? 2 : 3,
    minH: tile.type === 'card' || tile.type === 'kpi' ? 3 : 5,
  }))

  function onDrop(event) {
    const raw = event.dataTransfer.getData('text/plain')
    if (!raw.startsWith('visual:') || !edit) return
    event.preventDefault()
    const type = raw.slice(7)
    const rect = event.currentTarget.getBoundingClientRect()
    const cell = pointToCell(event.clientX - rect.left, event.clientY - rect.top + event.currentTarget.scrollTop, width)
    const tile = createVisual(type, cell)
    if (cell.x + tile.w > 12) tile.x = Math.max(0, 12 - tile.w)
    onCreate(tile)
  }

  return (
    <div
      className={`canvas-scroll ${edit ? 'editing' : ''}`}
      ref={ref}
      onDragOver={(event) => {
        if (edit && event.dataTransfer.types.includes('text/plain')) event.preventDefault()
      }}
      onDrop={onDrop}
    >
      {!page.tiles.length && (
        <div className="empty-report">Drag a visual onto the page, or describe a dashboard in the box above.</div>
      )}
      {width > 0 && (
        <GridLayout
          className="report-grid"
          layout={layout}
          cols={12}
          rowHeight={ROW}
          width={width}
          margin={[MARGIN, MARGIN]}
          containerPadding={[PAD, PAD]}
          compactType="vertical"
          isDraggable={edit}
          isResizable={edit}
          draggableHandle=".tile-drag"
          draggableCancel=".tile-action,button,input,label,a"
          onLayoutChange={(next) => onLayout(next)}
        >
          {page.tiles.map((tile) => {
            const showTitle = tile.format.showTitle && tile.type !== 'card' && tile.type !== 'kpi' && tile.type !== 'slicer'
            return (
              <div key={tile.id}>
                <article
                  className={`tile ${selectedId === tile.id ? 'selected' : ''}`}
                  onMouseDown={() => onSelect(tile.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    const raw = event.dataTransfer.getData('text/plain')
                    if (!raw.startsWith('field:')) return
                    event.preventDefault()
                    event.stopPropagation()
                    onFieldDrop(tile.id, raw.slice(6))
                  }}
                >
                  {(edit || showTitle) && (
                    <div className="tile-bar">
                      <div className="tile-drag">
                        {edit && <GripVertical size={14} />}
                        {showTitle && <span className="tile-title">{tile.title}</span>}
                      </div>
                      {edit && (
                        <button type="button" className="tile-action" aria-label={`Remove ${tile.title}`} onClick={() => onRemove(tile.id)}>
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  )}
                  <div className="tile-body">
                    <Visual
                      tile={tile}
                      page={page}
                      onPick={onPick}
                      onSlicer={onSlicer}
                      onClearSlicer={onClearSlicer}
                    />
                  </div>
                </article>
              </div>
            )
          })}
        </GridLayout>
      )}
    </div>
  )
}
