// The orchestrator is plain code: it decides the order of steps, never an AI.
// Each step's output is committed through the gatekeeper and saved so the DG console updates live.
import { commit } from "./gatekeeper";
import { activeContract, clientById, history, machineById, machinesOf, schedule, searchClients, bestParts } from "./data";
import { fieldAgent, forecastAgent, intakeAgent, matcherAgent } from "./agents";
import { bill, coverageText, machineRisk, redact, weather } from "./rules";
import { journal, listAssignments, techEdits, newId, saveAssignment, saveDecision, saveJob, type Assignment, type Job, type Step, type Tracking } from "./store";
import { dayLabel, pickTechnician, profiles } from "./dispatch";
import type { InvoiceDraft, Match, Request, VanPick, VisitReport } from "./ontology";
import { checkDecision, type DecisionInput } from "./decide";
import { MODEL } from "./agents/llm";

const STEPS = {
  client_request: [
    ["call", "Call: the AI asks its questions", "Reception agent (AI)"],
    ["capture", "Voice message received", "Client phone"],
    ["redact", "Personal data masked", "Redactor (code)"],
    ["understand", "Request understood", "Intake agent (AI)"],
    ["match", "Client and machine found (Paris + Lyon)", "Matcher agent (AI)"],
    ["contract", "Contract checked", "Billing engine (code)"],
    ["confirm", "Client confirmation", "Client"],
    ["dispatch", "Best available technician assigned", "Dispatch engine (code)"],
  ],
  tech_report: [
    ["capture", "Voice message received", "Technician phone"],
    ["redact", "Personal data masked", "Redactor (code)"],
    ["understand", "Visit report extracted", "Field agent (AI)"],
    ["match", "Client and machine found (Paris + Lyon)", "Matcher agent (AI)"],
    ["bill", "Invoice prepared per contract", "Billing engine (code)"],
    ["forecast", "Risk forecast and offer", "Forecast agent (AI)"],
    ["van", "Part added to the van", "Stock (code)"],
    ["approve", "Human approval", "DG / Admin (human)"],
  ],
} as const;

export function newJob(kind: Job["kind"], transcript: string, extra: Partial<Job> = {}): Job {
  return {
    id: newId(kind === "client_request" ? "REQ" : "RPT"),
    kind, createdAt: new Date().toISOString(), status: "processing", transcript,
    steps: STEPS[kind].map(([key, label, actor]) => ({ key, label, actor, status: "pending" as const })),
    objects: {}, audit: [], ...extra,
  };
}

async function step<T>(job: Job, key: string, fn: () => Promise<T> | T): Promise<T> {
  const s = job.steps.find((x) => x.key === key) as Step;
  s.status = "running";
  s.at = new Date().toISOString();
  await saveJob(job);
  const t0 = Date.now();
  try {
    const out = await fn();
    s.status = "done";
    s.ms = Date.now() - t0;
    s.output = out;
    await saveJob(job);
    return out;
  } catch (e) {
    s.status = "blocked";
    s.output = { error: (e as Error).message };
    job.status = "failed";
    await saveJob(job);
    throw e;
  }
}

function candidatesFor(clientHint: string, machineHint: string, branch?: string, knownClientId?: string | null) {
  const found = knownClientId ? [{ client: clientById(knownClientId)!, score: 99 }] : searchClients(`${clientHint}`, branch);
  return found.filter((f) => f.client).slice(0, 5).map((f, i) => {
    const key = String.fromCharCode(65 + i);
    const ms = machinesOf(f.client.id);
    return {
      key, id: f.client.id,
      label: `${f.client.name} — ${f.client.segment ?? ""}, ${f.client.address.split(",").pop()?.trim()} (${f.client.branches.join("+")}${f.client.source_ids.length > 1 ? `, merged from ${f.client.source_ids.length} records` : ""})`,
      machines: ms.slice(0, 25).map((m, j) => ({ key: `${key}${j + 1}`, id: m.id, label: `${m.type}, ${m.location}, ${m.brand} ${m.model}` })),
    };
  });
}

