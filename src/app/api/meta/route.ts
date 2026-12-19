import { paymentFirst } from "@/lib/collect/policy";
import { connection } from "next/server";
import { clientById, losses, machineById, mergeReport, partByRef, schedule, staff, history } from "@/lib/data";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { MODEL } from "@/lib/agents/llm";
import { listAssignments, storeKind } from "@/lib/store";

const HIST_FR: Record<string, string> = { breakdown: "Dépannage", return: "Revisite", preventive: "Préventive", leak_check: "Contrôle d'étanchéité", installation: "Installation" };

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
      payment_first: paymentFirst(j.client_id),
      awaiting_part_label: j.awaiting_part ? partByRef(j.awaiting_part)?.label ?? null : null,
      history: (history()[j.machine_id] ?? []).map(([d, t, r]) => `${d} · ${HIST_FR[t] ?? t} · ${r}`),
    };
  });
  // confirmed client requests that the dispatch engine placed on a technician's planning
  for (const a of await listAssignments()) {
    const m = a.machine_id ? machineById(a.machine_id) : null;
    const c = a.client_id ? clientById(a.client_id) : null;
    sched.push({
      id: a.job_id, date: a.date, slot: a.slot, branch: a.branch as "Paris" | "Lyon", client_id: a.client_id ?? "", client_name: a.client_name, machine_id: a.machine_id ?? "",
      type: "breakdown", priority: a.priority, tech_id: a.tech_id, status: "planifiee", awaiting_part: null, note: a.symptom,
      machine: m ? { type: m.type, location: m.location, brand: m.brand, model: m.model, refrigerant: m.refrigerant, installed: m.installed, breakdowns: m.breakdowns, returns: m.returns } : null,
      client_address: c?.address ?? null, client_sources: c?.sources ?? [], payment_first: paymentFirst(a.client_id), awaiting_part_label: null,
      history: a.machine_id ? (history()[a.machine_id] ?? []).map(([d, t, r]) => `${d} · ${HIST_FR[t] ?? t} · ${r}`) : [],
      live: { tracking: a.tracking, reasons: a.reasons },
    } as (typeof sched)[number]);
  }
  return Response.json({
    model: MODEL, store: storeKind, aiConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
    merge: mergeReport(), permissions: PERMISSIONS,
    techs: techs.map((t) => ({ id: t.id, name: `${t.first} ${t.last}`, branch: t.branch, jobs: sched.filter((j) => j.tech_id === t.id).length })).filter((t) => t.jobs > 0),
    schedule: sched,
    vanKit: (losses() as unknown as { van_kit: unknown }).van_kit,
  });
}
