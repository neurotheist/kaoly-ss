"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileText, Gauge, ShieldCheck, ThermometerSun, Timer, XCircle, Snowflake } from "lucide-react";
import { usePoll } from "@/lib/useApi";
import { FEE } from "@/lib/offer";
import { HeatSection } from "@/components/Heat";

type Bar = { key: string; label: string; eur: number; source: string; detail?: Record<string, unknown> };
type Item = Record<string, unknown>;
type Dir = {
  losses: {
    as_of: string; total_eur: number; bars: Bar[]; cash_stuck: { label: string; eur: number };
    bottlenecks: { label: string; Paris: string; Lyon: string; source: string; promise?: string }[];
    time_bank: { lyon_slips: number; minutes_per_slip: number; return_visits_paris: number; return_hours_paris: number; return_visits_lyon: number; hour_value: number };
    van_kit: { kit_refs: number; techs: number; months_of_data: number; return_visits_total: number; returns_avoidable: number; hours_per_return: number; stock_cost_all_vans: number; remove_count: number; freed_stock_value: number; safeguard_limit: number;
      add: { ref: string; label: string; returns_caused: number; per_month: number; unit_cost: number }[]; method: string };
    risk_backtest: { cutoff: string; after_until: string; buckets: { bucket: string; machines: number; broke_after: number }[]; lift: number };
  };
  shadow: { invoices_replayed: number; agreement_rate: number; cases: { why: string; n: number; gap_eur: number; examples: Item[] }[] };
  queue: Record<string, { label: string; count: number; total_eur: number; items: Item[] }>;
  forecast: { hot: { id: string; client: string; branch: string; type: string; brand: string; age: number; refrigerant: string; breakdowns: number; risk: number }[] };
  recovered_eur: number; signed_eur: number; saved_eur: number; validated: number;
};
type Conf = { rules: { runs: number; stable: boolean; tests: { name: string; expect: string; ok: boolean }[]; at: string }; data: { runs: number; stable: boolean; tests: { name: string; expect: string; ok: boolean }[] } };

const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const pct = (n: number) => `${(n * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 })} %`;


