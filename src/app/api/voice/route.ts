import { after } from "next/server";
import { newJob, runClientRequest, runTechReport } from "@/lib/orchestrator";
import { saveJob } from "@/lib/store";
import { guard } from "@/lib/auth";

export const maxDuration = 120;

export async function POST(req: Request) {
  const body = (await req.json()) as { kind: "client_request" | "tech_report"; transcript: string; techId?: string; scheduledId?: string; clientId?: string };
  if (!body.transcript?.trim()) return Response.json({ error: "empty transcript" }, { status: 400 });
  // a client request is open to anyone (it waits for the client's own confirmation); a technician report needs the role
  if (body.kind !== "client_request") { const denied = await guard(req, "report.dictate"); if (denied) return denied; }
  const job = newJob(body.kind, body.transcript.trim(), { techId: body.techId, scheduledId: body.scheduledId, clientId: body.clientId ?? null });
  await saveJob(job);
  // Respond to the phone immediately; the pipeline keeps running and the console polls it.
  after(async () => {
    try {
      if (job.kind === "client_request") await runClientRequest(job);
      else await runTechReport(job);
    } catch (e) {
      console.error("pipeline failed", job.id, e);
    }
  });
  return Response.json({ id: job.id });
}
