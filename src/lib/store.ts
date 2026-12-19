// Shared live state between the phones and the DG console.
// Upstash Redis on Vercel (env KV_REST_API_URL/TOKEN or UPSTASH_REDIS_REST_URL/TOKEN); in-memory fallback for local dev.
import { Redis } from "@upstash/redis";

export type StepStatus = "pending" | "running" | "done" | "blocked" | "skipped";
export type Step = { key: string; label: string; actor: string; status: StepStatus; output?: unknown; ms?: number; at?: string };
export type JobStatus = "processing" | "awaiting_client" | "confirmed" | "dispatched" | "awaiting_approval" | "approved" | "rejected" | "failed";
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
  audit: AuditEvent[];
};

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const g = globalThis as unknown as { __mem?: Map<string, Job>; __order?: string[] };
const mem = (g.__mem ??= new Map());
const order = (g.__order ??= []);

export const storeKind = redis ? "upstash-redis" : "in-memory";

export async function saveJob(job: Job) {
  if (redis) {
    await redis.set(`job:${job.id}`, JSON.stringify(job), { ex: 60 * 60 * 48 });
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

export async function clearJobs() {
  if (redis) {
    const ids = await redis.zrange<string[]>("jobs", 0, -1);
    if (ids.length) await redis.del(...ids.map((i) => `job:${i}`));
    await redis.del("jobs");
  } else {
    mem.clear();
    order.length = 0;
  }
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

// ---------------- Action queue decisions (Valider / Modifier / Refuser) + global journal
export type Decision = {
  id: string; tab: string; decision: "validate" | "modify" | "refuse"; amount: number; grid_amount: number;
  reason?: string; at: string; by: string; label?: string; branch?: string; client?: string;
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
    await redis.lpush("journal", JSON.stringify(e));
    await redis.ltrim("journal", 0, 499);
  } else {
    jrMem.unshift(e);
    jrMem.length = Math.min(jrMem.length, 500);
  }
}

export async function readJournal(limit = 100): Promise<JournalEntry[]> {
  if (redis) {
    const v = await redis.lrange<string | JournalEntry>("journal", 0, limit - 1);
    return v.map((x) => (typeof x === "string" ? JSON.parse(x) : x));
  }
  return jrMem.slice(0, limit);
}

export async function clearDecisions() {
  if (redis) await redis.del("decisions", "journal", "drafts");
  else {
    decMem.clear();
    draftMem.clear();
    jrMem.length = 0;
  }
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
