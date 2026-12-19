import { clearDecisions, clearJobs } from "@/lib/store";

export async function POST() {
  await clearJobs();
  await clearDecisions();
  return Response.json({ ok: true });
}
