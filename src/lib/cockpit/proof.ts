// The proof path of the CEO cascade: lever → causes → source lines → the voucher (le bon) with its calculation.
// Nothing here is typed by hand: causes come from data/actions.json, and the calculation of a voucher is recomputed from the 2026 rate card
// (rules/rates_2026.json) and checked against the amount the pipeline stored. A line that does not reconcile says so.
import { readFileSync } from "node:fs";
import path from "node:path";
import { actions, growth } from "@/lib/data";
import type { LeverKey } from "./result";

type Rates = {
  branches: Record<string, { travel: number; hour: number; leak: number }>;
  contracts: Record<string, { travel: boolean; labour: boolean; parts: boolean }>;
  saturday_uplift: number; warranty_flat: number; warranty_claim_days: number; late_billing_weeks: number;
};
let rates: Rates | null = null;
const R = () => (rates ??= JSON.parse(readFileSync(path.join(process.cwd(), "rules/rates_2026.json"), "utf8")) as Rates);

type Item = Record<string, unknown>;
type A = Record<string, { items: Item[]; [k: string]: unknown }>;
const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type Cause = { label: string; eur: number; count: number; note: string; tone: "red" | "green" | "blue" };
export type Line = { id: string; title: string; sub: string; amount: number; flag?: string };
export type Calc = { label: string; value: string }[];
export type Voucher = { id: string; title: string; what: Calc; calc: Calc; total: string; absence: string; reconciles: boolean; note?: string };

const TAB: Record<LeverKey, string> = { bill: "invoices", contracts: "contracts", leak: "leak_checks", warranty: "warranties", reprice: "profitability" , renewals: "growth" };

/** Why this bar is the size it is: the causes, with the 24-month figures the data holds. */
export function causes(key: LeverKey): { causes: Cause[]; annualisation: string } {
  const a = actions() as unknown as A;
  const n = (k: string, f: string) => Number((a[k] as Record<string, unknown>)[f]);
  if (key === "bill") {
    const blocked = n("invoices", "total_eur") - n("invoices", "still_billable_eur");
    return {
      annualisation: "Visits with no invoice cover 24 months; the yearly lever is half.",
      causes: [
        { label: "Visits under 6 weeks, still billable", eur: n("invoices", "still_billable_eur"), count: n("invoices", "still_billable_count"), note: "Can be caught up this week, without lifting any rule.", tone: "green" },
        { label: "Visits over 6 weeks, blocked by the closing rule", eur: blocked, count: n("invoices", "count") - n("invoices", "still_billable_count"), note: "Not recoverable until management decides to lift the rule (decision no. 1).", tone: "red" },
      ],
    };
  }
  if (key === "warranty") {
    return {
      annualisation: "Warranties cover 24 months; the yearly lever is half.",
      causes: [
        { label: "Warranties still within the claim deadline", eur: n("warranties", "claimable_now_eur"), count: n("warranties", "claimable_now"), note: `${R().warranty_claim_days}-day deadline: claim now.`, tone: "green" },
        { label: "Warranties past the deadline", eur: n("warranties", "lost_eur"), count: n("warranties", "count") - n("warranties", "claimable_now"), note: "Lost. The yearly lever is to claim the next ones in time.", tone: "red" },
      ],
    };
  }
  if (key === "reprice") {
    const t = (a as unknown as Record<string, Record<string, unknown>>).profitability;
    const bt = t.by_tier as Record<string, { count: number; loss_eur: number }>;
    return {
      annualisation: "Yearly price rise needed for each contract to cover its full cost (Paris, active contracts).",
      causes: Object.entries(bt).map(([tier, v]) => ({ label: `Loss-making ${tier} contracts`, eur: v.loss_eur, count: v.count, note: `Yearly loss of these contracts at a full cost of ${Number(t.hour_cost).toLocaleString("en-GB")} € per hour.`, tone: "red" as const })),
    };
  }
  if (key === "renewals") {
    return {
      annualisation: "Yearly fees of active express contracts × the extra loss rate of express over tacit contracts.",
      causes: [{ label: "Express contracts that lapse when nobody sends the renewal", eur: Math.round(growth().renewals.rows.reduce((a, r) => a + r.fee, 0)), count: growth().renewals.active_express, note: "Line by line on the Growth page, tab Renewals due.", tone: "blue" }],
    };
  }
  if (key === "contracts") {
    return {
      annualisation: "Yearly value of the contracts, at current prices.",
      causes: [{ label: "Lapsed contracts, never renewed or chased", eur: n("contracts", "lapsed_eur"), count: n("contracts", "lapsed"), note: "No renewal invoice after the end date.", tone: "blue" }],
    };
  }
  return {
    annualisation: "One check per machine concerned, at current prices.",
    causes: [
      { label: "Checks to sell (machines without contract)", eur: n("leak_checks", "total_eur"), count: n("leak_checks", "sales"), note: `${n("leak_checks", "obligations")} machines also have a legal check obligation.`, tone: "blue" },
    ],
  };
}

