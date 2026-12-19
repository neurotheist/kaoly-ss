import { dgDecisions } from "@/lib/cockpit/decisions";
import { journal, readJournal } from "@/lib/store";
import { guard } from "@/lib/auth";

/** The CEO picks an option, or takes a choice back. Nothing is overwritten: each choice is a new journal line. */
export async function POST(req: Request) {
  const { id, option, reason } = (await req.json()) as { id: string; option: string | null; reason?: string };
  const denied = await guard(req, "direction.decide", id);
  if (denied) return denied;
  const d = dgDecisions().find((x) => x.id === id);
  if (!d) return Response.json({ error: "Décision inconnue" }, { status: 404 });
  const opt = option ? d.options.find((o) => o.key === option) : null;
  if (option && !opt) return Response.json({ error: "Option inconnue" }, { status: 422 });
  if (!option && !reason?.trim()) return Response.json({ error: "Un motif est obligatoire pour revenir sur une décision." }, { status: 422 });
  // same choice already in force: a double click is not journaled again
  const last = (await readJournal(200)).find((e) => e.object === "Décision de direction" && e.id === id);
  if (opt && last?.action === "decide" && last.detail?.startsWith(opt.label)) return Response.json({ ok: true, unchanged: true });
  await journal({
    at: new Date().toISOString(), actor: "Direction générale", action: opt ? "decide" : "revoke", object: "Décision de direction", id,
    detail: opt ? `${opt.label}${reason?.trim() ? ` · ${reason.trim()}` : ""}` : `revient sur sa décision · ${reason!.trim()}`,
  });
  return Response.json({ ok: true });
}
