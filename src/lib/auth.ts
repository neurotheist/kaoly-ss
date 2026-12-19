import { createHmac, timingSafeEqual } from "node:crypto";
import { journal } from "@/lib/store";

/** Human roles. The demo has no passwords (hackathon rule: no login wall), but the role is chosen once per device,
 *  stored in a signed, httpOnly cookie, and checked by the server on every write. A forged or missing role is refused. */
export const ROLES = {
  technician: "Technician",
  backoffice: "Back office",
  planner: "Planner",
  management: "Management",
} as const;
export type Role = keyof typeof ROLES;

/** Who may do what, on the server. The home page and README quote this table. */
export const RIGHTS = {
  "invoice.decide": ["backoffice", "management"], // approve / edit / refuse an invoice, reminder, quote, contract
  "message.draft": ["backoffice", "management"], // ask the AI to draft a client message
  "export.accounting": ["backoffice", "management"], // Sage / EBP export
  "email.intake": ["backoffice", "planner", "management"], // turn a client email into a request
  "job.track": ["technician"], // on the way / arrived / done
  "report.dictate": ["technician"], // technician voice report
  "technician.edit": ["planner", "management"], // languages on a profile
  "clients.view": ["technician", "backoffice", "planner", "management"], // client file (technicians: machines and history only, no money)
  "direction.decide": ["management"], // CEO decisions, assumptions, heatwave simulation
} as const satisfies Record<string, readonly Role[]>;
export type Right = keyof typeof RIGHTS;

// key: a dedicated secret if set, otherwise derived one-way from the server's API key (never sent to the browser)
const KEY = createHmac("sha256", "brevane-role-v1").update(process.env.ROLE_SECRET || process.env.ANTHROPIC_API_KEY || "local-dev").digest();
const sign = (role: string) => createHmac("sha256", KEY).update(role).digest("base64url");

export const roleCookie = (role: Role) =>
  `role=${role}.${sign(role)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${60 * 60 * 24 * 30}`;

export function roleOf(req: Request): Role | null {
  const raw = (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith("role="))?.slice(5);
  if (!raw) return null;
  const [role, mac] = raw.split(".");
  if (!(role in ROLES) || !mac) return null;
  const a = Buffer.from(mac), b = Buffer.from(sign(role));
  return a.length === b.length && timingSafeEqual(a, b) ? (role as Role) : null;
}

/** Returns null when allowed; otherwise a 403 response, and the refusal is written to the journal. */
export async function guard(req: Request, right: Right, id = "-"): Promise<Response | null> {
  const role = roleOf(req);
  if (role && (RIGHTS[right] as readonly Role[]).includes(role)) return null;
  const who = role ? ROLES[role] : "No role";
  await journal({ at: new Date().toISOString(), actor: who, action: "REFUSED", object: right, id, detail: `Server refused: ${right} needs ${RIGHTS[right].map((r) => ROLES[r]).join(" or ")}` });
  return Response.json({ error: `Not allowed: your role (${who}) cannot do this. Needs ${RIGHTS[right].map((r) => ROLES[r]).join(" or ")}.`, need: RIGHTS[right] }, { status: 403 });
}

export const signer = (req: Request) => { const r = roleOf(req); return r ? ROLES[r] : "Unknown"; };