async function doMatch(job: Job, hints: { client_hint: string; machine_hint: string }) {
  return step(job, "match", async () => {
    // a visit opened from the planning already knows its client and machine: the AI must not overwrite them
    if (job.scheduledId && job.clientId && job.machineId) {
      const known: Match = { client_id: job.clientId, machine_id: job.machineId, confidence: 1, reasoning: "Visite ouverte depuis le planning : client et machine connus." };
      commit(job, "Planning (code)", "Match", known, job.scheduledId);
      const c = clientById(job.clientId), mach = machineById(job.machineId);
      job.clientName = c?.name ?? job.clientName;
      return { ...known, client: c ? { name: c.name, branches: c.branches, source_ids: c.source_ids, sources: c.sources } : null,
        machine: mach ? { id: mach.id, type: mach.type, location: mach.location, brand: mach.brand, refrigerant: mach.refrigerant, installed: mach.installed } : null, candidates: [] };
    }
    const cands = candidatesFor(hints.client_hint, hints.machine_hint, job.branch, job.clientId);
    const m: Match = await matcherAgent(hints, cands);
    commit(job, "Matcher agent (AI)", "Match", m, `${cands.length} candidates`);
    job.clientId = m.client_id;
    job.machineId = m.machine_id;
    const c = m.client_id ? clientById(m.client_id) : null;
    job.clientName = c?.name;
    if (c && !job.branch) job.branch = c.branches[0];
    const mach = m.machine_id ? machineById(m.machine_id) : null;
    return {
      ...m,
      client: c ? { name: c.name, branches: c.branches, source_ids: c.source_ids, sources: c.sources } : null,
      machine: mach ? { id: mach.id, type: mach.type, location: mach.location, brand: mach.brand, refrigerant: mach.refrigerant, installed: mach.installed } : null,
      candidates: cands.map((x) => x.label),
    };
  });
}

// ------------------------------------------------------------ client request
export async function runClientRequest(job: Job) {
  const call = job.steps.find((x) => x.key === "call");
  if (call && call.status === "pending") call.status = "skipped";
  await step(job, "capture", () => ({ chars: job.transcript.length }));
  const red = await step(job, "redact", () => {
    const r = redact(job.transcript);
    job.redacted = r.redacted;
    commit(job, "Redactor (code)", "Redaction", r.replaced);
    return r;
  });
  const req = await step(job, "understand", async () => {
    const r: Request = await intakeAgent(red.redacted, job.clientName);
    commit(job, "Intake agent (AI)", "Request", r);
    return r;
  });
  await doMatch(job, req);
  const conf = job.scheduledId ? 1 : ((job.objects["Match"] as { confidence?: number } | undefined)?.confidence ?? 0);
  if (req.intent === "where_is_technician") {
    await answerVisitStatus(job, conf);
    return;
  }
  const live = await listAssignments();
  const edits = await techEdits();
  await step(job, "contract", () => {
    const mach = job.machineId ? machineById(job.machineId) : null;
    const c = job.clientId ? activeContract(job.clientId, mach) : null;
    const promise = c?.tier === "Premium" ? (req.priority === "P1" ? "4 h" : "24 h") : c?.tier === "Confort" ? "24 working hours" : c ? "48 working hours" : "as soon as possible (no commitment)";
    const br = ((mach?.branch ?? (job.clientId ? clientById(job.clientId)?.branches[0] : undefined) ?? job.branch ?? "Paris") as "Paris" | "Lyon");
    // a client we are not sure of is never told a contract or a price
    const sure = conf >= 0.6;
    const covered = sure ? coverageText(c?.tier, br) : "to be confirmed by an advisor (we are not sure which account is yours)";
    // the slot shown BEFORE confirmation is the one the dispatch engine would book now (same function, nothing reserved)
    const preview = pickTechnician({ branch: br, priority: req.priority ?? "P2", machineType: mach?.type ?? req.machine_hint, brand: mach?.brand ?? null, clientId: job.clientId, language: req.language ?? null, languages: Object.fromEntries(Object.entries(edits).map(([k, v]) => [k, v.languages])) }, live);
    const slot = preview ? `${dayLabel(preview.date)}, ${preview.slot.replace("-", "–")}` : "an advisor calls you back to set the slot";
    const out = { tier: sure ? (c?.tier ?? null) : null, contract_id: sure ? (c?.id ?? null) : null, response_promise: sure ? promise : "to be confirmed", coverage: covered, proposed_slot: slot, preview_tech: preview ? { id: preview.tech_id, name: preview.tech_name, date: preview.date, slot: preview.slot, reasons: preview.reasons } : null, slot_source: preview ? "dispatch engine, planning + HR roster (not reserved until you confirm)" : "none" };
    job.objects["Coverage"] = out;
    // the summary and the confirm buttons must reach the phone in the same save
    job.status = "awaiting_client";
    job.steps.find((x) => x.key === "confirm")!.status = "running";
    return out;
  });
  const s = job.steps.find((x) => x.key === "confirm")!;
  s.status = "running";
  job.status = "awaiting_client";
  await saveJob(job);
}

