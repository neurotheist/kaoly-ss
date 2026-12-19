// The desk engine: pure code, no AI, no I/O except the committed data files. Same data in, same ordered queue out.
// Order rules (written down in docs/tranche3 and shown on screen as "why now"):
//  collections: euros at risk = overdue TTC × measured probability of paying late for the client's grade; ties: oldest, then id
//  billing:     visits still billable first, closest to the 6-week limit first; then amount; blocked ones grouped by age
//  quotes:      never sent first; then follow-ups 7-30 days, 31-90 days; by amount; older than a year is closed
//  service:     the pipeline's order (new breakdown first, then repeated calls, then wait)
//  warranties:  fewest days left before the 60-day deadline first
import { readFileSync } from "node:fs";
import path from "node:path";
import { actions, contracts, deskFile, machinesOf, schedule, staffById, clientById } from "../data";
import type { Decision } from "../store";
import { callbackMessage, quoteMessage, reminderMessage } from "./templates";
import type { Card, DeskKey, DeskSummary, Fact, Row, State } from "./types";
import { DESKS } from "./types";

export const SIX_WEEKS_DAYS = 42;
export const SECOND_SIGNATURE_EUR = 5000;
export const CHASE_DAYS: Record<string, number> = { A: 15, B: 7, C: 0, D: -10, "?": 7 };
/** Measured on invoices due after 2026-06-01 for clients graded on earlier history (data/actions.json → payers.backtest_late_pct). */
export const P_LATE: Record<string, number> = { A: 0.012, B: 0.567, C: 0.593, D: 0.787, "?": 0.633 };
export const BUCKETS = [
  { id: "b1", from: 43, to: 90 }, { id: "b2", from: 91, to: 180 }, { id: "b3", from: 181, to: 365 }, { id: "b4", from: 366, to: 99999 },
] as const;
const bucketOf = (age: number) => BUCKETS.find((b) => age >= b.from && age <= b.to)!.id;

type RankCard = Card & { _rank: number };
type LeftCard = Card & { _left: number };
type Ctx = { decisions: Decision[]; lifts: Set<string> };
const ymd = (s: string | null | undefined) => s ?? "";
const r2 = (n: number) => Math.round(n * 100) / 100;

function contractOf(clientId: string | null) {
  if (!clientId) return null;
  const all = contracts().filter((c) => c.client_id === clientId);
  return all.find((c) => c.status === "actif") ?? all.sort((a, b) => String(b.end).localeCompare(String(a.end)))[0] ?? null;
}
const contractFact = (clientId: string | null): Fact[] => {
  const c = contractOf(clientId);
  if (!c) return [{ k: "contract", v: "", vk: "contract.none" }];
  return [{ k: "contract", v: `${c.tier} · ${c.id}${c.end ? ` · ${c.end}` : ""}`, vk: c.status === "actif" ? "contract.active" : c.status === "résilié" ? "contract.cancelled" : "contract.lapsed" }];
};

// ------------------------------------------------------------------ base cards (no decisions yet), cached
const base = new Map<DeskKey, Card[]>();

