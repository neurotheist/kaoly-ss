import { actions } from "@/lib/data";
import { checkDecision } from "@/lib/decide";
import { allSummaries, BUCKETS, overlay, priorityOf, SECOND_SIGNATURE_EUR, summarize, baseCards, tabOf } from "@/lib/desk/engine";
import { hoursReturned } from "@/lib/desk/hours";
import { guard, roleOf } from "@/lib/auth";
import { canSign, DESK_ROLE, DIRECTION, isDirection } from "@/lib/desk/roles";
import { checkStandards, withOverrides } from "@/lib/desk/standards";
import { DESKS, type Card, type DeskKey, type State } from "@/lib/desk/types";
import { tally } from "@/lib/money";
import { journal, listDecisions, listDrafts, listLifts, listStandardSets, readJournal, saveDecision, saveLift, saveStandardSet, type Decision } from "@/lib/store";

export const dynamic = "force-dynamic";
const BATCH_MAX = 25;
const STATES: State[] = ["ready", "todo", "blocked", "wait", "closed", "done"];

async function context() {
  const [decisions, lifts, sets, drafts] = await Promise.all([listDecisions(), listLifts(), listStandardSets(), listDrafts()]);
  return { decisions, lifts: new Set(lifts.map((l) => l.bucket)), liftList: lifts, std: withOverrides(sets[0]?.minutes), stdSets: sets, drafts };
}

function withDrafts(cards: Card[], drafts: Awaited<ReturnType<typeof listDrafts>>): Card[] {
  const by = new Map(drafts.map((d) => [d.id, d]));
  return cards.map((c0) => {
    const { _rank, _left, ...c } = c0 as Card & { _rank?: number; _left?: number }; void _rank; void _left;
    const d = by.get(c.id);
    return d ? { ...c, message: { channel: d.channel as "email" | "sms", subject: d.subject, body: d.message, source: d.model === "human edit" ? "template" : "ai" } as Card["message"] } : c;
  });
}

