import { useEffect, useMemo, useState } from 'react'
import { BadgeCheck, Car, CircleDollarSign, ClipboardList, RotateCcw, Scale, Shield, TriangleAlert } from 'lucide-react'
import { formatFull } from '../engine/format.js'
import { METRICS, bookKpis, breachCount, claimIncurred, claimPaid, claimReserve, cycleDays, decideFinding, openLeakage, pendingApprovals, resolveApproval } from './book.js'
import { seedBook } from './sample.js'

const STORAGE_KEY = 'claims-app-v1'

function loadBook() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (parsed?.claims?.length) return parsed
  } catch {
    return seedBook()
  }
  return seedBook()
}

function money(value) {
  return formatFull(value, 'currency')
}

function metricValue(kpis, id) {
  if (id === 'incurred') return money(kpis.incurred)
  if (id === 'paid') return money(kpis.paid)
  if (id === 'reserve') return money(kpis.reserve)
  if (id === 'leakage') return money(kpis.leakage)
  if (id === 'cycle') return `${kpis.cycle} days`
  if (id === 'breaches') return String(kpis.breaches)
  return String(kpis.gates)
}

export function ClaimsApp() {
  const [book, setBook] = useState(loadBook)
  const [claimId, setClaimId] = useState(() => loadBook().claims.find((item) => item.status === 'Open')?.id || loadBook().claims[0].id)
  const [exposureId, setExposureId] = useState(null)
  const claim = book.claims.find((item) => item.id === claimId) || book.claims[0]
  const exposure = claim.exposures.find((item) => item.id === exposureId) || claim.exposures[0]
  const kpis = useMemo(() => bookKpis(book.claims, book.asOf), [book])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(book))
  }, [book])

  useEffect(() => {
    setExposureId(claim.exposures[0]?.id || null)
  }, [claim.id])

  function update(recipe) {
    setBook((current) => ({ ...current, claims: recipe(current.claims) }))
  }

  return (
    <section className="claims">
      <div className="claims-note">
        <Shield size={14} />
        <span>{book.notice}</span>
        <em>{book.catalog} · as of {book.asOf}</em>
        <button type="button" onClick={() => { const fresh = seedBook(); setBook(fresh); setClaimId(fresh.claims[0].id) }}>
          <RotateCcw size={13} /> Reset sample
        </button>
      </div>
      <div className="claims-kpis">
        {METRICS.map((metric) => (
          <article key={metric.id} title={metric.expression}>
            <span>{metric.name}</span>
            <strong>{metricValue(kpis, metric.id)}</strong>
            <em>{metric.expression}</em>
          </article>
        ))}
      </div>
      <div className="claims-body">
        <aside className="claims-queue">
          <h2>Claim file</h2>
          {book.claims.map((item) => (
            <button key={item.id} type="button" className={item.id === claim.id ? 'on' : ''} onClick={() => setClaimId(item.id)}>
              <strong>{item.number}</strong>
              <span>{item.title}</span>
              <small>{item.status} · {item.stage} · {pendingApprovals(item).length} {pendingApprovals(item).length === 1 ? 'gate' : 'gates'}</small>
            </button>
          ))}
        </aside>
        <div className="claims-file">
          <header>
            <div>
              <strong>{claim.number} · {claim.title}</strong>
              <span>{claim.insured} · {claim.vehicle} · {claim.coverage} · {claim.lossState}</span>
            </div>
            <div className="claims-facts">
              <span><Car size={14} /> Loss {claim.lossOn}</span>
              <span><ClipboardList size={14} /> {claim.adjuster}</span>
              <span><CircleDollarSign size={14} /> Incurred {money(claimIncurred(claim))}</span>
              <span><Scale size={14} /> {cycleDays(claim, book.asOf)} days</span>
            </div>
          </header>
          <div className="exposure-row">
            {claim.exposures.map((item) => (
              <button key={item.id} type="button" className={item.id === exposure.id ? 'on' : ''} onClick={() => setExposureId(item.id)}>
                <strong>{item.name}</strong>
                <span>{item.coverage} · deductible {money(item.deductible)}</span>
                <em>{item.reserves.map((reserve) => `${reserve.category} ${money(reserve.amount)}`).join(' · ')}</em>
              </button>
            ))}
          </div>
          <div className="claims-grid">
            <section>
              <h3>Estimate findings</h3>
              {claim.findings.filter((item) => item.exposureId === exposure.id).length === 0 && <p>No findings on this exposure.</p>}
              {claim.findings.filter((item) => item.exposureId === exposure.id).map((item) => (
                <article key={item.id} className="claim-row">
                  <div>
                    <strong>{item.rule} · {item.name}</strong>
                    <span>{money(item.amountAtIssue)} at issue · {item.severity}</span>
                  </div>
                  {item.decision ? <em className={item.decision}>{item.decision} {item.decidedOn}</em> : (
                    <div className="claim-actions">
                      <button type="button" onClick={() => update((claims) => decideFinding(claims, claim.id, item.id, 'accept', book.asOf))}>Accept</button>
                      <button type="button" className="ghost" onClick={() => update((claims) => decideFinding(claims, claim.id, item.id, 'reject', book.asOf))}>Reject</button>
                    </div>
                  )}
                </article>
              ))}
              <p className="metric-caption">Open leakage on this file {money(openLeakage(claim))}. Paid {money(claimPaid(claim))}. Reserve {money(claimReserve(claim))}.</p>
            </section>
            <section>
              <h3>Approval gates</h3>
              {claim.approvals.map((item) => (
                <article key={item.id} className="claim-row">
                  <div>
                    <strong>{item.gate} · {item.action}</strong>
                    <span>{item.detail}</span>
                  </div>
                  {item.decision === 'pending' ? (
                    <div className="claim-actions">
                      <button type="button" onClick={() => update((claims) => resolveApproval(claims, claim.id, item.id, 'approved', book.asOf))}>Approve</button>
                      <button type="button" className="ghost" onClick={() => update((claims) => resolveApproval(claims, claim.id, item.id, 'rejected', book.asOf))}>Reject</button>
                    </div>
                  ) : <em className={item.decision}>{item.decision} {item.decidedOn}</em>}
                </article>
              ))}
              {claim.fraud && (
                <p className="fraud-note"><TriangleAlert size={14} /> {claim.fraud}</p>
              )}
            </section>
            <section>
              <h3>Compliance</h3>
              {claim.compliance.map((item) => (
                <article key={item.id} className="claim-row">
                  <div>
                    <strong>{item.name}</strong>
                    <span>Due {item.dueOn}</span>
                  </div>
                  <em className={item.status}>{item.status.replace('_', ' ')}</em>
                </article>
              ))}
              <p className="metric-caption">{breachCount(claim)} breached on this file.</p>
            </section>
            <section>
              <h3>Timeline</h3>
              <ol className="claim-timeline">
                {claim.events.map((item) => (
                  <li key={item.id}><strong>{item.on}</strong> {item.text}</li>
                ))}
              </ol>
              {claim.letters.length > 0 && claim.letters.map((letter) => (
                <p key={letter.id} className="metric-caption"><BadgeCheck size={13} /> Shop letter {letter.status}. {letter.text}</p>
              ))}
            </section>
          </div>
        </div>
      </div>
    </section>
  )
}
