import { actions } from "@/lib/data";
import { checkDecision, type DecisionInput } from "@/lib/decide";
import { MODEL } from "@/lib/agents/llm";
import { journal, listDecisions, listDrafts, listJobs, readJournal, saveDecision } from "@/lib/store";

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
  const validated = decisions.filter((d) => d.decision !== "refuse");
  return Response.json(
    { tabs, live, journal: log, recovered_eur: +validated.reduce((a, d) => a + (d.amount || 0), 0).toFixed(2), validated: validated.length, refused: decisions.length - validated.length },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  const body = (await req.json()) as DecisionInput & { id: string; tab: string; by?: string };
  const tab = actions()[body.tab];
  const item = tab?.items.find((i) => String(i.id) === body.id);
  if (!item) return Response.json({ error: "unknown action" }, { status: 404 });
  const grid = Number(item.amount ?? 0);
  const blocked = item.within_6w === false ? ["Older than 6 weeks: Brévane's closing rule says it is never invoiced"] : item.in_time === false ? ["Warranty claim past the 60-day limit"] : [];
  const err = checkDecision(body, grid, blocked);
  if (err) return Response.json({ error: err }, { status: 422 });
  const at = new Date().toISOString();
  const amount = body.decision === "modify" ? body.amount! : body.decision === "refuse" ? 0 : grid;
  const by = body.by || "Administration";
  await saveDecision({ id: body.id, tab: body.tab, decision: body.decision, amount, grid_amount: grid, reason: body.reason, at, by,
    label: tab.label, branch: item.branch as string | undefined, client: (item.client ?? item.machine) as string | undefined });
  const sent = body.decision !== "refuse" && ["reminders", "contracts", "invoices"].includes(body.tab) && (await listDrafts()).some((d) => d.id === body.id && d.tab === body.tab);
  if (sent) await journal({ at, actor: by, action: "send", object: "ClientMessage", id: body.id, detail: "message approved for sending (demo: synthetic data, not delivered)" });
  await journal({ at, actor: by, action: body.decision, object: tab.label, id: body.id, detail: `${amount} €${body.reason ? ` · ${body.reason}` : ""}`, model: `rules engine (code) · drafts by ${MODEL}` });
  return Response.json({ ok: true });
}