/** One desk, one state, one page. The ordered queue is computed by code from the committed data and the signed decisions. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("priority")) {
    const c0 = await context();
    const ctx0 = { decisions: c0.decisions, lifts: c0.lifts };
    const ranked = DESKS.flatMap((d) => overlay(d, ctx0).map((x) => ({ x, p: priorityOf(x) }))).filter((r) => r.p).sort((a, b) => b.p!.score - a.p!.score);
    const n = Math.min(40, Math.max(1, Number(u.searchParams.get("limit") ?? 15)));
    // at most 4 per desk so page 1 mixes the jobs; inside that, strictly by score
    const per: Record<string, number> = {};
    const picked = ranked.filter((r) => (per[r.x.desk] = (per[r.x.desk] ?? 0) + 1) <= 4).slice(0, n);
    const top = withDrafts(picked.map((r) => r.x), c0.drafts).map((card, i) => ({ ...card, priority: { ...picked[i].p!, rank: i + 1 } }));
    const t0 = tally(c0.decisions);
    const log0 = (await readJournal(80)).filter((e) => /^(COL|BIL|QUO|SRV|WAR|LOT|Desk)/.test(e.id) || /Desk|desk/.test(e.object)).slice(0, 25);
    return Response.json({
      desk: "priority", state: "ready", total: ranked.length, cards: top, buckets: [], summaries: allSummaries(ctx0), hours: hoursReturned(c0.decisions, c0.std), standards: c0.std,
      standards_version: c0.stdSets[0]?.version ?? 0, journal: log0, signed_eur: t0.signed_eur, saved_eur: t0.saved_eur,
      roles: { desk: DESK_ROLE.collections, all: DESK_ROLE, direction: DIRECTION }, second_signature_eur: SECOND_SIGNATURE_EUR,
      p_levels: { 1: ranked.filter((r) => r.p!.level === 1).length, 2: ranked.filter((r) => r.p!.level === 2).length, 3: ranked.filter((r) => r.p!.level === 3).length },
    }, { headers: { "Cache-Control": "no-store" } });
  }
  const desk = (u.searchParams.get("desk") ?? "collections") as DeskKey;
  if (!DESKS.includes(desk)) return Response.json({ error: "unknown desk" }, { status: 404 });
  const state = (u.searchParams.get("state") ?? "ready") as State;
  const offset = Math.max(0, Number(u.searchParams.get("offset") ?? 0));
  const limit = Math.min(200, Math.max(1, Number(u.searchParams.get("limit") ?? 40)));
  const bucket = u.searchParams.get("bucket");
  const one = u.searchParams.get("card");
  const c = await context();
  const ctx = { decisions: c.decisions, lifts: c.lifts };
  const all = overlay(desk, ctx);
  let cards = STATES.includes(state) ? all.filter((x) => x.state === state) : all;
  if (bucket) cards = cards.filter((x) => x.blockedBucket === bucket);
  if (state === "done") cards = [...cards].sort((a, b) => String(b.decision?.at).localeCompare(String(a.decision?.at)));
  const page = withDrafts(one ? all.filter((x) => x.id === one) : cards.slice(offset, offset + limit), c.drafts);
  const buckets = desk === "billing" ? BUCKETS.map((b) => {
    const items = all.filter((x) => x.blockedBucket === b.id);
    return { id: b.id, from: b.from, to: b.to, count: items.length, eur: Math.round(items.reduce((a, x) => a + x.eur, 0) * 100) / 100, lifted: c.lifts.has(b.id), open: items.filter((x) => x.state !== "done").length };
  }) : [];
  const log = (await readJournal(80)).filter((e) => /^(COL|BIL|QUO|SRV|WAR|LOT|Desk)/.test(e.id) || /Desk|desk/.test(e.object)).slice(0, 25);
  const t = tally(c.decisions);
  return Response.json({
    desk, state, offset, limit, total: cards.length, cards: page, buckets,
    summaries: allSummaries(ctx), summary: summarize(desk, all),
    hours: hoursReturned(c.decisions, c.std), standards: c.std, standards_version: c.stdSets[0]?.version ?? 0, standards_history: c.stdSets.slice(0, 5),
    lifts: c.liftList.slice(0, 10), journal: log, signed_eur: t.signed_eur, saved_eur: t.saved_eur,
    roles: { desk: DESK_ROLE[desk], all: DESK_ROLE, direction: DIRECTION }, second_signature_eur: SECOND_SIGNATURE_EUR,
    quotes_rate: Number((actions().quotes as unknown as { accept_rate: number }).accept_rate),
  }, { headers: { "Cache-Control": "no-store" } });
}

type Body =
  | { action: "decide"; desk: DeskKey; card: string; by?: string; decision: "validate" | "modify" | "refuse"; amount?: number; reason?: string; message?: { subject: string; body: string } }
  | { action: "batch"; desk: DeskKey; cards: string[]; by?: string }
  | { action: "lift"; bucket: string; by?: string; reason?: string }
  | { action: "standards"; by?: string; minutes?: Record<string, { manual: number; tool: number }>; reason?: string };

const bad = (error: string, status = 422) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const body = (await req.json()) as Body;
  // server-side rights: the role cookie decides, not the name typed in the request
  const refused = await guard(req, body.action === "lift" || body.action === "standards" ? "direction.decide" : "invoice.decide", `desk:${body.action}`);
  if (refused) return refused;
  if (isDirection(body.by) && roleOf(req) !== "management") return bad("Only the Management role can sign as the Direction.", 403);

  if (body.action === "lift") {
    if (!isDirection(body.by)) return bad(`Only the Direction (${DIRECTION.join(" or ")}) can lift the 6-week closing rule.`, 403);
    if (!body.reason?.trim()) return bad("A reason is required: why is this period billable now?");
    if (!BUCKETS.some((b) => b.id === body.bucket)) return bad("Unknown period.", 404);
    const c = await context();
    if (c.lifts.has(body.bucket)) return bad("This period is already unlocked.", 409);
    const at = new Date().toISOString();
    await saveLift({ bucket: body.bucket, by: body.by!, at, reason: body.reason.trim() });
    await journal({ at, actor: body.by!, action: "sign", object: "Desk: 6-week rule lifted", id: `LIFT-${body.bucket}`, detail: body.reason.trim() });
    return Response.json({ ok: true });
  }

  if (body.action === "standards") {
    if (!isDirection(body.by)) return bad("Only the Direction can change the time standards.", 403);
    if (!body.reason?.trim()) return bad("A reason is required: where do these minutes come from?");
    const err = checkStandards(body.minutes);
    if (err) return bad(err);
    const sets = await listStandardSets();
    const set = { version: sets.length + 1, minutes: body.minutes!, by: body.by!, at: new Date().toISOString(), reason: body.reason.trim() };
    await saveStandardSet(set);
    await journal({ at: set.at, actor: set.by, action: "sign", object: "Desk: time standards", id: `STD-v${set.version}`, detail: body.reason.trim() });
    return Response.json({ ok: true, version: set.version });
  }

  const desk = (body as { desk: DeskKey }).desk;
  if (!DESKS.includes(desk)) return bad("Unknown desk.", 404);
  const by = body.by ?? DESK_ROLE[desk];
  if (!canSign(desk, by)) return bad(`${by} does not sign at this desk.`, 403);
  const c = await context();
  const live = overlay(desk, { decisions: c.decisions, lifts: c.lifts });
  const at = new Date().toISOString();

  if (body.action === "batch") {
    const ids = [...new Set(body.cards ?? [])];
    if (!ids.length) return bad("No card selected.");
    if (ids.length > BATCH_MAX) return bad(`A batch is limited to ${BATCH_MAX} cards: one signature, one lot you can read.`);
    const picked = ids.map((id) => live.find((x) => x.id === id));
    const unfit = picked.some((x) => !x || x.state !== "ready" || x.needsSecond || x.tags.includes("to_confirm") || (desk === "billing" && x.tags.includes("approx_contract")));
    if (unfit) return bad("Some cards cannot be signed in a batch: only prepared cards with no doubt flag, under the double-signature threshold.");
    const lot = `LOT-${at.slice(11, 19).replace(/:/g, "")}`;
    for (const x of picked as Card[]) await sign(desk, x, by, at, {});
    await journal({ at, actor: by, action: "validate", object: `Desk: batch (${desk})`, id: lot, detail: `${ids.length} cards signed one by one in a single batch · ${(picked as Card[]).reduce((a, x) => a + x.eur, 0).toFixed(2)} €` });
    return Response.json({ ok: true, signed: ids.length, lot });
  }

  const card = live.find((x) => x.id === body.card);
  if (!card) return bad("Unknown card.", 404);
  if (card.state === "done") return bad("Already decided.", 409);
  if (card.state === "blocked") return bad("Blocked by a rule: only the Direction can unblock it (period unlock on the Billing desk).", 422);
  if (card.state === "closed") return bad("No longer recoverable: nothing to sign.", 422);
  const warn: string[] = card.state === "wait" ? ["Not yet time for this action"] : card.why.code === "bil.lifted" ? ["Rule lifted by the Direction: say what you verified"] : [];
  const err = checkDecision({ decision: body.decision, amount: body.amount, reason: body.reason }, card.eur, warn);
  if (err) return bad(err);
  if (body.decision === "modify" && card.desk !== "billing" && !body.message) return bad("Nothing to edit: change the message or the amount.");
  const second = card.decision?.pending_second ? card.decision : null;
  if (second && second.by === by) return bad("A second signature must come from a different person.", 409);
  await sign(desk, card, by, at, { decision: body.decision, amount: body.amount, reason: body.reason, message: body.message, second: !!second });
  return Response.json({ ok: true, pending: card.needsSecond && !second && body.decision !== "refuse" });
}

async function sign(desk: DeskKey, card: Card, by: string, at: string, o: { decision?: "validate" | "modify" | "refuse"; amount?: number; reason?: string; message?: { subject: string; body: string }; second?: boolean }) {
  const decision = o.decision ?? "validate";
  const tab = tabOf[desk];
  const rowAmount = (m: string) => (desk === "collections" ? card.rows.find((r) => r.id === m)?.x ?? 0 : card.eur);
  const firstOfTwo = card.needsSecond && !o.second && decision !== "refuse";
  const members = baseCards(desk).find((x) => x.id === card.id)?.members ?? card.members;
  for (const m of members) {
    const grid = rowAmount(m);
    const amount = decision === "refuse" ? 0 : decision === "modify" && desk === "billing" && typeof o.amount === "number" ? o.amount : grid;
    const prev = o.second ? (await listDecisions()).find((d) => d.id === m && d.tab === tab) : null;
    const d: Decision = { id: m, tab, decision, amount, grid_amount: grid, reason: o.reason?.trim() || undefined, at, by: prev?.by ?? by, label: card.title, branch: card.tags[0], client: card.title, ...(firstOfTwo ? { status: "pending_second" as const } : {}), ...(o.second ? { second_by: by, second_at: at } : {}) };
    await saveDecision(d);
  }
  if (o.message && decision !== "refuse") {
    const { saveDraft } = await import("@/lib/store");
    await saveDraft({ id: card.id, tab, channel: card.message?.channel ?? "email", subject: o.message.subject, message: o.message.body, at, model: "human edit", placeholders: {} });
  }
  const verb = firstOfTwo ? "sign_first" : o.second ? "sign_second" : decision;
  await journal({ at, actor: by, action: verb, object: `Desk: ${desk}`, id: card.id, detail: `${card.title} · ${members.length} item(s) · ${(decision === "refuse" ? 0 : card.eur).toFixed(2)} €${o.reason ? ` · ${o.reason}` : ""}`, model: "amounts: rule engine · order: code" });
  if (card.message && decision !== "refuse" && !firstOfTwo)
    await journal({ at, actor: by, action: "send", object: "ClientMessage", id: card.id, detail: "sending approved (demo: synthetic data, nothing is sent)" });
}
