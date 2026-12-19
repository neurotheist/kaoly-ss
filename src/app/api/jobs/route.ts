import { listAssignments, listJobs } from "@/lib/store";
import { profiles } from "@/lib/dispatch";

/** Jobs for the big screen, each with its live assignment (technician, slot, tracking) when one exists. */
export async function GET() {
  const [jobs, asg] = await Promise.all([listJobs(40), listAssignments()]);
  const byJob = new Map(asg.map((a) => [a.job_id, a]));
  const prof = profiles();
  const out = jobs.map((j) => {
    const a = byJob.get(j.id);
    if (!a) return j;
    const p = prof.get(a.tech_id);
    return { ...j, live: { ...a, tech_level: p?.level ?? null} };
  });
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
