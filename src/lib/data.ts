// Server-only access to the merged Brévane record (data/*.json produced by pipeline/merge.py).
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Client, Contract, Machine, Part, ScheduledJob, Staff } from "./ontology";

const cache = new Map<string, unknown>();
function load<T>(name: string): T {
  if (!cache.has(name)) cache.set(name, JSON.parse(readFileSync(path.join(process.cwd(), "data", `${name}.json`), "utf8")));
  return cache.get(name) as T;
}

export const clients = () => load<Client[]>("clients");
export const machines = () => load<Machine[]>("machines");
export const contracts = () => load<Contract[]>("contracts");
export const staff = () => load<Staff[]>("staff");
export const parts = () => load<Part[]>("parts");
export const schedule = () => load<ScheduledJob[]>("schedule");
export const mergeReport = () => load<Record<string, Record<string, number>>>("merge_report");
export const growth = () => load<Growth>("growth");
export type Growth = {
  billing: Record<"Paris" | "Lyon", { done: number; unbilled: number; eur: number; rate: number; reports: string }> & { months: number };
  as_of: string;
  renewals: { rows: Renewal[]; before_19_jan: NE; before_19_mar: NE; no_date: NE; active_express: number; lost_pct_express: number; lost_pct_tacit: number };
  lost: { rows: Lost[]; n: number; eur: number };
  prospects: { rows: Prospect[]; n: number; n4: number; visits: number; since: string; region: string };
  kit: { vans: number; parts: { ref: string; label: string; family: string; returns_caused: number; unit_cost: number }[]; skipped: { ref: string; label: string; unit_cost: number; returns_caused: number }[]; per_van: number; total: number; cap: number; returns_year_company: number; returns_year_pilot: number; eur_per_return_hyp: number; techs: number; measure_weeks: number; method: string };
};
type NE = { n: number; eur: number };
type Who = { client_id: string | null; name: string; group: string | null };
export type Renewal = Who & { id: string; tier: string; fee: number; machines: number; next: string | null; days: number | null; bucket: "before_19_jan" | "before_19_mar" | "later" | "no_date" };
export type Lost = Who & { id: string; tier: string; fee: number; machines: number; ended: string };
export type Prospect = Who & { ref: string; visits: number; machines: number; last: string; offer_confort: number; ex_client: boolean };
export const history = () => load<Record<string, [string, string, string][]>>("history");

function index<T extends { id: string }>(key: string, rows: () => T[]) {
  if (!cache.has(key)) cache.set(key, new Map(rows().map((r) => [r.id, r])));
  return cache.get(key) as Map<string, T>;
}
export const clientById = (id: string) => index("idx:clients", clients).get(id);
export const machineById = (id: string) => index("idx:machines", machines).get(id);
export const contractById = (id: string) => index("idx:contracts", contracts).get(id);
export const staffById = (id: string) => index("idx:staff", staff).get(id);

export function machinesOf(clientId: string): Machine[] {
  if (!cache.has("idx:mByClient")) {
    const m = new Map<string, Machine[]>();
    for (const x of machines()) {
      const arr = m.get(x.client_id) ?? [];
      arr.push(x);
      m.set(x.client_id, arr);
    }
    cache.set("idx:mByClient", m);
  }
  return (cache.get("idx:mByClient") as Map<string, Machine[]>).get(clientId) ?? [];
}

export function activeContract(clientId: string, machine?: Machine | null): Contract | null {
  if (machine?.contract_id) {
    const c = contractById(machine.contract_id);
    if (c && c.status === "actif") return c;
  }
  return contracts().find((c) => c.client_id === clientId && c.status === "actif") ?? null;
}

const norm = (s: string) =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const STOP = new Set(["le", "la", "les", "de", "du", "des", "chez", "au", "aux", "et", "l", "d", "a", "un", "une", "restaurant", "bis"]);

