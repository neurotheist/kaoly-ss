// Before → after, per year, for a CEO: what Brévane loses today (measured in its own data) and what the product brings back (conservative, every assumption stated).
import { actions, growth } from "@/lib/data";
import type { Bridge } from "./bridge";
import { BASELINE } from "./result";

export type BARow = { key: string; label: string; before: number; before_what: string; after_sales: number; after_result: number; how: string; source: string };

export function beforeAfter(b: Bridge) {
  const G = growth(), A = actions() as unknown as Record<string, Record<string, number>>;
  const L = Object.fromEntries(b.levers.map((l) => [l.key, l]));
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const B = G.billing;
  const row = (key: string, label: string, before_what: string, how: string, source: string): BARow => {
    const l = L[key];
    return { key, label, before: l.revenue, before_what, after_sales: l.revenue * l.conv, after_result: l.revenue * l.conv * l.margin, how, source };
  };
  const rows: BARow[] = [
    row("bill", "Work done but never invoiced", "visits done and never billed, per year",
      `Lyon (paper slips) misses ${pct(B.Lyon.rate)} of visits; Paris (field app) misses ${(B.Paris.rate * 100).toFixed(1)}%. We assume only Lyon reaches the Paris rate. Every euro is profit: the visit is already paid for.`,
      `${B.Lyon.unbilled.toLocaleString("en-GB")} of ${B.Lyon.done.toLocaleString("en-GB")} Lyon visits and ${B.Paris.unbilled.toLocaleString("en-GB")} of ${B.Paris.done.toLocaleString("en-GB")} Paris visits unbilled over 24 months`),
    row("reprice", "Contracts sold below cost", "gap between price and cost on 342 contracts",
      `Price rise at renewal; we assume half the clients accept (${pct(L.reprice.conv)}). Pure profit.`, "Contract fees vs visits × €76.32 full hourly cost"),
    row("leak", "Legal leak checks never sold", "checks due and not offered",
      `We assume ${pct(L.leak.conv)} of clients accept. Profit = price minus one technician hour (${pct(L.leak.margin)}). Done with hours freed by the van kit: no hiring.`, "Machine register: refrigerant charge and last check"),
    row("warranty", "Manufacturer warranties not claimed", "refunds lost after the 60-day deadline",
      `Every claim prepared before the deadline; we assume ${pct(1 - L.warranty.conv)} are refused.`, "Parts fitted under warranty vs claims sent"),
    row("contracts", "Lost maintenance contracts", "yearly fees of the 223 lapsed contracts",
      `We assume ${pct(L.contracts.conv)} come back. Only the contract margin counts (${pct(L.contracts.margin)}).`, "Contracts with status lapsed, not renewed"),
    row("renewals", "Express renewals nobody sent", "yearly fees lost at renewal (44% lost vs 11% on tacit)",
      `Renewal sent on time; we assume half of the extra loss is avoided. Only the margin counts (${pct(L.renewals.margin)}).`, "285 active express contracts, renewal dates"),
  ];
  const k = G.kit;
  rows.push({ key: "kit", label: "Return visits for a missing part", before: k.returns_year_pilot * k.eur_per_return_hyp, before_what: `${k.returns_year_pilot} return visits a year on the 9 pilot vans`,
    after_sales: 0, after_result: k.returns_year_pilot * k.eur_per_return_hyp, how: `€${k.total.toLocaleString("en-GB")} pilot (9 vans), assumed €${k.eur_per_return_hyp} saved per return avoided. Rolled out to all ${k.techs} vans only if the 8-week pilot proves it.`, source: "Parts fitted on return visits, missing from the 2019 van kit" });
  const total = rows.reduce((s, r) => s + r.after_result, 0);
  const lost = rows.reduce((s, r) => s + r.before, 0);
  return {
    rows, lost_per_year: lost, recovered_result: total,
    result_2026: BASELINE.net_result_2026, result_after: BASELINE.net_result_2026 + total, target: BASELINE.net_result_2026 + BASELINE.target_gain,
    cash_once: [
      { label: "Visits still billable today", eur: Number(A.invoices.still_billable_eur), note: "309 visits under 6 weeks old: invoice them this week" },
      { label: "Unpaid invoices never chased", eur: Number(A.reminders.never_reminded_eur), note: "cash in the bank, not profit: reminders signed in batches each morning" },
    ],
    cost: { pilot: k.total, note: "No hiring, no spend over €10,000. The only purchase is the van kit pilot." },
  };
}