export default function Direction() {
  const d = usePoll<Dir>("/api/direction", 3000);
  const conf = usePoll<Conf>("/api/confidence", 60000);
  const [open, setOpen] = useState<string | null>("uninvoiced");
  const [minSlip, setMinSlip] = useState(5);
  const [realloc, setRealloc] = useState(50);
  const [retAvoid, setRetAvoid] = useState(25);

  if (!d) return <div className="grid min-h-dvh place-items-center bg-night text-slate-400">Loading Brévane data…</div>;
  const L = d.losses;
  const max = L.total_eur;
  const offsets = L.bars.map((_, i) => L.bars.slice(0, i).reduce((a, b) => a + b.eur, 0));
  const fees = FEE.monthly + FEE.share * (d.saved_eur ?? 0);
  const tb = L.time_bank;
  const hSlips = (tb.lyon_slips * minSlip) / 60;
  const hReturns = tb.return_hours_paris * (retAvoid / 100);
  const hTotal = (hSlips + hReturns) * (realloc / 100);
  const bar = L.bars.find((b) => b.key === open);
  const src = bar ? (bar.source === "shadow" ? null : d.queue[bar.source]) : null;

  return (
    <div className="min-h-dvh bg-night text-slate-200">
      <header className="flex flex-wrap items-center gap-4 border-b border-white/10 px-3 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-500"><Snowflake size={16} className="text-white" /></span>
          <div>
            <div className="text-sm font-semibold text-white">Management · where the money goes, and what we recover</div>
            <div className="text-[11px] text-slate-400">Paris + Lyon together · every figure links to its source rows · data as of {L.as_of}</div>
          </div>
        </Link>
        <div className="ml-auto flex gap-2">
          <Link href="/direction" className="rounded-lg border border-white/15 px-3 py-2 text-sm">← Cockpit</Link>
          <Link href="/contrat" className="rounded-lg border border-white/15 px-3 py-2 text-sm">Our offer</Link>
          <Link href="/dossier" className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-900"><FileText size={15} /> Report for the administrator</Link>
        </div>
      </header>

      <div className="space-y-4 p-3 sm:p-4">
        {/* KPIs */}
        <div className="grid gap-3 md:grid-cols-4">
          <Kpi label="Losses found in the data" value={eur(L.total_eur)} hint="5 leaks, details below" />
          <Kpi label="Euros signed" value={eur(d.signed_eur ?? 0)} hint={`of which saved ${eur(d.saved_eur ?? 0)} · ${d.validated} actions approved`} tone="text-emerald-400" />
          <Kpi label="Return on fees" value={d.saved_eur ? `× ${(d.saved_eur / fees).toLocaleString("en-GB", { maximumFractionDigits: 1 })}` : "—"} hint={`saved ÷ (€${FEE.monthly} fee + 10% of saved)`} />
          <Kpi label="Agreement with real invoices" value={pct(d.shadow.agreement_rate)} hint={`shadow mode on ${d.shadow.invoices_replayed.toLocaleString("en-GB")} Paris invoices`} tone="text-sky-300" />
        </div>

        <div className="grid gap-4 xl:grid-cols-12">
          {/* Waterfall */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-7">
            <h2 className="text-sm font-semibold text-white">Loss waterfall · click a bar to see its rows</h2>
            <div className="mt-4 space-y-2">
              {L.bars.map((b, i) => {
                const left = (offsets[i] / max) * 100;
                return (
                  <button key={b.key} onClick={() => setOpen(b.key)} className={`group grid w-full grid-cols-[110px_1fr_80px] sm:grid-cols-[220px_1fr_110px] items-center gap-3 rounded-lg px-2 py-1.5 text-left ${open === b.key ? "bg-white/[0.06]" : "hover:bg-white/[0.04]"}`}>
                    <span className="text-xs text-slate-300 sm:text-sm">{b.label}</span>
                    <span className="relative h-7">
                      <span className="absolute inset-y-0 rounded-[4px] bg-sky-500/80 group-hover:bg-sky-400" style={{ left: `${left}%`, width: `${Math.max(0.6, (b.eur / max) * 100)}%` }} />
                    </span>
                    <span className="text-right text-xs font-semibold tabular-nums text-white sm:text-sm">{eur(b.eur)}</span>
                  </button>
                );
              })}
              <div className="grid grid-cols-[110px_1fr_80px] sm:grid-cols-[220px_1fr_110px] items-center gap-3 border-t border-white/10 px-2 pt-2">
                <span className="text-sm font-semibold text-white">Total</span>
                <span className="relative h-7"><span className="absolute inset-y-0 left-0 w-full rounded-[4px] bg-slate-500/60" /></span>
                <span className="text-right text-sm font-semibold tabular-nums text-white">{eur(L.total_eur)}</span>
              </div>
              <p className="pt-1 text-xs text-slate-400">On top of that, cash tied up: {L.cash_stuck.label.toLowerCase()} = <b className="text-white">{eur(L.cash_stuck.eur)}</b> incl. VAT.</p>
            </div>

            {bar && (
              <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="text-xs text-slate-400">Source rows · {bar.label}</div>
                {bar.source === "shadow" ? (
                  <div className="overflow-x-auto">
                  <table className="mt-2 w-full text-xs">
                    <thead className="text-left text-slate-400"><tr><th>Cas</th><th className="text-right">Factures</th><th className="text-right">Écart</th><th>Exemples</th></tr></thead>
                    <tbody>{d.shadow.cases.filter((c) => c.why !== "agrees").map((c) => (
                      <tr key={c.why} className="border-t border-white/5"><td className="py-1">{c.why}</td><td className="text-right">{c.n}</td><td className="text-right tabular-nums">{eur(c.gap_eur)}</td>
                        <td className="font-mono text-[10px] text-slate-400">{c.examples.map((e) => `${e.invoice} (${e.actual}→${e.expected})`).join(" · ")}</td></tr>))}</tbody>
                  </table></div>
                ) : (
                  <div className="overflow-x-auto">
                  <table className="mt-2 w-full text-xs">
                    <tbody>{src?.items.slice(0, 12).map((i) => (
                      <tr key={String(i.id)} className="border-t border-white/5"><td className="py-1 font-mono">{String(i.id)}</td><td className="text-slate-400">{String(i.branch ?? i.brand ?? i.tier ?? "")}</td>
                        <td className="text-slate-400">{String(i.date ?? i.end ?? i.last ?? "")}</td><td className="text-slate-400">{String(i.client ?? i.machine ?? "")}</td>
                        <td className="text-right tabular-nums text-white">{eur(Number(i.amount ?? 0))}</td></tr>))}</tbody>
                  </table></div>
                )}
                <Link href="/admin" className="mt-2 inline-block text-xs text-sky-400">Handle these rows in the action queue →</Link>
              </div>
            )}
          </section>

          {/* Bottlenecks */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><Timer size={15} /> Goulots · Paris contre Lyon</h2>
            <div className="overflow-x-auto">
            <table className="mt-3 w-full text-sm">
              <thead className="text-left text-xs text-slate-400"><tr><th className="pb-2" /><th className="pb-2 text-right">Paris</th><th className="pb-2 text-right">Lyon</th></tr></thead>
              <tbody>{L.bottlenecks.map((b) => (
                <tr key={b.label} className="border-t border-white/5 align-top">
                  <td className="py-2"><div>{b.label}</div><div className="text-[11px] text-slate-500">{b.source}{b.promise ? ` · ${b.promise}` : ""}</div></td>
                  <td className="py-2 text-right font-semibold tabular-nums text-white">{b.Paris}</td>
                  <td className="py-2 text-right font-semibold tabular-nums text-amber-300">{b.Lyon}</td>
                </tr>))}</tbody>
            </table></div>

            <h2 className="mt-6 flex items-center gap-2 text-sm font-semibold text-white"><Gauge size={15} /> Time reallocated, no hiring</h2>
            <p className="mt-1 text-[11px] text-slate-400">Assumptions set by management. Gain = hours freed × reallocation rate.</p>
            <Slider label="Retyping minutes per paper slip (Lyon)" v={minSlip} set={setMinSlip} min={1} max={15} unit=" min" />
            <Slider label="Return visits avoided (part already in the van)" v={retAvoid} set={setRetAvoid} min={0} max={60} unit=" %" />
            <Slider label="Share of hours actually reassigned" v={realloc} set={setRealloc} min={10} max={100} unit=" %" />
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-lg bg-black/20 p-2.5"><div className="text-[11px] text-slate-400">{tb.lyon_slips.toLocaleString("en-GB")} bons Lyon ressaisis</div><div className="font-semibold text-white">{Math.round(hSlips).toLocaleString("en-GB")} h</div></div>
              <div className="rounded-lg bg-black/20 p-2.5"><div className="text-[11px] text-slate-400">{tb.return_visits_paris.toLocaleString("en-GB")} revisites Paris ({Math.round(tb.return_hours_paris).toLocaleString("en-GB")} h)</div><div className="font-semibold text-white">{Math.round(hReturns).toLocaleString("en-GB")} h</div></div>
            </div>
            <div className="mt-2 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-200">≈ <b>{Math.round(hTotal).toLocaleString("en-GB")} h</b> reassigned over 24 months, i.e. {(hTotal / 1600 / 2).toLocaleString("en-GB", { maximumFractionDigits: 1 })} full-time equivalents a year, turned into named tasks: reminders, leak checks, preventive work before heatwaves.</div>
          </section>
        </div>

        <div className="grid gap-4 xl:grid-cols-12">
          <HeatSection />
          {/* Risk */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-7">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ThermometerSun size={15} /> At-risk machines · is the score reliable?</h2>
            <p className="mt-1 text-xs text-slate-400">Score computed with what was known on {L.risk_backtest.cutoff}, compared with real breakdowns until {L.risk_backtest.after_until} (Paris fleet).</p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {L.risk_backtest.buckets.map((b) => (
                <div key={b.bucket} className="rounded-lg bg-black/20 p-3">
                  <div className="text-[11px] text-slate-400">Risque {b.bucket} · {b.machines.toLocaleString("en-GB")} machines</div>
                  <div className="text-xl font-semibold text-white">{pct(b.broke_after)}</div>
                  <div className="text-[11px] text-slate-500">broke down afterwards</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-sky-300">Machines rated “high risk” broke down {L.risk_backtest.lift.toLocaleString("en-GB")} times more often.</p>
            <div className="overflow-x-auto">
            <table className="mt-3 w-full text-xs">
              <thead className="text-left text-slate-400"><tr><th className="py-1">Machine</th><th>Client</th><th>Âge</th><th>Fluide</th><th className="text-right">Pannes</th><th className="text-right">Risque</th></tr></thead>
              <tbody>{d.forecast.hot.slice(0, 8).map((m) => (
                <tr key={m.id} className="border-t border-white/5"><td className="py-1">{m.type} · {m.brand}</td><td className="text-slate-400">{m.client} ({m.branch})</td><td>{Math.round(m.age)} ans</td><td>{m.refrigerant}</td><td className="text-right">{m.breakdowns}</td><td className="text-right font-semibold text-white">{Math.round(m.risk * 100)}</td></tr>))}</tbody>
            </table></div>
          </section>

          {/* Van kit */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-12 xl:order-last">
            <h2 className="text-sm font-semibold text-white">Van kit: revising the 2019 kit</h2>
            <p className="mt-1 text-xs text-slate-400">{L.van_kit.method}</p>
            <div className="mt-3 grid gap-3 md:grid-cols-4">
              <Kpi label="Avoidable return visits (24 months)" value={L.van_kit.returns_avoidable.toLocaleString("en-GB")} hint={`≈ ${Math.round(L.van_kit.returns_avoidable * L.van_kit.hours_per_return).toLocaleString("en-GB")} technician hours`} />
              <Kpi label="Stock to add (62 vans)" value={eur(L.van_kit.stock_cost_all_vans)} hint="at purchase price" />
              <Kpi label="Stock returned to warehouse" value={eur(L.van_kit.freed_stock_value)} hint={`${L.van_kit.remove_count} rarely used parts from the 2019 kit`} />
              <Kpi label="Net cost of the swap" value={eur(L.van_kit.stock_cost_all_vans - L.van_kit.freed_stock_value)} hint={L.van_kit.stock_cost_all_vans - L.van_kit.freed_stock_value < L.van_kit.safeguard_limit ? "under the €10,000 safeguard threshold" : "above the threshold: administrator approval needed"} tone="text-emerald-400" />
            </div>
            <div className="overflow-x-auto">
            <table className="mt-3 w-full text-xs">
              <thead className="text-left text-slate-400"><tr><th className="py-1">Add to kit</th><th>Ref.</th><th className="text-right">Return visits caused</th><th className="text-right">Per month</th><th className="text-right">Unit cost</th></tr></thead>
              <tbody>{L.van_kit.add.slice(0, 10).map((a) => (
                <tr key={a.ref} className="border-t border-white/5"><td className="py-1">{a.label}</td><td className="font-mono text-slate-400">{a.ref}</td><td className="text-right">{a.returns_caused}</td><td className="text-right">{a.per_month.toLocaleString("en-GB")}</td><td className="text-right">{eur(a.unit_cost)}</td></tr>))}</tbody>
            </table></div>
          </section>

          {/* Confidence */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ShieldCheck size={15} /> Panneau Confiance</h2>
            <div className="mt-3 rounded-lg bg-black/20 p-3 text-sm">
              <b className="text-white">Shadow mode:</b> our engine recomputes each of the {d.shadow.invoices_replayed.toLocaleString("en-GB")} Paris job invoices. It is right (±10%) on <b className="text-sky-300">{pct(d.shadow.agreement_rate)}</b>. Each gap is listed in the “Billed below the rate card” bar.
            </div>
            {conf && (
              <>
                <div className="mt-3 text-xs text-slate-400">Trap test bench · rule engine replayed {conf.rules.runs} times just now {conf.rules.stable ? "(identical results)" : "(UNSTABLE)"} · data replayed {conf.data.runs} times</div>
                <ul className="mt-2 max-h-80 space-y-1 overflow-auto text-xs">
                  {[...conf.rules.tests, ...conf.data.tests].map((t) => (
                    <li key={t.name} className="flex items-start gap-2">
                      {t.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-400" /> : <XCircle size={14} className="mt-0.5 shrink-0 text-red-400" />}
                      <span>{t.name} <span className="text-slate-500">→ {t.expect}</span></span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 text-xs font-semibold text-emerald-300">{[...conf.rules.tests, ...conf.data.tests].filter((t) => t.ok).length} / {conf.rules.tests.length + conf.data.tests.length} verts</div>
              </>
            )}
            <p className="mt-3 text-[11px] text-slate-500">What we admit: in Lyon the contract is matched by client code (approximate); dictation can be wrong, so it is reviewed before signing; any doubt blocks the proposal.</p>
          </section>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, hint, tone = "text-white" }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`mt-1 text-3xl font-semibold tabular-nums ${tone}`}>{value}</div>
      <div className="mt-1 text-[11px] text-slate-500">{hint}</div>
    </div>
  );
}

function Slider({ label, v, set, min, max, unit }: { label: string; v: number; set: (n: number) => void; min: number; max: number; unit: string }) {
  return (
    <label className="mt-3 block text-xs">
      <span className="flex justify-between text-slate-300"><span>{label}</span><b className="text-white">{v}{unit}</b></span>
      <input type="range" min={min} max={max} value={v} onChange={(e) => set(Number(e.target.value))} className="mt-1 w-full accent-sky-400" />
    </label>
  );
}
