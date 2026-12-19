// "Why this number?" — the definition, formula and source of every figure shown on the CEO cockpit.
// Shown in the right-hand panel when the CEO clicks a figure. The jury checks figures: each one must be reproducible from here.
export type Def = { title: string; definition: string; formula: string; source: string };

export const DEFS: Record<string, Def> = {
  dso: {
    title: "DSO: average collection time",
    definition: "The number of days of sales tied up in receivables still open. The CFO's note says about 50 days, but it measures invoices already paid; it leaves out those not yet paid, which underestimates it.",
    formula: "Open receivables incl. VAT ÷ sales incl. VAT over the last 12 months × 365. The 12 months end on the date of the last invoice (8 December 2026), not today.",
    source: "data/receivables.json, computed by pipeline/receivables.py on the Sage (Paris) and EBP (Lyon) invoices.",
  },
  result_effect: {
    title: "Effect on the result",
    definition: "The court's target is a result (profit), not revenue. So each lever is converted: gross amount × share that reaches the result (the margin) × share actually obtained (the success rate).",
    formula: "Invoicing visits already done, claiming warranties, repricing loss-making contracts: 100% margin (the cost is already paid). Winning back contracts: margin measured on active Paris contracts at full cost (12.5%). Selling checks: €145 price minus one technician hour at full cost. Success rate: 30% to 100% depending on the lever.",
    source: "Assumptions signed by the CFO (\"Result assumptions\" table), simplified accounts 2024-2026. Until they are signed, the screen says so.",
  },
  target: {
    title: "Safeguard plan target",
    definition: "The court expects a plan back to break-even: about €1M more result per year, before 30 June 2027.",
    formula: "Target set by the safeguard judgment (October 2026).",
    source: "Minutes of the management committee of 19 November, administrator's file.",
  },
  plan: {
    title: "Potential identified per year",
    definition: "Sum of the 4 levers below, brought to one year. It is a potential, not a promise: only signed euros count as achieved.",
    formula: "Invoicing (losses over 24 months ÷ 2) + lapsed contracts (yearly value) + leak checks to sell + warranties (over 24 months ÷ 2).",
    source: "data/actions.json, computed by pipeline/backoffice.py on the raw files.",
  },
  signed: {
    title: "Signed euros",
    definition: "Amount excl. VAT of actions approved by a person in the action queue, not refused, not cancelled, not waiting for a second signature.",
    formula: "Σ amount of decisions with status approved or edited.",
    source: "Decision journal (Journal tab on the right).",
  },
  leak_month: {
    title: "Leak still open, per month",
    definition: "What Brévane loses each month in completed visits never invoiced, if nothing changes.",
    formula: "Amount of completed visits with no invoice and no contract covering them, over 24 months ÷ 24. Each visit is priced with the 2026 rate card (travel + labour per half hour + parts).",
    source: "data/actions.json › invoices (3,930 visits, Paris and Lyon).",
  },
  cash: {
    title: "Cash stuck",
    definition: "Overdue invoices nobody ever reminded. This is not a result gain: it is money already earned and not yet collected.",
    formula: "Σ amount incl. VAT of overdue, unpaid invoices with 0 reminders.",
    source: "data/actions.json › reminders (never_reminded).",
  },
  now_total: {
    title: "Recoverable now",
    definition: "What can still be invoiced or claimed today, without lifting any rule.",
    formula: "Visits under 6 weeks not invoiced + warranties still within the 60-day deadline.",
    source: "data/actions.json › invoices.still_billable_eur, warranties.claimable_now_eur.",
  },
  lever_bill: {
    title: "Lever: invoice every visit",
    definition: "Yearly value of completed visits never invoiced. A visit counts if it is completed, has no linked invoice and no active contract covering it.",
    formula: "€764,989 excl. VAT over 24 months ÷ 2: the leak rate to stop from now on. Of that backlog, only €62,673 (309 visits under 6 weeks) can still be invoiced; the rest is a finding, not cash. In Lyon, the contract is judged by client code (approximate).",
    source: "data/actions.json › invoices; rule late_billing_weeks = 6.",
  },
  lever_renewals: {
    title: "Lever: express renewals sent on time",
    definition: "An express contract ends unless the client signs again each year. 43.9% of express contracts were lost, against 11.1% of tacit ones.",
    formula: "Σ yearly fees of the 285 active express contracts × (43.9% − 11.1%). 13 come due before 19 January, 30 more before 19 March; 121 have no renewal date.",
    source: "data/growth.json › renewals (contrats_maintenance.csv: reconduction, dernier_renouvellement).",
  },
  lever_contracts: {
    title: "Lever: lapsed contracts",
    definition: "Maintenance contracts that reached their end and were not renewed: since 2023, a contract no longer renews by itself.",
    formula: "Σ yearly price of the 223 contracts with status \"lapsed, not renewed\", at the contract price.",
    source: "data/actions.json › contracts.",
  },
  lever_leak: {
    title: "Lever: leak checks",
    definition: "Machines whose regulatory refrigerant check is due, at clients whose contract does not include it: a possible sale. Checks already due under a contract are obligations, not sales, and are not counted.",
    formula: "3,333 checks × branch flat fee (€145 Paris, €135 Lyon).",
    source: "data/actions.json › leak_checks (sales); QHSE memo.",
  },
  lever_warranty: {
    title: "Lever: manufacturer warranties",
    definition: "Parts fitted on a machine still under manufacturer warranty, excluding consumables, never claimed.",
    formula: "Part purchase price + €65 labour flat fee, over 24 months ÷ 2.",
    source: "data/actions.json › warranties; warranty length per brand in rules/rates_2026.json.",
  },
  lost_invoices: {
    title: "Lost: visits past 6 weeks",
    definition: "Brévane applies the rule \"a report not invoiced after 6 weeks is never invoiced\". These visits are lost, unless management lifts the rule.",
    formula: "Visits not invoiced − those under 42 days old.",
    source: "data/actions.json › invoices.",
  },
  lost_warranties: {
    title: "Lost: warranties too late",
    definition: "Parts under warranty whose 60-day claim deadline has passed.",
    formula: "Σ (purchase price + €65) of late warranties.",
    source: "data/actions.json › warranties.lost_eur.",
  },
  lost_underbilled: {
    title: "Lost: billed below the rate card",
    definition: "Paris invoices more than 10% below what the rate card gives for the same visit.",
    formula: "Shadow mode: the rate card is replayed on 28,347 real Paris invoices.",
    source: "data/shadow.json.",
  },
  now_invoices: {
    title: "Visits still billable",
    definition: "Visits completed less than 6 weeks ago, with no invoice and no contract covering them.",
    formula: "Age ≤ 42 days, amount computed with the 2026 rate card.",
    source: "data/actions.json › invoices.still_billable_*.",
  },
  now_warranties: {
    title: "Warranties still claimable",
    definition: "Parts under warranty fitted less than 60 days ago.",
    formula: "Purchase price + €65.",
    source: "data/actions.json › warranties.claimable_now*.",
  },
  flow_request: { title: "Response time", definition: "Median time between an urgent request (P1) and the technician's arrival.", formula: "Median of request date → job start.", source: "Paris jobs, Lyon job sheets (in Lyon, only the date is known)." },
  flow_visit: { title: "Return visits", definition: "Share of visits that are a return to the client to finish the job. Travel on a return visit is never charged.", formula: "Visits of type return ÷ all visits.", source: "data/losses.json › bottlenecks, van_kit." },
  flow_report: { title: "Report entry", definition: "Median time between the visit and the report being entered. In Lyon, paper job sheets are retyped into Excel.", formula: "Median of the \"Entered on\" column − visit date.", source: "Lyon paper job sheets." },
  flow_invoice: { title: "Invoicing: the bottleneck", definition: "Median time between visit and invoice, and visits never invoiced. It is the slowest step in the chain, and the 6-week rule turns this delay into a permanent loss.", formula: "Median visit → invoice; completed visits with no invoice and no contract.", source: "28,347 Paris invoices, 6,902 Lyon invoices." },
  flow_payment: { title: "Collection", definition: "Overdue invoices never reminded. Today, only large invoices are reminded.", formula: "Overdue, unpaid invoices, 0 reminders.", source: "data/actions.json › reminders." },
};
