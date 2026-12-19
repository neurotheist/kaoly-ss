import { connection } from "next/server";
import { clientById, losses, machineById, mergeReport, partByRef, schedule, staff, history } from "@/lib/data";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { MODEL } from "@/lib/agents/llm";
import { storeKind } from "@/lib/store";

export async function GET() {
  await connection();
  const techs = staff().filter((s) => s.active && /technicien/i.test(s.role));
  const sched = schedule().map((j) => {
    const m = machineById(j.machine_id);
    const c = clientById(j.client_id);
    return {
      ...j,
      machine: m ? { type: m.type, location: m.location, brand: m.brand, model: m.model, refrigerant: m.refrigerant, installed: m.installed, breakdowns: m.breakdowns, returns: m.returns } : null,
      client_address: c?.address ?? null,
      client_sources: c?.sources ?? [],
      awaiting_part_label: j.awaiting_part ? partByRef(j.awaiting_part)?.label ?? null : null,
      history: (history()[j.machine_id] ?? []).map(([d, t, r]) => `${d} · ${t} · ${r}`),
    };
  });
  return Response.json({
    model: MODEL, store: storeKind, aiConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
    merge: mergeReport(), permissions: PERMISSIONS,
    techs: techs.map((t) => ({ id: t.id, name: `${t.first} ${t.last}`, branch: t.branch, jobs: sched.filter((j) => j.tech_id === t.id).length })).filter((t) => t.jobs > 0),
    schedule: sched,
    vanKit: (losses() as unknown as { van_kit: unknown }).van_kit,
  });
}
