import { guard, roleOf, signer } from "@/lib/auth";
import { growth } from "@/lib/data";
import { readFileSync } from "node:fs";
import path from "node:path";
import { addGrowth, growthLog, journal, type GrowthDone } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Contracts and growth: express renewals coming due, lost contracts to win back, prospects, and the van kit pilot. */
export async function GET(req: Request) {
  const refused = await guard(req, "clients.view", "growth");
  if (refused) return refused;
  const G = growth();
  const done = await growthLog();
  const u = new URL(req.url);
  const tab = u.searchParams.get("tab") ?? "renewals";
  const q = (u.searchParams.get("q") ?? "").toLowerCase();
  const bucket = u.searchParams.get("bucket");
  const page = Math.max(0, Number(u.searchParams.get("page") ?? 0));
  const match = (r: { name: string; group: string | null }) => !q || `${r.name} ${r.group ?? ""}`.toLowerCase().includes(q);
  const mark = <T extends { id?: string; ref?: string }>(r: T) => ({ ...r, done: done[`${tab}:${r.id ?? r.ref}`] ?? null });
  let rows: unknown[] = [], total = 0;
  if (tab === "renewals") { const x = G.renewals.rows.filter((r) => match(r) && (!bucket || r.bucket === bucket)); total = x.length; rows = x.slice(page * 50, page * 50 + 50).map(mark); }
  if (tab === "winback") { const x = G.lost.rows.filter(match); total = x.length; rows = x.slice(page * 50, page * 50 + 50).map(mark); }
  if (tab === "prospects") { const x = G.prospects.rows.filter((r) => match(r) && (bucket !== "ex" || r.ex_client)); total = x.length; rows = x.slice(page * 50, page * 50 + 50).map(mark); }
  const signed = Object.values(done);
  const sum = (k: GrowthDone["kind"]) => ({ n: signed.filter((d) => d.kind === k).length, eur: Math.round(signed.filter((d) => d.kind === k).reduce((s, d) => s + d.eur, 0)) });
  const { rows: _r, ...ren } = G.renewals; const { rows: _l, ...lost } = G.lost; const { rows: _p, ...pros } = G.prospects;
  void _r; void _l; void _p;
  const H = JSON.parse(readFileSync(path.join(process.cwd(), "data", "heat.json"), "utf8")) as { monthly: { month: string; breakdowns_paris: number; breakdowns_lyon: number; missed_pct: number }[]; evidence: Record<string, number | string>; campaign: { targets: unknown[] } };
  const season = { monthly: H.monthly.slice(-12).map((m) => ({ month: m.month, breakdowns: m.breakdowns_paris + m.breakdowns_lyon, missed_pct: m.missed_pct })), evidence: H.evidence, targets: H.campaign.targets.length };
  return Response.json({
    season, prospects_offer_eur: Math.round(G.prospects.rows.reduce((s, r) => s + r.offer_confort, 0)), as_of: G.as_of, renewals: ren, lost, prospects: pros, kit: { ...G.kit, done: done["kit:pilot"] ?? null },
    tab, rows, total, page, role: roleOf(req),
    tracking: { renewal: sum("renewal"), winback: sum("winback"), prospect: sum("prospect") },
  }, { headers: { "Cache-Control": "no-store" } });
}

type Body = { kind: "renewal" | "winback" | "prospect" | "kit"; ids: string[] };
const RIGHT = { renewal: "invoice.decide", winback: "invoice.decide", prospect: "invoice.decide", kit: "direction.decide" } as const;
const TAB = { renewal: "renewals", winback: "winback", prospect: "prospects", kit: "kit" } as const;

/** A person signs: a renewal proposal, a win-back offer, a contract offer to a prospect (batches of 25 at most), or the van kit pilot (management only). Demo: nothing is sent. */
export async function POST(req: Request) {
  const body = (await req.json()) as Body;
  if (!RIGHT[body.kind]) return Response.json({ error: "Unknown action." }, { status: 422 });
  const refused = await guard(req, RIGHT[body.kind], `growth:${body.kind}`);
  if (refused) return refused;
  const G = growth();
  const by = signer(req), at = new Date().toISOString();
  const done = await growthLog();
  if (body.kind === "kit") {
    const k = G.kit;
    if (k.total > k.cap) return Response.json({ error: "Over the 10 000 € cap: needs the court administrator." }, { status: 409 });
    if (done["kit:pilot"]) return Response.json({ error: "Already signed." }, { status: 409 });
    await addGrowth("kit:pilot", { kind: "kit", at, by, eur: k.total, label: `${k.vans} vans x ${k.parts.length} parts` });
    await journal({ at, actor: by, action: "validate", object: "Van kit pilot", id: "kit:pilot", detail: `${k.vans} vans x ${k.parts.length} parts = ${k.total.toFixed(2)} € (under the ${k.cap} € cap) · measure for ${k.measure_weeks} weeks` });
    return Response.json({ ok: true, signed: 1 });
  }
  const ids = [...new Set(body.ids ?? [])];
  if (!ids.length) return Response.json({ error: "Nothing selected." }, { status: 422 });
  if (ids.length > 25) return Response.json({ error: "A batch is limited to 25." }, { status: 422 });
  const src = body.kind === "renewal" ? G.renewals.rows : body.kind === "winback" ? G.lost.rows : G.prospects.rows;
  const pick = ids.map((i) => src.find((r) => ("id" in r ? r.id : (r as { ref: string }).ref) === i));
  if (pick.some((r) => !r)) return Response.json({ error: "Unknown line." }, { status: 404 });
  const tab = TAB[body.kind];
  for (const r of pick as NonNullable<(typeof pick)[number]>[]) {
    const id = "id" in r ? r.id : (r as { ref: string }).ref;
    if (done[`${tab}:${id}`]) continue;
    const eur = "fee" in r ? r.fee : (r as { offer_confort: number }).offer_confort;
    const label = body.kind === "renewal" ? "Renewal proposal" : body.kind === "winback" ? "Win-back offer" : "Confort contract offer";
    await addGrowth(`${tab}:${id}`, { kind: body.kind, at, by, eur, label });
    await journal({ at, actor: by, action: "send", object: `Contracts · ${label}`, id, detail: `${r.name} · ${eur.toFixed(0)} € / year · demo: nothing is sent` });
  }
  return Response.json({ ok: true, signed: ids.length });
}
