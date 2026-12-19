// Dispatch engine (code, not AI): puts a confirmed request on the best available technician's planning.
// Hard rules: same branch, right skill (cold vs kitchen), present that day (real planning_techniciens.csv), slot free.
// Then: earliest slot that honours the priority, a technician who already knows the client, the lightest day.
import { readFileSync } from "node:fs";
import path from "node:path";
import { schedule } from "./data";
import type { Assignment } from "./store";

type Tech = { id: string; name: string; branch: string; skill: "froid" | "cuisine"; status: Record<string, string>; oncall: Record<string, boolean> };
type DispatchData = { days: string[]; slots: string[]; techs: Tech[] };
export type Profile = Tech & { level: string | null; years: number; jobs_2y: number; breakdowns_2y: number; first_time_fix: number | null; avg_minutes: number | null;
  types: { type: string; n: number; fix: number }[]; brands: { brand: string; n: number; fix: number }[]; van: { refs: number; complete_pct: number | null; missing: { ref: string; label: string; have: number; target: number }[] };
  week_jobs: number; week_present: number; role: string; since: string };
let profilesCache: Map<string, Profile> | null = null;
export function profiles(): Map<string, Profile> {
  return (profilesCache ??= new Map((JSON.parse(readFileSync(path.join(process.cwd(), "data", "technicians.json"), "utf8")).techs as Profile[]).map((p) => [p.id, p])));
}
const TYPE_KW: [string, RegExp][] = [["Chambre froide négative", /chambre froide n|négative|negative|congél/i], ["Chambre froide positive", /chambre froide|chambre positive/i],
  ["Vitrine réfrigérée", /vitrine/i], ["Saladette / table réfrigérée", /saladette|table réfrig/i], ["Machine à glaçons", /glaçon|glacon/i], ["Armoire réfrigérée", /armoire|frigo|réfrigérateur/i],
  ["Lave-vaisselle à capot", /lave|plonge/i], ["Four mixte", /four/i], ["Hotte d'extraction", /hotte/i], ["Fourneau / plaque", /fourneau|plaque|piano/i],
  ["Groupe de condensation", /groupe|condens/i], ["Cellule de refroidissement", /cellule/i]];
export const typeFor = (hint?: string | null) => (hint ? TYPE_KW.find(([, r]) => r.test(hint))?.[0] ?? null : null);
const pct = (x: number) => `${Math.round(x * 100)} %`;
let cached: DispatchData | null = null;
export function dispatchData(): DispatchData {
  return (cached ??= JSON.parse(readFileSync(path.join(process.cwd(), "data", "dispatch.json"), "utf8")));
}

const KITCHEN = /lave-vaisselle|four|hotte|fourneau|plaque/i;
export const skillFor = (machineType?: string | null): "froid" | "cuisine" => (machineType && KITCHEN.test(machineType) ? "cuisine" : "froid");

const DAY_FR = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const dayLabel = (d: string) => `${DAY_FR[new Date(d + "T12:00:00").getDay()]} ${Number(d.slice(8))}`;
const STATUS_FR: Record<string, string> = { conge: "on leave", maladie: "off sick", formation: "in training" };

