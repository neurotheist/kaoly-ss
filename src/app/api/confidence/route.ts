import { shadow, traps } from "@/lib/data";
import { runSelftest } from "@/lib/selftest";

export const dynamic = "force-dynamic";

/** Confidence panel: shadow mode + the trap bench, the rules part re-run live 3 times on every request. */
export async function GET() {
  const runs = [runSelftest(), runSelftest(), runSelftest()];
  const stable = runs.every((r) => JSON.stringify(r) === JSON.stringify(runs[0]));
  return Response.json(
    { shadow: shadow(), rules: { runs: 3, stable, tests: runs[0], at: new Date().toISOString() }, data: traps() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
