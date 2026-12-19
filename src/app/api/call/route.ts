import { after } from "next/server";
import { receptionAgent } from "@/lib/agents";
import { commit } from "@/lib/gatekeeper";
import { newJob, runClientRequest } from "@/lib/orchestrator";
import { redact } from "@/lib/rules";
import { getJob, saveJob, type Job } from "@/lib/store";
import { GREETING } from "@/lib/call";

export const maxDuration = 120;


/** One turn of the interactive call. The first call creates the job so the big screen shows the conversation live. */
export async function POST(req: Request) {
  const { jobId, text } = (await req.json()) as { jobId?: string; text: string };
  if (!text?.trim()) return Response.json({ error: "empty" }, { status: 400 });
  let job: Job | null = jobId ? await getJob(jobId) : null;
  if (!job) {
    job = newJob("client_request", "", {});
    job.call = [{ who: "ai", text: GREETING, at: new Date().toISOString() }];
    const s = job.steps.find((x) => x.key === "call")!;
    s.status = "running";
    s.at = new Date().toISOString();
  }
  if (job.steps.find((x) => x.key === "call")?.status !== "running") return Response.json({ error: "call already finished" }, { status: 409 });
  job.call!.push({ who: "client", text: text.trim(), at: new Date().toISOString() });
  job.transcript = job.call!.filter((t) => t.who === "client").map((t) => t.text).join(" ");
  await saveJob(job);

  // personal data is masked before the agent reads the conversation
  const dialogue = job.call!.map((t) => `${t.who === "ai" ? "Brévane" : "Client"}: ${t.who === "client" ? redact(t.text).redacted : t.text}`).join("\n");
  const asked = job.call!.filter((t) => t.who === "ai").length - 1;
  const turn = await receptionAgent(dialogue, asked);
  const done = turn.done || asked >= 3;
  commit(job, "Reception agent (AI)", "CallTurn", turn);
  job.call!.push({ who: "ai", text: turn.reply_fr, at: new Date().toISOString() });
  const s = job.steps.find((x) => x.key === "call")!;
  if (done) {
    s.status = "done";
    s.output = { turns: job.call!.length, known: turn.known };
    // the Intake agent reads the whole conversation (redacted in the next step)
    job.transcript = job.call!.map((t) => `${t.who === "ai" ? "Brévane" : "Client"} : ${t.text}`).join("\n");
  }
  await saveJob(job);
  if (done) {
    const j = job;
    after(async () => {
      try { await runClientRequest(j); } catch (e) { console.error("pipeline failed", j.id, e); }
    });
  }
  return Response.json({ jobId: job.id, reply: turn.reply_fr, done });
}
