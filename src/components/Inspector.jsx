import { useState } from 'react'
import { Check, Database, Hash, Sigma, X } from 'lucide-react'
import { MEASURES, allDimensions, allMeasures, getField } from '../model/fields.js'
import { VISUAL_CATALOG, WELL_LABELS, assignWell, changeType, clearWell } from '../engine/layout.js'
import { VisualIcon } from './icons.jsx'
import { Copilot } from './Copilot.jsx'

export function Inspector({
  tile,
  tab,
  onTab,
  onChangeTile,
  messages,
  busy,
  onPrompt,
}) {
  return (
    <aside className="inspector">
      <div className="pane-tabs" role="tablist">
        <button type="button" className={tab === 'build' ? 'on' : ''} onClick={() => onTab('build')}>Build</button>
        <button type="button" className={tab === 'format' ? 'on' : ''} onClick={() => onTab('format')}>Format</button>
        <button type="button" className={tab === 'copilot' ? 'on' : ''} onClick={() => onTab('copilot')}>Copilot</button>
      </div>
      {tab === 'copilot' && <Copilot messages={messages} busy={busy} onPrompt={onPrompt} />}
      {tab === 'build' && (
        <div className="pane-scroll">
          {tile && (
            <section>
              <h3>Fields</h3>
              {(WELL_LABELS[tile.type] || []).map(([well, label]) => (
                <Well
                  key={well}
                  well={well}
                  label={label}
                  tile={tile}
                  onAssign={(fieldId) => onChangeTile(assignWell(tile, well, fieldId))}
                  onClear={(fieldId) => onChangeTile(clearWell(tile, well, fieldId))}
                />
              ))}
            </section>
          )}
          <section>
            <h3>Visualizations</h3>
            <div className="gallery">
              {VISUAL_CATALOG.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  className={tile?.type === item.type ? 'on' : ''}
                  draggable
                  title={item.name}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', `visual:${item.type}`)
                    event.dataTransfer.effectAllowed = 'copy'
                  }}
                  onClick={() => {
                    if (tile) onChangeTile(changeType(tile, item.type))
                  }}
                >
                  <VisualIcon type={item.type} />
                  <span>{item.name}</span>
                </button>
              ))}
            </div>
          </section>
          <FieldList />
        </div>
      )}
      {tab === 'format' && (
        <div className="pane-scroll">
          {tile ? <Format tile={tile} onChangeTile={onChangeTile} /> : <p className="pane-empty">Select a visual to format it.</p>}
        </div>
      )}
    </aside>
  )
}

function Well({ well, label, tile, onAssign, onClear }) {
  const multi = well === 'values'
  const raw = multi ? tile.wells.values : tile.wells[well] ? [tile.wells[well]] : []
  return (
    <div
      className="well"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        const value = event.dataTransfer.getData('text/plain')
        if (!value.startsWith('field:')) return
        event.preventDefault()
        event.stopPropagation()
        onAssign(value.slice(6))
      }}
    >
      <span>{label}</span>
      <div className="well-chips">
        {raw.length === 0 && <em>Drop a field</em>}
        {raw.map((id) => (
          <button key={id} type="button" onClick={() => onClear(id)}>
            {getField(id)?.name || id}
            <X size={12} />
          </button>
        ))}
      </div>
    </div>
  )
}

function FieldList() {
  const [query, setQuery] = useState('')
  const text = query.trim().toLowerCase()
  const known = new Set(MEASURES.map((field) => field.id))
  const dimensions = allDimensions().filter((field) => field.name.toLowerCase().includes(text))
  const sales = allMeasures().filter((field) => field.dataset === 'sales' && field.name.toLowerCase().includes(text))
  const pipeline = allMeasures().filter((field) => field.dataset === 'pipeline' && field.name.toLowerCase().includes(text))
  const discovered = allMeasures().filter((field) => !known.has(field.id) && field.dataset !== 'sales' && field.dataset !== 'pipeline' && field.name.toLowerCase().includes(text))
  return (
    <section>
      <h3>Data</h3>
      <label className="search">
        <Database size={14} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search fields" aria-label="Search fields" />
      </label>
      <FieldGroup title="Dimensions" fields={dimensions} icon="dimension" />
      <FieldGroup title="Sales measures" fields={sales} icon="measure" />
      <FieldGroup title="Pipeline measures" fields={pipeline} icon="measure" />
      <FieldGroup title="Discovered measures" fields={discovered} icon="measure" />
    </section>
  )
}

function FieldGroup({ title, fields, icon }) {
  if (!fields.length) return null
  return (
    <div className="field-group">
      <span>{title}</span>
      {fields.map((field) => (
        <button
          key={field.id}
          type="button"
          className="field-row"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData('text/plain', `field:${field.id}`)
            event.dataTransfer.effectAllowed = 'copy'
          }}
        >
          {icon === 'measure' ? <Sigma size={13} /> : <Hash size={13} />}
          {field.name}
        </button>
      ))}
    </div>
  )
}

function Format({ tile, onChangeTile }) {
  function patch(format) {
    onChangeTile({ ...tile, format: { ...tile.format, ...format } })
  }
  function retitle(title) {
    onChangeTile({ ...tile, title, titleCustom: true })
  }
  const chart = !['card', 'kpi', 'slicer', 'gauge'].includes(tile.type)
  return (
    <div className="format-list">
      <label>
        Title
        <input value={tile.title} onChange={(event) => retitle(event.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={tile.format.showTitle} onChange={(event) => patch({ showTitle: event.target.checked })} />
        Show title
      </label>
      {chart && (
        <label className="check">
          <input type="checkbox" checked={tile.format.showLegend} onChange={(event) => patch({ showLegend: event.target.checked })} />
          Show legend
        </label>
      )}
      {chart && (
        <label className="check">
          <input type="checkbox" checked={tile.format.showLabels} onChange={(event) => patch({ showLabels: event.target.checked })} />
          Data labels
        </label>
      )}
      {['column', 'bar', 'line', 'area'].includes(tile.type) && (
        <label className="check">
          <input type="checkbox" checked={tile.format.showAverage} onChange={(event) => patch({ showAverage: event.target.checked })} />
          Average line
        </label>
      )}
      {chart && tile.type !== 'scatter' && (
        <label>
          Sort
          <select value={tile.format.sort} onChange={(event) => patch({ sort: event.target.value })}>
            <option value="auto">Auto</option>
            <option value="valueDesc">Value descending</option>
            <option value="valueAsc">Value ascending</option>
            <option value="chrono">Axis order</option>
            <option value="alpha">A to Z</option>
          </select>
        </label>
      )}
      {chart && tile.type !== 'scatter' && (
        <label>
          Top N
          <input
            type="number"
            min="0"
            max="24"
            value={tile.format.topN}
            onChange={(event) => patch({ topN: Math.max(0, Math.min(24, Number(event.target.value) || 0)) })}
          />
        </label>
      )}
      {tile.sql && (
        <label>
          Warehouse SQL
          <textarea name="sql" readOnly value={tile.sql} rows={4} />
        </label>
      )}
      <p className="format-hint"><Check size={14} /> Alt-click a legend item to hide that series.</p>
    </div>
  )
}
