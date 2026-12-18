export const BOOK = {
  asOf: '2026-12-17',
  catalog: 'claims_twin.gold',
  notice: 'Sample synthetic claims. A person approves every payment, letter, and denial. A fraud signal does not change money.',
  claims: [
    {
      id: 'CLM-100841',
      number: 'CLM-100841',
      title: 'Rear-end collision',
      status: 'Open',
      stage: 'evaluating',
      coverage: 'Collision',
      lossState: 'CA',
      lossOn: '2026-11-02',
      reportedOn: '2026-11-02',
      closedOn: null,
      insured: 'Maya Chen',
      vehicle: '2022 Honda CR-V',
      adjuster: 'Jordan Hale',
      recoveries: 0,
      fraud: null,
      exposures: [
        { id: 'EX-441', name: 'Vehicle damage', coverage: 'Collision', deductible: 500, reserves: [{ category: 'indemnity', amount: 9000 }, { category: 'expense', amount: 400 }] },
        { id: 'EX-442', name: 'Rental', coverage: 'Rental', deductible: 0, reserves: [{ category: 'indemnity', amount: 600 }] },
      ],
      findings: [
        { id: 'F-19', exposureId: 'EX-441', rule: 'R03', name: 'Labor rate above benchmark', amountAtIssue: 640, severity: 'high', decision: null },
        { id: 'F-20', exposureId: 'EX-441', rule: 'R01', name: 'Duplicate part line', amountAtIssue: 180, severity: 'medium', decision: null },
      ],
      payments: [
        { id: 'P-7', exposureId: 'EX-441', type: 'repair', amount: 1250, status: 'requested', payee: 'Northbay Auto' },
      ],
      letters: [
        { id: 'L-3', status: 'draft', text: 'Ask Northbay Auto to explain the labor rate and the duplicate bumper cover.' },
      ],
      approvals: [
        { id: 'A-1', gate: 'G2', action: 'payment', decision: 'pending', paymentId: 'P-7', detail: 'Post $1,250 repair payment to Northbay Auto' },
        { id: 'A-2', gate: 'G3', action: 'shop letter', decision: 'pending', letterId: 'L-3', detail: 'Send the shop question about labor rate and the duplicate line' },
      ],
      compliance: [
        { id: 'C-1', name: 'Acknowledgment', status: 'met', dueOn: '2026-11-04' },
        { id: 'C-2', name: 'Coverage decision', status: 'at_risk', dueOn: '2026-12-20' },
        { id: 'C-3', name: 'Payment', status: 'breached', dueOn: '2026-12-01' },
      ],
      events: [
        { id: 'E-3', on: '2026-11-18', text: 'Estimate received from Northbay Auto for $8,420.' },
        { id: 'E-2', on: '2026-11-03', text: 'Assigned to Jordan Hale. Exposures opened for vehicle damage and rental.' },
        { id: 'E-1', on: '2026-11-02', text: 'FNOL stored, then the claim was created from the validated submission.' },
      ],
    },
    {
      id: 'CLM-100902',
      number: 'CLM-100902',
      title: 'Hail, comprehensive',
      status: 'Closed',
      stage: 'closed',
      coverage: 'Comprehensive',
      lossState: 'TX',
      lossOn: '2026-09-03',
      reportedOn: '2026-09-04',
      closedOn: '2026-10-18',
      insured: 'Andre Walsh',
      vehicle: '2019 Toyota Camry',
      adjuster: 'Priya Shah',
      recoveries: 400,
      fraud: null,
      exposures: [
        { id: 'EX-510', name: 'Vehicle damage', coverage: 'Comprehensive', deductible: 250, reserves: [{ category: 'indemnity', amount: 0 }, { category: 'expense', amount: 0 }] },
      ],
      findings: [
        { id: 'F-4', exposureId: 'EX-510', rule: 'R04', name: 'Paint hours above benchmark', amountAtIssue: 220, severity: 'low', decision: 'accept', decidedOn: '2026-09-20' },
      ],
      payments: [
        { id: 'P-2', exposureId: 'EX-510', type: 'repair', amount: 6400, status: 'posted', payee: 'Lone Star Glass', issuedOn: '2026-10-12' },
      ],
      letters: [],
      approvals: [
        { id: 'A-9', gate: 'G2', action: 'payment', decision: 'approved', paymentId: 'P-2', decidedOn: '2026-10-11', detail: 'Posted the repair payment' },
      ],
      compliance: [
        { id: 'C-8', name: 'Acknowledgment', status: 'met', dueOn: '2026-09-06' },
        { id: 'C-9', name: 'Payment', status: 'met', dueOn: '2026-10-16' },
      ],
      events: [
        { id: 'E-8', on: '2026-10-18', text: 'Closure review completed. Claim closed.' },
        { id: 'E-7', on: '2026-09-04', text: 'FNOL created the comprehensive hail claim.' },
      ],
    },
    {
      id: 'CLM-100977',
      number: 'CLM-100977',
      title: 'Parking-lot side impact',
      status: 'Open',
      stage: 'investigating',
      coverage: 'Collision',
      lossState: 'CA',
      lossOn: '2026-11-28',
      reportedOn: '2026-12-01',
      closedOn: null,
      insured: 'Elena Brooks',
      vehicle: '2021 Subaru Outback',
      adjuster: 'Jordan Hale',
      recoveries: 0,
      fraud: 'Shared shop phone with two other open claims. SIU referral only. This signal does not deny the claim or change the reserve.',
      exposures: [
        { id: 'EX-588', name: 'Vehicle damage', coverage: 'Collision', deductible: 1000, reserves: [{ category: 'indemnity', amount: 12000 }, { category: 'expense', amount: 800 }] },
      ],
      findings: [],
      payments: [],
      letters: [],
      approvals: [
        { id: 'A-4', gate: 'G4', action: 'denial', decision: 'pending', detail: 'Deny collision coverage. The denial is not in force until you approve it.' },
      ],
      compliance: [
        { id: 'C-12', name: 'Acknowledgment', status: 'met', dueOn: '2026-12-03' },
        { id: 'C-13', name: 'Coverage decision', status: 'at_risk', dueOn: '2026-12-22' },
      ],
      events: [
        { id: 'E-12', on: '2026-12-09', text: 'Fraud indicator recorded. Referred to SIU. No payment change.' },
        { id: 'E-11', on: '2026-12-01', text: 'FNOL validated. Exposure opened for vehicle damage.' },
      ],
    },
  ],
}

export function seedBook() {
  return structuredClone(BOOK)
}
