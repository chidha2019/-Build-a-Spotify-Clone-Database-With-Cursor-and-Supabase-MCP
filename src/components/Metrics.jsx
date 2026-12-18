import { useEffect, useMemo, useState } from 'react'
import { BadgeCheck, Database, Plug, ShieldCheck, Sigma, X } from 'lucide-react'
import { applyCertification, certificationState } from '../engine/discover.js'
import { critiqueSummary, reviewPublication } from '../engine/critic.js'
import { sqlExpression } from '../server/sql.js'

async function enterprise(path, body) {
  const response = await fetch(`/api/enterprise${path}`, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : undefined)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error || 'Request failed')
  return payload
}

export function Metrics({ onClose, onBuild }) {
  const [status, setStatus] = useState(null)
  const [tables, setTables] = useState([])
  const [selected, setSelected] = useState('orders')
  const [profile, setProfile] = useState(null)
  const [states, setStates] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ host: '', warehouseId: '', catalog: 'main', schema: 'retail', token: '' })

  useEffect(() => {
    let live = true
    enterprise('/status').then((next) => { if (live) setStatus(next) }).catch((reason) => { if (live) setError(reason.message) })
    enterprise('/tables').then((next) => { if (live) setTables(next.tables || []) }).catch(() => {})
    return () => { live = false }
  }, [status?.connected, status?.mode])

  useEffect(() => {
    let live = true
    setBusy(true)
    setError('')
    const table = tables.find((item) => item.name === selected)
    const body = table?.origin === 'warehouse' ? { table: table.name } : { source: selected }
    enterprise('/profile', body).then((next) => {
      if (!live) return
      setProfile(next)
      setStates(certificationState(next.model))
    }).catch((reason) => {
      if (live) setError(reason.message)
    }).finally(() => { if (live) setBusy(false) })
    return () => { live = false }
  }, [selected, tables])

  const certified = useMemo(() => (profile ? applyCertification(profile.model, states) : null), [profile, states])
  const review = useMemo(() => {
    if (!certified?.measures.length) return null
    return reviewPublication(certified, profile.qualified || `sample.retail.${certified.table}`)
  }, [certified, profile])

  function setField(name, value) {
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function connect(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const next = await enterprise('/connect', form)
      setStatus(next)
      setForm((current) => ({ ...current, token: '' }))
      const listed = await enterprise('/tables')
      setTables(listed.tables || [])
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }

  async function disconnect() {
    const next = await enterprise('/disconnect', {})
    setStatus(next)
    const listed = await enterprise('/tables')
    setTables(listed.tables || [])
    setSelected('orders')
  }

  function cycle(id, kind) {
    setStates((current) => {
      const order = kind === 'dimension' ? ['certified', 'hidden'] : ['certified', 'proposed', 'hidden']
      const index = order.indexOf(current[id] || 'proposed')
      return { ...current, [id]: order[(index + 1) % order.length] }
    })
  }

  return (
    <div className="metrics-layer">
      <button type="button" className="metrics-backdrop" aria-label="Close metrics" onClick={onClose} />
      <section className="studio">
        <header>
          <div>
            <strong>Enterprise catalog</strong>
            <em>{status?.connected ? `${status.host} · ${status.catalog || 'catalog'}.${status.schema || 'schema'}` : 'Sample catalog · warehouse not connected'}</em>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </header>
        <div className="studio-body">
          <div className="studio-sources">
            <h3>Tables</h3>
            {tables.map((table) => (
              <button key={`${table.origin}-${table.name}`} type="button" className={table.name === selected ? 'on' : ''} onClick={() => setSelected(table.name)}>
                <Database size={14} />
                <span>
                  <strong>{table.title}</strong>
                  <small>{table.detail}</small>
                </span>
              </button>
            ))}
            <h3>Warehouse</h3>
            {status?.connected ? (
              <div className="connect-card">
                <ShieldCheck size={16} />
                <div>
                  <strong>Connected</strong>
                  <span>{status.mode === 'env' ? 'Using the server environment' : 'Token is held in server memory'}</span>
                </div>
                {status.mode === 'session' && <button type="button" onClick={disconnect}>Disconnect</button>}
              </div>
            ) : (
              <form className="connect-form" onSubmit={connect}>
                <label>Host<input name="host" value={form.host} onChange={(event) => setField('host', event.target.value)} placeholder="adb-0000.cloud.databricks.com" autoComplete="off" /></label>
                <label>Warehouse id<input name="warehouseId" value={form.warehouseId} onChange={(event) => setField('warehouseId', event.target.value)} autoComplete="off" /></label>
                <label>Catalog<input name="catalog" value={form.catalog} onChange={(event) => setField('catalog', event.target.value)} autoComplete="off" /></label>
                <label>Schema<input name="schema" value={form.schema} onChange={(event) => setField('schema', event.target.value)} autoComplete="off" /></label>
                <label>Token<input name="token" type="password" value={form.token} onChange={(event) => setField('token', event.target.value)} autoComplete="off" /></label>
                <button type="submit" disabled={busy}><Plug size={14} /> Test and connect</button>
              </form>
            )}
            {status?.activity?.length > 0 && (
              <div className="activity">
                <h3>Warehouse activity</h3>
                {status.activity.slice(0, 4).map((item) => (
                  <code key={`${item.at}-${item.statement}`}>{item.ok ? 'OK' : 'Failed'} {item.statement}</code>
                ))}
              </div>
            )}
          </div>
          <div className="studio-metrics">
            <p>High-confidence metrics start certified. Hide a metric to keep it out of the page and the field list. The token never reaches the browser store.</p>
            {error && <p className="studio-error">{error}</p>}
            {busy && <p>Profiling the table.</p>}
            {profile && (
              <>
                <h3>Measures · {profile.qualified}</h3>
                {profile.model.measures.map((measure) => (
                  <article key={measure.id} className={`metric-row ${states[measure.id] || ''}`}>
                    <div>
                      <strong>{measure.name}</strong>
                      <code>{sqlExpression(measure)}</code>
                      <span>{measure.reason}</span>
                    </div>
                    <button type="button" className={states[measure.id] || 'proposed'} onClick={() => cycle(measure.id, 'measure')}>
                      {states[measure.id] === 'certified' ? 'Certified' : states[measure.id] === 'hidden' ? 'Hidden' : 'Proposed'}
                    </button>
                  </article>
                ))}
                <h3>Dimensions</h3>
                {profile.model.dimensions.map((dimension) => (
                  <article key={dimension.id} className={`metric-row ${states[dimension.id] || ''}`}>
                    <div>
                      <strong>{dimension.name}</strong>
                      <span>{dimension.reason}</span>
                    </div>
                    <button type="button" className={states[dimension.id] || 'certified'} onClick={() => cycle(dimension.id, 'dimension')}>
                      {states[dimension.id] === 'hidden' ? 'Hidden' : 'Certified'}
                    </button>
                  </article>
                ))}
              </>
            )}
          </div>
          <aside className="studio-publish">
            <BadgeCheck size={18} />
            <strong>{certified?.measures.length || 0} certified measures</strong>
            <span>{(review?.model.kpis || certified?.kpis || []).filter((item) => item.visual === 'card').map((item) => item.name).join(', ') || 'Certify a measure to publish a page.'}</span>
            <ul>
              {(review?.model.kpis || certified?.kpis || []).filter((item) => item.visual === 'card').map((item) => <li key={`${item.visual}-${item.measureId}`}>{item.name}</li>)}
            </ul>
            {review && (
              <div className="studio-critique">
                <strong><ShieldCheck size={14} /> {critiqueSummary(review)}</strong>
                {review.resolved.map((item) => <span key={item.id} className="resolved">{item.message}</span>)}
                {review.open.map((item) => <span key={item.id} className={item.severity === 'open' ? 'open' : 'block'}>{item.message}</span>)}
              </div>
            )}
            <button
              type="button"
              className="metrics-build"
              disabled={!certified?.measures.length || busy}
              onClick={() => onBuild(review?.model || certified, profile, review)}
            >
              <Sigma size={15} />
              Publish certified page
            </button>
          </aside>
        </div>
      </section>
    </div>
  )
}
