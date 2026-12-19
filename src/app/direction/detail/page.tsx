"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileText, Gauge, ShieldCheck, ThermometerSun, Timer, XCircle, Zap } from "lucide-react";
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

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const pct = (n: number) => `${(n * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;


export default function Direction() {
  const d = usePoll<Dir>("/api/direction", 3000);
  const conf = usePoll<Conf>("/api/confidence", 60000);
  const [open, setOpen] = useState<string | null>("uninvoiced");
  const [minSlip, setMinSlip] = useState(5);
  const [realloc, setRealloc] = useState(50);
  const [retAvoid, setRetAvoid] = useState(25);

  if (!d) return <div className="grid min-h-dvh place-items-center bg-[#0b1020] text-slate-400">Chargement des données Brévane…</div>;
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
    <div className="min-h-dvh bg-[#0b1020] text-slate-200">
      <header className="flex flex-wrap items-center gap-4 border-b border-white/10 px-3 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-500"><Zap size={16} className="text-white" /></span>
          <div>
            <div className="text-sm font-semibold text-white">Direction · où part l&apos;argent, et ce qu&apos;on récupère</div>
            <div className="text-[11px] text-slate-400">Paris + Lyon réunis · chaque chiffre renvoie à ses lignes sources · données au {L.as_of}</div>
          </div>
        </Link>
        <div className="ml-auto flex gap-2">
          <Link href="/direction" className="rounded-lg border border-white/15 px-3 py-2 text-sm">← Cockpit</Link>
          <Link href="/contrat" className="rounded-lg border border-white/15 px-3 py-2 text-sm">Notre offre</Link>
          <Link href="/dossier" className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-900"><FileText size={15} /> Dossier pour l&apos;administratrice</Link>
        </div>
      </header>

      <div className="space-y-4 p-3 sm:p-4">
        {/* KPIs */}
        <div className="grid gap-3 md:grid-cols-4">
          <Kpi label="Pertes identifiées dans les données" value={eur(L.total_eur)} hint="5 fuites, détail ci-dessous" />
          <Kpi label="Euros signés" value={eur(d.signed_eur ?? 0)} hint={`dont sauvés ${eur(d.saved_eur ?? 0)} · ${d.validated} actions validées`} tone="text-emerald-400" />
          <Kpi label="Retour sur frais" value={d.saved_eur ? `× ${(d.saved_eur / fees).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}` : "—"} hint={`sauvé ÷ (forfait ${FEE.monthly} € + 10 % du sauvé)`} />
          <Kpi label="Accord avec les vraies factures" value={pct(d.shadow.agreement_rate)} hint={`mode ombre sur ${d.shadow.invoices_replayed.toLocaleString("fr-FR")} factures Paris`} tone="text-sky-300" />
        </div>

        <div className="grid gap-4 xl:grid-cols-12">
          {/* Waterfall */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-7">
            <h2 className="text-sm font-semibold text-white">Cascade des pertes · cliquez une barre pour voir ses lignes</h2>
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
              <p className="pt-1 text-xs text-slate-400">En plus, trésorerie bloquée : {L.cash_stuck.label.toLowerCase()} = <b className="text-white">{eur(L.cash_stuck.eur)}</b> TTC.</p>
            </div>

            {bar && (
              <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="text-xs text-slate-400">Lignes sources · {bar.label}</div>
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
                <Link href="/admin" className="mt-2 inline-block text-xs text-sky-400">Traiter ces lignes dans la file d&apos;actions →</Link>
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

            <h2 className="mt-6 flex items-center gap-2 text-sm font-semibold text-white"><Gauge size={15} /> Temps réalloué, sans embauche</h2>
            <p className="mt-1 text-[11px] text-slate-400">Hypothèses réglables par la direction. Gain = heures libérées × taux de réallocation.</p>
            <Slider label="Minutes de ressaisie par bon papier (Lyon)" v={minSlip} set={setMinSlip} min={1} max={15} unit=" min" />
            <Slider label="Revisites évitées (pièce déjà dans la camionnette)" v={retAvoid} set={setRetAvoid} min={0} max={60} unit=" %" />
            <Slider label="Part des heures réellement réaffectées" v={realloc} set={setRealloc} min={10} max={100} unit=" %" />
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-lg bg-black/20 p-2.5"><div className="text-[11px] text-slate-400">{tb.lyon_slips.toLocaleString("fr-FR")} bons Lyon ressaisis</div><div className="font-semibold text-white">{Math.round(hSlips).toLocaleString("fr-FR")} h</div></div>
              <div className="rounded-lg bg-black/20 p-2.5"><div className="text-[11px] text-slate-400">{tb.return_visits_paris.toLocaleString("fr-FR")} revisites Paris ({Math.round(tb.return_hours_paris).toLocaleString("fr-FR")} h)</div><div className="font-semibold text-white">{Math.round(hReturns).toLocaleString("fr-FR")} h</div></div>
            </div>
            <div className="mt-2 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-200">≈ <b>{Math.round(hTotal).toLocaleString("fr-FR")} h</b> réaffectées sur 24 mois, soit {(hTotal / 1600 / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} équivalent temps plein par an, transformées en missions nommées : relances, contrôles d&apos;étanchéité, préventif avant canicule.</div>
          </section>
        </div>

        <div className="grid gap-4 xl:grid-cols-12">
          <HeatSection />
          {/* Risk */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-7">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ThermometerSun size={15} /> Machines à risque · le score est-il fiable ?</h2>
            <p className="mt-1 text-xs text-slate-400">Score calculé avec ce qu&apos;on savait au {L.risk_backtest.cutoff}, comparé aux vraies pannes jusqu&apos;au {L.risk_backtest.after_until} (parc Paris).</p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {L.risk_backtest.buckets.map((b) => (
                <div key={b.bucket} className="rounded-lg bg-black/20 p-3">
                  <div className="text-[11px] text-slate-400">Risque {b.bucket} · {b.machines.toLocaleString("fr-FR")} machines</div>
                  <div className="text-xl font-semibold text-white">{pct(b.broke_after)}</div>
                  <div className="text-[11px] text-slate-500">sont tombées en panne ensuite</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-sky-300">Les machines classées « risque élevé » sont tombées en panne {L.risk_backtest.lift.toLocaleString("fr-FR")} fois plus souvent.</p>
            <div className="overflow-x-auto">
            <table className="mt-3 w-full text-xs">
              <thead className="text-left text-slate-400"><tr><th className="py-1">Machine</th><th>Client</th><th>Âge</th><th>Fluide</th><th className="text-right">Pannes</th><th className="text-right">Risque</th></tr></thead>
              <tbody>{d.forecast.hot.slice(0, 8).map((m) => (
                <tr key={m.id} className="border-t border-white/5"><td className="py-1">{m.type} · {m.brand}</td><td className="text-slate-400">{m.client} ({m.branch})</td><td>{Math.round(m.age)} ans</td><td>{m.refrigerant}</td><td className="text-right">{m.breakdowns}</td><td className="text-right font-semibold text-white">{Math.round(m.risk * 100)}</td></tr>))}</tbody>
            </table></div>
          </section>

          {/* Van kit */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-12 xl:order-last">
            <h2 className="text-sm font-semibold text-white">Kit camionnette : révision du kit de 2019</h2>
            <p className="mt-1 text-xs text-slate-400">{L.van_kit.method}</p>
            <div className="mt-3 grid gap-3 md:grid-cols-4">
              <Kpi label="Revisites évitables (24 mois)" value={L.van_kit.returns_avoidable.toLocaleString("fr-FR")} hint={`≈ ${Math.round(L.van_kit.returns_avoidable * L.van_kit.hours_per_return).toLocaleString("fr-FR")} h de technicien`} />
              <Kpi label="Stock à ajouter (62 camionnettes)" value={eur(L.van_kit.stock_cost_all_vans)} hint="au prix d'achat" />
              <Kpi label="Stock rendu au magasin" value={eur(L.van_kit.freed_stock_value)} hint={`${L.van_kit.remove_count} références du kit 2019 peu utilisées`} />
              <Kpi label="Coût net de l'échange" value={eur(L.van_kit.stock_cost_all_vans - L.van_kit.freed_stock_value)} hint={L.van_kit.stock_cost_all_vans - L.van_kit.freed_stock_value < L.van_kit.safeguard_limit ? "sous le seuil de 10 000 € de la sauvegarde" : "au-dessus du seuil : accord de l'administratrice"} tone="text-emerald-400" />
            </div>
            <div className="overflow-x-auto">
            <table className="mt-3 w-full text-xs">
              <thead className="text-left text-slate-400"><tr><th className="py-1">À ajouter au kit</th><th>Réf.</th><th className="text-right">Revisites causées</th><th className="text-right">Par mois</th><th className="text-right">Coût unitaire</th></tr></thead>
              <tbody>{L.van_kit.add.slice(0, 10).map((a) => (
                <tr key={a.ref} className="border-t border-white/5"><td className="py-1">{a.label}</td><td className="font-mono text-slate-400">{a.ref}</td><td className="text-right">{a.returns_caused}</td><td className="text-right">{a.per_month.toLocaleString("fr-FR")}</td><td className="text-right">{eur(a.unit_cost)}</td></tr>))}</tbody>
            </table></div>
          </section>

          {/* Confidence */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ShieldCheck size={15} /> Panneau Confiance</h2>
            <div className="mt-3 rounded-lg bg-black/20 p-3 text-sm">
              <b className="text-white">Mode ombre :</b> notre moteur recalcule chacune des {d.shadow.invoices_replayed.toLocaleString("fr-FR")} factures d&apos;intervention de Paris. Il tombe juste (±10 %) sur <b className="text-sky-300">{pct(d.shadow.agreement_rate)}</b>. Les écarts sont listés un par un dans la barre « Facturé sous la grille ».
            </div>
            {conf && (
              <>
                <div className="mt-3 text-xs text-slate-400">Banc de tests de pièges · moteur de règles rejoué {conf.rules.runs} fois à l&apos;instant {conf.rules.stable ? "(résultats identiques)" : "(INSTABLE)"} · données rejouées {conf.data.runs} fois</div>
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
            <p className="mt-3 text-[11px] text-slate-500">Ce qu&apos;on admet : à Lyon, le contrat est jugé par code client (approximatif) ; la dictée peut se tromper, donc elle est relue avant signature ; un doute bloque la proposition.</p>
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
