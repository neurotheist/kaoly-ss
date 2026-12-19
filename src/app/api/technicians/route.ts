import { schedule } from "@/lib/data";
import { dispatchData, profiles } from "@/lib/dispatch";
import { journal, listAssignments, saveTechEdit, techEdits } from "@/lib/store";
import { guard } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const [live, edits] = await Promise.all([listAssignments(), techEdits()]);
  const { days, slots } = dispatchData();
  const sched = schedule();
  const techs = [...profiles().values()].map((p) => {
    // the week, slot by slot: planned visits (interventions_planifiees.csv) + requests placed by the dispatch engine
    const week = days.map((d) => ({
      date: d, status: p.status[d] ?? "travail", oncall: p.oncall[d] ?? false,
      slots: slots.map((s) => {
        const j = sched.find((x) => x.tech_id === p.id && x.date === d && x.slot === s);
        const a = live.find((x) => x.tech_id === p.id && x.date === d && x.slot === s);
        return { slot: s, busy: !!(j || a), what: a ? `New request · ${a.client_name}` : j ? `${j.type === "return" ? "Return visit" : j.type === "preventive" ? "Preventive" : j.type === "leak_check" ? "Leak check" : "Breakdown"} · ${j.client_name}` : null, live: !!a };
      }),
    }));
    return { ...p, week, languages: edits[p.id]?.languages ?? [], languages_by: edits[p.id] ? `${edits[p.id].by}, ${edits[p.id].at.slice(0, 10)}` : null,
      live_jobs: live.filter((a) => a.tech_id === p.id).map((a) => ({ id: a.job_id, client: a.client_name, date: a.date, slot: a.slot, state: a.tracking[a.tracking.length - 1]?.state })) };
  });
  return Response.json({ techs, source: "rh/salaries.csv · rh/planning_techniciens.csv · interventions_idf.csv (+ parc) · interventions_lyon.csv (initiales uniques) · interventions_planifiees.csv · stock_vehicules.csv" }, { headers: { "Cache-Control": "no-store" } });
}

/** Languages are not in Brévane's files: a manager enters them, and the change is journaled. */
export async function POST(req: Request) {
  const { id, languages } = (await req.json()) as { id: string; languages: string[] };
  const denied = await guard(req, "technician.edit", id);
  if (denied) return denied;
  if (!profiles().has(id)) return Response.json({ error: "unknown technician" }, { status: 404 });
  const clean = [...new Set((languages ?? []).map((l) => l.trim().toLowerCase()).filter((l) => /^[a-z]{2}$/.test(l)))].slice(0, 8);
  const at = new Date().toISOString();
  await saveTechEdit(id, { languages: clean, by: "Responsable planification", at });
  await journal({ at, actor: "Planning manager (human)", action: "edit", object: "TechnicianProfile", id, detail: `languages: ${clean.join(", ") || "none"}` });
  return Response.json({ ok: true, languages: clean });
}
