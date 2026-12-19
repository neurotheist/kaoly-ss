import { actions } from "@/lib/data";
import { checkDecision, type DecisionInput } from "@/lib/decide";
import { MODEL } from "@/lib/agents/llm";
import { tally } from "@/lib/money";
import { journal, listDecisions, listDrafts, listJobs, readJournal, saveDecision } from "@/lib/store";
import { guard, signer } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** The administration action queue: live voice jobs waiting for a signature + the back-office backlog. */
export async function GET() {
  const [decisions, jobs, log, drafts] = await Promise.all([listDecisions(), listJobs(40), readJournal(60), listDrafts()]);
  const byId = Object.fromEntries(decisions.map((d) => [d.id, d]));
  const draftOf = Object.fromEntries(drafts.map((d) => [`${d.tab}:${d.id}`, d]));
  const tabs = Object.fromEntries(
    Object.entries(actions()).map(([k, t]) => [k, { ...t, items: t.items.map((i) => ({ ...i, decision: byId[String(i.id)] ?? null, draft: draftOf[`${k}:${i.id}`] ?? null })) }]),
  );
  const live = jobs
    .filter((j) => j.kind === "tech_report" && ["awaiting_approval", "approved", "rejected"].includes(j.status))
    .map((j) => ({ id: j.id, status: j.status, client: j.clientName, branch: j.branch, createdAt: j.createdAt, invoice: j.objects["InvoiceDraft"] ?? null, report: j.objects["VisitReport"] ?? null, decision: byId[j.id] ?? null }));
  const t = tally(decisions);
  return Response.json(
    { tabs, live, journal: log, recovered_eur: t.signed_eur, signed_eur: t.signed_eur, saved_eur: t.saved_eur, validated: t.validated, refused: t.refused },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const SMALL = 500; // € TTC: standard reminders below this are signed as one batch

export async function POST(req: Request) {
  const body = (await req.json()) as DecisionInput & { id: string; tab: string; by?: string; batch?: string[] };
  const denied = await guard(req, "invoice.decide", body.id ?? "batch");
  if (denied) return denied;
  body.by = signer(req); // the signature is the server-checked role, never a name sent by the browser
  // one signature for a batch of small, standard reminders (above the threshold: one signature each)
  if (body.batch) {
    if (body.tab !== "reminders") return Response.json({ error: "Batch signing: reminders only" }, { status: 422 });
    const done = new Set((await listDecisions()).map((d) => `${d.tab}:${d.id}`));
    const items = actions().reminders.items.filter((i) => body.batch!.includes(String(i.id)) && Number(i.amount) < SMALL && !done.has(`reminders:${i.id}`));
    const at = new Date().toISOString();
    const by = body.by || "Administration";
    for (const i of items) await saveDecision({ id: String(i.id), tab: "reminders", decision: "validate", amount: Number(i.amount), grid_amount: Number(i.amount), at, by, label: "Relance (lot)", branch: i.branch as string, client: i.client as string });
    await journal({ at, actor: by, action: "validate", object: "Reminders (batch)", id: `LOT-${at.slice(11, 19)}`, detail: `${items.length} reminders under €${SMALL} signed at once · ${items.reduce((a, i) => a + Number(i.amount), 0).toFixed(2)} €` });
    return Response.json({ ok: true, signed: items.length });
  }
  const tab = actions()[body.tab];
  const item = tab?.items.find((i) => String(i.id) === body.id);
  if (!item) return Response.json({ error: "unknown action" }, { status: 404 });
  // a decision is never overwritten: a second click is refused instead of being journaled twice
  if ((await listDecisions()).some((d) => d.id === body.id && d.tab === body.tab)) return Response.json({ error: "Already decided" }, { status: 409 });
  const grid = Number(item.amount ?? 0);
  const blocked = item.within_6w === false ? ["Plus de 6 semaines : la règle de clôture de Brévane interdit de la facturer"] : item.in_time === false ? ["Garantie hors du délai de 60 jours"] : [];
  const err = checkDecision(body, grid, blocked);
  if (err) return Response.json({ error: err }, { status: 422 });
  const at = new Date().toISOString();
  const amount = body.decision === "modify" ? body.amount! : body.decision === "refuse" ? 0 : grid;
  const by = body.by || "Administration";
  await saveDecision({ id: body.id, tab: body.tab, decision: body.decision, amount, grid_amount: grid, reason: body.reason, at, by,
    label: tab.label, branch: item.branch as string | undefined, client: (item.client ?? item.machine) as string | undefined });
  const sent = body.decision !== "refuse" && ["reminders", "contracts", "invoices"].includes(body.tab) && (await listDrafts()).some((d) => d.id === body.id && d.tab === body.tab);
  if (sent) await journal({ at, actor: by, action: "send", object: "ClientMessage", id: body.id, detail: "sending approved (demo: synthetic data, nothing is sent)" });
  await journal({ at, actor: by, action: body.decision, object: tab.label, id: body.id, detail: `${amount} €${body.reason ? ` · ${body.reason}` : ""}`, model: `amount: rule engine · texte : ${MODEL}` });
  return Response.json({ ok: true });
}
