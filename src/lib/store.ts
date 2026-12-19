// Shared live state between the phones and the DG console.
// Upstash Redis on Vercel (env KV_REST_API_URL/TOKEN or UPSTASH_REDIS_REST_URL/TOKEN); in-memory fallback for local dev.
import { Redis } from "@upstash/redis";
import type { Assumptions } from "./cockpit/result";

export type StepStatus = "pending" | "running" | "done" | "blocked" | "skipped";
export type Step = { key: string; label: string; actor: string; status: StepStatus; output?: unknown; ms?: number; at?: string };
export type JobStatus = "processing" | "awaiting_client" | "confirmed" | "dispatched" | "awaiting_approval" | "approved" | "rejected" | "failed" | "answered";
export type AuditEvent = { at: string; actor: string; action: string; object: string; allowed: boolean; detail?: string };

export type Job = {
  id: string;
  kind: "client_request" | "tech_report";
  createdAt: string;
  status: JobStatus;
  transcript: string;
  redacted?: string;
  branch?: string;
  techId?: string;
  scheduledId?: string;
  clientId?: string | null;
  clientName?: string;
  machineId?: string | null;
  steps: Step[];
  objects: Record<string, unknown>;
  call?: { who: "ai" | "client"; text: string; at: string }[];
  channel?: "voice" | "call" | "email";
  sourceRef?: string; // e.g. the email id in courriels.jsonl
  audit: AuditEvent[];
};

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const g = globalThis as unknown as { __mem?: Map<string, Job>; __order?: string[] };
const mem = (g.__mem ??= new Map());
const order = (g.__order ??= []);
const archived: string[] = [];

export const storeKind = redis ? "upstash-redis" : "in-memory";

export async function saveJob(job: Job) {
  if (redis) {
    await redis.set(`job:${job.id}`, JSON.stringify(job)); // never expires: everything stays traceable
    await redis.zadd("jobs", { score: Date.parse(job.createdAt), member: job.id });
  } else {
    if (!mem.has(job.id)) order.push(job.id);
    mem.set(job.id, structuredClone(job));
  }
}

export async function getJob(id: string): Promise<Job | null> {
  if (redis) {
    const v = await redis.get<string | Job>(`job:${id}`);
    if (!v) return null;
    return typeof v === "string" ? JSON.parse(v) : v;
  }
  return mem.get(id) ?? null;
}

export async function listJobs(limit = 30): Promise<Job[]> {
  if (redis) {
    const ids = await redis.zrange<string[]>("jobs", 0, limit - 1, { rev: true });
    if (!ids.length) return [];
    const vals = await redis.mget<(string | Job | null)[]>(...ids.map((i) => `job:${i}`));
    return vals.filter(Boolean).map((v) => (typeof v === "string" ? JSON.parse(v) : v)) as Job[];
  }
  return order.slice(-limit).reverse().map((i) => mem.get(i)!).filter(Boolean);
}