/** "Où est mon technicien ?": answered from the planning and the live assignments, read only. Nothing is created. */
async function answerVisitStatus(job: Job, conf: number) {
  await step(job, "contract", async () => {
    const at = new Date().toISOString();
    let out: Record<string, unknown>;
    if (!job.clientId || conf < 0.6) {
      out = { found: false, answer: "We could not identify your account for sure. An advisor calls you back to give you the time of your visit.", source: "none" };
    } else {
      const live = (await listAssignments()).filter((a) => a.client_id === job.clientId && a.tracking[a.tracking.length - 1]?.state !== "done");
      const planned = schedule().filter((s) => s.client_id === job.clientId).sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));
      const a = live.sort((x, y) => (x.date + x.slot).localeCompare(y.date + y.slot))[0];
      const p = planned[0];
      const STATE: Record<string, string> = { assigned: "booked", en_route: "on the way", arrived: "on site", done: "finished" };
      if (a) {
        const name = `${a.tech_name.split(" ")[0]} ${a.tech_name.split(" ")[1]?.[0] ?? ""}.`;
        const state = STATE[a.tracking[a.tracking.length - 1]?.state ?? "assigned"];
        out = { found: true, tech: name, day: dayLabel(a.date), slot: a.slot.replace("-", "–"), state, follow_link: `/client?suivi=${a.job_id}`, answer: `${name} comes ${dayLabel(a.date)}, ${a.slot.replace("-", "–")}. Status: ${state}.`, source: "live assignment" };
      } else if (p) {
        const t = profiles().get(p.tech_id);
        const name = t ? `${t.name.split(" ")[0]} ${t.name.split(" ")[1]?.[0] ?? ""}.` : "Your technician";
        out = { found: true, tech: name, day: dayLabel(p.date), slot: p.slot.replace("-", "–"), state: p.status === "en_attente_piece" ? "waiting for a part" : p.status === "en_cours" ? "in progress" : "booked", answer: `${name} comes ${dayLabel(p.date)}, ${p.slot.replace("-", "–")}.${p.status === "en_attente_piece" ? " The part has been ordered." : ""}`, source: `planning ${p.id}` };
      } else {
        out = { found: false, answer: "We find no visit booked for you. Do you want to report a breakdown?", source: "planning (no visit)" };
      }
    }
    commit(job, "Planning (code)", "VisitStatus", { ...out, at }, String(out.source));
    for (const k of ["confirm", "dispatch"]) { const s = job.steps.find((x) => x.key === k); if (s) s.status = "skipped"; }
    job.status = "answered";
    return out;
  });
  await saveJob(job);
}

export async function confirmClientRequest(job: Job, decision: "confirm" | "modify") {
  commit(job, "Client", "Confirmation", { decision, at: new Date().toISOString() });
  const s = job.steps.find((x) => x.key === "confirm")!;
  s.status = decision === "confirm" ? "done" : "blocked";
  s.output = { decision };
  job.status = decision === "confirm" ? "dispatched" : "rejected";
  if (decision !== "confirm") {
    const d = job.steps.find((x) => x.key === "dispatch");
    if (d) d.status = "skipped";
    await saveJob(job);
    return;
  }
  if (!job.steps.find((x) => x.key === "dispatch")) job.steps.push({ key: "dispatch", label: "Best available technician assigned", actor: "Dispatch engine (code)", status: "pending" });
  await saveJob(job);
  try { await dispatchStep(job); } catch {
    job.status = "confirmed"; // confirmed by the client, waiting for a human dispatcher; nothing is lost
    await saveJob(job);
  }
}

