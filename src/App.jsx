import { useEffect, useMemo, useState } from 'react'
import { ChartColumn, Eye, FolderOpen, Pencil, Plus, RefreshCw, RotateCcw, ShieldCheck, Sigma, Sparkles, X } from 'lucide-react'
import { dimensionName, publishDiscovered } from './model/fields.js'
import { planDashboard } from './engine/agent.js'
import { discoverSource, registerRows } from './engine/discover.js'
import { critiqueSummary, reviewPublication } from './engine/critic.js'
import { presetPages } from './engine/presets.js'
import { smartDrop, uid } from './engine/layout.js'
import { Canvas } from './components/Canvas.jsx'
import { FilterPane } from './components/FilterPane.jsx'
import { Inspector } from './components/Inspector.jsx'
import { Metrics } from './components/Metrics.jsx'
import { ClaimsApp } from './claims/ClaimsApp.jsx'

const STORAGE_KEY = 'report-studio-v1'

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!parsed?.pages?.length) return null
    const sources = [...new Set(parsed.pages.map((item) => item.source).filter((source) => ['sales', 'pipeline', 'orders'].includes(source)))]
    if (sources.length) publishDiscovered(sources.map((source) => discoverSource(source)))
    return parsed
  } catch {
    return null
  }
}

function uniqueName(name, pages) {
  const names = new Set(pages.map((page) => page.name))
  if (!names.has(name)) return name
  let index = 2
  while (names.has(`${name} ${index}`)) index += 1
  return `${name} ${index}`
}

function wait(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms) })
}