/** Demo reset = ARCHIVE, never delete: the live board starts empty, every job stays readable under jobs:archive. */
export async function clearJobs(): Promise<number> {
  if (redis) {
    const n = await redis.zcard("jobs");
    if (n) {
      await redis.zunionstore("jobs:archive", 2, ["jobs", "jobs:archive"]);
      await redis.del("jobs"); // removes only the live index; each job:{id} record is kept
    }
    if (await redis.exists("assignments")) await redis.rename("assignments", `assignments:archive:${new Date().toISOString()}`);
    return n;
  }
  const n = order.length;
  archived.push(...order.splice(0));
  asgMem.clear();
  return n;
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

// ---------------- Action queue decisions (Valider / Modifier / Refuser) + global journal
export type Decision = {
  id: string; tab: string; decision: "validate" | "modify" | "refuse"; amount: number; grid_amount: number;
  reason?: string; at: string; by: string; label?: string; branch?: string; client?: string;
  /** over the signature threshold: the first signer leaves it pending; a different second signer makes it final */
  status?: "pending_second"; second_by?: string; second_at?: string;
};
export type JournalEntry = { at: string; actor: string; action: string; object: string; id: string; detail?: string; model?: string };

const gm = globalThis as unknown as { __dec?: Map<string, Decision>; __jr?: JournalEntry[] };
const decMem = (gm.__dec ??= new Map());
const jrMem = (gm.__jr ??= []);

export async function saveDecision(d: Decision) {
  if (redis) await redis.hset("decisions", { [d.id]: JSON.stringify(d) });
  else decMem.set(d.id, d);
}

export async function listDecisions(): Promise<Decision[]> {
  if (redis) {
    const h = await redis.hgetall<Record<string, string | Decision>>("decisions");
    return Object.values(h ?? {}).map((v) => (typeof v === "string" ? JSON.parse(v) : v));
  }
  return [...decMem.values()];
}

export async function journal(e: JournalEntry) {
  if (redis) {
    await redis.lpush("journal", JSON.stringify(e)); // append-only, never trimmed
  } else {
    jrMem.unshift(e);
  }
}

export async function readJournal(limit = 100): Promise<JournalEntry[]> {
  if (redis) {
    const v = await redis.lrange<string | JournalEntry>("journal", 0, limit - 1);
    return v.map((x) => (typeof x === "string" ? JSON.parse(x) : x));
  }
  return jrMem.slice(0, limit);
}

// ---------------- Result-conversion assumptions (margin, realization) signed by the CFO. Append-only: a new version never overwrites an old one.
export type AssumptionSet = { version: number; values: Assumptions; by: string; at: string; reason: string };
const asMem = ((globalThis as unknown as { __as?: AssumptionSet[] }).__as ??= []);

/** Newest first. The list is never trimmed, never cleared (not even by the demo reset). */
export async function listAssumptionSets(): Promise<AssumptionSet[]> {
  if (redis) {
    const v = await redis.lrange<string | AssumptionSet>("assumptions", 0, -1);
    return v.map((x) => (typeof x === "string" ? JSON.parse(x) : x));
  }
  return [...asMem];
}

export async function saveAssumptionSet(s: AssumptionSet) {
  if (redis) await redis.lpush("assumptions", JSON.stringify(s));
  else asMem.unshift(s);
}

/** Demo reset = ARCHIVE under a timestamped key, never a deletion: decisions, drafts, email links and the journal
 *  itself move to `<key>:archive:<timestamp>` and stay readable; the new journal starts with the reset entry. */
export async function clearDecisions(): Promise<string> {
  const tag = new Date().toISOString();
  if (redis) {
    for (const k of ["decisions", "drafts", "email_jobs", "journal", "collect_steps", "growth_done"]) if (await redis.exists(k)) await redis.rename(k, `${k}:archive:${tag}`);
  } else {
    decMem.clear();
    draftMem.clear();
    collectMem.clear();
    growthMem.clear();
    jrMem.splice(0);
  }
  return tag;
}

// ---------------- Drafted client messages (Relance agent)
export type Draft = { id: string; tab: string; channel: string; subject: string; message: string; at: string; model: string; placeholders: Record<string, string> };
const gd = globalThis as unknown as { __drafts?: Map<string, Draft> };
const draftMem = (gd.__drafts ??= new Map());
export async function saveDraft(d: Draft) {
  if (redis) await redis.hset("drafts", { [d.id]: JSON.stringify(d) });
  else draftMem.set(d.id, d);
}
export async function listDrafts(): Promise<Draft[]> {
  if (redis) {
    const h = await redis.hgetall<Record<string, string | Draft>>("drafts");
    return Object.values(h ?? {}).map((v) => (typeof v === "string" ? JSON.parse(v) : v));
  }
  return [...draftMem.values()];
}

// ---------------- Dispatch assignments (confirmed client requests placed on a technician's planning)
export type Tracking = { state: "assigned" | "en_route" | "arrived" | "done"; at: string; by: string };
export type Assignment = {
  id: string; job_id: string; tech_id: string; tech_name: string; branch: string; date: string; slot: string;
  client_id: string | null; client_name: string; machine_id: string | null; priority: string; symptom: string;
  reasons: string[]; alternatives: { tech: string; why_not: string }[]; tracking: Tracking[]; at: string;
};
const ga = globalThis as unknown as { __asg?: Map<string, Assignment> };
const asgMem = (ga.__asg ??= new Map());
export async function saveAssignment(a: Assignment) {
  if (redis) await redis.hset("assignments", { [a.id]: JSON.stringify(a) });
  else asgMem.set(a.id, structuredClone(a));
}
export async function listAssignments(): Promise<Assignment[]> {
  if (redis) {
    const h = await redis.hgetall<Record<string, string | Assignment>>("assignments");
    return Object.values(h ?? {}).map((v) => (typeof v === "string" ? JSON.parse(v) : v));
  }
  return [...asgMem.values()];
}
export async function getAssignment(id: string): Promise<Assignment | null> {
  if (redis) {
    const v = await redis.hget<string | Assignment>("assignments", id);
    return v ? (typeof v === "string" ? JSON.parse(v) : v) : null;
  }
  return asgMem.get(id) ?? null;
}

// ---------------- Email intake: which real email became which job (one email = one job, never processed twice)
const ge = globalThis as unknown as { __mail?: Map<string, string> };
const mailMem = (ge.__mail ??= new Map());
export async function linkEmail(emailId: string, jobId: string) {
  if (redis) await redis.hset("email_jobs", { [emailId]: jobId });
  else mailMem.set(emailId, jobId);
}
export async function emailLinks(): Promise<Record<string, string>> {
  if (redis) return ((await redis.hgetall<Record<string, string>>("email_jobs")) ?? {}) as Record<string, string>;
  return Object.fromEntries(mailMem);
}

// ---------------- Technician profile fields entered by a manager (not in the data room: never invented)
export type TechEdit = { languages: string[]; by: string; at: string };
const gt = globalThis as unknown as { __tedit?: Map<string, TechEdit> };
const teMem = (gt.__tedit ??= new Map());
export async function saveTechEdit(id: string, e: TechEdit) {
  if (redis) await redis.hset("tech_edits", { [id]: JSON.stringify(e) });
  else teMem.set(id, e);
}
export async function techEdits(): Promise<Record<string, TechEdit>> {
  if (redis) {
    const h = (await redis.hgetall<Record<string, string | TechEdit>>("tech_edits")) ?? {};
    return Object.fromEntries(Object.entries(h).map(([k, v]) => [k, typeof v === "string" ? JSON.parse(v) : v]));
  }
  return Object.fromEntries(teMem);
}

// ---------------- Administration desks: rule lifts and time standards, both signed by the Direction, both append-only
export type Lift = { bucket: string; by: string; at: string; reason: string };
const gl = globalThis as unknown as { __lifts?: Lift[]; __std?: StandardSet[] };
const liftMem = (gl.__lifts ??= []);
export async function listLifts(): Promise<Lift[]> {
  if (redis) {
    const v = await redis.lrange<string | Lift>("lifts", 0, -1);
    return v.map((x) => (typeof x === "string" ? JSON.parse(x) : x));
  }
  return [...liftMem];
}
export async function saveLift(l: Lift) {
  if (redis) await redis.lpush("lifts", JSON.stringify(l));
  else liftMem.unshift(l);
}

export type StandardSet = { version: number; minutes: Record<string, { manual: number; tool: number }>; by: string; at: string; reason: string };
const stdMem = (gl.__std ??= []);
export async function listStandardSets(): Promise<StandardSet[]> {
  if (redis) {
    const v = await redis.lrange<string | StandardSet>("standards", 0, -1);
    return v.map((x) => (typeof x === "string" ? JSON.parse(x) : x));
  }
  return [...stdMem];
}
export async function saveStandardSet(s: StandardSet) {
  if (redis) await redis.lpush("standards", JSON.stringify(s));
  else stdMem.unshift(s);
}

// ---------------- Collections by payer score: the steps signed for each client (never overwritten, appended)
export type CollectDone = { step: number; kind: "reminder" | "firm" | "call" | "notice"; at: string; by: string; eur: number; invoices: number; note?: string; instalments?: number };
const gc = globalThis as unknown as { __collect?: Map<string, CollectDone[]> };
const collectMem = (gc.__collect ??= new Map());
export async function collectLog(): Promise<Record<string, CollectDone[]>> {
  if (redis) {
    const h = await redis.hgetall<Record<string, string | CollectDone[]>>("collect_steps");
    return Object.fromEntries(Object.entries(h ?? {}).map(([k, v]) => [k, typeof v === "string" ? JSON.parse(v) : v]));
  }
  return Object.fromEntries(collectMem);
}
export async function addCollectStep(client: string, d: CollectDone) {
  const cur = (await collectLog())[client] ?? [];
  const next = [...cur, d];
  if (redis) await redis.hset("collect_steps", { [client]: JSON.stringify(next) });
  else collectMem.set(client, next);
}

// ---------------- Growth actions (renewal proposals, win-back offers, prospect offers, van kit pilot), demo only
export type GrowthDone = { kind: "renewal" | "winback" | "prospect" | "kit"; at: string; by: string; eur: number; label: string };
const gg = globalThis as unknown as { __growth?: Map<string, GrowthDone> };
const growthMem = (gg.__growth ??= new Map());
export async function growthLog(): Promise<Record<string, GrowthDone>> {
  if (redis) {
    const h = await redis.hgetall<Record<string, string | GrowthDone>>("growth_done");
    return Object.fromEntries(Object.entries(h ?? {}).map(([k, v]) => [k, typeof v === "string" ? JSON.parse(v) : v]));
  }
  return Object.fromEntries(growthMem);
}
export async function addGrowth(id: string, d: GrowthDone) {
  if (redis) await redis.hset("growth_done", { [id]: JSON.stringify(d) });
  else growthMem.set(id, d);
}