export type DispatchInput = { branch: string; priority: string; machineType?: string | null; brand?: string | null; clientId?: string | null; language?: string | null; languages?: Record<string, string[]> };
const LANG_FR: Record<string, string> = { fr: "French", en: "English", es: "Spanish", ar: "Arabic", pt: "Portuguese", it: "Italian", de: "German", zh: "Chinese", tr: "Turkish", ro: "Romanian", pl: "Polish" };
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
  const options: { t: Tech; date: string; slot: string; score: number; why: string[]; fix: number | null; load: number; knows: boolean; senior: boolean }[] = [];
  const mtype = typeFor(input.machineType) ?? input.machineType ?? null;
  // every technician of the branch is considered; the trade (cold vs kitchen) is a strong preference, the real track record decides
  const pool = techs.filter((t) => t.branch === input.branch);
  for (const t of pool) {
    let found: { date: string; slot: string; si: number; di: number } | null = null;
    let absent = "";
    window.forEach((d, di) => {
      if (found) return;
      if (t.status[d] && t.status[d] !== "travail") { absent ||= `${STATUS_FR[t.status[d]] ?? t.status[d]} ${dayLabel(d)}`; return; }
      const si = slots.findIndex((s) => !busy.has(`${t.id}|${d}|${s}`));
      if (si >= 0) found = { date: d, slot: slots[si], si, di };
    });
    if (!found) { rejected.push({ tech: t.name, why_not: absent || "schedule full" }); continue; }
    const f = found as { date: string; slot: string; si: number; di: number };
    const l = load.get(`${t.id}|${f.date}`) ?? 0;
    const p = profiles().get(t.id);
    const why = [`${t.skill === "froid" ? "refrigeration" : "pro kitchen"}${p?.level ? ` ${p.level}` : ""}${p ? `, ${Math.round(p.years)} years with the company` : ""}`, `at work ${dayLabel(f.date)} (HR roster)`, `free ${f.slot.replace("-", "–")}`];
    let score = f.di * 10 + f.si * 2 + l;
    if (t.skill !== skill) score += 6; // wrong trade: only if nobody else
    const exp = mtype ? p?.types.find((x) => x.type === mtype) : undefined;
    if (exp && exp.n >= 10) { score -= exp.fix * 15; why.push(`${(mtype ?? "").toLowerCase()}: fixed first time ${pct(exp.fix)} (${exp.n} repairs)`); }
    else if (p?.first_time_fix != null) { score -= p.first_time_fix * 12; why.push(`fixed first time ${pct(p.first_time_fix)} overall`); }
    const br = input.brand ? p?.brands.find((x) => x.brand === input.brand) : undefined;
    if (br && br.n >= 10) { score -= 1; why.push(`knows ${input.brand} (${br.n} repairs)`); }
    if (input.language && input.language !== "fr" && input.languages?.[t.id]?.includes(input.language)) { score -= 4; why.push(`speaks ${LANG_FR[input.language] ?? input.language}, like the client`); }
    if (input.priority === "P1" && p?.level === "senior") { score -= 2; why.push("senior for an emergency"); }
    if (knows.has(t.id)) { score -= 1.5; why.push("already knows this client"); }
    if (input.priority === "P1" && t.oncall[f.date]) { score -= 1; why.push("on call"); }
    why.push(`${l} job${l === 1 ? "" : "s"} that day`);
    options.push({ t, date: f.date, slot: f.slot, score, why, fix: exp && exp.n >= 10 ? exp.fix : p?.first_time_fix ?? null, load: l, knows: knows.has(t.id), senior: p?.level === "senior" });
  }
  options.sort((a, b) => a.score - b.score || a.t.id.localeCompare(b.t.id));
  const best = options[0];
  if (!best) return null;
  // why each runner-up lost, in the order the engine weighs things
  const alts = options.slice(1, 3).map((o) => {
    let why: string;
    if (o.date !== best.date || o.slot !== best.slot) why = `not free earlier (${dayLabel(o.date)} ${o.slot.replace("-", "–")})`;
    else if (o.t.skill !== best.t.skill) why = "different trade";
    else if (best.fix != null && o.fix != null && pct(o.fix) !== pct(best.fix)) why = o.fix < best.fix ? `weaker on this equipment (${pct(o.fix)})` : `better on this equipment (${pct(o.fix)}) but ${best.knows && !o.knows ? "does not know this client" : best.senior && !o.senior ? "not senior" : o.load > best.load ? "busier day" : "less history on this exact equipment"}`;
    else if (best.knows && !o.knows) why = "does not know this client";
    else if (o.load > best.load) why = `busier day (${o.load} jobs)`;
    else why = "tied: kept in reserve";
    return { tech: o.t.name, why_not: why };
  });
  return { tech_id: best.t.id, tech_name: best.t.name, date: best.date, slot: best.slot, reasons: best.why, alternatives: [...alts, ...rejected.slice(0, 2)], checked: pool.length };
}