/** Deterministic candidate search (runs locally, before any AI sees anything). */
export function searchClients(hint: string, branch?: string, limit = 6): { client: Client; score: number }[] {
  const q = norm(hint).split(" ").filter((t) => t.length > 1 && !STOP.has(t));
  if (!q.length) return [];
  const scored: { client: Client; score: number }[] = [];
  for (const c of clients()) {
    const n = norm(`${c.name} ${c.group ?? ""} ${c.address}`);
    let s = 0;
    for (const t of q) if (n.includes(t)) s += t.length > 3 ? 2 : 1;
    if (branch && c.branches.includes(branch as never)) s += 0.5;
    if (s > 0) scored.push({ client: c, score: s });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

export const partByRef = (ref: string) => parts().find((p) => p.ref === ref);
/** Best-matching parts for a label, restricted to the best score, so a brand preference never picks a worse match. */
export function bestParts(label: string): Part[] {
  const q = norm(label).split(" ").filter((t) => t.length > 2);
  const sc = parts().map((p) => ({ p, s: q.filter((t) => norm(`${p.label} ${p.ref} ${p.family}`).includes(t)).length })).filter((x) => x.s > 0);
  const top = Math.max(0, ...sc.map((x) => x.s));
  return sc.filter((x) => x.s === top).map((x) => x.p);
}
export function searchParts(label: string, limit = 3): Part[] {
  const q = norm(label).split(" ").filter((t) => t.length > 2);
  return parts()
    .map((p) => ({ p, s: q.filter((t) => norm(`${p.label} ${p.ref} ${p.family}`).includes(t)).length }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.p);
}

// ---------- back-office outputs (pipeline/backoffice.py, pipeline/forecast.py)
export type ActionTab = { label: string; count: number; total_eur: number; items: Record<string, unknown>[]; [k: string]: unknown };
export const actions = () => load<Record<string, ActionTab>>("actions");
export const shadow = () => load<Record<string, unknown>>("shadow");
export const losses = () => load<{ as_of: string; total_eur: number; bars: { key: string; label: string; eur: number; source: string; detail?: unknown }[]; cash_stuck: { label: string; eur: number } }>("losses");
export const forecast = () => load<Record<string, unknown>>("forecast");
export const traps = () => load<{ runs: number; stable: boolean; tests: { name: string; expect: string; ok: boolean }[] }>("traps");

// ---------- receivables (pipeline/receivables.py): the CFO's customer view and the 13-week-free cash picture
export type Receivables = {
  as_of: string; data_through: string;
  open: { count: number; eur: number; not_due_eur: number };
  overdue: { count: number; eur: number };
  never_reminded: { count: number; eur: number };
  over_180: { key: string; label: string; count: number; eur: number; never_reminded: number; never_eur: number };
  aging: { key: string; label: string; count: number; eur: number; never_reminded: number; never_eur: number }[];
  dso: { computed_days: number; claimed_days: number; open_ttc: number; revenue_12m_ttc: number };
  payment: { paid_count: number; median_terms_days: number; median_days_to_pay: number; paid_late_share: number; median_days_late_when_late: number; reminders_per_invoice: number };
  by_branch: Record<string, { overdue_count: number; overdue_eur: number; never_reminded: number; never_reminded_eur: number; median_days_to_pay: number; paid_late_share: number }>;
  customers_total: number; top10_share: number;
  customers: { client_id: string; name: string; overdue_eur: number; overdue_n: number; oldest_days_late: number; reminders: number; never_n: number; never_eur: number; branches: string[]; grade: string | null }[];
  lines: Record<string, { id: string; branch: string; amount: number; due: string; days_late: number; reminders: number }[]>;
};
export const receivables = () => load<Receivables>("receivables");

// ---------- administration desks (pipeline/backoffice.py → data/desk.json): every line, not just the first 120-200 of actions.json
export type DeskReminder = { id: string; branch: string; client: string; client_id: string | null; client_name: string | null; amount: number; days_late: number; reminders: number; due: string | null; grade: string };
export type DeskInvoice = { id: string; branch: string; client: string; client_id: string | null; client_name: string | null; date: string | null; kind: string; tier: string; hours: number; parts_eur: number; amount: number; within_6w: boolean; age_days: number | null };
export type DeskQuote = { id: string; client: string; client_id: string | null; client_name: string | null; branch: string; object: string; amount: number; sent: string | null; asked: string | null; age_days: number; status: string; origin: string };
export type DeskWarranty = { id: string; visit: string; machine: string; brand: string; part: string; date: string | null; installed: string | null; amount: number; in_time: boolean; age_days: number | null };
export type DeskFile = { as_of: string; reminders: DeskReminder[]; invoices: DeskInvoice[]; quotes: DeskQuote[]; warranties: DeskWarranty[] };
export const deskFile = () => load<DeskFile>("desk");
