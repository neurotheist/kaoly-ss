import { readFileSync } from "node:fs";
import path from "node:path";
import { clients, clientById, contracts, deskFile, history, machinesOf } from "@/lib/data";
import { guard, roleOf } from "@/lib/auth";
import type { Contract } from "@/lib/ontology";
import { paymentFirst } from "@/lib/collect/policy";

export const dynamic = "force-dynamic";

type Payer = { grade: string; invoices: number; late_pct: number; avg_late_d: number; open_late: number; open_late_eur: number };
type Margin = { fee: number; extra_y: number; cost_y: number; margin_y: number; visits_y: number; proposed: number };
type Scores = { as_of: string; payer: Record<string, Payer>; contract_margin: Record<string, Margin> };

let scores: Scores | null = null;
const S = () => (scores ??= JSON.parse(readFileSync(path.join(process.cwd(), "data", "client_scores.json"), "utf8")) as Scores);

let byClient: Map<string, Contract[]> | null = null;
const contractsOf = (id: string) => {
  if (!byClient) {
    byClient = new Map();
    for (const c of contracts()) byClient.set(c.client_id, [...(byClient.get(c.client_id) ?? []), c]);
  }
  return byClient.get(id) ?? [];
};

/** contracts without an end date renew on the anniversary of their start */
const nextRenewal = (k: Contract, today: string) => {
  if (k.end) return k.end;
  let y = Number(today.slice(0, 4));
  let d = `${y}${k.start.slice(4)}`;
  if (d <= today) d = `${++y}${k.start.slice(4)}`;
  return d;
};
const norm = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type Row = { id: string; name: string; segment: string | null; branches: string[]; plan: string | null; contract_id: string | null; renewal: string | null;
  machines: number; grade: string; late_pct: number | null; open_late_eur: number; margin_y: number | null };
let rows: Row[] | null = null;
function allRows(): Row[] {
  if (rows) return rows;
  const s = S();
  rows = clients().map((c) => {
    const active = contractsOf(c.id).filter((k) => k.status === "actif").sort((a, b) => (b.end ?? "").localeCompare(a.end ?? ""))[0] ?? null;
    const p = s.payer[c.id];
    const m = active ? s.contract_margin[active.id] : undefined;
    return { id: c.id, name: c.name, segment: c.segment, branches: c.branches, plan: active?.tier ?? null, contract_id: active?.id ?? null, renewal: active ? nextRenewal(active, s.as_of) : null,
      machines: machinesOf(c.id).length, grade: p?.grade ?? "?", late_pct: p?.late_pct ?? null, open_late_eur: p?.open_late_eur ?? 0, margin_y: m?.margin_y ?? null };
  });
  return rows;
}

const MONEY_ROLES = ["backoffice", "management"];

export async function GET(req: Request) {
  const refused = await guard(req, "clients.view", "clients");
  if (refused) return refused;
  const money = MONEY_ROLES.includes(roleOf(req) ?? "");
  const u = new URL(req.url);
  const id = u.searchParams.get("id");
  if (id) return Response.json(detail(id, money) ?? { error: "Unknown client." }, { status: clientById(id) ? 200 : 404, headers: { "Cache-Control": "no-store" } });

  const q = norm(u.searchParams.get("q") ?? "").trim();
  const plan = u.searchParams.get("plan"), branch = u.searchParams.get("branch"), grade = u.searchParams.get("grade");
  const loss = u.searchParams.get("loss") === "1", sort = u.searchParams.get("sort") ?? "name";
  const page = Math.max(0, Number(u.searchParams.get("page") ?? 0));
  let r = allRows();
  if (q) r = r.filter((x) => norm(x.name).includes(q) || x.id.toLowerCase().includes(q));
  if (plan) r = r.filter((x) => (plan === "none" ? !x.plan : x.plan === plan));
  if (branch) r = r.filter((x) => x.branches.includes(branch));
  if (money && grade) r = r.filter((x) => x.grade === grade);
  if (money && loss) r = r.filter((x) => x.margin_y !== null && x.margin_y < 0);
  if (sort === "late" && money) r = [...r].sort((a, b) => b.open_late_eur - a.open_late_eur);
  else if (sort === "margin" && money) r = [...r].sort((a, b) => (a.margin_y ?? 1e9) - (b.margin_y ?? 1e9));
  else if (sort === "machines") r = [...r].sort((a, b) => b.machines - a.machines);
  const all = allRows();
  const counts = {
    total: all.length,
    plan: { Essentiel: all.filter((x) => x.plan === "Essentiel").length, Confort: all.filter((x) => x.plan === "Confort").length, Premium: all.filter((x) => x.plan === "Premium").length, none: all.filter((x) => !x.plan).length },
    ...(money ? { grade: Object.fromEntries(["A", "B", "C", "D", "?"].map((g) => [g, all.filter((x) => x.grade === g).length])), loss: all.filter((x) => x.margin_y !== null && x.margin_y < 0).length } : {}),
  };
  const strip = (x: Row) => (money ? x : { ...x, grade: undefined, late_pct: undefined, open_late_eur: undefined, margin_y: undefined });
  return Response.json({ money, matched: r.length, page, rows: r.slice(page * 50, page * 50 + 50).map(strip), counts, as_of: S().as_of,
    source: "Merged client record (Sellsy Paris + EBP Lyon) · contrats · parc · Sage / EBP invoices" }, { headers: { "Cache-Control": "no-store" } });
}

function detail(id: string, money: boolean) {
  const c = clientById(id);
  if (!c) return null;
  const s = S(), h = history();
  const ms = machinesOf(id);
  const jobs = ms.flatMap((m) => (h[m.id] ?? []).map(([date, kind, note]) => ({ date, kind, note, machine: m.id, type: m.type }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const ks = contractsOf(id).sort((a, b) => b.start.localeCompare(a.start)).map((k) => ({ ...k, next_renewal: k.status === "actif" ? nextRenewal(k, s.as_of) : null, margin: money ? s.contract_margin[k.id] ?? null : undefined }));
  const d = deskFile();
  const base = { client: { ...c, phone: c.phone ? c.phone.slice(0, 2) + " •• •• •• " + c.phone.slice(-2) : null }, contracts: ks,
    machines: ms.map((m) => ({ id: m.id, type: m.type, brand: m.brand, model: m.model, installed: m.installed, refrigerant: m.refrigerant, last_visit: m.last_visit, breakdowns: m.breakdowns, visits: m.visits, contract_id: m.contract_id })),
    jobs, money, payment_first: paymentFirst(id) };
  if (!money) return base;
  return { ...base, payer: s.payer[id] ?? null,
    overdue: d.reminders.filter((x) => x.client_id === id).sort((a, b) => b.days_late - a.days_late),
    to_invoice: d.invoices.filter((x) => x.client_id === id),
    quotes: d.quotes.filter((x) => x.client_id === id) };
}
