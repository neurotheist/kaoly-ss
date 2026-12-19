import { clients, machines, contracts, schedule, history } from "@/lib/data";
import { GEO } from "@/lib/cockpit/geo";
import { listJobs } from "@/lib/store";

export const dynamic = "force-dynamic";

type Place = {
  key: string; branch: "Paris" | "Lyon"; lat: number; lon: number; clients: number; machines: number;
  breakdowns: number; returns: number; visits: number; lapsed: number; lapsed_eur: number;
  by_day: Record<string, { done: number; returns: number; planned: number; p1: number }>;
};

let cache: { places: Place[]; days: { done: string[]; planned: string[] } } | null = null;
const LYON = /^Lyon|Villeurb|Vaulx|Écully|Rillieux|Décines|Tassin|Vénissieux|Caluire|Bron|Oullins|Givors|Saint-Priest/;

function build() {
  if (cache) return cache;
  const commune = new Map<string, string>();
  for (const c of clients()) {
    const m = /\d{5} (.+)$/.exec(c.address ?? "");
    if (m && GEO[m[1]]) commune.set(c.id, m[1]);
  }
  const places = new Map<string, Place>();
  const get = (k: string) => {
    let p = places.get(k);
    if (!p) {
      const [lat, lon] = GEO[k];
      p = { key: k, branch: LYON.test(k) ? "Lyon" : "Paris", lat, lon, clients: 0, machines: 0, breakdowns: 0, returns: 0, visits: 0, lapsed: 0, lapsed_eur: 0, by_day: {} };
      places.set(k, p);
    }
    return p;
  };
  for (const k of commune.values()) get(k).clients++;
  const machinePlace = new Map<string, Place>();
  for (const m of machines()) {
    const k = commune.get(m.client_id);
    if (!k) continue;
    const p = get(k);
    p.machines++; p.breakdowns += m.breakdowns; p.returns += m.returns; p.visits += m.visits;
    machinePlace.set(m.id, p);
  }
  for (const ct of contracts()) {
    if (ct.status !== "échu non renouvelé") continue;
    const k = commune.get(ct.client_id);
    if (!k) continue;
    const p = get(k); p.lapsed++; p.lapsed_eur += ct.annual_fee;
  }
  const day = (p: Place, d: string) => (p.by_day[d] ??= { done: 0, returns: 0, planned: 0, p1: 0 });
  const done = new Set<string>();
  for (const [mid, rows] of Object.entries(history())) {
    const p = machinePlace.get(mid);
    if (!p) continue;
    for (const [d, t] of rows) {
      if (d < "2026-11-23") continue;
      done.add(d);
      const x = day(p, d); x.done++; if (t === "return") x.returns++;
    }
  }
  const planned = new Set<string>();
  for (const j of schedule()) {
    const k = commune.get(j.client_id);
    if (!k) continue;
    const x = day(get(k), j.date); x.planned++; if (j.priority === "P1") x.p1++;
    planned.add(j.date);
  }
  cache = { places: [...places.values()], days: { done: [...done].sort(), planned: [...planned].sort() } };
  return cache;
}

/** Map data: every commune with its machines, breakdowns, returns, lapsed contracts and the week's activity, plus live voice jobs. */
export async function GET() {
  const { places, days } = build();
  const jobs = await listJobs(40);
  const live = jobs.slice(0, 20).map((j) => {
    const c = j.clientId ? clients().find((x) => x.id === j.clientId) : null;
    const k = c ? /\d{5} (.+)$/.exec(c.address ?? "")?.[1] : null;
    return k && GEO[k] ? { id: j.id, kind: j.kind, status: j.status, client: j.clientName ?? c?.name, place: k, at: j.createdAt } : null;
  }).filter(Boolean);
  return Response.json({ places, days, live }, { headers: { "Cache-Control": "no-store" } });
}
