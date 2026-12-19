import { clearJobs } from "@/lib/store";

export async function POST() {
  await clearJobs();
  return Response.json({ ok: true });
}
