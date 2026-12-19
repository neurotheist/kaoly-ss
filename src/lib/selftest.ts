// Trap test bench: runs the real rules engine on known edge cases. Shown live in the Confidence panel.
import { bill, redact } from "./rules";
import { checkDecision } from "./decide";
import type { Contract, Machine, VisitReport } from "./ontology";
import { actions, losses, receivables } from "./data";
import { cascade, checkAssumptions, DEFAULT_ASSUMPTIONS, resultEffect, type LeverIn } from "./cockpit/result";
import { causes, lines as proofLines, voucher } from "./cockpit/proof";
import { overlay, summarize } from "./desk/engine";
import { hoursReturned } from "./desk/hours";
import { checkStandards, withOverrides } from "./desk/standards";
import { reminderMessage } from "./desk/templates";
import { tally } from "./money";
import type { Decision } from "./store";

const rep = (o: Partial<VisitReport> = {}): VisitReport => ({
  client_hint: "", machine_hint: "", work_done: "", parts: [], minutes_on_site: 60, outcome: "resolu", follow_up: "", report_fr: "", ...o,
});
const mach = (o: Partial<Machine> = {}): Machine => ({
  id: "EQ-TEST", client_id: "C-TEST", branch: "Paris", type: "Chambre froide positive", brand: "Polarys", model: "", installed: "2015-01-01",
  refrigerant: "R404A", charge_kg: 10, contract_id: null, last_leak_check: null, location: "", visits: 0, breakdowns: 0, returns: 0, last_visit: null, ...o,
});
const ct = (tier: Contract["tier"]): Contract => ({ id: "CT-TEST", client_id: "C-TEST", tier, start: "2024-01-01", end: null, renewal: "tacite", annual_fee: 1000, status: "actif" });
const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);

