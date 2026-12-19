import { approve, confirmClientRequest, DecisionError, track, TrackingError } from "@/lib/orchestrator";
import { GateError } from "@/lib/gatekeeper";
import { getJob } from "@/lib/store";

export async function GET(_req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  const { id } = await ctx.params;
  const job = await getJob(id);
  return job ? Response.json(job, { headers: { "Cache-Control": "no-store" } }) : Response.json({ error: "not found" }, { status: 404 });
}

/** Human actions: client confirmation or DG approval. */
export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  const { id } = await ctx.params;
  const job = await getJob(id);
  if (!job) return Response.json({ error: "not found" }, { status: 404 });
  const { action, amount, reason } = (await req.json()) as { action: "confirm" | "modify" | "en_route" | "arrived" | "done" | "approve" | "reject" | "validate" | "edit" | "refuse"; amount?: number; reason?: string };
  try {
    if (action === "confirm" || action === "modify") {
      if (job.status !== "awaiting_client" && !(job.status === "processing" && job.objects["Coverage"])) return Response.json({ error: "not awaiting client" }, { status: 409 });
      await confirmClientRequest(job, action);
    } else if (action === "en_route" || action === "arrived" || action === "done") {
      await track(job, action);
    } else {
      if (job.status !== "awaiting_approval") return Response.json({ error: "not awaiting approval" }, { status: 409 });
      const decision = action === "approve" || action === "validate" ? "validate" : action === "edit" ? "modify" : "refuse";
      await approve(job, { decision, amount, reason });
    }
  } catch (e) {
    if (e instanceof GateError) return Response.json({ error: e.message }, { status: 403 });
    if (e instanceof TrackingError) return Response.json({ error: e.message }, { status: 409 });
    if (e instanceof DecisionError) return Response.json({ error: e.message }, { status: 422 });
    throw e;
  }
  return Response.json(job);
}