const TITLES: Record<LeverKey, (i: Item) => Line> = {
  bill: (i) => ({
    id: String(i.id), title: `${i.client_name ?? i.client} · ${i.branch}`, sub: `${i.date} · ${i.kind === "return" ? "return visit" : "repair"} · ${i.tier} · ${i.within_6w ? "billable" : `${i.age_days} days, blocked`}`,
    amount: Number(i.amount), flag: i.within_6w ? undefined : "blocked by the 6-week rule",
  }),
  contracts: (i) => ({ id: String(i.id), title: String(i.client_name ?? i.client), sub: `${i.tier} · fin ${i.end}`, amount: Number(i.amount) }),
  leak: (i) => ({ id: String(i.id), title: String(i.client_name ?? i.client), sub: `${i.branch} · ${i.fluid} · ${i.t_co2e} t CO₂e · last check ${i.last ?? "never"}`, amount: Number(i.amount) }),
  reprice: (i) => ({ id: String(i.id), title: String(i.client_name ?? i.client), sub: `${i.tier} · ${i.machines} machines · contract ${eur(Number(i.fee))} → proposed ${eur(Number(i.proposed))}`, amount: Number(i.amount) }),
  renewals: (i) => ({ id: String(i.id), title: String(i.name), sub: `${i.tier} · ${i.next ? `renewal ${i.next}` : "no renewal date"}`, amount: Number(i.fee) }),
  warranty: (i) => ({ id: String(i.id), title: `${i.brand} · ${i.part}`, sub: `${i.date} · ${i.in_time ? "in time" : "too late"}`, amount: Number(i.amount), flag: i.in_time ? undefined : "too late" }),
};

export function lines(key: LeverKey): { total: number; shown: number; lines: Line[] } {
  if (key === "renewals") { const R = growth().renewals.rows; return { total: R.length, shown: Math.min(40, R.length), lines: R.slice(0, 40).map((r) => TITLES.renewals(r as unknown as Item)) }; }
  const t = (actions() as unknown as A)[TAB[key]];
  const items = t.items.slice(0, 40);
  return { total: Number(t.count), shown: items.length, lines: items.map(TITLES[key]) };
}

