import { actions, contracts, history, machinesOf, searchClients, clientById } from "@/lib/data";

export const dynamic = "force-dynamic";

/** Explorer: one client, Paris and Lyon merged, with everything linked to it. Deterministic search, no AI. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id");
  if (!id) {
    const q = u.searchParams.get("q") ?? "";
    const hits = q.trim().length < 2 ? [] : searchClients(q, undefined, 8).map(({ client: c }) => ({ id: c.id, name: c.name, branches: c.branches, address: c.address }));
    return Response.json({ hits });
  }
  const c = clientById(id);
  if (!c) return Response.json({ error: "Client inconnu" }, { status: 404 });
  const ms = machinesOf(id);
  const h = history();
  const open = Object.entries(actions()).flatMap(([tab, t]) =>
    t.items.filter((i) => i.client_id === id || (tab === "warranties" && ms.some((m) => m.id === i.machine))).map((i) => ({ tab, label: t.label, id: String(i.id), amount: Number(i.amount ?? 0) })),
  );
  return Response.json({
    client: { id: c.id, name: c.name, group: c.group, segment: c.segment, address: c.address, branches: c.branches, source_ids: c.source_ids, match: c.match },
    contracts: contracts().filter((k) => k.client_id === id),
    machines: ms.map((m) => ({ id: m.id, type: m.type, brand: m.brand, installed: m.installed, refrigerant: m.refrigerant, breakdowns: m.breakdowns, returns: m.returns, last_visit: m.last_visit, contract_id: m.contract_id })),
    visits: ms.flatMap((m) => (h[m.id] ?? []).map(([d, t, r]) => ({ date: d, type: t, result: r, machine: m.id }))).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 30),
    open,
  });
}