async function dispatchStep(job: Job) {
  await step(job, "dispatch", async () => {
    const req = job.objects["Request"] as Request | undefined;
    const mach = job.machineId ? machineById(job.machineId) : null;
    const branch = (mach?.branch ?? (job.clientId ? clientById(job.clientId)?.branches[0] : undefined) ?? job.branch ?? "Paris") as string;
    const live = await listAssignments();
    const edits = await techEdits();
    const r = pickTechnician({ branch, priority: req?.priority ?? "P2", machineType: mach?.type ?? req?.machine_hint, brand: mach?.brand ?? null, clientId: job.clientId, language: req?.language ?? null, languages: Object.fromEntries(Object.entries(edits).map(([k, v]) => [k, v.languages])) }, live);
    if (!r) throw new Error(`Aucun technicien disponible à ${branch} : le dispatcher humain reprend la main`);
    const at = new Date().toISOString();
    const a: Assignment = {
      id: job.id, job_id: job.id, tech_id: r.tech_id, tech_name: r.tech_name, branch, date: r.date, slot: r.slot,
      client_id: job.clientId ?? null, client_name: job.clientName ?? "Client", machine_id: job.machineId ?? null,
      priority: req?.priority ?? "P2", symptom: req?.symptom ?? req?.summary ?? "", reasons: r.reasons, alternatives: r.alternatives,
      tracking: [{ state: "assigned", at, by: "Dispatch engine (code)" }], at,
    };
    commit(job, "Dispatch engine (code)", "Assignment", a, `${r.checked} technicians checked`);
    job.techId = r.tech_id;
    await saveAssignment(a);
    await journal({ at, actor: "Dispatch engine (code)", action: "assign", object: "Assignment", id: job.id, detail: `${r.tech_name} · ${dayLabel(r.date)} ${r.slot}` });
    return { technicien: r.tech_name, jour: dayLabel(r.date), creneau: r.slot, pourquoi: r.reasons, autres: r.alternatives, verifies: r.checked };
  });
}

const NEXT: Record<Tracking["state"], Tracking["state"] | null> = { assigned: "en_route", en_route: "arrived", arrived: "done", done: null };
export class TrackingError extends Error {}
/** The technician moves the visit forward: en route -> arrived -> done. Each step is logged; nothing is overwritten. */
export async function track(job: Job, state: Tracking["state"]) {
  const a = job.objects["Assignment"] as Assignment | undefined;
  if (!a) throw new TrackingError("no technician assigned");
  const cur = a.tracking[a.tracking.length - 1].state;
  if (NEXT[cur] !== state) throw new TrackingError(`cannot go from ${cur} to ${state}`);
  const t: Tracking = { state, at: new Date().toISOString(), by: a.tech_name };
  commit(job, "Technicien (human)", "StatusUpdate", t, state);
  a.tracking.push(t);
  job.objects["Assignment"] = a;
  await saveAssignment(a);
  await journal({ at: t.at, actor: `Technicien ${a.tech_name}`, action: state, object: "StatusUpdate", id: job.id });
  await saveJob(job);
}

