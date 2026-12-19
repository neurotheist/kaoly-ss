"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, BookUser, ChevronLeft, ChevronRight, FileText, MapPin, Search, ShieldCheck, TrendingDown, Wrench, X } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { MachineIcon } from "@/components/MachineIcon";
import { NeedRole, useRole } from "@/components/Role";
import { en } from "@/lib/en";

type Row = { id: string; name: string; segment: string | null; branches: string[]; plan: string | null; contract_id: string | null; renewal: string | null;
  machines: number; grade?: string; late_pct?: number | null; open_late_eur?: number; margin_y?: number | null };
type List = { money: boolean; matched: number; page: number; rows: Row[]; as_of: string; source: string;
  counts: { total: number; plan: Record<string, number>; grade?: Record<string, number>; loss?: number } };

const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const PLAN_STYLE: Record<string, string> = { Premium: "bg-indigo-100 text-indigo-800", Confort: "bg-sky-100 text-sky-800", Essentiel: "bg-teal-100 text-teal-800" };
const GRADE: Record<string, { label: string; cls: string; help: string }> = {
  A: { label: "A · pays on time", cls: "bg-emerald-100 text-emerald-800", help: "fewer than 15% of invoices paid more than 15 days late" },
  B: { label: "B · sometimes late", cls: "bg-lime-100 text-lime-800", help: "15 to 35% of invoices late" },
  C: { label: "C · often late", cls: "bg-amber-100 text-amber-900", help: "35 to 60% late, or 25+ days late on average" },
  D: { label: "D · pays very late", cls: "bg-rose-100 text-rose-800", help: "60%+ late, or 45+ days late on average" },
  "?": { label: "? · too few invoices", cls: "bg-slate-100 text-slate-600", help: "fewer than 3 invoices: no grade" },
};

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${on ? "bg-sky-600 text-white shadow-sm" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
      {children}
    </button>
  );
}

function ClientsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const { role } = useRole();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [f, setF] = useState({ plan: "", branch: "", grade: "", loss: false, sort: "name", page: 0 });
  const [data, setData] = useState<List | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const selected = sp.get("id");

  const load = useCallback(() => {
    const u = new URLSearchParams({ q, plan: f.plan, branch: f.branch, grade: f.grade, loss: f.loss ? "1" : "", sort: f.sort, page: String(f.page) });
    fetch(`/api/clients?${u}`, { cache: "no-store" }).then(async (r) => {
      const j = await r.json();
      if (!r.ok) { setErr(j.error); setData(null); } else { setErr(null); setData(j); }
    });
  }, [q, f]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load, role]);

  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, page: 0, ...patch }));
  const open = (id: string | null) => router.replace(id ? `/clients?id=${id}` : "/clients", { scroll: false });
  const money = !!data?.money;
  const pages = data ? Math.ceil(data.matched / 50) : 0;

  return (
    <main className="pb-16">
      <PageHeader icon={BookUser} title="Clients" sub="Every client of Paris and Lyon in one file: contract, machines, jobs, how they pay">
        <label className="relative block w-full sm:w-80">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => { setQ(e.target.value); set({}); }} placeholder="Search a client name or code" aria-label="Search a client"
            className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-base outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100" />
        </label>
      </PageHeader>
      <NeedRole role={["backoffice", "management", "planner", "technician"]} does="open the client file" />

      {err && !data && <p className="mx-auto mt-6 max-w-[1500px] px-6 text-slate-600">{err}</p>}
      {data && (
        <div className="mx-auto mt-4 max-w-[1500px] px-4 sm:px-6">
          {/* numbers first */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            <Stat label="Clients" value={data.counts.total.toLocaleString("en-GB")} />
            <Stat label="Premium" value={data.counts.plan.Premium} />
            <Stat label="Confort" value={data.counts.plan.Confort} />
            <Stat label="Essentiel" value={data.counts.plan.Essentiel} />
            {money && <Stat label="Pay very late (D)" value={data.counts.grade?.D ?? 0} tone="rose" />}
            {money && <Stat label="Contracts losing money" value={data.counts.loss ?? 0} tone="amber" />}
          </div>

          {/* filters in one row */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-semibold text-slate-500">Contract</span>
            {["", "Premium", "Confort", "Essentiel", "none"].map((p) => <Chip key={p} on={f.plan === p} onClick={() => set({ plan: p })}>{p === "" ? "All" : p === "none" ? "No contract" : p}</Chip>)}
            <span className="ml-3 mr-1 text-sm font-semibold text-slate-500">Branch</span>
            {["", "Paris", "Lyon"].map((b) => <Chip key={b} on={f.branch === b} onClick={() => set({ branch: b })}>{b || "Both"}</Chip>)}
          </div>
          {money && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm font-semibold text-slate-500">Payer score</span>
              {["", "A", "B", "C", "D"].map((g) => <Chip key={g} on={f.grade === g} onClick={() => set({ grade: g })}>{g || "All"}</Chip>)}
              <Chip on={f.loss} onClick={() => set({ loss: !f.loss })}><TrendingDown size={14} className="mr-1 inline" />Contract losing money</Chip>
              <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">Sort by
                <select value={f.sort} onChange={(e) => set({ sort: e.target.value })} className="rounded-full border border-slate-200 bg-white px-3 py-1.5">
                  <option value="name">Name</option><option value="late">Most money overdue</option><option value="margin">Worst contract margin</option><option value="machines">Most machines</option>
                </select>
              </label>
            </div>
          )}
          {!money && <p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><ShieldCheck size={15} /> Payment score and contract margins are visible to Back office and Management only. The server leaves them out for other roles.</p>}

          <p className="mt-4 text-sm text-slate-500">{data.matched.toLocaleString("en-GB")} clients match</p>
          <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
            {data.rows.map((r) => (
              <li key={r.id}>
                <button onClick={() => open(r.id)} className={`flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 text-left hover:bg-sky-50/60 focus:bg-sky-50 focus:outline-none ${selected === r.id ? "bg-sky-50" : ""}`}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-100 to-indigo-100 text-sm font-semibold text-sky-800">{r.name.slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold text-slate-900">{r.name}</span>
                    <span className="block text-sm text-slate-500">{r.id} · {r.branches.join(" + ")} · {r.segment ? en(r.segment) : "—"} · {r.machines} machine{r.machines === 1 ? "" : "s"}</span>
                  </span>
                  <span className={`rounded-full px-3 py-1 text-sm font-medium ${r.plan ? PLAN_STYLE[r.plan] : "bg-slate-100 text-slate-500"}`}>{r.plan ?? "No contract"}</span>
                  {r.renewal && <span className="text-sm text-slate-500">renews {r.renewal}</span>}
                  {money && r.grade && <span title={GRADE[r.grade].help} className={`rounded-full px-3 py-1 text-sm font-medium ${GRADE[r.grade].cls}`}>{GRADE[r.grade].label}</span>}
                  {money && !!r.open_late_eur && <span className="text-sm font-semibold text-rose-700">{eur(r.open_late_eur)} overdue</span>}
                  {money && r.margin_y != null && r.margin_y < 0 && <span className="text-sm font-semibold text-amber-800">contract {eur(r.margin_y)}/yr</span>}
                </button>
              </li>
            ))}
            {!data.rows.length && <li className="px-5 py-8 text-center text-slate-500">No client matches.</li>}
          </ul>
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-sm">
              <button disabled={f.page === 0} onClick={() => setF((x) => ({ ...x, page: x.page - 1 }))} className="rounded-full bg-white p-2 ring-1 ring-slate-200 disabled:opacity-40" aria-label="Previous page"><ChevronLeft size={18} /></button>
              Page {f.page + 1} of {pages}
              <button disabled={f.page + 1 >= pages} onClick={() => setF((x) => ({ ...x, page: x.page + 1 }))} className="rounded-full bg-white p-2 ring-1 ring-slate-200 disabled:opacity-40" aria-label="Next page"><ChevronRight size={18} /></button>
            </div>
          )}
          <p className="mt-6 text-xs text-slate-400">Source: {data.source} · data through {data.as_of}. Payer score: invoices due and paid, late = paid more than 15 days after the due date. Contract margin: Paris contracts with visit records (price + extra jobs − time and parts at full cost).</p>
        </div>
      )}
      {selected && <Detail id={selected} onClose={() => open(null)} />}
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "rose" | "amber" }) {
  return (
    <div className="rounded-3xl bg-white px-4 py-3 ring-1 ring-slate-200">
      <div className={`text-2xl font-semibold ${tone === "rose" ? "text-rose-700" : tone === "amber" ? "text-amber-800" : "text-slate-900"}`}>{value}</div>
      <div className="text-sm text-slate-500">{label}</div>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function Detail({ id, onClose }: { id: string; onClose: () => void }) {
  const [got, setGot] = useState<{ id: string; d: any } | null>(null);
  useEffect(() => {
    fetch(`/api/clients?id=${id}`, { cache: "no-store" }).then((r) => r.json()).then((d) => setGot({ id, d }));
  }, [id]);
  const d = got?.id === id ? got.d : null;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const c = d?.client;
  const active = d?.contracts?.find((k: any) => k.status === "actif");
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside role="dialog" aria-label="Client file" onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-2xl overflow-y-auto bg-slate-50 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-semibold text-slate-900">{c?.name ?? "Loading…"}</h2>
            {c && <p className="text-sm text-slate-500">{c.id} · {c.branches.join(" + ")} · {c.segment ? en(c.segment) : ""}</p>}
          </div>
          <button onClick={onClose} aria-label="Close (Esc)" className="rounded-full p-2 hover:bg-slate-100"><X size={20} /></button>
        </div>
        {d?.error && <p className="p-6">{d.error}</p>}
        {c && (
          <div className="space-y-5 p-6">
            {d.payment_first && <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-900"><b>Payment first.</b> This client pays very late (score D) and has overdue invoices. Urgent breakdowns are still served; non-urgent visits and quotes need payment or a deposit. {d.money && <a href="/collect" className="font-medium underline">Open collections</a>}</p>}
            <p className="flex items-start gap-2 text-sm text-slate-600"><MapPin size={16} className="mt-0.5 shrink-0" />{c.address}{c.contact ? ` · contact ${c.contact}` : ""}{c.phone ? ` · ${c.phone}` : ""}</p>

            <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
              <h3 className="font-semibold text-slate-900">Contract</h3>
              {active ? (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${PLAN_STYLE[active.tier]}`}>{active.tier}</span>
                  <span className="text-slate-700">{eur(active.annual_fee)} / year · next renewal {active.next_renewal} ({active.renewal === "tacite" ? "renews automatically" : "needs a new signature"})</span>
                </div>
              ) : <p className="mt-1 text-slate-600">No active contract.</p>}
              {d.money && active?.margin && (
                <div className={`mt-3 rounded-2xl px-4 py-3 text-sm ${active.margin.margin_y < 0 ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>
                  <b>{active.margin.margin_y < 0 ? "This contract loses money" : "This contract makes money"}: {eur(active.margin.margin_y)} a year.</b> They pay {eur(active.margin.fee)} + {eur(active.margin.extra_y)} extra jobs; serving them costs {eur(active.margin.cost_y)} ({active.margin.visits_y} visits a year).
                  {active.margin.margin_y < 0 && <> Price at renewal from the 2026 rate card: {eur(active.margin.proposed)}.</>}
                </div>
              )}
              {d.contracts.length > (active ? 1 : 0) && (
                <ul className="mt-3 space-y-1 text-sm text-slate-500">
                  {d.contracts.filter((k: any) => k !== active).map((k: any) => <li key={k.id}>{k.id} · {k.tier} · {k.start} → {k.end ?? "—"} · {en(k.status)}</li>)}
                </ul>
              )}
            </section>

            {d.money && (
              <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
                <h3 className="font-semibold text-slate-900">How they pay</h3>
                {d.payer ? (
                  <>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <span className={`rounded-full px-3 py-1 text-sm font-semibold ${GRADE[d.payer.grade].cls}`}>{GRADE[d.payer.grade].label}</span>
                      <span className="text-sm text-slate-600">{d.payer.late_pct}% of {d.payer.invoices} invoices late · {d.payer.avg_late_d} days late on average</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{GRADE[d.payer.grade].help}</p>
                  </>
                ) : <p className="mt-1 text-slate-600">No invoice history.</p>}
                {d.overdue.length > 0 && (
                  <>
                    <h4 className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-rose-700"><AlertTriangle size={15} /> {d.overdue.length} overdue · {eur(d.overdue.reduce((a: number, x: any) => a + x.amount, 0))}</h4>
                    <ul className="mt-1 space-y-1 text-sm text-slate-700">
                      {d.overdue.slice(0, 6).map((x: any) => <li key={x.id}>{x.id} · {eur(x.amount)} · {x.days_late} days late · {x.reminders ? `${x.reminders} reminder${x.reminders > 1 ? "s" : ""}` : "never reminded"}</li>)}
                    </ul>
                  </>
                )}
                {d.to_invoice.length > 0 && <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-700"><FileText size={15} /> {d.to_invoice.length} job{d.to_invoice.length > 1 ? "s" : ""} done but not invoiced · {eur(d.to_invoice.reduce((a: number, x: any) => a + x.amount, 0))}</p>}
                {d.quotes.length > 0 && <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-700"><FileText size={15} /> {d.quotes.length} quote{d.quotes.length > 1 ? "s" : ""} with no follow-up · {eur(d.quotes.reduce((a: number, x: any) => a + x.amount, 0))}</p>}
              </section>
            )}

            <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
              <h3 className="font-semibold text-slate-900">{d.machines.length} machine{d.machines.length === 1 ? "" : "s"}</h3>
              <ul className="mt-2 space-y-2">
                {d.machines.slice(0, 20).map((m: any) => (
                  <li key={m.id} className="flex items-center gap-3 text-sm">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><MachineIcon type={m.type} size={17} /></span>
                    <span className="min-w-0 flex-1"><b className="text-slate-800">{en(m.type)}</b> · {m.brand} {m.model}<span className="block text-slate-500">{m.id} · installed {m.installed?.slice(0, 4) ?? "?"}{m.refrigerant ? ` · ${m.refrigerant}` : ""} · last visit {m.last_visit ?? "—"}</span></span>
                    {m.breakdowns > 0 && <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">{m.breakdowns} breakdown{m.breakdowns > 1 ? "s" : ""}</span>}
                  </li>
                ))}
                {d.machines.length > 20 && <li className="text-sm text-slate-500">+ {d.machines.length - 20} more</li>}
              </ul>
            </section>

            <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
              <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Wrench size={16} /> Recent jobs</h3>
              {d.jobs.length ? (
                <ol className="mt-3 space-y-3 border-l-2 border-sky-100 pl-4">
                  {d.jobs.map((j: any, i: number) => (
                    <li key={i} className="text-sm">
                      <span className="font-semibold text-slate-800">{j.date}</span> · <span className="text-slate-600">{en(j.type)}</span>
                      <span className="block text-slate-500">{en(j.note)}</span>
                    </li>
                  ))}
                </ol>
              ) : <p className="mt-1 text-sm text-slate-500">No job on record.</p>}
            </section>
          </div>
        )}
      </aside>
    </div>
  );
}

export default function ClientsPage() {
  return <Suspense><ClientsInner /></Suspense>;
}
