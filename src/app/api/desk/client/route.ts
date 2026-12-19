import { searchClients } from "@/lib/data";
import { clientCard } from "@/lib/desk/engine";

export const dynamic = "force-dynamic";

/** Client in one view: contract, machines, next visit, what they owe, open quotes. Replaces the minute spent finding the client on each call. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id");
  const q = (u.searchParams.get("q") ?? "").trim();
  if (id) {
    const card = clientCard(id);
    return card ? Response.json({ card }) : Response.json({ error: "unknown client" }, { status: 404 });
  }
  if (q.length < 2) return Response.json({ matches: [] });
  const matches = searchClients(q, undefined, 6).map((m) => ({ id: m.client.id, name: m.client.name, branches: m.client.branches, address: m.client.address }));
  return Response.json({ matches, card: matches[0] ? clientCard(matches[0].id) : null }, { headers: { "Cache-Control": "no-store" } });
}
