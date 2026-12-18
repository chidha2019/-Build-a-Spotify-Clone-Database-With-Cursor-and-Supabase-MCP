export const AS_OF = '2026-12-17'

export const METRICS = [
  { id: 'incurred', name: 'Net incurred', format: 'currency', expression: 'Posted payments + outstanding reserve − recoveries' },
  { id: 'paid', name: 'Paid', format: 'currency', expression: 'SUM(payment.amount) where status is posted' },
  { id: 'reserve', name: 'Outstanding reserve', format: 'currency', expression: 'Latest indemnity and expense reserve on each exposure' },
  { id: 'leakage', name: 'Open estimate leakage', format: 'currency', expression: 'SUM(finding.amount_at_issue) with no adjuster decision' },
  { id: 'cycle', name: 'Median cycle time', format: 'days', expression: 'Days from reported date to closed date, or to the as-of date' },
  { id: 'breaches', name: 'Breached deadlines', format: 'number', expression: 'COUNT(compliance_check) where status is breached' },
  { id: 'gates', name: 'Pending gates', format: 'number', expression: 'Approvals still waiting on a person (G1–G4)' },
]

export function daysBetween(start, end) {
  const a = Date.parse(`${String(start).slice(0, 10)}T00:00:00Z`)
  const b = Date.parse(`${String(end).slice(0, 10)}T00:00:00Z`)
  return Math.round((b - a) / 86400000)
}

export function claimPaid(claim) {
  return (claim.payments || []).filter((item) => item.status === 'posted').reduce((sum, item) => sum + item.amount, 0)
}

export function claimReserve(claim) {
  return (claim.exposures || []).reduce((sum, exposure) => sum + (exposure.reserves || []).reduce((inner, reserve) => inner + reserve.amount, 0), 0)
}

export function claimIncurred(claim) {
  return claimPaid(claim) + claimReserve(claim) - (claim.recoveries || 0)
}

export function openLeakage(claim) {
  return (claim.findings || []).filter((item) => !item.decision).reduce((sum, item) => sum + item.amountAtIssue, 0)
}

export function cycleDays(claim, asOf) {
  return daysBetween(claim.reportedOn, claim.closedOn || asOf)
}

export function pendingApprovals(claim) {
  return (claim.approvals || []).filter((item) => item.decision === 'pending')
}

export function breachCount(claim) {
  return (claim.compliance || []).filter((item) => item.status === 'breached').length
}

export function bookKpis(claims, asOf = AS_OF) {
  const cycles = claims.map((claim) => cycleDays(claim, asOf)).sort((a, b) => a - b)
  const mid = Math.floor(cycles.length / 2)
  const median = cycles.length === 0 ? 0 : cycles.length % 2 ? cycles[mid] : (cycles[mid - 1] + cycles[mid]) / 2
  return {
    openClaims: claims.filter((claim) => claim.status === 'Open').length,
    paid: claims.reduce((sum, claim) => sum + claimPaid(claim), 0),
    reserve: claims.reduce((sum, claim) => sum + claimReserve(claim), 0),
    incurred: claims.reduce((sum, claim) => sum + claimIncurred(claim), 0),
    leakage: claims.reduce((sum, claim) => sum + openLeakage(claim), 0),
    cycle: median,
    breaches: claims.reduce((sum, claim) => sum + breachCount(claim), 0),
    gates: claims.reduce((sum, claim) => sum + pendingApprovals(claim).length, 0),
  }
}

function replaceClaim(claims, claimId, recipe) {
  return claims.map((claim) => (claim.id === claimId ? recipe(claim) : claim))
}

export function decideFinding(claims, claimId, findingId, decision, asOf = AS_OF) {
  return replaceClaim(claims, claimId, (claim) => ({
    ...claim,
    findings: claim.findings.map((item) => (item.id === findingId ? { ...item, decision, decidedOn: asOf } : item)),
    events: [{ id: `ev-${findingId}-${decision}`, on: asOf, text: `${decision === 'accept' ? 'Accepted' : 'Rejected'} finding ${findingId}.` }, ...claim.events],
  }))
}

function drawReserve(exposure, amount) {
  let remaining = amount
  return {
    ...exposure,
    reserves: exposure.reserves.map((reserve) => {
      if (reserve.category !== 'indemnity' || remaining <= 0) return reserve
      const take = Math.min(reserve.amount, remaining)
      remaining -= take
      return { ...reserve, amount: reserve.amount - take }
    }),
  }
}

export function resolveApproval(claims, claimId, approvalId, decision, asOf = AS_OF) {
  return replaceClaim(claims, claimId, (claim) => {
    const approval = (claim.approvals || []).find((item) => item.id === approvalId)
    if (!approval || approval.decision !== 'pending') return claim
    let next = {
      ...claim,
      approvals: claim.approvals.map((item) => (item.id === approvalId ? { ...item, decision, decidedOn: asOf } : item)),
      events: [{ id: `ev-${approvalId}-${decision}`, on: asOf, text: `${decision === 'approved' ? 'Approved' : 'Rejected'} ${approval.gate} ${approval.action}.` }, ...claim.events],
    }
    if (decision !== 'approved') {
      if (approval.paymentId) {
        next = { ...next, payments: next.payments.map((item) => (item.id === approval.paymentId ? { ...item, status: 'voided' } : item)) }
      }
      return next
    }
    if (approval.paymentId) {
      const payment = next.payments.find((item) => item.id === approval.paymentId)
      next = {
        ...next,
        payments: next.payments.map((item) => (item.id === approval.paymentId ? { ...item, status: 'posted', issuedOn: asOf } : item)),
        exposures: next.exposures.map((exposure) => (exposure.id === payment.exposureId ? drawReserve(exposure, payment.amount) : exposure)),
      }
    }
    if (approval.gate === 'G3' && approval.letterId) {
      next = { ...next, letters: next.letters.map((letter) => (letter.id === approval.letterId ? { ...letter, status: 'approved' } : letter)) }
    }
    if (approval.gate === 'G4') {
      next = {
        ...next,
        status: 'Closed',
        stage: 'denied',
        closedOn: asOf,
        exposures: next.exposures.map((exposure) => ({
          ...exposure,
          reserves: exposure.reserves.map((reserve) => ({ ...reserve, amount: 0 })),
        })),
      }
    }
    return next
  })
}