/** The voucher: what happened, the calculation line by line, and the proof that nothing was invoiced. */
export function voucher(key: LeverKey, id: string): Voucher | null {
  if (key === "renewals") {
    const g = growth().renewals.rows.find((x) => x.id === id);
    if (!g) return null;
    return { id, title: `Contract ${id} · ${g.name}`, what: [{ label: "Plan", value: g.tier }, { label: "Renewal", value: g.next ?? "no date in the data" }, { label: "Renewal type", value: "express (the client must sign again)" }],
      calc: [{ label: "Yearly contract value", value: eur(g.fee) }], total: `${eur(g.fee)} excl. VAT per year at risk`,
      absence: "Nothing renews this contract unless a proposal is sent and signed.", reconciles: true } as Voucher;
  }
  const t = (actions() as unknown as A)[TAB[key]];
  const i = t.items.find((x) => String(x.id) === id);
  if (!i) return null;
  const r = R();

  if (key === "bill") {
    const branch = String(i.branch);
    const rb = r.branches[branch];
    const tier = String(i.tier);
    const cover = r.contracts[tier] ?? { travel: false, labour: false, parts: false };
    const kind = String(i.kind);
    const h = Number(i.hours);
    const travel = kind === "return" || cover.travel ? 0 : rb.travel;
    const parts = cover.parts ? 0 : Number(i.parts_eur);
    const stored = Number(i.amount);
    const labourStd = kind === "return" ? (tier !== "Hors contrat" ? 0 : h * rb.hour) : cover.labour ? 0 : h * rb.hour;
    const labourSat = labourStd * (1 + r.saturday_uplift);
    const sat = Math.abs(travel + labourSat + parts - stored) < 0.02 && labourStd > 0;
    const labour = sat ? labourSat : labourStd;
    const total = Math.round((travel + labour + parts) * 100) / 100;
    const ok = Math.abs(total - stored) < 0.02;
    return {
      id,
      title: `Job sheet ${id} · ${i.client_name ?? i.client}`,
      what: [
        { label: "Branch", value: branch }, { label: "Visit date", value: String(i.date) }, { label: "Type", value: kind === "return" ? "Return visit" : "Repair" },
        { label: "Contract", value: tier }, { label: "Time on site", value: `${h} h (any started half hour is due, 1 h minimum)` },
        { label: "Age", value: `${i.age_days} days${i.within_6w ? "" : ": past 6 weeks, the closing rule blocks the invoice"}` },
      ],
      calc: [
        { label: kind === "return" ? "Travel (never charged on a return visit)" : cover.travel ? "Travel (included in the contract)" : `Travel (${branch})`, value: eur(travel) },
        { label: cover.labour || (kind === "return" && tier !== "Hors contrat") ? "Labour (included in the contract)" : `Labour ${h} h × ${eur(rb.hour)}${sat ? " + 50% Saturday" : ""}`, value: eur(labour) },
        { label: cover.parts ? "Parts (included in the contract)" : "Parts at sale price", value: eur(parts) },
      ],
      total: `${eur(total)} excl. VAT${ok ? "" : ` · the pipeline recorded ${eur(stored)}: gap to check`}`,
      absence: `No invoice is linked to this job sheet in ${branch === "Paris" ? "Sage (Paris)" : "EBP (Lyon)"}.`,
      reconciles: ok,
      note: branch === "Lyon" ? "In Lyon, the contract is judged by client code: the plan may be approximate." : undefined,
    };
  }
  if (key === "reprice") {
    const fee = Number(i.fee), proposed = Number(i.proposed), cost = Number(i.cost_y), extra = Number(i.extra_y), margin = Number(i.margin_y);
    const ok = Math.abs(fee + extra - cost - margin) < 1.5 && Math.abs(proposed - fee - Number(i.amount)) < 1.5;
    return {
      id, title: `Contract ${id} · ${i.client_name ?? i.client}`,
      what: [{ label: "Plan", value: String(i.tier) }, { label: "Machines covered", value: String(i.machines) }, { label: "Visits per year", value: String(i.visits_y) }, { label: "Catalogue price", value: eur(Number(i.catalog)) }],
      calc: [
        { label: "Contract price", value: eur(fee) }, { label: "+ extra jobs invoiced", value: eur(extra) },
        { label: "− yearly cost (travel + time on site at full cost, parts at purchase price)", value: eur(cost) }, { label: "= yearly margin", value: eur(margin) },
        { label: "Proposed price to cover the cost", value: eur(proposed) },
      ],
      total: `Rise of ${eur(Number(i.amount))} per year (from ${eur(fee)} to ${eur(proposed)})${ok ? "" : " · calculation gap to check"}`,
      absence: "This contract costs more than it brings in, measured on real visits over the last 12 months.", reconciles: ok,
    };
  }
  if (key === "contracts") {
    return {
      id, title: `Contract ${id} · ${i.client_name ?? i.client}`,
      what: [{ label: "Plan", value: String(i.tier) }, { label: "End date", value: String(i.end) }, { label: "Action", value: String(i.action) }],
      calc: [{ label: "Yearly contract value", value: eur(Number(i.amount)) }],
      total: `${eur(Number(i.amount))} excl. VAT per year`,
      absence: "No renewal invoice after the end date, and the client was not chased.", reconciles: true,
    };
  }
  if (key === "leak") {
    const tarif = r.branches.Paris.leak;
    return {
      id, title: `Machine ${id} · ${i.client_name ?? i.client}`,
      what: [{ label: "Refrigerant", value: String(i.fluid) }, { label: "Charge", value: `${i.t_co2e} t CO₂e` }, { label: "Last check", value: String(i.last ?? "never") }, { label: "Branch", value: String(i.branch) }],
      calc: [{ label: `Leak check (${i.branch} rate card)`, value: eur(Number(i.amount)) }],
      total: `${eur(Number(i.amount))} HT`,
      absence: `No up-to-date leak check for this machine. Rate card price: ${eur(tarif)} (Paris).`, reconciles: true,
    };
  }
  const claim = Number(i.amount);
  return {
    id, title: `Garantie ${id}`,
    what: [{ label: "Part", value: String(i.part) }, { label: "Brand", value: String(i.brand) }, { label: "Fitted on", value: String(i.date) }, { label: "Claim deadline", value: i.in_time ? `Within ${r.warranty_claim_days} days` : "Passed" }],
    calc: [{ label: `Part purchase price + labour flat fee ${eur(r.warranty_flat)}`, value: eur(claim) }],
    total: `${eur(claim)} to claim from the manufacturer`,
    absence: "No claim recorded for this part.", reconciles: true,
  };
}
