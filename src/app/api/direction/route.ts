import { actions, forecast, losses, mergeReport, shadow } from "@/lib/data";
import { listDecisions } from "@/lib/store";
import { tally } from "@/lib/money";

export const dynamic = "force-dynamic";

export async function GET() {
  const decisions = await listDecisions();
  const t = tally(decisions);
  const a = actions();
  const f = forecast() as { summary: unknown; top: unknown[]; hot_machines: unknown[] };
  return Response.json(
    {
      losses: losses(),
      shadow: shadow(),
      merge: mergeReport(),
      queue: Object.fromEntries(Object.entries(a).map(([k, t]) => [k, { label: t.label, count: t.count, total_eur: t.total_eur, items: t.items.slice(0, 40) }])),
      forecast: { summary: f.summary, top: f.top.slice(0, 15), hot: f.hot_machines?.slice?.(0, 15) ?? [] },
      recovered_eur: t.signed_eur, signed_eur: t.signed_eur, saved_eur: t.saved_eur,
      validated: t.validated,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
