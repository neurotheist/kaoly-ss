// Dispatch engine (code, not AI): puts a confirmed request on the best available technician's planning.
// Hard rules: same branch, right skill (cold vs kitchen), present that day (real planning_techniciens.csv), slot free.
// Then: earliest slot that honours the priority, a technician who already knows the client, the lightest day.
import { readFileSync } from "node:fs";
import path from "node:path";
import { schedule } from "./data";
import type { Assignment } from "./store";

type Tech = { id: string; name: string; branch: string; skill: "froid" | "cuisine"; status: Record<string, string>; oncall: Record<string, boolean> };
type DispatchData = { days: string[]; slots: string[]; techs: Tech[] };
let cached: DispatchData | null = null;
export function dispatchData(): DispatchData {
  return (cached ??= JSON.parse(readFileSync(path.join(process.cwd(), "data", "dispatch.json"), "utf8")));
}

const KITCHEN = /lave-vaisselle|four|hotte|fourneau|plaque/i;
export const skillFor = (machineType?: string | null): "froid" | "cuisine" => (machineType && KITCHEN.test(machineType) ? "cuisine" : "froid");

const DAY_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
export const dayLabel = (d: string) => `${DAY_FR[new Date(d + "T12:00:00").getDay()]} ${Number(d.slice(8))}`;
const STATUS_FR: Record<string, string> = { conge: "en congé", maladie: "en arrêt maladie", formation: "en formation" };

export type DispatchInput = { branch: string; priority: string; machineType?: string | null; clientId?: string | null };
export type DispatchResult = Pick<Assignment, "tech_id" | "tech_name" | "date" | "slot" | "reasons" | "alternatives"> & { checked: number };

export function pickTechnician(input: DispatchInput, live: Assignment[]): DispatchResult | null {
  const { days, slots, techs } = dispatchData();
  const skill = skillFor(input.machineType);
  // the planning week in the data room is the "current" week: P1 = first day, P2 = next day, P3 = within 3 days
  const window = input.priority === "P1" ? days.slice(0, 1) : input.priority === "P2" ? days.slice(1, 2) : days.slice(1, 4);
  const busy = new Set<string>();
  const load = new Map<string, number>();
  const knows = new Set<string>();
  for (const j of schedule()) {
    busy.add(`${j.tech_id}|${j.date}|${j.slot}`);
    load.set(`${j.tech_id}|${j.date}`, (load.get(`${j.tech_id}|${j.date}`) ?? 0) + 1);
    if (input.clientId && j.client_id === input.clientId) knows.add(j.tech_id);
  }
  for (const a of live) {
    busy.add(`${a.tech_id}|${a.date}|${a.slot}`);
    load.set(`${a.tech_id}|${a.date}`, (load.get(`${a.tech_id}|${a.date}`) ?? 0) + 1);
  }
  const rejected: { tech: string; why_not: string }[] = [];
  const options: { t: Tech; date: string; slot: string; score: number; why: string[] }[] = [];
  const pool = techs.filter((t) => t.branch === input.branch && t.skill === skill);
  for (const t of pool) {
    let found: { date: string; slot: string; si: number; di: number } | null = null;
    let absent = "";
    window.forEach((d, di) => {
      if (found) return;
      if (t.status[d] && t.status[d] !== "travail") { absent ||= `${STATUS_FR[t.status[d]] ?? t.status[d]} ${dayLabel(d)}`; return; }
      const si = slots.findIndex((s) => !busy.has(`${t.id}|${d}|${s}`));
      if (si >= 0) found = { date: d, slot: slots[si], si, di };
    });
    if (!found) { rejected.push({ tech: t.name, why_not: absent || "planning complet" }); continue; }
    const f = found as { date: string; slot: string; si: number; di: number };
    const l = load.get(`${t.id}|${f.date}`) ?? 0;
    const why = [`${input.branch}, ${skill === "froid" ? "frigoriste" : "cuisine pro"}`, `présent ${dayLabel(f.date)} (planning RH)`, `libre ${f.slot.replace("-", "–")}`];
    let score = f.di * 10 + f.si * 2 + l;
    if (knows.has(t.id)) { score -= 3; why.push("connaît déjà ce client"); }
    if (input.priority === "P1" && t.oncall[f.date]) { score -= 1; why.push("d'astreinte"); }
    why.push(`${l} intervention${l > 1 ? "s" : ""} ce jour-là`);
    options.push({ t, date: f.date, slot: f.slot, score, why });
  }
  options.sort((a, b) => a.score - b.score || a.t.id.localeCompare(b.t.id));
  const best = options[0];
  if (!best) return null;
  const alts = options.slice(1, 3).map((o) => ({ tech: o.t.name, why_not: o.slot === best.slot && o.date === best.date ? (o.score === best.score ? "également libre (en réserve)" : "journée plus chargée") : `plus tard (${dayLabel(o.date)} ${o.slot.replace("-", "–")})` }));
  return { tech_id: best.t.id, tech_name: best.t.name, date: best.date, slot: best.slot, reasons: best.why, alternatives: [...alts, ...rejected.slice(0, 2)], checked: pool.length };
}
