import test from 'node:test'
import assert from 'node:assert/strict'
import { bookKpis, claimIncurred, decideFinding, resolveApproval } from './book.js'
import { seedBook } from './sample.js'

test('the sample book uses the certified claim metrics', () => {
  const book = seedBook()
  const kpis = bookKpis(book.claims, book.asOf)
  assert.equal(kpis.openClaims, 2)
  assert.equal(kpis.paid, 6400)
  assert.equal(kpis.reserve, 22800)
  assert.equal(kpis.incurred, 28800)
  assert.equal(kpis.leakage, 820)
  assert.equal(kpis.cycle, 44)
  assert.equal(kpis.breaches, 1)
  assert.equal(kpis.gates, 3)
})

test('approving a payment posts it and keeps incurred unchanged', () => {
  const book = seedBook()
  const before = claimIncurred(book.claims[0])
  const next = resolveApproval(book.claims, 'CLM-100841', 'A-1', 'approved', book.asOf)
  const claim = next.find((item) => item.id === 'CLM-100841')
  assert.equal(claim.payments[0].status, 'posted')
  assert.equal(claimIncurred(claim), before)
  assert.equal(bookKpis(next, book.asOf).paid, 7650)
  assert.equal(bookKpis(next, book.asOf).gates, 2)
})

test('rejecting a payment does not post it', () => {
  const book = seedBook()
  const next = resolveApproval(book.claims, 'CLM-100841', 'A-1', 'rejected', book.asOf)
  const claim = next.find((item) => item.id === 'CLM-100841')
  assert.equal(claim.payments[0].status, 'voided')
  assert.equal(bookKpis(next, book.asOf).paid, 6400)
})

test('an adjuster decision clears open leakage', () => {
  const book = seedBook()
  const next = decideFinding(book.claims, 'CLM-100841', 'F-19', 'accept', book.asOf)
  assert.equal(bookKpis(next, book.asOf).leakage, 180)
})

test('a denial posts only after the G4 approval and a fraud signal does not pay or deny', () => {
  const book = seedBook()
  const open = book.claims.find((item) => item.id === 'CLM-100977')
  assert.equal(open.status, 'Open')
  assert.equal(claimIncurred(open), 12800)
  const next = resolveApproval(book.claims, 'CLM-100977', 'A-4', 'approved', book.asOf)
  const claim = next.find((item) => item.id === 'CLM-100977')
  assert.equal(claim.status, 'Closed')
  assert.equal(claim.stage, 'denied')
  assert.equal(claimIncurred(claim), 0)
  assert.equal(bookKpis(next, book.asOf).paid, 6400)
})
