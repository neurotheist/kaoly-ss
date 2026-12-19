import { after } from "next/server";
import { newJob, runClientRequest, runTechReport } from "@/lib/orchestrator";
import { saveJob } from "@/lib/store";

export const maxDuration = 120;

export async function POST(req: Request) {
  const body = (await req.json()) as { kind: "client_request" | "tech_report"; transcript: string; techId?: string; scheduledId?: string; clientId?: string };
  if (!body.transcript?.trim()) return Response.json({ error: "empty transcript" }, { status: 400 });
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
