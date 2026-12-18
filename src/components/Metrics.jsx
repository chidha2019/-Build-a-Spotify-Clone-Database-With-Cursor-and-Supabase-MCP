import { useMemo, useState } from 'react'
import { Sigma, X } from 'lucide-react'
import { DISCOVER_SOURCES, discoverSource } from '../engine/discover.js'

export function Metrics({ onClose, onBuild }) {
  const [source, setSource] = useState('sales')
  const model = useMemo(() => discoverSource(source), [source])
  const active = DISCOVER_SOURCES.find((item) => item.id === source)
  return (
    <div className="metrics-layer">
      <button type="button" className="metrics-backdrop" aria-label="Close metrics" onClick={onClose} />
      <aside className="metrics">
        <header>
          <div>
            <strong>Metric generator</strong>
            <em>{model.rowCount.toLocaleString('en-US')} rows in {active.title}</em>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </header>
        <p className="metrics-lead">
          Metrics come from the columns. An amount becomes a sum. Two compatible amounts become a ratio. A status becomes a rate. An identifier is counted, never summed.
        </p>
        <div className="metrics-sources">
          {DISCOVER_SOURCES.map((item) => (
            <button key={item.id} type="button" className={item.id === source ? 'on' : ''} onClick={() => setSource(item.id)}>
              <span>{item.title}</span>
              <small>{item.detail}</small>
            </button>
          ))}
        </div>
        <div className="metrics-scroll">
          <MetricGroup title="KPIs" items={model.kpis.map((item) => ({
            id: `${item.visual}-${item.measureId}`,
            name: item.name,
            expression: item.expression,
            confidence: item.confidence,
            reason: item.visual === 'gauge' ? 'Compared with the target column on this table.' : 'Shown as a card on the generated page.',
          }))} />
          <MetricGroup title="Measures" items={model.measures} />
          <MetricGroup title="Dimensions" items={model.dimensions.map((item) => ({
            ...item,
            expression: item.time ? 'Time' : item.status ? 'Status' : item.grain === 'detail' ? 'Detail' : 'Category',
          }))} />
          {model.skipped.length > 0 && (
            <section>
              <h3>Left out</h3>
              {model.skipped.map((item) => (
                <article key={item.column} className="metric-row">
                  <div>
                    <strong>{item.name}</strong>
                    <span>{item.reason}</span>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
        <footer>
          <button type="button" className="metrics-build" onClick={() => onBuild(model)}>
            <Sigma size={15} />
            Build a page from {active.title}
          </button>
        </footer>
      </aside>
    </div>
  )
}

function MetricGroup({ title, items }) {
  if (!items.length) return null
  return (
    <section>
      <h3>{title}</h3>
      {items.map((item) => (
        <article key={item.id} className="metric-row">
          <div>
            <strong>{item.name}</strong>
            <code>{item.expression}</code>
            <span>{item.reason}</span>
          </div>
          <em className={item.matched ? 'matched' : item.confidence}>{item.matched ? 'In the model' : item.confidence === 'high' ? 'High' : 'Review'}</em>
        </article>
      ))}
    </section>
  )
}
