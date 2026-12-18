import { ChevronLeft, ListFilter } from 'lucide-react'
import { FILTER_FIELDS, dimensionName } from '../model/fields.js'
import { rowsFor } from '../engine/discover.js'
import { optionsFor } from '../engine/query.js'

export function FilterPane({ slicers, collapsed, onToggleCollapsed, onToggle, onClearField, onClearAll, source, fields, note }) {
  const active = Object.values(slicers || {}).some((values) => values && values.length)
  return (
    <aside className={`filters ${collapsed ? 'collapsed' : ''}`}>
      <div className="filter-head">
        {!collapsed && <strong>Filters</strong>}
        <button type="button" aria-label={collapsed ? 'Show filters' : 'Hide filters'} onClick={onToggleCollapsed}>
          {collapsed ? <ListFilter size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>
      {!collapsed && (
        <div className="filter-body">
          <p className="filter-note">{note || 'Sample retail model. Selections apply to every visual on this page.'}</p>
          {active && (
            <button type="button" className="text-button" onClick={onClearAll}>Clear filters</button>
          )}
          {(fields?.length ? fields : FILTER_FIELDS).map((field) => {
            const options = optionsFor(source ? rowsFor(source) : rowsFor(), field, slicers)
            const selected = slicers?.[field] ?? null
            return (
              <section key={field} className="filter-group">
                <div className="filter-title">
                  <span>{dimensionName(field)}</span>
                  {selected && (
                    <button type="button" onClick={() => onClearField(field)}>Clear</button>
                  )}
                </div>
                <div className="check-list">
                  {options.map((option) => {
                    const checked = selected == null || selected.includes(option)
                    return (
                      <label key={option}>
                        <input type="checkbox" checked={checked} onChange={() => onToggle(field, option, options)} />
                        <span>{option}</span>
                      </label>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </aside>
  )
}
