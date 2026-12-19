"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Check, ChevronLeft, ChevronRight, Loader2, PackagePlus, Search, Sprout, Truck, UserPlus, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { NeedRole } from "@/components/Role";
import { post } from "@/lib/useApi";
import { en } from "@/lib/en";

type NE = { n: number; eur: number };
type Done = { at: string; by: string } | null;
type Row = { id?: string; ref?: string; client_id: string | null; name: string; group: string | null; tier?: string; fee?: number; machines: number;
  next?: string | null; days?: number | null; bucket?: string; ended?: string; visits?: number; last?: string; offer_confort?: number; ex_client?: boolean; done: Done };
type Kit = { vans: number; parts: { ref: string; label: string; family: string; returns_caused: number; unit_cost: number }[]; skipped: { ref: string; label: string; unit_cost: number }[];
  per_van: number; total: number; cap: number; returns_year_company: number; returns_year_pilot: number; eur_per_return_hyp: number; techs: number; measure_weeks: number; method: string; done: Done };
type Data = {
  as_of: string; role: string | null; tab: string; rows: Row[]; total: number; page: number;
  renewals: { before_19_jan: NE; before_19_mar: NE; no_date: NE; active_express: number; lost_pct_express: number; lost_pct_tacit: number };
  lost: { n: number; eur: number }; prospects: { n: number; n4: number; visits: number; since: string; region: string }; kit: Kit;
  tracking: Record<"renewal" | "winback" | "prospect", NE>;
};
const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const TABS = [
  ["renewals", "Renewals due", CalendarClock],
  ["winback", "Win back lost contracts", Undo2],
  ["prospects", "Prospects", UserPlus],
  ["kit", "Van kit pilot", Truck],
] as const;
const KIND = { renewals: "renewal", winback: "winback", prospects: "prospect" } as const;
const BUCKET: Record<string, [string, string]> = {
  before_19_jan: ["Before 19 Jan", "bg-rose-100 text-rose-800"],
  before_19_mar: ["Before 19 Mar", "bg-amber-100 text-amber-800"],
  later: ["Later", "bg-slate-100 text-slate-600"],
  no_date: ["No renewal date", "bg-violet-100 text-violet-800"],
};
const dayOf = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function Growth() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("renewals");
  const [q, setQ] = useState("");
  const [bucket, setBucket] = useState("");
  const [page, setPage] = useState(0);
  const [d, setD] = useState<Data | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const u = new URLSearchParams({ tab: tab === "kit" ? "renewals" : tab, q, bucket, page: String(page) });
    fetch(`/api/growth?${u}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => setD(null));
  }, [tab, q, bucket, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const f = () => load(); window.addEventListener("role-changed", f); return () => window.removeEventListener("role-changed", f); }, [load]);

  const money = d?.role === "backoffice" || d?.role === "management";
  async function sign(kind: string, ids: string[]) {
    setBusy(true); setMsg(null);
    const r = await post<{ ok?: boolean; error?: string; signed?: number }>("/api/growth", { kind, ids });
    setBusy(false); setSel([]);
    setMsg(r.ok ? `Signed ${r.signed}. Logged in the journal. Demo: nothing is sent.` : r.error ?? "Refused.");
    load();
  }
  const go = (t: typeof tab) => { setTab(t); setBucket(""); setPage(0); setSel([]); setMsg(null); };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-800">
      <PageHeader icon={Sprout} title="Contracts and growth" sub="Express renewals, lost contracts, prospects and the van kit: the money the audit found outside the five desks" />
      <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-5">
        <NeedRole role={["backoffice", "management", "planner", "technician"]} does="see contracts and growth" />
        {!d ? <div className="grid h-40 place-items-center"><Loader2 className="animate-spin text-sky-600" /></div> : (
          <>
            {/* headline tiles */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile label="Express renewals before 19 Jan" value={`${d.renewals.before_19_jan.n}`} sub={`${eur(d.renewals.before_19_jan.eur)} / year`} tone="rose" onClick={() => { go("renewals"); setBucket("before_19_jan"); }} />
              <Tile label="Lost express contracts" value={`${d.lost.n}`} sub={`${eur(d.lost.eur)} / year · ${d.renewals.lost_pct_express}% lost vs ${d.renewals.lost_pct_tacit}% on tacit`} tone="amber" onClick={() => go("winback")} />
              <Tile label={`Prospects (${d.prospects.region})`} value={d.prospects.n.toLocaleString("en-GB")} sub={`3+ breakdowns in 12 months, no contract · ${d.prospects.visits.toLocaleString("en-GB")} visits`} onClick={() => go("prospects")} />
              <Tile label="Van kit pilot" value={eur(d.kit.total)} sub={`${d.kit.vans} vans · under the ${eur(d.kit.cap)} cap`} onClick={() => go("kit")} />
            </div>

            <nav className="flex flex-wrap gap-1 rounded-full bg-white p-1 text-sm shadow-sm ring-1 ring-slate-200">
              {TABS.map(([k, l, I]) => (
                <button key={k} onClick={() => go(k)} className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 ${tab === k ? "bg-sky-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}><I size={14} /> {l}</button>
              ))}
            </nav>
            {msg && <div className="rounded-2xl bg-white px-4 py-2 text-sm text-slate-700 ring-1 ring-slate-200">{msg}</div>}

            {tab === "kit" ? <KitView k={d.kit} role={d.role} busy={busy} onSign={() => sign("kit", [])} /> : (
              <>
                <Explain tab={tab} d={d} />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex min-w-56 flex-1 items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-slate-200">
                    <Search size={15} className="text-slate-400" />
                    <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search a client or a chain" className="w-full bg-transparent text-sm outline-none" />
                  </label>
                  {tab === "renewals" && Object.entries(BUCKET).map(([k, [l, cls]]) => (
                    <button key={k} onClick={() => { setBucket(bucket === k ? "" : k); setPage(0); }} className={`rounded-full px-3 py-1 text-xs ${bucket === k ? "ring-2 ring-sky-500" : ""} ${cls}`}>{l}</button>
                  ))}
                  {tab === "prospects" && <button onClick={() => { setBucket(bucket === "ex" ? "" : "ex"); setPage(0); }} className={`rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 ${bucket === "ex" ? "ring-2 ring-sky-500" : ""}`}>Former clients only</button>}
                </div>
                {money && sel.length > 0 && (
                  <div className="flex items-center gap-3 rounded-2xl bg-sky-50 px-4 py-2 text-sm ring-1 ring-sky-200">
                    <span>{sel.length} selected</span>
                    <button disabled={busy} onClick={() => sign(KIND[tab], sel)} className="rounded-full bg-sky-600 px-3 py-1 text-white disabled:opacity-50">{tab === "renewals" ? "Sign renewal proposals" : tab === "winback" ? "Sign win-back offers" : "Sign contract offers"}</button>
                    <span className="text-xs text-slate-500">Up to 25 at a time. Demo: nothing is sent.</span>
                  </div>
                )}
                <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
                  {d.rows.length === 0 && <div className="p-6 text-center text-sm text-slate-500">Nothing matches.</div>}
                  {d.rows.map((r) => {
                    const id = (r.id ?? r.ref)!;
                    const on = sel.includes(id);
                    return (
                      <div key={id} className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                        {money && !r.done && <input type="checkbox" checked={on} onChange={() => setSel((s) => (on ? s.filter((x) => x !== id) : s.length < 25 ? [...s, id] : s))} aria-label={`select ${r.name}`} />}
                        <div className="min-w-0 flex-1">
                          {r.client_id ? <a href={`/clients?id=${r.client_id}`} className="font-medium text-slate-900 hover:text-sky-700">{r.name}</a> : <span className="font-medium text-slate-900">{r.name}</span>}
                          <div className="text-xs text-slate-500">
                            {r.group && r.group !== r.name ? `${r.group} · ` : ""}{r.machines} machine{r.machines > 1 ? "s" : ""}
                            {r.tier ? ` · ${r.tier}` : ""}{r.id ? ` · ${r.id}` : ""}
                            {tab === "prospects" && ` · last breakdown ${dayOf(r.last!)}${r.ex_client ? " · former client" : ""}`}
                            {tab === "winback" && r.ended && ` · ended ${dayOf(r.ended)}`}
                          </div>
                        </div>
                        {tab === "renewals" && r.bucket && <span className={`rounded-full px-2 py-0.5 text-xs ${BUCKET[r.bucket][1]}`}>{r.next ? `${dayOf(r.next)} · in ${r.days} d` : BUCKET[r.bucket][0]}</span>}
                        {tab === "prospects" && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs text-rose-800">{r.visits} breakdowns</span>}
                        {money && <span className="w-28 text-right text-sm font-semibold text-slate-900">{eur((r.fee ?? r.offer_confort)!)}<span className="block text-[10px] font-normal text-slate-500">{tab === "prospects" ? "Confort offer / year" : "per year"}</span></span>}
                        {r.done ? <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800"><Check size={12} /> signed</span>
                          : money ? <button disabled={busy} onClick={() => sign(KIND[tab], [id])} className="rounded-full px-3 py-1 text-xs text-sky-700 ring-1 ring-sky-200 hover:bg-sky-50">Sign</button> : null}
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-sm text-slate-500">
                  <span>{d.total.toLocaleString("en-GB")} lines · data to {dayOf(d.as_of)}</span>
                  <span className="flex items-center gap-2">
                    <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-full p-1 ring-1 ring-slate-200 disabled:opacity-40" aria-label="previous"><ChevronLeft size={16} /></button>
                    page {page + 1} / {Math.max(1, Math.ceil(d.total / 50))}
                    <button disabled={(page + 1) * 50 >= d.total} onClick={() => setPage(page + 1)} className="rounded-full p-1 ring-1 ring-slate-200 disabled:opacity-40" aria-label="next"><ChevronRight size={16} /></button>
                  </span>
                </div>
                <div className="text-xs text-slate-500">Signed so far: {d.tracking.renewal.n} renewal proposals, {d.tracking.winback.n} win-back offers, {d.tracking.prospect.n} contract offers{money ? ` (${eur(d.tracking.renewal.eur + d.tracking.winback.eur + d.tracking.prospect.eur)} / year proposed)` : ""}.</div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Tile({ label, value, sub, tone, onClick }: { label: string; value: string; sub: string; tone?: "rose" | "amber"; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-3xl bg-white px-4 py-3 text-left ring-1 ring-slate-200 transition hover:ring-sky-300">
      <div className={`text-2xl font-semibold ${tone === "rose" ? "text-rose-700" : tone === "amber" ? "text-amber-800" : "text-slate-900"}`}>{value}</div>
      <div className="text-sm text-slate-700">{label}</div>
      <div className="mt-0.5 text-xs text-slate-500">{sub}</div>
    </button>
  );
}

function Explain({ tab, d }: { tab: string; d: Data }) {
  const t = tab === "renewals"
    ? `An express contract stops unless the client signs again each year. ${d.renewals.lost_pct_express}% of express contracts were lost, against ${d.renewals.lost_pct_tacit}% of tacit ones. ${d.renewals.active_express} are active: ${d.renewals.before_19_jan.n} come due before 19 January (${eur(d.renewals.before_19_jan.eur)}), ${d.renewals.before_19_mar.n} more before 19 March (${eur(d.renewals.before_19_mar.eur)}). ${d.renewals.no_date.n} have no renewal date in the data: the contracts manager must fill it in.`
    : tab === "winback"
    ? `${d.lost.n} express contracts ended without renewal, ${eur(d.lost.eur)} a year. Each line is a client who already trusted Brévane. Sign a win-back offer: the same plan at the 2026 price.`
    : `${d.prospects.n.toLocaleString("en-GB")} clients in ${d.prospects.region} had at least 3 breakdowns since ${dayOf(d.prospects.since)} and have no active contract (${d.prospects.n4.toLocaleString("en-GB")} had 4 or more). The offer shown is the 2026 Confort catalogue price: 890 € + 110 € per machine.`;
  return <p className="rounded-2xl bg-white px-4 py-3 text-sm leading-relaxed text-slate-600 ring-1 ring-slate-200">{t}</p>;
}

function KitView({ k, role, busy, onSign }: { k: Kit; role: string | null; busy: boolean; onSign: () => void }) {
  const saving = k.returns_year_pilot * k.eur_per_return_hyp;
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="space-y-3 rounded-3xl bg-white p-5 ring-1 ring-slate-200 lg:col-span-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-900"><PackagePlus size={16} className="text-sky-600" /> Parts to add to {k.vans} vans</div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-1">Part</th><th className="text-right">Return visits caused</th><th className="text-right">Cost per van</th></tr></thead>
          <tbody>
            {k.parts.map((p) => (
              <tr key={p.ref} className="border-t border-slate-100"><td className="py-1.5"><div className="text-slate-800">{en(p.label)}</div><div className="text-[11px] text-slate-500">{p.ref}</div></td>
                <td className="text-right">{p.returns_caused}</td><td className="text-right">{eur(p.unit_cost)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr className="border-t border-slate-200 font-semibold"><td className="py-1.5">Per van</td><td /><td className="text-right">{eur(k.per_van)}</td></tr></tfoot>
        </table>
        {k.skipped.length > 0 && <p className="text-xs text-slate-500">Left out to stay under the cap: {k.skipped.map((s) => `${en(s.label)} (${eur(s.unit_cost)})`).join(", ")}.</p>}
        <p className="text-xs text-slate-500">{k.method}</p>
      </div>
      <div className="space-y-3 lg:col-span-2">
        <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
          <div className="text-sm text-slate-500">Pilot cost</div>
          <div className="text-3xl font-semibold text-slate-900">{eur(k.total)}</div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-600" style={{ width: `${Math.min(100, (k.total / k.cap) * 100)}%` }} /></div>
          <div className="mt-1 text-xs text-slate-500">{Math.round((k.total / k.cap) * 100)}% of the {eur(k.cap)} the court administrator lets management spend alone</div>
        </div>
        <div className="rounded-3xl bg-white p-5 text-sm ring-1 ring-slate-200">
          <div className="text-slate-500">Expected over a year (estimate)</div>
          <div className="mt-1"><b className="text-slate-900">{k.returns_year_pilot}</b> return visits avoided on the {k.vans} pilot vans ({k.returns_year_company} a year across the {k.techs} technicians)</div>
          <div className="mt-1">≈ <b className="text-slate-900">{eur(saving)}</b> at {k.eur_per_return_hyp} € per avoided return <span className="text-xs text-amber-700">(assumption the CFO signs)</span></div>
          <div className="mt-1 text-xs text-slate-500">Measured before and after over {k.measure_weeks} weeks, against the other vans.</div>
        </div>
        {k.done ? <div className="flex items-center gap-2 rounded-3xl bg-emerald-50 px-5 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200"><Check size={16} /> Signed by {k.done.by}, {new Date(k.done.at).toLocaleString("en-GB")}</div>
          : role === "management" ? <button disabled={busy} onClick={onSign} className="w-full rounded-full bg-sky-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">Sign the pilot purchase</button>
          : <p className="rounded-3xl bg-white px-5 py-3 text-sm text-slate-500 ring-1 ring-slate-200">Only the Management role can sign this purchase.</p>}
      </div>
    </div>
  );
}