export default function App() {
  const stored = useMemo(() => loadState(), [])
  const [pages, setPages] = useState(stored?.pages || presetPages())
  const [activeId, setActiveId] = useState(stored?.activeId || 'executive')
  const [mode, setMode] = useState('view')
  const [selectedId, setSelectedId] = useState(null)
  const [pane, setPane] = useState('build')
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(() => window.matchMedia('(min-width: 961px)').matches)
  const [messages, setMessages] = useState([])
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState('')
  const [runId, setRunId] = useState(0)
  const [metricsOpen, setMetricsOpen] = useState(false)
  const [surface, setSurface] = useState('reports')

  const page = pages.find((item) => item.id === activeId) || pages[0]
  const selected = page?.tiles.find((tile) => tile.id === selectedId) || null

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ pages, activeId: page?.id }))
  }, [pages, page?.id])

  useEffect(() => {
    function onKey(event) {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      const tag = event.target.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (mode === 'edit' && selectedId) {
        event.preventDefault()
        removeTile(selectedId)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function buildFromModel(model, meta = {}, prepared) {
    const source = meta.source || model.table
    if (meta.rows) registerRows(source, meta.rows)
    const qualified = meta.qualified || `sample.retail.${model.table}`
    const review = prepared || reviewPublication(model, qualified)
    const others = [...new Set(pages.map((item) => item.source).filter((item) => item && item !== source && ['sales', 'pipeline', 'orders'].includes(item)))]
    publishDiscovered([...others.map((item) => discoverSource(item)), review.model])
    const id = uid('p')
    const name = uniqueName(`${review.model.title} metrics`, pages)
    setPages((current) => [...current, {
      id,
      name,
      tiles: review.tiles,
      slicers: {},
      cross: [],
      source,
      filters: review.model.filters,
      critique: { open: review.open, resolved: review.resolved },
      lineage: {
        table: review.model.title,
        qualified,
        origin: meta.origin || 'sample',
        refreshed: meta.refreshed,
        certified: review.model.measures.length,
      },
    }])
    setActiveId(id)
    setSelectedId(null)
    setMode('view')
    setInspectorOpen(false)
    setMetricsOpen(false)
  }

  async function refreshLineage() {
    if (!page?.source) return
    const body = page.source.startsWith('warehouse:')
      ? { table: page.source.slice('warehouse:'.length) }
      : { source: page.source }
    const response = await fetch('/api/enterprise/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const payload = await response.json()
    if (!response.ok) return
    if (payload.rows) registerRows(payload.source, payload.rows)
    updatePage((item) => ({
      ...item,
      lineage: { ...item.lineage, qualified: payload.qualified, refreshed: payload.refreshed, origin: payload.origin },
    }))
  }

  function updatePage(recipe) {
    setPages((current) => current.map((item) => (item.id === page.id ? recipe(item) : item)))
  }

  function removeTile(id) {
    updatePage((item) => ({ ...item, tiles: item.tiles.filter((tile) => tile.id !== id) }))
    if (selectedId === id) setSelectedId(null)
  }

  function toggleCross(field, value, event) {
    updatePage((item) => {
      const current = item.cross.find((entry) => entry.field === field)
      const multi = event.metaKey || event.ctrlKey || event.shiftKey
      let cross
      if (multi) {
        if (!current) cross = [...item.cross, { field, values: [value] }]
        else {
          const values = current.values.includes(value)
            ? current.values.filter((entry) => entry !== value)
            : [...current.values, value]
          cross = values.length
            ? item.cross.map((entry) => (entry.field === field ? { ...entry, values } : entry))
            : item.cross.filter((entry) => entry.field !== field)
        }
      } else if (current?.values.length === 1 && current.values[0] === value) {
        cross = item.cross.filter((entry) => entry.field !== field)
      } else {
        cross = [...item.cross.filter((entry) => entry.field !== field), { field, values: [value] }]
      }
      return { ...item, cross }
    })
  }

  function toggleSlicer(field, value, options) {
    updatePage((item) => {
      const current = item.slicers[field] ?? null
      const selected = current == null ? options : current
      const next = selected.includes(value)
        ? selected.filter((entry) => entry !== value)
        : [...selected, value]
      const normalized = next.length === options.length ? null : next
      return { ...item, slicers: { ...item.slicers, [field]: normalized } }
    })
  }

  async function generate(prompt) {
    const text = prompt.trim()
    if (!text || busy) return
    const token = runId + 1
    setRunId(token)
    setBusy(true)
    setInspectorOpen(true)
    setPane('copilot')
    setMode('view')
    const plan = planDashboard(text)
    const userId = uid('m')
    const agentId = uid('m')
    setMessages((current) => [
      ...current,
      { id: userId, role: 'user', text },
      { id: agentId, role: 'agent', steps: plan.trace.map((step) => ({ ...step, done: false })), summary: '' },
    ])
    for (let index = 0; index < plan.trace.length; index += 1) {
      await wait(280)
      setMessages((current) => current.map((message) => {
        if (message.id !== agentId) return message
        return {
          ...message,
          steps: message.steps.map((step, stepIndex) => (stepIndex <= index ? { ...step, done: true } : step)),
          summary: index === plan.trace.length - 1 ? plan.summary : '',
        }
      }))
    }
    const id = uid('p')
    setPages((current) => [
      ...current,
      {
        id,
        name: uniqueName(plan.name, current),
        tiles: plan.tiles,
        slicers: {},
        cross: [],
        critique: plan.critique,
      },
    ])
    setActiveId(id)
    setSelectedId(null)
    setBusy(false)
  }

  function reset() {
    localStorage.removeItem(STORAGE_KEY)
    const fresh = presetPages()
    setPages(fresh)
    setActiveId(fresh[0].id)
    setSelectedId(null)
    setMessages([])
    setMode('view')
  }

  const chips = [
    ...Object.entries(page?.slicers || {}).filter(([, values]) => values && values.length).map(([field, values]) => ({
      key: `s-${field}`,
      label: `${dimensionName(field)}: ${values.join(', ')}`,
      clear: () => updatePage((item) => ({ ...item, slicers: { ...item.slicers, [field]: null } })),
    })),
    ...(page?.cross || []).map((entry) => ({
      key: `c-${entry.field}`,
      label: `${dimensionName(entry.field)}: ${entry.values.join(', ')}`,
      clear: () => updatePage((item) => ({ ...item, cross: item.cross.filter((cross) => cross.field !== entry.field) })),
    })),
  ]

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><ChartColumn size={16} /></span>
          <span className="brand-text">
            <strong>Report Studio</strong>
            <em>Sample retail model</em>
          </span>
        </div>
        <form
          className="ask"
          onSubmit={(event) => {
            event.preventDefault()
            const prompt = ask.trim()
            if (!prompt) return
            setAsk('')
            generate(prompt)
          }}
        >
          <Sparkles size={16} />
          <input
            value={ask}
            onChange={(event) => setAsk(event.target.value)}
            placeholder="Describe the dashboard you need"
            aria-label="Describe the dashboard you need"
          />
          <button type="submit" disabled={busy || !ask.trim()}>Generate</button>
        </form>
        <div className="top-actions">
          <button type="button" className={mode === 'view' ? 'on' : ''} onClick={() => { setMode('view'); setInspectorOpen(false) }}>
            <Eye size={15} /> View
          </button>
          <button type="button" className={mode === 'edit' ? 'on' : ''} onClick={() => { setMode('edit'); setInspectorOpen(true); setPane('build') }}>
            <Pencil size={15} /> Edit
          </button>
          <button type="button" className={metricsOpen ? 'on' : ''} onClick={() => setMetricsOpen(true)}>
            <Sigma size={15} /> Metrics
          </button>
          <button type="button" className={surface === 'claims' ? 'on' : ''} onClick={() => setSurface((current) => (current === 'claims' ? 'reports' : 'claims'))}>
            <FolderOpen size={15} /> Claims
          </button>
          <button type="button" onClick={reset}><RotateCcw size={15} /> Reset</button>
        </div>
      </header>
      {surface === 'claims' ? <ClaimsApp /> : (
      <>
      <div className="tabs" role="tablist">
        {pages.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`tab ${item.id === page?.id ? 'active' : ''}`}
            onClick={() => { setActiveId(item.id); setSelectedId(null) }}
          >
            <span>{item.name}</span>
            {pages.length > 1 && (
              <X
                size={12}
                onClick={(event) => {
                  event.stopPropagation()
                  const next = pages.filter((entry) => entry.id !== item.id)
                  setPages(next)
                  if (item.id === page?.id) setActiveId(next[0].id)
                }}
              />
            )}
          </button>
        ))}
        <button
          type="button"
          className="tab add"
          onClick={() => {
            const id = uid('p')
            setPages((current) => [...current, { id, name: `Page ${current.length + 1}`, tiles: [], slicers: {}, cross: [] }])
            setActiveId(id)
            setMode('edit')
            setInspectorOpen(true)
            setSelectedId(null)
          }}
        >
          <Plus size={14} />
        </button>
      </div>
      <div className="workspace">
        <FilterPane
          slicers={page?.slicers || {}}
          source={page?.source}
          fields={page?.filters}
          note={page?.lineage ? `Certified metrics from ${page.lineage.qualified}. Selections apply to every visual on this page.` : undefined}
          collapsed={!filtersOpen}
          onToggleCollapsed={() => setFiltersOpen((open) => !open)}
          onToggle={toggleSlicer}
          onClearField={(field) => updatePage((item) => ({ ...item, slicers: { ...item.slicers, [field]: null } }))}
          onClearAll={() => updatePage((item) => ({ ...item, slicers: {}, cross: [] }))}
        />
        <main className="report">
          {page?.critique && (
            <div className="critique">
              <strong><ShieldCheck size={14} /> {critiqueSummary(page.critique)}</strong>
              {(page.critique.resolved || []).map((item) => <span key={item.id} className="resolved">{item.message}</span>)}
              {(page.critique.open || []).map((item) => <span key={item.id} className={item.severity === 'open' ? 'open' : 'block'}>{item.message}</span>)}
            </div>
          )}
          {page?.lineage && (
            <div className="lineage">
              <span>{page.lineage.qualified}</span>
              <span>{page.lineage.certified} certified metrics</span>
              <span>{page.lineage.origin === 'warehouse' ? 'Warehouse sample' : 'Sample catalog'}</span>
              <button type="button" onClick={refreshLineage}><RefreshCw size={13} /> Refresh</button>
            </div>
          )}
          {chips.length > 0 && (
            <div className="chips">
              {chips.map((chip) => (
                <button key={chip.key} type="button" className="chip" onClick={chip.clear}>
                  {chip.label}
                  <X size={12} />
                </button>
              ))}
            </div>
          )}
          {page && (
            <Canvas
              page={page}
              edit={mode === 'edit'}
              selectedId={selectedId}
              onSelect={(id) => { setSelectedId(id); if (mode === 'edit') setInspectorOpen(true) }}
              onLayout={(next) => {
                updatePage((item) => {
                  let changed = false
                  const tiles = item.tiles.map((tile) => {
                    const layout = next.find((entry) => entry.i === tile.id)
                    if (!layout) return tile
                    if (layout.x === tile.x && layout.y === tile.y && layout.w === tile.w && layout.h === tile.h) return tile
                    changed = true
                    return { ...tile, x: layout.x, y: layout.y, w: layout.w, h: layout.h }
                  })
                  return changed ? { ...item, tiles } : item
                })
              }}
              onRemove={removeTile}
              onCreate={(tile) => {
                updatePage((item) => ({ ...item, tiles: [...item.tiles, tile] }))
                setSelectedId(tile.id)
                setPane('build')
              }}
              onFieldDrop={(id, fieldId) => {
                updatePage((item) => ({
                  ...item,
                  tiles: item.tiles.map((tile) => (tile.id === id ? smartDrop(tile, fieldId) : tile)),
                }))
                setSelectedId(id)
              }}
              onPick={toggleCross}
              onSlicer={toggleSlicer}
              onClearSlicer={(field) => updatePage((item) => ({ ...item, slicers: { ...item.slicers, [field]: null } }))}
            />
          )}
        </main>
        {(mode === 'edit' || inspectorOpen) && (
          <Inspector
            tile={selected}
            tab={pane}
            onTab={setPane}
            onChangeTile={(next) => updatePage((item) => ({
              ...item,
              tiles: item.tiles.map((tile) => (tile.id === next.id ? next : tile)),
            }))}
            messages={messages}
            busy={busy}
            onPrompt={generate}
          />
        )}
      </div>
      {metricsOpen && <Metrics onClose={() => setMetricsOpen(false)} onBuild={buildFromModel} />}
      </>
      )}
    </div>
  )
}