type T = { name: string; run: () => boolean; expect: string };
const NONE = { decisions: [] as Decision[], lifts: new Set<string>() };
const sumEur = (c: { eur: number }[]) => Math.round(c.reduce((a, x) => a + x.eur, 0) * 100) / 100;
const dec = (tab: string, id: string, o: Partial<Decision> = {}): Decision => ({ id, tab, decision: "validate", amount: 100, grid_amount: 100, at: "2026-12-19T10:00:00Z", by: "Test", ...o });
const LV: LeverIn[] = [
  { key: "bill", label: "Facturer", owner: "DAF", gross: 382_000, signed: 0 }, { key: "contracts", label: "Contrats", owner: "Commerciale", gross: 306_000, signed: 0 },
  { key: "leak", label: "Contrôles", owner: "Opérations", gross: 478_000, signed: 0 }, { key: "warranty", label: "Garanties", owner: "Achats", gross: 17_000, signed: 0 },
  { key: "reprice", label: "Juste prix", owner: "Commerciale", gross: 230_000, signed: 0 },
];
const TESTS: T[] = [
  { name: "Return visit: travel is never re-billed", expect: "travel = €0", run: () => bill(rep(), "Paris", null, true, mach()).lines[0].total === 0 },
  { name: "No contract, Paris: €79 + 1 h at €92", expect: "€171 excl. VAT", run: () => bill(rep(), "Paris", null, false, mach()).total_ht === 171 },
  { name: "Lyon: Lyon rate card (€69 + €86/h)", expect: "€155 excl. VAT", run: () => bill(rep(), "Lyon", null, false, mach({ branch: "Lyon" })).total_ht === 155 },
  { name: "Half-hour started: 61 min = 1.5 h", expect: "1.5 h", run: () => bill(rep({ minutes_on_site: 61 }), "Paris", null, false, mach()).lines[1].qty === 1.5 },
  { name: "One hour minimum: 9 min = 1 h", expect: "1 h", run: () => bill(rep({ minutes_on_site: 9 }), "Paris", null, false, mach()).lines[1].qty === 1 },
  { name: "Confort: labour included", expect: "labour = €0", run: () => bill(rep(), "Paris", ct("Confort"), false, mach()).lines[1].total === 0 },
  { name: "Premium: nothing to bill, parts included", expect: "€0 excl. VAT", run: () => bill(rep({ parts: [{ ref_or_label: "COMP-POL-100", qty: 1 }] }), "Paris", ct("Premium"), false, mach()).total_ht === 0 },
  { name: "Polarys 24-month warranty: claim purchase price + €65", expect: "€552.72", run: () => bill(rep({ parts: [{ ref_or_label: "COMP-POL-100", qty: 1 }] }), "Paris", null, false, mach({ installed: yearAgo })).warranty[0]?.claim_eur === 552.72 },
  { name: "Consumable (refrigerant): never under warranty", expect: "no claim", run: () => bill(rep({ parts: [{ ref_or_label: "FLUID-UNI-100", qty: 1 }] }), "Paris", null, false, mach({ installed: yearAgo })).warranty.length === 0 },
  { name: "12-year-old machine: warranty expired", expect: "no claim", run: () => bill(rep({ parts: [{ ref_or_label: "COMP-POL-100", qty: 1 }] }), "Paris", null, false, mach({ installed: "2014-01-01" })).warranty.length === 0 },
  { name: "Machine not found: nothing is proposed", expect: "blocked", run: () => bill(rep(), "Paris", null, false, null).blocked.length > 0 },
  { name: "Uncertain match (40%): sent to a person", expect: "blocked", run: () => bill(rep(), "Paris", null, false, mach(), 0.4).blocked.length > 0 },
  { name: "Part not in catalogue: no invented price", expect: "blocked", run: () => bill(rep({ parts: [{ ref_or_label: "xqzw", qty: 1 }] }), "Paris", null, false, mach()).blocked.length > 0 },
  { name: "Amount changed by +25% with no reason: refused", expect: "signature refused", run: () => checkDecision({ decision: "modify", amount: 213.75 }, 171) !== null },
  { name: "Amount changed by +5%: accepted", expect: "signature accepted", run: () => checkDecision({ decision: "modify", amount: 179.55 }, 171) === null },
  { name: "Refusal without reason: impossible", expect: "reason required", run: () => checkDecision({ decision: "refuse" }, 171) !== null },
  { name: "Redaction: phone replaced before AI", expect: "[TEL_1]", run: () => redact("rappelez au 06 12 34 56 78").redacted.includes("[TEL_1]") },
  { name: "Redaction: a business name is not a person", expect: "unchanged", run: () => redact("Bonjour, ici le Comptoir de Jeanne à Lyon").redacted === "Bonjour, ici le Comptoir de Jeanne à Lyon" },

  // ---------- Tranche 2: the CEO cascade (sales → result), the proof path, the receivables
  { name: "Result: billing visits already done is 100% margin", expect: "€382,000 → €382,000", run: () => resultEffect(382_000, DEFAULT_ASSUMPTIONS.bill) === 382_000 },
  { name: "Result: a sale still to deliver is worth only its measured margin (12.5% × 30%)", expect: "€306,000 → €11,475", run: () => resultEffect(306_000, DEFAULT_ASSUMPTIONS.contracts) === 11_475 },
  { name: "Waterfall: end = start + sum of effects, no invented bar", expect: "exact equality", run: () => { const c = cascade(LV, DEFAULT_ASSUMPTIONS); return c.end === c.start + c.steps.reduce((x, y) => x + y.effect, 0) && c.steps.every((x, i) => x.from === (i ? c.steps[i - 1].to : c.start)); } },
  { name: "Waterfall with no lever: the whole target remains", expect: "€660k then €1M", run: () => { const c = cascade([], DEFAULT_ASSUMPTIONS); return c.to_break_even === 660_000 && c.to_target === 1_000_000; } },
  { name: "Waterfall: retained result is always below gross sales", expect: "retained < gross", run: () => { const c = cascade(LV, DEFAULT_ASSUMPTIONS); return c.retained < c.gross_total; } },
  { name: "Out-of-range assumption (120% margin): refused", expect: "signature refused", run: () => checkAssumptions({ ...DEFAULT_ASSUMPTIONS, bill: { margin: 1.2, realization: 0.8 } }) !== null },
  { name: "Missing assumption for a lever: refused", expect: "signature refused", run: () => checkAssumptions({ bill: DEFAULT_ASSUMPTIONS.bill }) !== null },
  { name: "Receivables: the 1,790 never-reminded invoices equal the reminder queue", expect: "€1,589,107.65", run: () => { const r = receivables(), a = actions().reminders as unknown as { never_reminded: number; never_reminded_eur: number }; return r.never_reminded.count === a.never_reminded && Math.abs(r.never_reminded.eur - a.never_reminded_eur) < 0.01; } },
  { name: "Receivables: ageing buckets add up to the overdue total", expect: "exact sum", run: () => { const r = receivables(); return r.aging.reduce((s, x) => s + x.count, 0) === r.overdue.count && Math.abs(r.aging.reduce((s, x) => s + x.eur, 0) - r.overdue.eur) < 0.05; } },
  { name: "DSO: computed with open invoices, not only paid ones", expect: "above the 50 days claimed", run: () => receivables().dso.computed_days > receivables().dso.claimed_days },
  { name: "Proof: every waterfall lever has its causes and rows", expect: "5 levers", run: () => (["bill", "contracts", "leak", "warranty", "reprice"] as const).every((k) => causes(k).causes.length > 0 && proofLines(k).lines.length > 0) },
  { name: "Proof: every row opens a job slip with its calculation", expect: "all rows", run: () => (["bill", "contracts", "leak", "warranty", "reprice"] as const).every((k) => proofLines(k).lines.every((l) => voucher(k, l.id) !== null)) },
  { name: "Proof: each slip's calculation matches the pipeline amount", expect: "€0 gap on all rows", run: () => proofLines("bill").lines.every((l) => voucher("bill", l.id)?.reconciles === true) },
  { name: "Proof: each loss-making contract's margin recomputes", expect: "gap < €1.5 on all rows", run: () => proofLines("reprice").lines.every((l) => voucher("reprice", l.id)?.reconciles === true) },
  { name: "Claim “Lyon has half the return visits”: contradicted by the data", expect: "gap < 3 points", run: () => { const b = (losses() as unknown as { bottlenecks: { Paris: string; Lyon: string }[] }).bottlenecks[3]; return Math.abs(parseFloat(b.Paris) - parseFloat(b.Lyon)) < 3; } },

  // ---------- Tranche 3: the administration desks
  { name: "Collections: every overdue invoice sits in a client card, nothing is lost", expect: "3,151 invoices, €2,720,574.69", run: () => { const c = overlay("collections", NONE); return c.reduce((a, x) => a + x.members.length, 0) === 3151 && sumEur(c) === 2720574.69; } },
  { name: "Collections: order is risk (euros × measured late-payment rate), never the amount alone", expect: "risk non-increasing", run: () => { const c = overlay("collections", NONE).filter((x) => x.state === "ready" || x.state === "todo" || x.state === "wait"); const r = c.map((x) => Number(x.facts.find((f) => f.k === "risk")?.v)); return r.every((v, i) => i === 0 || r[i - 1] >= v); } },
  { name: "Collections: a grade A client is not chased before 15 days late", expect: "all “not yet”", run: () => overlay("collections", NONE).filter((x) => x.tags.includes("grade.A") && Number(x.facts.find((f) => f.k === "oldest")?.v) < 15).every((x) => x.state === "wait") },
  { name: "Collections: same data, same order (two identical runs)", expect: "same ids", run: () => JSON.stringify(overlay("collections", NONE).slice(0, 200).map((x) => x.id)) === JSON.stringify(overlay("collections", NONE).slice(0, 200).map((x) => x.id)) },
  { name: "Reminder message: written by code, identical for the same input, exact total", expect: "same text, 1 234,50 €", run: () => { const rows = [{ id: "F1", amount: 1000, due: "2026-10-01", reminders: 0 }, { id: "F2", amount: 234.5, due: "2026-11-01", reminders: 0 }]; const a = reminderMessage("Café Test", rows), b = reminderMessage("Café Test", rows); return a.body === b.body && a.body.replace(/\s/g, " ").includes("1 234,50") && a.source === "template"; } },
  { name: "Billing: 309 billable visits (€62,672.57) and 3,621 blocked by the 6-week rule", expect: "pipeline totals", run: () => { const c = overlay("billing", NONE); const ok = c.filter((x) => x.state !== "blocked"); const bl = c.filter((x) => x.state === "blocked"); return ok.length === 309 && sumEur(ok) === 62672.57 && bl.length === 3621 && sumEur(bl) === 702315.94; } },
  { name: "Billing: each ready card's calculation reproduces its amount to the cent", expect: "€0 gap on all cards", run: () => overlay("billing", NONE).filter((x) => x.state === "ready").every((x) => Math.abs((x.rows.find((r) => r.id === "total")?.x ?? -1) - x.eur) < 0.02) },
  { name: "Billing: an amount that does not recompute goes to “needs you”, never “ready”", expect: "no ready card without exact calculation", run: () => overlay("billing", NONE).filter((x) => x.tags.includes("to_confirm") && x.state !== "blocked").every((x) => x.state === "todo") },
  { name: "Billing: unlocking a period moves exactly its visits to “needs you”", expect: "181 visits", run: () => { const a = summarize("billing", overlay("billing", NONE)), b = summarize("billing", overlay("billing", { decisions: [], lifts: new Set(["b1"]) })); return b.counts.todo - a.counts.todo === 181 && a.counts.blocked - b.counts.blocked === 181; } },
  { name: "Quotes: 34 quotes never sent (€527,644.71); those older than a year are closed", expect: "34 and 1,038", run: () => { const c = overlay("quotes", NONE); const n = c.filter((x) => x.tags.includes("never_sent") && x.state !== "closed"); return n.length === 34 && sumEur(n) === 527644.71 && c.filter((x) => x.state === "closed").length === 1038; } },
  { name: "Quotes: a quote sent less than 7 days ago is not chased", expect: "all “not yet”", run: () => overlay("quotes", NONE).filter((x) => x.why.code === "quo.wait").every((x) => x.state === "wait") },
  { name: "Warranties: 11 claimable (€2,525.44), 129 lost (€30,877.78) with the cause", expect: "11 and 129", run: () => { const c = overlay("warranties", NONE); const r = c.filter((x) => x.state === "ready"), l = c.filter((x) => x.state === "closed"); return r.length === 11 && sumEur(r) === 2525.44 && l.length === 129 && sumEur(l) === 30877.78 && l.every((x) => x.why.code === "war.lost"); } },
  { name: "Customer service: 114 callbacks, each needs a person; a known caller has the message ready", expect: "114 cards", run: () => { const c = overlay("service", NONE); return c.length === 114 && c.every((x) => x.state === "todo") && c.filter((x) => !x.tags.includes("unknown_caller")).every((x) => !!x.message); } },
  { name: "Signature: a signed card leaves “ready” and becomes “done”", expect: "ready −1, done +1", run: () => { const c = overlay("collections", NONE).find((x) => x.state === "ready")!; const after = overlay("collections", { decisions: c.members.map((m) => dec("reminders", m)), lifts: new Set() }); return after.find((x) => x.id === c.id)!.state === "done"; } },
  { name: "Double signature: the first leaves the card open and does not count as signed euros", expect: "€0 signed, card open", run: () => { const c = overlay("collections", NONE).find((x) => x.needsSecond)!; const ds = c.members.map((m) => dec("reminders", m, { status: "pending_second", amount: 500 })); const o = overlay("collections", { decisions: ds, lifts: new Set() }).find((x) => x.id === c.id)!; return o.state === "todo" && o.decision?.pending_second === true && tally(ds).signed_eur === 0; } },
  { name: "Hours returned: 12 invoices reminded through the client card = 66 minutes (12 × (6 by hand − 0.5))", expect: "1.1 h", run: () => hoursReturned(Array.from({ length: 12 }, (_, i) => dec("reminders", `F${i}`)), withOverrides()).hours === 1.1 },
  { name: "Hours returned: a refusal or a first signature earns no hour", expect: "0 h", run: () => hoursReturned([dec("reminders", "A", { decision: "refuse" }), dec("invoices", "B", { status: "pending_second" })], withOverrides()).hours === 0 },
  { name: "Time standards: a negative or missing value is refused", expect: "signature refused", run: () => checkStandards({ billing: { manual: -3, tool: 1 } }) !== null },
  { name: "Saved euros: counted on every invoice (not only the pipeline's first 120)", expect: "an invoice outside the first 120", run: () => { const c = overlay("collections", NONE).filter((x) => x.tags.includes("never_reminded")).pop()!; return tally(c.members.map((m) => dec("reminders", m, { amount: 100 }))).saved_eur === 100 * c.members.length; } },
];

export function runSelftest() {
  return TESTS.map((t) => {
    let ok = false;
    let error: string | undefined;
    try { ok = t.run(); } catch (e) { error = String(e); }
    return { name: t.name, expect: t.expect, ok, ...(error ? { error } : {}) };
  });
}
