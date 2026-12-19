import { branchHeat, heatFile, HOT } from "@/lib/heat";
import { journal } from "@/lib/store";
import { guard } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const replay = new URL(req.url).searchParams.get("replay") === "1";
  const h = heatFile();
  const [paris, lyon] = await Promise.all([branchHeat("Paris", replay), branchHeat("Lyon", replay)]);
  const c = h.campaign;
  return Response.json(
    {
      threshold: HOT, simulated: replay, live: { Paris: paris, Lyon: lyon }, evidence: h.evidence, monthly: h.monthly,
      campaign: { ...c, targets: c.targets.slice(0, 25), total_targets: c.targets.length,
        status: paris.hot_days_ahead + lyon.hot_days_ahead > 0 ? "active" : "ready" },
      source: "Open-Meteo (16-day forecast + archive) · interventions_idf.csv · interventions_lyon.csv · appels_aircall.csv · parc + contrats",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** The demo switch is logged like any other action. */
export async function POST(req: Request) {
  const { on } = (await req.json()) as { on: boolean };
  const denied = await guard(req, "direction.decide", "heatwave");
  if (denied) return denied;
  await journal({ at: new Date().toISOString(), actor: "Direction (démo)", action: on ? "simulate_heatwave" : "stop_simulation", object: "Offer", id: "canicule",
    detail: on ? "Prévision remplacée par la vraie canicule passée la plus chaude (archives Open-Meteo) : simulation" : "Retour à la prévision en direct" });
  return Response.json({ ok: true });
}
