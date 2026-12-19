import { listJobs } from "@/lib/store";

export async function GET() {
  return Response.json(await listJobs(40), { headers: { "Cache-Control": "no-store" } });
}
