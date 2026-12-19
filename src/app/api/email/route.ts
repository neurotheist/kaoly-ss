import { readFileSync } from "node:fs";
import path from "node:path";
import { after } from "next/server";
import { newJob, runClientRequest } from "@/lib/orchestrator";
import { emailLinks, journal, linkEmail, saveJob } from "@/lib/store";
import { guard } from "@/lib/auth";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

type Mail = { id: string; date: string; mailbox: string; from_domain: string; subject: string; body: string; client_id: string; client: string; branch: string };
type Inbox = { inbox: Mail[]; stats: Record<string, unknown> };
let cache: Inbox | null = null;
const inbox = () => (cache ??= JSON.parse(readFileSync(path.join(process.cwd(), "data", "inbox.json"), "utf8")) as Inbox);

export async function GET() {
  return Response.json({ ...inbox(), links: await emailLinks() }, { headers: { "Cache-Control": "no-store" } });
}

/** A real client email goes through exactly the same pipeline as a voice note: redact, understand, match, contract, client confirms. */
export async function POST(req: Request) {
  const { id } = (await req.json()) as { id: string };
  const denied = await guard(req, "email.intake", id);
  if (denied) return denied;
  const m = inbox().inbox.find((x) => x.id === id);
  if (!m) return Response.json({ error: "unknown email" }, { status: 404 });
  const links = await emailLinks();
  if (links[id]) return Response.json({ id: links[id], already: true });
  // the client was found by CODE from the sender's domain; the AI never sees the address
  const job = newJob("client_request", `Objet : ${m.subject}\n\n${m.body}`, { clientId: m.client_id, branch: m.branch, channel: "email", sourceRef: m.id });
  const call = job.steps.find((s) => s.key === "call");
  if (call) call.status = "skipped";
  const cap = job.steps.find((s) => s.key === "capture");
  if (cap) cap.label = "Email reçu (client retrouvé par le domaine de l'expéditeur)";
  await saveJob(job);
  await linkEmail(id, job.id);
  await journal({ at: new Date().toISOString(), actor: "Email intake (code)", action: "receive", object: "Request", id: job.id, detail: `${m.id} · ${m.mailbox} · ${m.client}` });
  after(async () => {
    try { await runClientRequest(job); } catch (e) { console.error("email pipeline failed", job.id, e); }
  });
  return Response.json({ id: job.id });
}
