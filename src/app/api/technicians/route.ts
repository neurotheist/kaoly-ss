import { profiles } from "@/lib/dispatch";
import { listAssignments } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const live = await listAssignments();
  const techs = [...profiles().values()].map((p) => ({ ...p, live_jobs: live.filter((a) => a.tech_id === p.id).map((a) => ({ id: a.job_id, client: a.client_name, date: a.date, slot: a.slot, state: a.tracking[a.tracking.length - 1]?.state })) }));
  return Response.json({ techs, source: "rh/salaries.csv · rh/planning_techniciens.csv · interventions_idf.csv (+ parc) · interventions_lyon.csv (initiales uniques) · stock_vehicules.csv" }, { headers: { "Cache-Control": "no-store" } });
}
