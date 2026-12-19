import { defaultsFromData } from "@/lib/cockpit/bridge";
import { checkAssumptions, type Assumptions } from "@/lib/cockpit/result";
import { journal, listAssumptionSets, saveAssumptionSet } from "@/lib/store";
import { guard } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Only the CFO signs the margin and realization assumptions that turn sales into result. */
const SIGNER = "Lina Poirier (DAF)";

export async function GET() {
  const sets = await listAssumptionSets();
  return Response.json({ current: sets[0] ?? null, defaults: defaultsFromData(), history: sets.slice(0, 20), signer: SIGNER }, { headers: { "Cache-Control": "no-store" } });
}

/** A new version, never an overwrite: each signature is a new line in the list and in the journal. */
export async function POST(req: Request) {
  const body = (await req.json()) as { by?: string; values?: Assumptions; reason?: string };
  const denied = await guard(req, "direction.decide", "assumptions");
  if (denied) return denied;
  if (body.by !== SIGNER) return Response.json({ error: `Seule la DAF (${SIGNER}) signe les hypothèses.` }, { status: 403 });
  if (!body.reason?.trim()) return Response.json({ error: "Un motif est obligatoire (d'où vient ce taux ?)." }, { status: 422 });
  const err = checkAssumptions(body.values);
  if (err) return Response.json({ error: err }, { status: 422 });
  const sets = await listAssumptionSets();
  const set = { version: sets.length + 1, values: body.values!, by: SIGNER, at: new Date().toISOString(), reason: body.reason.trim() };
  await saveAssumptionSet(set);
  await journal({ at: set.at, actor: SIGNER, action: "sign", object: "Hypothèses de résultat", id: `v${set.version}`, detail: `${body.reason.trim()} · ${JSON.stringify(set.values)}` });
  return Response.json({ ok: true, current: set });
}
