import { ROLES, RIGHTS, roleCookie, roleOf, type Role } from "@/lib/auth";
import { journal } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return Response.json({ role: roleOf(req), roles: ROLES, rights: RIGHTS }, { headers: { "Cache-Control": "no-store" } });
}

/** Choose the role for this device (demo: no password). The server signs it; every write checks it. */
export async function POST(req: Request) {
  const { role } = (await req.json()) as { role: Role | null };
  if (role === null) return Response.json({ role: null }, { headers: { "Set-Cookie": "role=; Path=/; Max-Age=0" } });
  if (!(role in ROLES)) return Response.json({ error: "unknown role" }, { status: 400 });
  await journal({ at: new Date().toISOString(), actor: ROLES[role], action: "sign_in", object: "Role", id: role, detail: "Role chosen on this device (demo without password)" });
  return Response.json({ role }, { headers: { "Set-Cookie": roleCookie(role) } });
}