function collections(): Card[] {
  const groups = new Map<string, ReturnType<typeof deskFile>["reminders"]>();
  for (const x of deskFile().reminders) {
    const key = x.client_id ?? `src:${x.client}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(x);
  }
  const cards = [...groups.entries()].map(([key, rows]) => {
    rows.sort((a, b) => b.days_late - a.days_late || a.id.localeCompare(b.id));
    const total = r2(rows.reduce((a, r) => a + r.amount, 0));
    const grade = rows[0].grade;
    const maxLate = rows[0].days_late;
    const maxRem = Math.max(...rows.map((r) => r.reminders));
    const never = rows.every((r) => r.reminders === 0);
    const name = rows[0].client_name ?? rows[0].client;
    const branches = [...new Set(rows.map((r) => r.branch))].sort();
    const chase = CHASE_DAYS[grade] ?? 7;
    let state: State = "ready";
    let why: Card["why"] = { code: never ? "col.first" : "col.followup", p: { days: maxLate, n: rows.length } };
    if (maxLate < chase) { state = "wait"; why = { code: "col.wait", p: { grade, after: chase, days: maxLate } }; }
    else if (total >= SECOND_SIGNATURE_EUR) { state = "todo"; why = { code: "col.phone_big", p: { eur: total } }; }
    else if (maxRem >= 2) { state = "todo"; why = { code: "col.phone_escalate", p: { n: maxRem } }; }
    const msg = reminderMessage(name, rows);
    const tags = [...branches, `grade.${grade}`, ...(never ? ["never_reminded"] : []), ...(branches.includes("Lyon") ? ["approx_contract"] : [])];
    return {
      id: `COL:${key}`, desk: "collections" as DeskKey, state, title: name, tags, eur: total, eurKey: "overdue_ttc",
      minutes: state === "ready" ? 2 : 8, why,
      facts: [
        { k: "grade", v: grade, vk: "grade.explain" },
        { k: "p_late", v: String(Math.round((P_LATE[grade] ?? 0.633) * 100)) },
        { k: "reminders_sent", v: String(maxRem) },
        { k: "oldest", v: `${maxLate}` },
        ...contractFact(rows[0].client_id),
        { k: "risk", v: String(r2(total * (P_LATE[grade] ?? 0.633))) },
      ],
      rows: rows.map((r) => ({ id: r.id, a: ymd(r.due), b: r.branch, n: r.days_late, x: r.amount, c: String(r.reminders) })),
      rowKeys: ["col.invoice", "col.due", "col.amount"] as Card["rowKeys"],
      members: rows.map((r) => r.id), message: msg, needsSecond: total >= SECOND_SIGNATURE_EUR, decision: null,
      _rank: total * (P_LATE[grade] ?? 0.633),
    } as Card & { _rank: number };
  });
  return cards.sort((a, b) => (b as RankCard)._rank - (a as RankCard)._rank || b.eur - a.eur || a.id.localeCompare(b.id));
}

function billing(): Card[] {
  const R = rates();
  const cards: (Card & { _rank?: number })[] = deskFile().invoices.map((i) => {
    const age = i.age_days ?? 0;
    const left = SIX_WEEKS_DAYS - age;
    const lyon = i.branch === "Lyon";
    const name = i.client_name ?? i.client;
    const calc = voucherLines(i, R);
    const blocked = !i.within_6w;
    const tags = [i.branch, ...(lyon ? ["approx_contract"] : []), ...(calc.ok ? [] : ["to_confirm"])];
    return {
      id: `BIL:${i.id}`, desk: "billing" as DeskKey, state: (blocked ? "blocked" : calc.ok ? "ready" : "todo") as State, title: name, tags, eur: i.amount, eurKey: "to_invoice_ht",
      minutes: 2, blockedBucket: blocked ? bucketOf(age) : undefined,
      why: (blocked ? { code: "bil.blocked", p: { age, over: age - SIX_WEEKS_DAYS } } : { code: left <= 7 ? "bil.urgent" : "bil.billable", p: { left, age } }) as Card["why"],
      facts: [
        { k: "visit", v: i.id, mono: true }, { k: "date", v: ymd(i.date) }, { k: "kind", v: i.kind, vk: `kind.${i.kind}` },
        { k: "tier", v: i.tier }, { k: "hours", v: String(i.hours) }, { k: "age", v: String(age) },
      ],
      rows: calc.rows, rowKeys: ["bil.line", "bil.rule", "bil.amount"],
      members: [i.id], needsSecond: i.amount >= SECOND_SIGNATURE_EUR, decision: null,
      _rank: blocked ? -1 : 1e6 - left * 1e3 + i.amount / 1e3,
    };
  });
  return cards.sort((a, b) => (b._rank! - a._rank!) || b.eur - a.eur || a.id.localeCompare(b.id));
}

type Rates = { branches: Record<string, { travel: number; hour: number }>; contracts: Record<string, { travel: boolean; labour: boolean; parts: boolean }>; saturday_uplift: number };
let ratesCache: Rates | null = null;
function rates(): Rates {
  if (!ratesCache) {
    ratesCache = JSON.parse(readFileSync(path.join(process.cwd(), "rules/rates_2026.json"), "utf8")) as Rates;
  }
  return ratesCache;
}
/** The calculation behind the amount, recomputed from the 2026 rate card; `ok` = it reproduces the stored amount to the cent. */
function voucherLines(i: { branch: string; tier: string; kind: string; hours: number; parts_eur: number; amount: number }, R: Rates) {
  const rb = R.branches[i.branch];
  const cover = R.contracts[i.tier] ?? { travel: false, labour: false, parts: false };
  const travel = i.kind === "return" || cover.travel ? 0 : rb.travel;
  const parts = cover.parts ? 0 : i.parts_eur;
  const labourStd = i.kind === "return" ? (i.tier !== "Hors contrat" ? 0 : i.hours * rb.hour) : cover.labour ? 0 : i.hours * rb.hour;
  const labourSat = labourStd * (1 + R.saturday_uplift);
  const sat = labourStd > 0 && Math.abs(travel + labourSat + parts - i.amount) < 0.02;
  const labour = sat ? labourSat : labourStd;
  const total = r2(travel + labour + parts);
  const rows: Row[] = [
    { id: "travel", a: i.kind === "return" ? "rule.return_free" : cover.travel ? "rule.in_contract" : "rule.rate_travel", x: r2(travel) },
    { id: "labour", a: labour === 0 ? (i.tier === "Hors contrat" ? "rule.none" : "rule.in_contract") : sat ? "rule.rate_hour_sat" : "rule.rate_hour", b: String(i.hours), x: r2(labour) },
    { id: "parts", a: cover.parts ? "rule.in_contract" : "rule.parts_price", x: r2(parts) },
    { id: "total", a: "rule.total", x: total },
  ];
  return { rows, ok: Math.abs(total - i.amount) < 0.02 };
}

function quotes(): Card[] {
  const rate = Number((actions().quotes as unknown as { accept_rate: number }).accept_rate);
  const cards: (Card & { _rank: number })[] = deskFile().quotes.map((q) => {
    const name = q.client_name ?? q.client;
    const never = q.status === "a_envoyer";
    const ref = q.age_days;
    let state: State = "ready"; let tier = 0;
    let why: Card["why"] = { code: "quo.never_sent", p: { days: ref } };
    if (ref > 365) { state = "closed"; why = { code: "quo.closed", p: { days: ref } }; tier = 9; }
    else if (never) { tier = 0; if (q.amount >= 20000) { state = "todo"; why = { code: "quo.big_unsent", p: { days: ref } }; } }
    else if (ref < 7) { state = "wait"; why = { code: "quo.wait", p: { days: ref } }; tier = 5; }
    else if (q.amount >= 20000) { state = "todo"; why = { code: "quo.big", p: { days: ref } }; tier = ref <= 30 ? 1 : 2; }
    else if (ref <= 30) { tier = 1; why = { code: "quo.follow_recent", p: { days: ref } }; }
    else if (ref <= 90) { tier = 2; why = { code: "quo.follow", p: { days: ref } }; }
    else { state = "todo"; tier = 3; why = { code: "quo.phone", p: { days: ref } }; }
    const kind = never ? "send" : "followup";
    return {
      id: `QUO:${q.id}`, desk: "quotes" as DeskKey, state, title: name, tags: [q.branch, ...(never ? ["never_sent"] : [])], eur: q.amount, eurKey: "quote_ht", minutes: state === "ready" ? 2 : 6,
      why, facts: [
        { k: "quote", v: q.id, mono: true }, { k: "object", v: q.object }, { k: "origin", v: q.origin }, { k: "asked", v: ymd(q.asked) }, { k: "sent", v: ymd(q.sent), vk: q.sent ? undefined : "quote.not_sent" },
        { k: "expected", v: String(r2(q.amount * rate)) }, { k: "accept", v: String(Math.round(rate * 100)) },
      ],
      rows: [], members: [q.id], message: state === "closed" ? undefined : quoteMessage(kind, name, q), needsSecond: q.amount >= SECOND_SIGNATURE_EUR && false, decision: null,
      _rank: (9 - tier) * 1e9 + q.amount,
    };
  });
  return cards.sort((a, b) => b._rank - a._rank || a.id.localeCompare(b.id));
}

function service(): Card[] {
  const sched = schedule();
  const items = actions().callbacks.items as { id: string; client: string | null; client_id?: string | null; client_name?: string | null; caller: string; calls: number; last: string; wait_s: number; queue: string; reason: string; phone_masked: string }[];
  return items.map((c) => {
    const cid = c.client_id ?? null;
    const known = !!cid;
    const name = c.client_name ?? c.phone_masked;
    const visit = cid ? sched.filter((s) => s.client_id === cid && s.status === "planifiee" && s.date >= "2026-12-19").sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot))[0] ?? null : null;
    const tech = visit?.tech_id ? staffById(visit.tech_id) : null;
    const machines = cid ? machinesOf(cid).length : 0;
    const urgent = c.reason === "nouvelle panne";
    return {
      id: `SRV:${c.id}`, desk: "service" as DeskKey, state: "todo" as State, title: name, tags: [c.queue, ...(known ? [] : ["unknown_caller"])], eur: 0, eurKey: "none", minutes: 3,
      why: { code: urgent ? "srv.breakdown" : known ? "srv.missed" : "srv.unknown", p: { calls: c.calls, wait: c.wait_s } },
      facts: [
        { k: "reason", v: c.reason }, { k: "calls", v: String(c.calls) }, { k: "wait", v: String(c.wait_s) }, { k: "last", v: c.last }, { k: "phone", v: c.phone_masked, mono: true },
        ...(known ? [...contractFact(cid), { k: "machines", v: String(machines) }] : []),
        visit ? { k: "next_visit", v: `${visit.date} · ${visit.slot}${tech ? ` · ${tech.first} ${tech.last}` : ""}` } : { k: "next_visit", v: "", vk: "visit.none" },
      ],
      rows: [], members: [c.id], message: known ? callbackMessage(name, visit ? { date: visit.date, slot: visit.slot } : null) : undefined, needsSecond: false, decision: null,
      link: cid ? { href: `/boite`, label: "inbox" } : undefined,
    } as Card;
  });
}

function warranties(): Card[] {
  const cards = deskFile().warranties.map((w) => {
    const age = w.age_days ?? 0; const left = 60 - age;
    return {
      id: `WAR:${w.id}`, desk: "warranties" as DeskKey, state: (w.in_time ? "ready" : "closed") as State, title: `${w.brand} · ${w.part}`, tags: [w.brand], eur: w.amount, eurKey: "claim", minutes: 1,
      why: w.in_time ? { code: left <= 10 ? "war.urgent" : "war.open", p: { left } } : { code: "war.lost", p: { over: age - 60 } },
      facts: [{ k: "visit", v: w.visit, mono: true }, { k: "machine", v: w.machine, mono: true }, { k: "brand", v: w.brand }, { k: "part", v: w.part, mono: true }, { k: "fitted", v: ymd(w.date) }, { k: "commissioned", v: ymd(w.installed) }, { k: "age", v: String(age) }],
      rows: [], members: [w.id], needsSecond: false, decision: null, _left: left,
    } as Card & { _left: number };
  });
  return cards.sort((a, b) => (a.state === "ready" ? 0 : 1) - (b.state === "ready" ? 0 : 1) || (a as LeftCard)._left - (b as LeftCard)._left || a.id.localeCompare(b.id));
}

const BUILD: Record<DeskKey, () => Card[]> = { collections, billing, quotes, service, warranties };
export function baseCards(desk: DeskKey): Card[] {
  if (!base.has(desk)) base.set(desk, BUILD[desk]());
  return base.get(desk)!;
}

// ------------------------------------------------------------------ overlay: decisions and lifts
export const tabOf: Record<DeskKey, string> = { collections: "reminders", billing: "invoices", quotes: "quotes", service: "callbacks", warranties: "warranties" };

export function overlay(desk: DeskKey, ctx: Ctx): Card[] {
  const byId = new Map(ctx.decisions.filter((d) => d.tab === tabOf[desk]).map((d) => [d.id, d]));
  return baseCards(desk).map((c) => {
    const ds = c.members.map((m) => byId.get(m)).filter(Boolean) as Decision[];
    const left = c.members.filter((m) => !byId.has(m));
    let state = c.state;
    // a lifted age bucket moves its blocked visits to "todo": a person bills them, with a written reason
    if (desk === "billing" && state === "blocked" && c.blockedBucket && ctx.lifts.has(c.blockedBucket)) state = "todo";
    const why = desk === "billing" && c.state === "blocked" && state === "todo" ? { code: "bil.lifted", p: c.why.p } : c.why;
    if (ds.length && left.length === 0 && ds.every((d) => d.status === "pending_second")) {
      const d = ds[0];
      return { ...c, state: "todo" as State, why: { code: "sig.pending", p: { by: d.by } }, decision: { decision: d.decision, by: d.by, at: d.at, reason: d.reason, amount: ds.reduce((a, x) => a + x.amount, 0), pending_second: true } };
    }
    if (ds.length && left.length === 0) {
      const d = ds[0];
      return { ...c, state: "done" as State, why, decision: { decision: d.decision, by: d.by, at: d.at, reason: d.reason, amount: ds.reduce((a, x) => a + x.amount, 0), pending_second: false } };
    }
    return { ...c, state, why, members: left };
  });
}

export function summarize(desk: DeskKey, cards: Card[]): DeskSummary {
  const counts = { ready: 0, todo: 0, blocked: 0, wait: 0, closed: 0, done: 0 } as Record<State, number>;
  const eurs = { ready: 0, todo: 0, blocked: 0, wait: 0, closed: 0, done: 0 } as Record<State, number>;
  const mins = { ready: 0, todo: 0 };
  for (const c of cards) { counts[c.state]++; eurs[c.state] += c.eur; if (c.state === "ready" || c.state === "todo") mins[c.state] += c.minutes; }
  for (const k of Object.keys(eurs) as State[]) eurs[k] = r2(eurs[k]);
  const extra: DeskSummary["extra"] = {};
  if (desk === "collections") extra.invoices_total = deskFile().reminders.length;
  if (desk === "quotes") extra.accept_rate = Number((actions().quotes as unknown as { accept_rate: number }).accept_rate);
  return { desk, counts, eur: eurs, minutes: { ready: Math.round(mins.ready), todo: Math.round(mins.todo) }, extra };
}

export function allSummaries(ctx: Ctx) { return DESKS.map((d) => summarize(d, overlay(d, ctx))); }

// ------------------------------------------------------------------ 360° lookup (finding the client takes a minute per call today)
export function clientCard(clientId: string) {
  const c = clientById(clientId);
  if (!c) return null;
  const sched = schedule().filter((s) => s.client_id === clientId && s.status === "planifiee" && s.date >= "2026-12-19").sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));
  const od = deskFile().reminders.filter((r) => r.client_id === clientId);
  const qs = deskFile().quotes.filter((q) => q.client_id === clientId && q.age_days <= 365);
  const un = deskFile().invoices.filter((i) => i.client_id === clientId);
  const k = contractOf(clientId);
  return {
    id: c.id, name: c.name, branches: c.branches, address: c.address, phone: (c as { phone?: string }).phone ?? null,
    contract: k ? { id: k.id, tier: k.tier, status: k.status, end: k.end } : null,
    machines: machinesOf(clientId).length,
    next_visits: sched.slice(0, 3).map((s) => ({ date: s.date, slot: s.slot, tech: s.tech_id ? (() => { const t = staffById(s.tech_id!); return t ? `${t.first} ${t.last}` : null; })() : null, type: s.type, note: s.note ?? null })),
    overdue: { count: od.length, eur: r2(od.reduce((a, r) => a + r.amount, 0)), never_reminded: od.filter((r) => r.reminders === 0).length },
    open_quotes: { count: qs.length, eur: r2(qs.reduce((a, q) => a + q.amount, 0)) },
    unbilled: { count: un.length, eur: r2(un.reduce((a, i) => a + i.amount, 0)), billable_now: un.filter((i) => i.within_6w).length },
  };
}


/** One ranking for all desks, so page 1 can say what to sign first. Score = money that can still be won or saved, weighted only by
 *  a rule deadline: a visit that closes within 7 days (6-week rule) or a warranty claim within 10 days counts triple.
 *  Collections use the measured expected loss, quotes the measured acceptance rate. Customer service has no euros: it stays on its own desk. */
export function priorityOf(c: Card): { score: number; level: 1 | 2 | 3; days?: number } | null {
  if (c.state !== "ready" && c.state !== "todo") return null;
  if (c.desk === "service") return null;
  const fact = (k: string) => Number(c.facts.find((f) => f.k === k)?.v ?? NaN);
  const left = Number((c.why.p as Record<string, number> | undefined)?.left ?? NaN);
  let base = c.eur;
  if (c.desk === "collections" && Number.isFinite(fact("risk"))) base = fact("risk");
  if (c.desk === "quotes" && Number.isFinite(fact("expected"))) base = fact("expected");
  const urgent = (c.desk === "billing" && left <= 7) || (c.desk === "warranties" && left <= 10);
  const score = Math.round(base * (urgent ? 3 : 1) * 100) / 100;
  const level: 1 | 2 | 3 = urgent || score >= 3000 ? 1 : score >= 800 ? 2 : 3;
  return { score, level, days: Number.isFinite(left) ? left : undefined };
}
