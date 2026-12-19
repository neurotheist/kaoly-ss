import { actions, forecast, losses, mergeReport, receivables, shadow } from "@/lib/data";
import { buildBridge } from "@/lib/cockpit/bridge";
import { beforeAfter } from "@/lib/cockpit/beforeafter";
import { BASELINE, cascade, LEVER_NATURE, type Assumptions, type LeverKey } from "@/lib/cockpit/result";
import { dgDecisions } from "@/lib/cockpit/decisions";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { MODEL } from "@/lib/agents/llm";
import { listAssumptionSets, listDecisions, listJobs, readJournal, type Decision } from "@/lib/store";

export const dynamic = "force-dynamic";

/** A decision counts once it is signed by everyone required and not cancelled (fields added by the signature work, if present). */
const counts = (d: Decision) => d.decision !== "refuse" && !["cancelled", "pending_second"].includes((d as { status?: string }).status ?? "");

/** Everything the CEO cockpit needs, in one call. Every figure is read from data/*.json or from signed decisions. */
export async function GET() {
  const [decisions, log, jobs, asSets] = await Promise.all([listDecisions(), readJournal(400), listJobs(60), listAssumptionSets()]);
  const a = actions() as unknown as Record<string, Record<string, number> & { label: string; items: Record<string, unknown>[] }>;
  const L = losses() as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const f = forecast() as unknown as { summary: { risk_buckets: Record<string, number>; by_type: { type: string; count: number; value: number }[] }; top: Record<string, unknown>[]; hot_machines?: Record<string, unknown>[] };
  const m = mergeReport() as unknown as Record<string, Record<string, number>>;
  const bar = (key: string) => (L.bars as { key: string; eur: number; detail?: Record<string, { count: number; eur: number }> }[]).find((b) => b.key === key)!;

  // Signed euros per lever
  const signed = (tabs: string[]) => decisions.filter((d) => counts(d) && tabs.includes(d.tab)).reduce((s, d) => s + (d.amount || 0), 0);
  const nSigned = (tabs: string[]) => decisions.filter((d) => counts(d) && tabs.includes(d.tab)).length;

  const months = 24; // the visit history covers 24 months (pipeline/backoffice.py)
  const levers = [
    { key: "bill", label: "Invoice every visit, the same day", owner: "Finance", potential: a.invoices.total_eur / (months / 12), signed: signed(["invoices", "live"]), actions: nSigned(["invoices", "live"]), def: "lever_bill" },
    { key: "contracts", label: "Win back lapsed contracts", owner: "Sales", potential: a.contracts.lapsed_eur, signed: signed(["contracts"]), actions: nSigned(["contracts"]), def: "lever_contracts" },
    { key: "leak", label: "Sell the leak checks due", owner: "Operations", potential: a.leak_checks.total_eur, signed: signed(["leak_checks"]), actions: nSigned(["leak_checks"]), def: "lever_leak" },
    { key: "warranty", label: "Claim every manufacturer warranty", owner: "Purchasing and warranties", potential: a.warranties.total_eur / (months / 12), signed: signed(["warranties"]), actions: nSigned(["warranties"]), def: "lever_warranty" },
  ];

  // Measured margins and conversion rates per lever (src/lib/cockpit/bridge.ts)
  const bridge = buildBridge(a, L, bar("uninvoiced").detail as Record<string, { eur: number }>);

  // From sales to result: the cascade the CEO reads first (src/lib/cockpit/result.ts). Assumptions = the CFO's latest signed set, else the unsigned defaults.
  const cur = asSets[0] ?? null;
  const OWNER: Record<LeverKey, string> = { bill: "Finance", warranty: "Purchasing and warranties", reprice: "Sales", contracts: "Sales", leak: "Operations", renewals: "Contracts manager" };
  const TABS: Record<LeverKey, string[]> = { bill: ["invoices", "live"], warranty: ["warranties"], reprice: ["profitability"], contracts: ["contracts"], leak: ["leak_checks"], renewals: ["growth"] };
  const defaults = Object.fromEntries(bridge.levers.map((l) => [l.key, { margin: l.margin, realization: l.conv }])) as Assumptions;
  const result = {
    ...cascade(bridge.levers.map((l) => ({ key: l.key as LeverKey, label: l.label, owner: OWNER[l.key], gross: l.revenue, signed: signed(TABS[l.key]) })), { ...defaults, ...(cur?.values ?? {}) }),
    baseline: BASELINE,
    nature: LEVER_NATURE,
    assumptions: { signed: !!cur, version: cur?.version ?? 0, by: cur?.by ?? null, at: cur?.at ?? null, reason: cur?.reason ?? null },
    not_counted: bridge.not_counted,
    hour_cost: bridge.hour_cost, kit_hours_year: bridge.kit_hours_year, leak_hours_year: bridge.leak_hours_year,
  };

  // What people say, next to what the data says. Never a verdict on what the data cannot show.
  const R = receivables();
  const revisits = L.bottlenecks[3] as { Paris: string; Lyon: string };
  const claims = [
    { who: "Lyon branch manager", says: "Lyon is more profitable than Paris, with half as many return visits.", verdict: "contradicted", data: `Share of return visits: Paris ${revisits.Paris}, Lyon ${revisits.Lyon}. Almost identical.`, source: "Completed jobs Paris and Lyon (type return visit)" },
    { who: "Lyon branch manager", says: "Lyon is more profitable than Paris.", verdict: "unmeasurable", data: "No result per branch is shown: there is no cost accounting per site. The CFO says she can neither confirm nor deny it.", source: "Interview with the CFO" },
    { who: "CEO", says: "Everything we do is invoiced.", verdict: "contradicted", data: `${(a.invoices.count).toLocaleString("en-GB")} completed visits with no invoice over 24 months (${Math.round(a.invoices.total_eur / 1000)} k€ excl. VAT).`, source: "Jobs and invoices, Sage and EBP" },
    { who: "CFO", says: `DSO is about ${R.dso.claimed_days} days.`, verdict: "contradicted", data: `${Math.round(R.dso.computed_days)} days counting invoices still open (receivables ${(R.dso.open_ttc / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 2 })} M€ ÷ sales incl. VAT over the last 12 months × 365).`, source: "Sage and EBP invoices" },
  ];

  // DG decisions: state = last journal line about it (choices are never overwritten)
  const dg = dgDecisions().map((d) => {
    const hist = log.filter((e) => e.object === "Décision de direction" && e.id === d.id);
    const last = hist[0];
    const chosen = last?.action === "decide" ? d.options.find((o) => last.detail?.startsWith(o.label))?.key ?? null : null;
    return { ...d, chosen, chosen_by: chosen ? last.actor : null, chosen_at: chosen ? last.at : null, history: hist.slice(0, 6) };
  });

  const uninv = bar("uninvoiced");
  const flow = {
    steps: [
      { key: "request", label: "Request → technician on site", Paris: L.bottlenecks[2].Paris, Lyon: L.bottlenecks[2].Lyon, worst: "Paris", note: `Premium promise: 4 h. In Lyon only the date is known: not comparable hour by hour.`, def: "flow_request" },
      { key: "visit", label: "Visit", Paris: `${L.bottlenecks[3].Paris} return visits`, Lyon: `${L.bottlenecks[3].Lyon} return visits`, worst: null, // 20 % vs 21 %: no real gap, so nothing is painted red
        note: `${Math.round(L.time_bank.parts_cause_share * 100)} % for lack of a part in the van`, def: "flow_visit" },
      { key: "report", label: "Report entered", Paris: L.bottlenecks[1].Paris, Lyon: L.bottlenecks[1].Lyon, worst: "Lyon", note: `${L.time_bank.lyon_slips.toLocaleString("en-GB")} paper job sheets retyped in Lyon`, def: "flow_report" },
      { key: "invoice", label: "Invoice issued", Paris: L.bottlenecks[0].Paris, Lyon: L.bottlenecks[0].Lyon, worst: "Lyon", bottleneck: true,
        leak: { Paris: uninv.detail!.Paris, Lyon: uninv.detail!.Lyon }, note: "After 6 weeks, the visit is never invoiced", def: "flow_invoice" },
      { key: "payment", label: "Payment", Paris: "", Lyon: "", worst: null, note: `${a.reminders.never_reminded.toLocaleString("en-GB")} overdue invoices never reminded`, cash: a.reminders.never_reminded_eur, def: "flow_payment" },
    ],
  };

  const money = {
    lost: [
      { label: "Visits never invoiced, past 6 weeks", eur: a.invoices.total_eur - a.invoices.still_billable_eur, count: a.invoices.count - a.invoices.still_billable_count, tab: "invoices_lost", def: "lost_invoices" },
      { label: "Warranties past the deadline, never claimed", eur: a.warranties.lost_eur, count: a.warranties.count - a.warranties.claimable_now, tab: "warranties_lost", def: "lost_warranties" },
      { label: "Billed below the rate card (Paris)", eur: bar("underbilled").eur, count: (bar("underbilled").detail as unknown as { invoices: number }).invoices, tab: null, def: "lost_underbilled" },
    ],
    now: [
      { label: "Visits under 6 weeks old to invoice", eur: a.invoices.still_billable_eur, count: a.invoices.still_billable_count, tab: "invoices", def: "now_invoices" },
      { label: "Warranties still within the deadline", eur: a.warranties.claimable_now_eur, count: a.warranties.claimable_now, tab: "warranties", def: "now_warranties" },
    ],
    cash: { label: "Overdue invoices never reminded (incl. VAT)", eur: a.reminders.never_reminded_eur, count: a.reminders.never_reminded, tab: "reminders", def: "cash" },
    yearly: [
      { label: "Contracts lapsed by oversight, to win back", eur: a.contracts.lapsed_eur, count: a.contracts.lapsed, tab: "contracts", def: "lever_contracts" },
      { label: "Leak checks to sell", eur: a.leak_checks.total_eur, count: a.leak_checks.sales, tab: "leak_checks", def: "lever_leak" },
    ],
  };

  const samples: Record<string, unknown[]> = Object.fromEntries(Object.entries(a).map(([key, t]) => [key, t.items.slice(0, 25)]));
  // "beyond 6 weeks" panels show only rows that really are beyond 6 weeks / out of warranty time
  for (const k of ["invoices", "warranties"]) samples[`${k}_lost`] = ((a as unknown as Record<string, { lost_items?: unknown[] }>)[k].lost_items ?? []);

  const ontology = {
    objects: [
      { key: "Client", count: m.clients.golden_clients, note: `${m.clients.cross_branch_clients} clients present in both Paris and Lyon, merged` },
      { key: "Machine", count: m.totals.machines },
      { key: "Contrat", count: m.totals.contracts },
      { key: "Visite", count: m.totals.visits, note: `${m.lyon_machine_linking.auto_linked.toLocaleString("en-GB")} Lyon job sheets linked to their machine by rule, ${m.lyon_machine_linking.unmatched} "to check"` },
      { key: "Pièce", count: m.totals.parts },
      { key: "Facture", count: null },
      { key: "Technicien", count: m.totals.staff, note: "employees" },
    ],
    links: [
      ["Client", "possède", "Machine"], ["Client", "signe", "Contrat"], ["Contrat", "couvre", "Machine"], ["Visite", "sur", "Machine"],
      ["Technicien", "réalise", "Visite"], ["Visite", "utilise", "Pièce"], ["Visite", "produit", "Facture"], ["Facture", "adressée à", "Client"],
    ],
  };

  const agents = Object.entries(PERMISSIONS).map(([name, p]) => ({ name, ...p }));
  const signers = Object.values(decisions.filter(counts).reduce<Record<string, { by: string; n: number; eur: number }>>((acc, d) => {
    const s = (acc[d.by] ??= { by: d.by, n: 0, eur: 0 });
    s.n++; s.eur += d.amount || 0;
    return acc;
  }, {}));

  return Response.json(
    {
      as_of: L.as_of, model: MODEL, target: 1_000_000, court_deadline: "2027-06-30", days_left: Math.ceil((Date.parse("2027-06-30") - Date.now()) / 864e5),
      result, before_after: beforeAfter(bridge), claims, bridge, levers, money, flow, dg, samples, ontology, agents, signers,
      waiting: jobs.filter((j) => j.status === "awaiting_approval").length,
      journal: log.slice(0, 80),
      shadow: { replayed: (shadow() as { invoices_replayed: number }).invoices_replayed, rate: (shadow() as { agreement_rate: number }).agreement_rate },
      growth: {
        risk: f.summary.risk_buckets, backtest: L.risk_backtest, hot: (f.hot_machines ?? []).slice(0, 12),
        offers: f.summary.by_type.map((t) => ({ type: t.type, count: t.count })),
      },
      van_kit: L.van_kit,
      receivables: { as_of: R.as_of, data_through: R.data_through, open: R.open, overdue: R.overdue, never_reminded: R.never_reminded, over_180: R.over_180, aging: R.aging, dso: R.dso, payment: R.payment, by_branch: R.by_branch, top10_share: R.top10_share, customers_total: R.customers_total },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
