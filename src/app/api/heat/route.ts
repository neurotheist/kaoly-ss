import { branchHeat, heatFile, HOT } from "@/lib/heat";

export const dynamic = "force-dynamic";

export async function GET() {
  const h = heatFile();
  const [paris, lyon] = await Promise.all([branchHeat("Paris"), branchHeat("Lyon")]);
  const c = h.campaign;
  return Response.json(
    {
      threshold: HOT, live: { Paris: paris, Lyon: lyon }, evidence: h.evidence, monthly: h.monthly,
      campaign: { ...c, targets: c.targets.slice(0, 25), total_targets: c.targets.length,
        status: paris.hot_days_ahead + lyon.hot_days_ahead > 0 ? "active" : "ready" },
      source: "Open-Meteo (prévision 16 jours + archives) · interventions_idf.csv · interventions_lyon.csv · appels_aircall.csv · parc + contrats",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