// ------------------------------------------------------------ technician report
export async function runTechReport(job: Job) {
  const sched = job.scheduledId ? schedule().find((x) => x.id === job.scheduledId) : undefined;
  if (sched) {
    job.clientId = sched.client_id;
    job.machineId = sched.machine_id;
    job.branch = sched.branch;
    job.clientName = sched.client_name;
  }
  await step(job, "capture", () => ({ chars: job.transcript.length, scheduled_job: sched?.id ?? null }));
  const red = await step(job, "redact", () => {
    const r = redact(job.transcript);
    job.redacted = r.redacted;
    commit(job, "Redactor (code)", "Redaction", r.replaced);
    return r;
  });
  const ctx = sched ? `Scheduled ${sched.type} at ${sched.client_name}, machine ${machineById(sched.machine_id)?.type ?? ""}, awaiting part ${sched.awaiting_part ?? "none"}` : "No scheduled job selected";
  const rep = await step(job, "understand", async () => {
    const r: VisitReport = await fieldAgent(red.redacted, ctx);
    commit(job, "Field agent (AI)", "VisitReport", r);
    return r;
  });
  await doMatch(job, rep);
  const mach = job.machineId ? machineById(job.machineId) : null;
  await step(job, "bill", () => {
    const c = job.clientId ? activeContract(job.clientId, mach) : null;
    const conf = sched ? 1 : ((job.objects["Match"] as { confidence?: number } | undefined)?.confidence ?? 0);
    const inv = bill(rep, (job.branch as "Paris" | "Lyon") || "Paris", c, sched?.type === "return", mach, conf);
    commit(job, "Billing engine (code)", "InvoiceDraft", inv);
    return inv;
  });
  await step(job, "forecast", async () => {
    if (!mach) return { skipped: "no machine matched" };
    const w = await weather(mach.branch);
    const { risk, drivers } = machineRisk(mach, w.hotDays);
    const c = activeContract(mach.client_id, mach);
    const offer = await forecastAgent(mach, { risk, drivers, contractTier: c?.tier ?? null, heatwave: w.summary });
    commit(job, "Forecast agent (AI)", "Offer", offer);
    return { ...offer, weather: w.summary, history: (history()[mach.id] ?? []).map(([d, t, r]) => `${d} ${t}: ${r}`) };
  });
  await step(job, "van", () => {
    const needs = rep.outcome === "piece_a_commander" || /faudra|commander|prévoir|manque|revenir|order|return visit|bring|need/i.test(rep.follow_up);
    if (!needs) return { skipped: "no part needed for a next visit" };
    // search ONLY what the technician said is needed next: the parts already fitted today must never win
    // the catalogue is French: an English follow-up is mapped to the French part names first
    const EN_FR: [RegExp, string][] = [[/expansion valve/i, "détendeur"], [/compressor/i, "compresseur"], [/\bfan\b|fan motor/i, "ventilateur"], [/thermostat/i, "thermostat"],
      [/gasket|seal/i, "joint"], [/controller|control board/i, "régulateur"], [/solenoid/i, "électrovanne"], [/filter drier|drier/i, "déshydrateur"], [/probe|sensor/i, "sonde"], [/condenser/i, "condenseur"], [/evaporator/i, "évaporateur"], [/pump/i, "pompe"], [/resistor|heating element|heater/i, "résistance"]];
    const mapped = [rep.follow_up.match(/\(([^)]+)\)/)?.[1] ?? "", ...EN_FR.filter(([r]) => r.test(rep.follow_up)).map(([, f]) => f)].join(" ").trim();
    const first = mapped ? bestParts(mapped) : [];
    const cands = first.length ? first : bestParts(rep.follow_up);
    const pick = cands.find((p) => p.brand === mach?.brand) ?? cands.find((p) => /-UNI-/.test(p.ref)) ?? cands[0];
    if (!pick) return { skipped: "part not recognised: the dispatcher picks it" };
    const v: VanPick = { ref: pick.ref, label: pick.label, price: pick.price, tech: job.techId ?? null, reason: rep.follow_up };
    commit(job, "Stock (code)", "VanPick", v);
    return v;
  });
  const s = job.steps.find((x) => x.key === "approve")!;
  s.status = "running";
  job.status = "awaiting_approval";
  await saveJob(job);
}

export async function approve(job: Job, input: DecisionInput, by = "Administration") {
  const inv = job.objects["InvoiceDraft"] as InvoiceDraft | undefined;
  const grid = inv?.total_ht ?? 0;
  const err = checkDecision(input, grid, inv?.blocked ?? []);
  if (err) throw new DecisionError(err);
  commit(job, "DG / Admin (human)", "Approval", { ...input, grid_amount: grid, at: new Date().toISOString() });
  const s = job.steps.find((x) => x.key === "approve")!;
  const ok = input.decision !== "refuse";
  s.status = ok ? "done" : "blocked";
  s.output = { decision: input.decision, amount: input.amount ?? grid, reason: input.reason };
  job.status = ok ? "approved" : "rejected";
  const amount = input.decision === "modify" ? input.amount! : grid;
  const at = new Date().toISOString();
  await saveDecision({ id: job.id, tab: "live", decision: input.decision, amount: ok ? amount : 0, grid_amount: grid, reason: input.reason,
    at, by, label: `Visite ${job.clientName ?? ""}`, branch: job.branch, client: job.clientId ?? undefined });
  await journal({ at, actor: by, action: input.decision, object: "InvoiceDraft", id: job.id, detail: `${amount} € HT${input.reason ? ` · ${input.reason}` : ""}`, model: MODEL });
  await saveJob(job);
}

export class DecisionError extends Error {}
