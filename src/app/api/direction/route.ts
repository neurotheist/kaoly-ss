import { actions, forecast, losses, mergeReport, shadow } from "@/lib/data";
import { listDecisions } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const decisions = await listDecisions();
  const recovered = decisions.filter((d) => d.decision !== "refuse").reduce((a, d) => a + (d.amount || 0), 0);
  const a = actions();
  const f = forecast() as { summary: unknown; top: unknown[]; hot_machines: unknown[] };
  return Response.json(
    {
      losses: losses(),
      shadow: shadow(),
      merge: mergeReport(),
      queue: Object.fromEntries(Object.entries(a).map(([k, t]) => [k, { label: t.label, count: t.count, total_eur: t.total_eur, items: t.items.slice(0, 40) }])),
      forecast: { summary: f.summary, top: f.top.slice(0, 15), hot: f.hot_machines?.slice?.(0, 15) ?? [] },
      recovered_eur: +recovered.toFixed(2),
      validated: decisions.filter((d) => d.decision !== "refuse").length,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
