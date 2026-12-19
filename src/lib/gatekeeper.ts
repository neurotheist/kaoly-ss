// The gatekeeper: the ONLY path by which anything is written to a job.
// Each actor (AI agent, rule engine or human role) may create exactly the object types listed here.
// Any other write is refused and the refusal itself is logged.
import type { ObjectType } from "./ontology";
import type { Job } from "./store";

export type Actor =
  | "Redactor (code)"
  | "Intake agent (AI)"
  | "Field agent (AI)"
  | "Matcher agent (AI)"
  | "Billing engine (code)"
  | "Stock (code)"
  | "Relance agent (AI)"
  | "Reception agent (AI)"
  | "Forecast agent (AI)"
  | "Client"
  | "Dispatch engine (code)"
  | "Planning (code)"
  | "Technicien (human)"
  | "Dispatcher (human)"
  | "DG / Admin (human)";

export const PERMISSIONS: Record<Actor, { creates: ObjectType[]; reads: string; ai: boolean }> = {
  "Redactor (code)": { creates: ["Redaction"], reads: "raw transcript", ai: false },
  "Intake agent (AI)": { creates: ["Request"], reads: "redacted client voice note", ai: true },
  "Field agent (AI)": { creates: ["VisitReport"], reads: "redacted technician voice note + parts catalog", ai: true },
  "Matcher agent (AI)": { creates: ["Match"], reads: "candidate clients & machines (no personal data)", ai: true },
  "Billing engine (code)": { creates: ["InvoiceDraft"], reads: "visit report + contract + price list", ai: false },
  "Stock (code)": { creates: ["VanPick"], reads: "visit report + parts catalogue + machine brand", ai: false },
  "Reception agent (AI)": { creates: ["CallTurn"], reads: "the redacted phone conversation so far", ai: true },
  "Relance agent (AI)": { creates: ["ClientMessage"], reads: "situation + placeholders only (no amounts, no contact names)", ai: true },
  "Forecast agent (AI)": { creates: ["Offer"], reads: "machine history + weather forecast", ai: true },
  Client: { creates: ["Confirmation"], reads: "their own request", ai: false },
  "Planning (code)": { creates: ["Match", "VisitStatus"], reads: "the scheduled visit the technician opened; the client's booked visits (read only)", ai: false },
  "Dispatch engine (code)": { creates: ["Assignment"], reads: "confirmed request + technicians' skills, branch, attendance and planning", ai: false },
  "Technicien (human)": { creates: ["StatusUpdate"], reads: "their own planning", ai: false },
  "Dispatcher (human)": { creates: ["Approval"], reads: "all jobs", ai: false },
  "DG / Admin (human)": { creates: ["Approval"], reads: "everything + audit log", ai: false },
};

export class GateError extends Error {}

/** Write `data` as `type` on the job, on behalf of `actor`. Throws (and logs) if not permitted. */
export function commit(job: Job, actor: Actor, type: ObjectType, data: unknown, detail?: string) {
  const allowed = PERMISSIONS[actor]?.creates.includes(type) ?? false;
  job.audit.push({ at: new Date().toISOString(), actor, action: allowed ? "create" : "REFUSED create", object: type, allowed, detail });
  if (!allowed) throw new GateError(`${actor} is not allowed to create ${type}`);
  job.objects[type] = data;
}

/** Permission check for writes that are not attached to a voice job (back-office queue). */
export function assertAllowed(actor: Actor, type: ObjectType) {
  if (!PERMISSIONS[actor]?.creates.includes(type)) throw new GateError(`${actor} is not allowed to create ${type}`);
}
