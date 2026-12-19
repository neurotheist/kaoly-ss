"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowRight, Bot, Check, ChevronRight, CircleHelp, Euro, FileText, Gavel, Handshake, LayoutDashboard, Network,
  ScrollText, Search, ShieldCheck, TrendingUp, Undo2, User, Workflow, X,
} from "lucide-react";
import { usePoll } from "@/lib/useApi";
import { DEFS } from "@/lib/cockpit/defs";
import { CockpitMaps } from "@/components/CockpitMap";

// ---------- types (shape of /api/cockpit)
type Line = { label: string; eur: number; count: number; tab: string | null; def: string };
type Lever = { key: string; label: string; owner: string; potential: number; signed: number; actions: number; def: string };
type BridgeLever = { key: string; label: string; revenue: number; margin: number; conv: number; fixed?: boolean; tab: string; note: string; lyon?: number };
type Bridge = { hour_cost: number; kit_hours_year: number; leak_hours_year: number; levers: BridgeLever[]; not_counted: { label: string; eur: number; why: string }[] };
type Step = { key: string; label: string; Paris: string; Lyon: string; worst: string | null; note: string; def: string; bottleneck?: boolean; leak?: Record<string, { count: number; eur: number }>; cash?: number };
type J = { at: string; actor: string; action: string; object: string; id: string; detail?: string; model?: string };
type Dg = {
  id: string; title: string; why: string; impact: string; deadline: string; recommends: string; decides: string; executes: string;
  recommended: string; options: { key: string; label: string; effect: string }[]; source: string; chosen: string | null; chosen_by: string | null; chosen_at: string | null; history: J[];
};
type Agent = { name: string; creates: string[]; reads: string; ai: boolean };
type Item = Record<string, unknown>;
type Cockpit = {
  bridge: Bridge;
  as_of: string; model: string; target: number; court_deadline: string; days_left: number; levers: Lever[]; waiting: number;
  money: { lost: Line[]; now: Line[]; cash: Line; yearly: Line[] };
  flow: { steps: Step[] }; dg: Dg[]; samples: Record<string, Item[]>;
  ontology: { objects: { key: string; count: number | null; note?: string }[]; links: [string, string, string][] };
  agents: Agent[]; signers: { by: string; n: number; eur: number }[]; journal: J[]; shadow: { replayed: number; rate: number };
  growth: { risk: Record<string, number>; backtest: { cutoff: string; after_until: string; buckets: { bucket: string; machines: number; broke_after: number }[]; lift: number }; hot: Item[]; offers: { type: string; count: number }[] };
};
type Conf = { rules: { runs: number; stable: boolean; tests: { name: string; expect: string; ok: boolean }[] } };

// ---------- formatting
const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const keur = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} M€` : `${Math.round(n / 1000).toLocaleString("fr-FR")} k€`);
const num = (n: number) => n.toLocaleString("fr-FR");
const pct = (n: number) => `${(n * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
const time = (s: string) => new Date(s).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const VIEWS = [
  { key: "plan", label: "Le plan", icon: LayoutDashboard },
  { key: "flow", label: "La carte des flux", icon: Workflow },
  { key: "money", label: "L'argent", icon: Euro },
  { key: "decisions", label: "Vos décisions", icon: Gavel },
  { key: "activity", label: "Qui fait quoi", icon: Activity },
  { key: "growth", label: "Croissance", icon: TrendingUp },
  { key: "explore", label: "Explorer", icon: Search },
] as const;
type View = (typeof VIEWS)[number]["key"] | "trust";
type Panel = { kind: "journal" } | { kind: "map" } | { kind: "def"; id: string } | { kind: "lines"; title: string; tab: string } | null;

export default function Cockpit() {
  const d = usePoll<Cockpit>("/api/cockpit", 4000);
  const [view, setView] = useState<View>("plan");
  const [panel, setPanel] = useState<Panel>(null);

  const go = (v: View) => { setView(v); setPanel(null); window.scrollTo(0, 0); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPanel(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!d) return <div className="grid min-h-dvh place-items-center bg-[#0a0e1a] text-slate-400">Chargement du cockpit…</div>;
  const open = d.dg.filter((x) => !x.chosen).length;
  const why = (id: string) => setPanel({ kind: "def", id });
  const lines = (title: string, tab: string | null) => tab && setPanel({ kind: "lines", title, tab });
  const title = view === "trust" ? "Confiance" : VIEWS.find((v) => v.key === view)!.label;

  return (
    <div className="flex min-h-dvh bg-[#0a0e1a] text-slate-100">
      {/* ---------- left navigation */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-white/10 bg-white/[0.03] px-3 py-5 backdrop-blur md:flex">
        <Link href="/" className="mb-6 px-3">
          <div className="text-[15px] font-semibold tracking-tight">Brévane</div>
          <div className="text-sm text-slate-400">Cockpit de direction</div>
        </Link>
        <nav className="space-y-0.5">
          {VIEWS.map((v) => (
            <NavItem key={v.key} active={view === v.key} onClick={() => go(v.key)} icon={v.icon} label={v.label}
              badge={v.key === "decisions" && open ? open : v.key === "activity" && d.waiting ? d.waiting : undefined} />
          ))}
        </nav>
        <div className="mt-auto space-y-0.5 border-t border-white/10 pt-3">
          <NavItem active={view === "trust"} onClick={() => go("trust")} icon={ShieldCheck} label="Confiance" />
          <Link href="/dossier" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-slate-400 hover:bg-white/10"><FileText size={18} /> Dossier tribunal</Link>
          <Link href="/contrat" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-slate-400 hover:bg-white/10"><Handshake size={18} /> Notre offre</Link>
          <Link href="/direction/detail" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-slate-400 hover:bg-white/10"><ChevronRight size={18} /> Analyses détaillées</Link>
        </div>
      </aside>

      {/* ---------- main */}
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-white/10 bg-[#0a0e1a]/85 px-5 py-3 backdrop-blur md:px-8">
          <select value={view} onChange={(e) => go(e.target.value as View)} className="rounded-lg border border-white/15 bg-[#0a0e1a] px-2 py-1.5 text-sm md:hidden" aria-label="Vue">
            {VIEWS.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
            <option value="trust">Confiance</option>
          </select>
          <h1 className="hidden text-xl font-semibold tracking-tight md:block">{title}</h1>
          <div className="ml-auto flex gap-2">
            <TopBtn active={panel?.kind === "journal"} onClick={() => setPanel(panel?.kind === "journal" ? null : { kind: "journal" })} icon={ScrollText} label="Journal" />
            <TopBtn active={panel?.kind === "map"} onClick={() => setPanel(panel?.kind === "map" ? null : { kind: "map" })} icon={Network} label="Carte de l'entreprise" />
          </div>
        </header>

        <div className="mx-auto max-w-6xl space-y-6 px-5 py-6 md:px-8">
          {view === "plan" && <PlanView d={d} why={why} go={go} />}
          {view === "flow" && <FlowView d={d} why={why} lines={lines} />}
          {view === "money" && <MoneyView d={d} why={why} lines={lines} />}
          {view === "decisions" && <DecisionsView d={d} />}
          {view === "activity" && <ActivityView d={d} />}
          {view === "growth" && <GrowthView d={d} why={why} lines={lines} />}
          {view === "explore" && <ExploreView />}
          {view === "trust" && <TrustView d={d} />}
        </div>
      </main>

      {/* ---------- right panel, closed by default */}
      {panel && (
        <aside className="fixed inset-y-0 right-0 z-20 flex w-full max-w-md flex-col border-l border-white/10 bg-[#0f1424] shadow-2xl">
          <div className="flex items-center border-b border-white/10 px-5 py-4">
            <div className="text-lg font-semibold">
              {panel.kind === "journal" ? "Journal" : panel.kind === "map" ? "Carte de l'entreprise" : panel.kind === "def" ? "D'où vient ce chiffre" : panel.title}
            </div>
            <button onClick={() => setPanel(null)} className="ml-auto rounded-lg p-1.5 hover:bg-white/10" aria-label="Fermer"><X size={18} /></button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {panel.kind === "journal" && <JournalList items={d.journal} />}
            {panel.kind === "map" && <OntologyMap d={d} />}
            {panel.kind === "def" && <DefPanel id={panel.id} />}
            {panel.kind === "lines" && <LinesPanel items={d.samples[panel.tab] ?? []} />}
          </div>
        </aside>
      )}
    </div>
  );
}

// ================= the honest bridge to +1 M€ of result
function BridgeCard({ d, signed, daysLeft, why }: { d: Cockpit; signed: number; daysLeft: number; why: (id: string) => void }) {
  const [conv, setConv] = useState<Record<string, number>>({});
  const rows = d.bridge.levers.map((l) => { const c = conv[l.key] ?? l.conv; return { ...l, c, result: l.revenue * l.margin * c }; });
  const total = rows.reduce((s, r) => s + r.result, 0);
  const gap = Math.max(0, d.target - total);
  const scale = Math.max(total, d.target);
  const COLORS = ["bg-emerald-400", "bg-emerald-500", "bg-teal-400", "bg-sky-400", "bg-sky-500"];
  return (
    <Card>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <div className="text-sm font-medium text-slate-400">Objectif du tribunal <Why onClick={() => why("target")} /></div>
        <div className="text-sm text-slate-400">· {num(daysLeft)} jours avant le 30 juin 2027</div>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <div className="text-3xl font-semibold tracking-tight">+{keur(d.target)} de résultat par an</div>
        <div className="text-xl"><b className="text-emerald-400">{keur(total)}</b> <span className="text-slate-400">couverts ({Math.round((total / d.target) * 100)} %)</span> · <b className="text-amber-300">{keur(gap)}</b> <span className="text-slate-400">restent à trouver</span></div>
      </div>
      <div className="mt-5 flex h-5 overflow-hidden rounded-full bg-white/10">
        {rows.map((r, i) => <div key={r.key} title={`${r.label} : ${keur(r.result)}`} className={`${COLORS[i % COLORS.length]} border-r-2 border-[#0b1020]`} style={{ width: `${(r.result / scale) * 100}%` }} />)}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-500"><span>0</span><span>objectif {keur(d.target)}</span></div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[640px] text-[15px]">
          <thead className="text-left text-xs text-slate-400"><tr><th className="pb-2 font-medium">Levier</th><th className="pb-2 text-right font-medium">Chiffre d&apos;affaires / an</th><th className="pb-2 text-right font-medium">Marge</th><th className="pb-2 pl-4 font-medium">Taux de réussite</th><th className="pb-2 text-right font-medium">Résultat / an</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key} className="border-t border-white/5 align-top">
                <td className="py-2.5 pr-3"><span className={`mr-2 inline-block h-2.5 w-2.5 rounded-sm ${COLORS[i % COLORS.length]}`} />{r.label}<div className="mt-0.5 text-xs text-slate-500">{r.note}{r.lyon ? ` Lyon : ${keur(r.lyon)} à confirmer.` : ""}</div></td>
                <td className="py-2.5 text-right tabular-nums">{keur(r.revenue)}</td>
                <td className="py-2.5 text-right tabular-nums">{Math.round(r.margin * 100)} %</td>
                <td className="py-2.5 pl-4">{r.fixed ? <span className="text-sm text-slate-400">100 % (déjà fait)</span> : (
                  <label className="flex items-center gap-2"><input type="range" min={0} max={100} step={5} value={Math.round(r.c * 100)} onChange={(e) => setConv((c) => ({ ...c, [r.key]: Number(e.target.value) / 100 }))} className="w-28 accent-sky-400" aria-label={`Taux de réussite ${r.label}`} /><span className="w-10 tabular-nums">{Math.round(r.c * 100)} %</span></label>
                )}</td>
                <td className="py-2.5 text-right font-semibold tabular-nums text-emerald-300">{keur(r.result)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm text-slate-400">
        <span><b className="text-emerald-400">{eur(signed)}</b> déjà signés <Why onClick={() => why("signed")} /></span>
        {d.bridge.not_counted.map((n) => <span key={n.label}>Non compté : {n.label} ({keur(n.eur)}), {n.why.toLowerCase()}</span>)}
      </div>
    </Card>
  );
}

function NoHireCard({ b }: { b: Bridge }) {
  const ok = b.kit_hours_year >= b.leak_hours_year;
  return (
    <Card>
      <div className="text-lg font-semibold">Sans embaucher : les heures gagnées financent les nouvelles ventes</div>
      <div className="mt-4 grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
        <div className="rounded-xl bg-white/[0.05] p-4"><div className="text-3xl font-semibold">{num(b.kit_hours_year)} h / an</div><div className="text-sm text-slate-400">libérées par le nouveau kit camionnette (revisites évitées)</div></div>
        <div className="text-center text-3xl text-slate-500">→</div>
        <div className="rounded-xl bg-white/[0.05] p-4"><div className="text-3xl font-semibold">{num(b.leak_hours_year)} h / an</div><div className="text-sm text-slate-400">nécessaires pour les contrôles d&apos;étanchéité à vendre</div></div>
      </div>
      <p className={`mt-3 text-[15px] ${ok ? "text-emerald-300" : "text-amber-300"}`}>{ok ? "Les mêmes techniciens font les contrôles, avec le temps qu'ils ne passent plus à revenir chez le client." : "Les heures libérées couvrent une partie des contrôles."}</p>
    </Card>
  );
}

// ================= views

function PlanView({ d, why, go }: { d: Cockpit; why: (id: string) => void; go: (v: View) => void }) {
  const signed = d.levers.reduce((s, l) => s + l.signed, 0);
  const leakMonth = d.money.lost[0].eur / 24 + d.money.now[0].eur / 24;
  const now = d.money.now.reduce((s, l) => s + l.eur, 0);
  const daysLeft = d.days_left;
  const st = Object.fromEntries(d.flow.steps.map((x) => [x.key, x]));
  const pains = {
    Paris: [
      { label: "Délai d'intervention", value: st.request.Paris },
      { label: "Facture émise", value: st.invoice.Paris },
      { label: "Jamais facturé", value: keur(st.invoice.leak!.Paris.eur), tone: "red" as const },
    ],
    Lyon: [
      { label: "Rapport saisi", value: st.report.Lyon, tone: "amber" as const },
      { label: "Facture émise", value: st.invoice.Lyon, tone: "red" as const },
      { label: "Jamais facturé", value: keur(st.invoice.leak!.Lyon.eur), tone: "red" as const },
    ],
  };
  return (
    <>
      <BridgeCard d={d} signed={signed} daysLeft={daysLeft} why={why} />
      <NoHireCard b={d.bridge} />
      <CockpitMaps pains={pains} />
      <div className="grid gap-4 md:grid-cols-3">
        <Big label="Fuite encore ouverte" value={`${keur(leakMonth)} / mois`} tone="text-red-400" sub="visites terminées jamais facturées" onWhy={() => why("leak_month")} />
        <Big label="Récupérable maintenant" value={keur(now)} tone="text-emerald-400" sub="sans lever aucune règle" onWhy={() => why("now_total")} />
        <Big label="Trésorerie bloquée" value={keur(d.money.cash.eur)} sub="factures jamais relancées" onWhy={() => why("cash")} />
      </div>

      <Card pad={false}>
        <div className="px-6 pt-5 text-lg font-semibold">Les 4 leviers du plan</div>
        <div className="mt-3 divide-y divide-black/5">
          {d.levers.map((l) => {
            const state = l.signed > 0 ? ["En cours", "bg-emerald-500/15 text-emerald-300"] : ["À lancer", "bg-amber-500/15 text-amber-300"];
            return (
              <div key={l.key} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-6 py-4 md:grid-cols-[2fr_1.4fr_1fr_1fr_auto]">
                <div className="font-medium">{l.label} <Why onClick={() => why(l.def)} /></div>
                <div className="hidden text-slate-400 md:block">{l.owner}</div>
                <div className="hidden text-right tabular-nums md:block">{keur(l.potential)}<span className="text-slate-400"> / an</span></div>
                <div className="hidden text-right tabular-nums text-emerald-400 md:block">{l.signed ? eur(l.signed) : "—"}</div>
                <span className={`rounded-full px-2.5 py-1 text-sm font-medium ${state[1]}`}>{state[0]}</span>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="flex items-center">
          <div className="text-lg font-semibold">Ce qui vous attend</div>
          <button onClick={() => go("decisions")} className="ml-auto flex items-center gap-1 text-[15px] font-medium text-sky-300">Tout voir <ArrowRight size={16} /></button>
        </div>
        <div className="mt-3 divide-y divide-black/5">
          {d.dg.filter((x) => !x.chosen).slice(0, 3).map((x) => (
            <button key={x.id} onClick={() => go("decisions")} className="flex w-full items-center gap-4 py-3 text-left">
              <Gavel size={18} className="text-slate-400" />
              <div className="flex-1"><div className="font-medium">{x.title}</div><div className="text-[15px] text-slate-400">{x.impact}</div></div>
              <div className="hidden text-sm text-slate-400 md:block">{x.deadline}</div>
            </button>
          ))}
          {d.dg.every((x) => x.chosen) && <div className="py-3 text-slate-400">Toutes les décisions sont prises.</div>}
        </div>
      </Card>
    </>
  );
}

function FlowView({ d, why, lines }: { d: Cockpit; why: (id: string) => void; lines: (t: string, tab: string | null) => void }) {
  const [sel, setSel] = useState("invoice");
  const s = d.flow.steps.find((x) => x.key === sel)!;
  return (
    <>
      <p className="text-[17px] text-slate-400">Le parcours d&apos;un euro, de l&apos;appel du client à l&apos;encaissement. En rouge : là où Lyon décroche, et ce qui fuit.</p>
      <Card>
        <div className="overflow-x-auto">
          <div className="grid min-w-[760px] grid-cols-[80px_repeat(5,1fr)] gap-x-3 gap-y-3">
            <div />
            {d.flow.steps.map((x) => (
              <button key={x.key} onClick={() => setSel(x.key)}
                className={`rounded-xl px-3 py-2 text-left text-[15px] font-semibold ${sel === x.key ? "bg-white text-slate-900" : "bg-white/10"} ${x.bottleneck ? "ring-2 ring-red-500" : ""}`}>
                {x.label}{x.bottleneck && <div className={`text-xs font-medium ${sel === x.key ? "text-red-300" : "text-red-400"}`}>Goulot</div>}
              </button>
            ))}
            {(["Paris", "Lyon"] as const).map((b) => (
              <FlowRow key={b} b={b} steps={d.flow.steps} />
            ))}
          </div>
        </div>
      </Card>
      <Card>
        <div className="flex items-center gap-2 text-lg font-semibold">{s.label} <Why onClick={() => why(s.def)} /></div>
        <p className="mt-1 text-[15px] text-slate-400">{DEFS[s.def]?.definition}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {s.Paris && <Mini label="Paris" value={s.Paris} />}
          {s.Lyon && <Mini label="Lyon" value={s.Lyon} tone={s.worst === "Lyon" ? "text-red-400" : undefined} />}
          <Mini label="Ce qu'il faut savoir" value={s.note} small />
        </div>
        {s.leak && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {Object.entries(s.leak).map(([b, v]) => (
              <button key={b} onClick={() => lines(`Visites jamais facturées · ${b}`, "invoices")} className="rounded-xl bg-red-500/10 p-4 text-left">
                <div className="text-sm text-red-300">{b} · jamais facturé</div>
                <div className="text-2xl font-semibold text-red-300">{keur(v.eur)}{b === "Lyon" && <span className="ml-2 text-sm font-normal">approximatif</span>}</div>
                <div className="text-[15px] text-red-300/80">{num(v.count)} visites sur 24 mois · voir les lignes</div>
              </button>
            ))}
          </div>
        )}
        {s.cash && (
          <button onClick={() => lines("Factures jamais relancées", "reminders")} className="mt-4 rounded-xl bg-amber-500/10 p-4 text-left">
            <div className="text-sm text-amber-300">Trésorerie bloquée, Paris et Lyon</div>
            <div className="text-2xl font-semibold text-amber-300">{keur(s.cash)} TTC</div>
          </button>
        )}
      </Card>
    </>
  );
}

function FlowRow({ b, steps }: { b: "Paris" | "Lyon"; steps: Step[] }) {
  return (
    <>
      <div className="self-center text-[15px] font-semibold text-slate-400">{b}</div>
      {steps.map((x) => {
        const bad = x.worst === b;
        const leak = x.leak?.[b];
        return (
          <div key={x.key} className={`rounded-xl border px-3 py-3 ${bad ? "border-red-500/30 bg-red-500/10" : "border-white/10 bg-white/[0.04]"}`}>
            {x[b] && <div className={`text-lg font-semibold ${bad ? "text-red-300" : ""}`}>{x[b]}</div>}
            {leak && <div className="text-sm text-red-300">{keur(leak.eur)} jamais facturés{b === "Lyon" ? " (approximatif)" : ""}</div>}
            {x.cash && <div className="text-sm text-amber-300">{b === "Paris" ? `${keur(x.cash)} TTC non relancés` : "total des 2 sites"}</div>}
          </div>
        );
      })}
    </>
  );
}

function MoneyView({ d, why, lines }: { d: Cockpit; why: (id: string) => void; lines: (t: string, tab: string | null) => void }) {
  const col = (title: string, sub: string, tone: string, items: Line[]) => (
    <Card>
      <div className={`text-sm font-semibold uppercase tracking-wide ${tone}`}>{title}</div>
      <div className="mt-1 text-3xl font-semibold tracking-tight">{keur(items.reduce((s, l) => s + l.eur, 0))}</div>
      <div className="text-[15px] text-slate-400">{sub}</div>
      <div className="mt-4 divide-y divide-black/5">
        {items.map((l) => (
          <div key={l.label} className="flex items-center gap-3 py-3">
            <button onClick={() => lines(l.label, l.tab)} disabled={!l.tab} className="flex-1 text-left">
              <div className="font-medium">{l.label}</div>
              <div className="text-[15px] text-slate-400">{num(l.count)} lignes{l.tab ? " · voir" : ""}</div>
            </button>
            <div className="text-right font-semibold tabular-nums">{keur(l.eur)}</div>
            <Why onClick={() => why(l.def)} />
          </div>
        ))}
      </div>
    </Card>
  );
  return (
    <>
      <p className="text-[17px] text-slate-400">Trois natures d&apos;argent qu&apos;on ne mélange jamais : ce qui est perdu, ce qu&apos;on peut récupérer aujourd&apos;hui, et ce qu&apos;on peut gagner chaque année.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {col("Perdu", "sur 24 mois : on arrête la fuite", "text-red-400", d.money.lost)}
        {col("Récupérable maintenant", "à facturer ou réclamer cette semaine", "text-emerald-400", d.money.now)}
        {col("À gagner chaque année", "ventes et contrats, au tarif actuel", "text-sky-300", d.money.yearly)}
      </div>
      <Card>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <div className="text-sm font-semibold uppercase tracking-wide text-amber-300">Trésorerie, pas résultat</div>
            <div className="mt-1 text-[15px] text-slate-400">{d.money.cash.label} · {num(d.money.cash.count)} factures</div>
          </div>
          <button onClick={() => lines(d.money.cash.label, "reminders")} className="text-3xl font-semibold tracking-tight">{keur(d.money.cash.eur)}</button>
          <Why onClick={() => why("cash")} />
        </div>
      </Card>
    </>
  );
}

function DecisionsView({ d }: { d: Cockpit }) {
  return (
    <>
      <p className="text-[17px] text-slate-400">Ce que vous seule pouvez trancher. Chaque choix est signé de votre nom, daté, et peut être repris avec un motif : rien n&apos;est effacé.</p>
      {d.dg.map((x) => <DecisionCard key={x.id} x={x} />)}
    </>
  );
}

function DecisionCard({ x }: { x: Dg }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [undo, setUndo] = useState(false);
  const [reason, setReason] = useState("");
  const send = async (option: string | null) => {
    setBusy(true); setErr(null);
    const r = await fetch("/api/cockpit/decide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: x.id, option, reason }) });
    if (!r.ok) setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Erreur");
    else { setUndo(false); setReason(""); }
    setBusy(false);
  };
  const chosen = x.options.find((o) => o.key === x.chosen);
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <div className="text-xl font-semibold tracking-tight">{x.title}</div>
          <p className="mt-1 text-[15px] text-slate-400">{x.why}</p>
        </div>
        <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-medium">{x.deadline}</span>
      </div>
      <div className="mt-3 rounded-xl bg-white/[0.05] px-4 py-3 text-[15px]"><b>Impact :</b> {x.impact}</div>
      <div className="mt-3 grid gap-2 text-[15px] md:grid-cols-3">
        <div><span className="text-slate-400">Recommande · </span>{x.recommends}</div>
        <div><span className="text-slate-400">Décide · </span>{x.decides}</div>
        <div><span className="text-slate-400">Exécute · </span>{x.executes}</div>
      </div>
      {chosen ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-emerald-500/10 px-4 py-3">
          <Check size={18} className="text-emerald-400" />
          <div className="flex-1 text-[15px]"><b>{chosen.label}</b> · {chosen.effect}<div className="text-sm text-emerald-300">{x.chosen_by}, {time(x.chosen_at!)}</div></div>
          {!undo && <button onClick={() => setUndo(true)} className="flex items-center gap-1 text-[15px] font-medium text-slate-300"><Undo2 size={16} /> Revenir sur ce choix</button>}
        </div>
      ) : (
        <div className="mt-4 grid gap-2 md:grid-cols-3">
          {x.options.map((o) => (
            <button key={o.key} disabled={busy} onClick={() => send(o.key)}
              className={`rounded-xl border px-4 py-3 text-left transition hover:border-white ${o.key === x.recommended ? "border-white" : "border-white/15"}`}>
              <div className="font-semibold">{o.label}{o.key === x.recommended && <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-900">Recommandé</span>}</div>
              <div className="mt-0.5 text-[15px] text-slate-400">{o.effect}</div>
            </button>
          ))}
        </div>
      )}
      {undo && (
        <div className="mt-3 flex flex-wrap gap-2">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif (obligatoire)" className="min-w-60 flex-1 rounded-xl border border-white/15 px-3 py-2 text-[15px]" />
          <button disabled={busy} onClick={() => send(null)} className="rounded-xl bg-white px-4 py-2 text-[15px] font-medium text-slate-900">Confirmer</button>
          <button onClick={() => setUndo(false)} className="px-2 text-[15px] text-slate-400">Annuler</button>
        </div>
      )}
      {err && <div className="mt-2 text-[15px] text-red-400">{err}</div>}
      {x.history.length > 1 && (
        <details className="mt-3 text-[15px] text-slate-400">
          <summary className="cursor-pointer">Historique de cette décision</summary>
          <ul className="mt-2 space-y-1">{x.history.map((h, i) => <li key={i}>{time(h.at)} · {h.actor} · {h.detail}</li>)}</ul>
        </details>
      )}
    </Card>
  );
}

// The agents' job descriptions, in the CEO's language.
const AGENT_FR: Record<string, { name: string; reads: string; makes: string; signer: string }> = {
  "Intake agent (AI)": { name: "Accueil des demandes", reads: "le message vocal du client, noms masqués", makes: "une demande structurée (machine, symptôme, urgence)", signer: "le client confirme avant tout envoi" },
  "Field agent (AI)": { name: "Rapport terrain", reads: "la dictée du technicien, noms masqués, et le catalogue", makes: "le rapport de visite (travail, pièces, temps)", signer: "la facture qui en sort est signée par l'administration" },
  "Matcher agent (AI)": { name: "Rapprochement", reads: "des clients et machines candidats trouvés par le code", makes: "un lien visite → client → machine, avec sa confiance", signer: "en dessous du seuil, une personne vérifie" },
  "Reception agent (AI)": { name: "Standard téléphonique", reads: "la conversation en cours, noms masqués", makes: "une question à la fois, 3 au plus", signer: "le client confirme" },
  "Relance agent (AI)": { name: "Relances et renouvellements", reads: "la situation, jamais les montants ni les noms", makes: "un brouillon de message ; le code insère les montants", signer: "une personne signe chaque envoi" },
  "Forecast agent (AI)": { name: "Prévision des pannes", reads: "l'historique de la machine et la météo", makes: "une offre commerciale proposée", signer: "un commercial décide de l'envoyer" },
  "Redactor (code)": { name: "Masquage", reads: "le texte brut", makes: "le même texte, noms, téléphones et SIRET remplacés", signer: "automatique, sans décision" },
  "Billing engine (code)": { name: "Moteur de facturation", reads: "le rapport, le contrat et la grille 2026", makes: "le brouillon de facture, ligne par ligne", signer: "une personne de l'administration" },
  "Dispatch engine (code)": { name: "Planification", reads: "la demande confirmée, les compétences, l'agence et le planning des techniciens", makes: "l'affectation d'un technicien, avec ses raisons", signer: "le planificateur peut la changer" },
  "Stock (code)": { name: "Camionnette", reads: "le rapport, le catalogue et la marque", makes: "la pièce à charger pour la prochaine visite", signer: "le planificateur" },
};
const HUMAN_FR: Record<string, string> = { Client: "le client", "Technicien (human)": "le technicien (son statut d'intervention)", "Dispatcher (human)": "la planification", "DG / Admin (human)": "l'administration et la direction" };

const ACT: Record<string, string> = { validate: "a validé", modify: "a modifié puis validé", refuse: "a refusé", draft: "a rédigé", send: "a validé l'envoi de", archive: "a archivé", decide: "a décidé", revoke: "est revenue sur", create: "a créé", undo: "a annulé", cancel: "a annulé" };

function ActivityView({ d }: { d: Cockpit }) {
  const ai = d.agents.filter((a) => a.ai);
  const code = d.agents.filter((a) => !a.ai && /\(code\)/.test(a.name));
  const humans = d.agents.filter((a) => !a.ai && !/\(code\)/.test(a.name));
  return (
    <>
      <p className="text-[17px] text-slate-400">Chaque agent a un poste, comme un salarié : ce qu&apos;il lit, ce qu&apos;il a le droit de produire, et une personne qui signe derrière lui. Aucun agent ne valide.</p>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <div className="text-lg font-semibold">Aujourd&apos;hui</div>
          {d.waiting > 0 && <div className="mt-2 rounded-xl bg-amber-500/10 px-4 py-2 text-[15px] text-amber-200">{d.waiting} facture{d.waiting > 1 ? "s" : ""} dictée{d.waiting > 1 ? "s" : ""} attend{d.waiting > 1 ? "ent" : ""} une signature.</div>}
          <div className="mt-3"><JournalList items={d.journal.slice(0, 15)} /></div>
        </Card>
        <Card>
          <div className="text-lg font-semibold">Qui a signé</div>
          <div className="mt-3 divide-y divide-black/5">
            {d.signers.length === 0 && <div className="py-2 text-slate-400">Personne n&apos;a encore signé.</div>}
            {d.signers.map((s) => (
              <div key={s.by} className="flex items-center gap-3 py-2.5"><User size={18} className="text-slate-400" /><div className="flex-1 font-medium">{s.by}</div><div className="tabular-nums text-slate-400">{s.n} · {eur(s.eur)}</div></div>
            ))}
          </div>
        </Card>
      </div>
      <Card>
        <div className="text-lg font-semibold">Les agents et leur poste</div>
        <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[...ai, ...code].map((a) => {
            const fr = AGENT_FR[a.name] ?? { name: a.name, reads: a.reads, makes: a.creates.join(", "), signer: "une personne" };
            return (
              <div key={a.name} className="rounded-xl border border-white/10 p-4">
                <div className="flex items-center gap-2 font-semibold">{a.ai ? <Bot size={18} className="text-sky-300" /> : <Workflow size={18} className="text-slate-400" />}{fr.name}</div>
                <div className="mt-1 text-sm text-slate-400">{a.ai ? `IA · ${d.model}` : "Code, sans IA : même entrée, même sortie"}</div>
                <div className="mt-2 text-[15px]"><span className="text-slate-400">Lit · </span>{fr.reads}</div>
                <div className="text-[15px]"><span className="text-slate-400">Produit · </span>{fr.makes}</div>
                <div className="text-[15px]"><span className="text-slate-400">Qui signe · </span>{fr.signer}</div>
                {a.name.startsWith("Billing") && <div className="mt-2 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm text-emerald-300">Période d&apos;essai réussie : {pct(d.shadow.rate)} d&apos;accord sur {num(d.shadow.replayed)} vraies factures</div>}
              </div>
            );
          })}
        </div>
        <div className="mt-4 text-[15px] text-slate-400">Les personnes qui signent : {humans.map((h) => HUMAN_FR[h.name] ?? h.name).join(", ")}. Aucune ligne n&apos;est écrite dans Sage ou EBP sans elles.</div>
      </Card>
    </>
  );
}

function GrowthView({ d, why, lines }: { d: Cockpit; why: (id: string) => void; lines: (t: string, tab: string | null) => void }) {
  const bt = d.growth.backtest;
  const max = Math.max(...bt.buckets.map((b) => b.broke_after));
  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        {d.money.yearly.map((l) => (
          <Big key={l.label} label={l.label} value={keur(l.eur)} sub={`${num(l.count)} clients ou machines · par an`} tone="text-sky-300" onWhy={() => why(l.def)} onClick={() => lines(l.label, l.tab)} />
        ))}
        <Big label="Machines à risque élevé" value={num(d.growth.risk.high ?? 0)} sub={`sur ${num(Object.values(d.growth.risk).reduce((s, n) => s + n, 0))} machines`} />
      </div>
      <Card>
        <div className="text-lg font-semibold">Le score de risque est-il fiable ?</div>
        <p className="mt-1 text-[15px] text-slate-400">Testé sur le passé : machines classées au {new Date(bt.cutoff).toLocaleDateString("fr-FR")}, pannes observées jusqu&apos;au {new Date(bt.after_until).toLocaleDateString("fr-FR")}. Les machines « élevé » tombent {bt.lift.toLocaleString("fr-FR")} fois plus en panne que les « faible ».</p>
        <div className="mt-4 space-y-3">
          {bt.buckets.map((b) => (
            <div key={b.bucket} className="grid grid-cols-[90px_1fr_70px] items-center gap-3 text-[15px]">
              <div className="capitalize">{b.bucket}</div>
              <div className="h-3 rounded-full bg-white/10"><div className={`h-3 rounded-full ${b.bucket === "élevé" ? "bg-red-500" : b.bucket === "moyen" ? "bg-amber-400" : "bg-slate-600"}`} style={{ width: `${(b.broke_after / max) * 100}%` }} /></div>
              <div className="text-right tabular-nums">{pct(b.broke_after)}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card pad={false}>
        <div className="px-6 pt-5 text-lg font-semibold">Machines à visiter en priorité</div>
        <div className="mt-2 divide-y divide-black/5">
          {d.growth.hot.map((m) => (
            <div key={String(m.id)} className="grid grid-cols-[1fr_auto] gap-x-4 px-6 py-3 text-[15px] md:grid-cols-[1.5fr_1.2fr_auto_auto]">
              <div className="font-medium">{String(m.client)}</div>
              <div className="hidden text-slate-400 md:block">{String(m.type)} · {String(m.brand)} · {Math.round(Number(m.age))} ans · {String(m.refrigerant)}</div>
              <div className="hidden text-slate-400 md:block">{String(m.breakdowns)} pannes</div>
              <div className="font-semibold tabular-nums text-red-400">{Math.round(Number(m.risk) * 100)}</div>
            </div>
          ))}
        </div>
        <div className="px-6 pb-5 pt-2 text-sm text-slate-400">Pas de chiffre d&apos;affaires « attendu » ici : aucun taux de conversion n&apos;a été mesuré.</div>
      </Card>
      <Link href="/direction/detail" className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-6 border border-white/5">
        <TrendingUp size={20} className="text-sky-300" />
        <div className="flex-1"><div className="text-lg font-semibold">Campagne canicule, sur la vraie météo</div><div className="text-[15px] text-slate-400">Clients à prévenir avant la chaleur et créneaux libres de la semaine.</div></div>
        <ArrowRight size={18} />
      </Link>
    </>
  );
}

const VISIT_FR: Record<string, string> = { breakdown: "Dépannage", return: "Revisite", preventive: "Préventive", leak_check: "Contrôle étanchéité", absent: "Client absent", install: "Installation" };

function ExploreView() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ id: string; name: string; branches: string[]; address: string }[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [c, setC] = useState<Record<string, any> | null>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  useEffect(() => {
    const t = setTimeout(async () => setHits(q.trim().length < 2 ? [] : (await (await fetch(`/api/cockpit/client?q=${encodeURIComponent(q)}`)).json()).hits), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (sel) fetch(`/api/cockpit/client?id=${sel}`).then((r) => r.json()).then(setC);
  }, [sel]);
  return (
    <>
      <div className="relative">
        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setSel(null); setC(null); }} placeholder="Chercher un client : nom, ville…" className="w-full rounded-2xl border border-white/15 bg-white/5 py-4 pl-12 pr-4 text-lg outline-none focus:border-white" />
      </div>
      {!sel && hits.length > 0 && (
        <Card pad={false}><div className="divide-y divide-black/5">
          {hits.map((h) => (
            <button key={h.id} onClick={() => setSel(h.id)} className="flex w-full items-center gap-3 px-6 py-3 text-left">
              <div className="flex-1"><div className="font-medium">{h.name}</div><div className="text-[15px] text-slate-400">{h.address}</div></div>
              <div className="text-sm text-slate-400">{h.branches.join(" + ")}</div><ChevronRight size={18} className="text-slate-400" />
            </button>
          ))}
        </div></Card>
      )}
      {!sel && !hits.length && <p className="text-[17px] text-slate-400">Une seule fiche par client, Paris et Lyon réunis : ses machines, ses contrats, ses visites et ce qui reste à faire.</p>}
      {c?.client && (
        <>
          <Card>
            <div className="text-2xl font-semibold tracking-tight">{c.client.name}</div>
            <div className="text-[15px] text-slate-400">{c.client.address} · {c.client.branches.join(" + ")}{c.client.segment ? ` · ${c.client.segment}` : ""}</div>
            <div className="mt-2 text-sm text-slate-400">Fiches sources réunies : {c.client.source_ids.join(", ")} ({c.client.match})</div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="text-lg font-semibold">Contrats</div>
              {c.contracts.length === 0 && <div className="mt-2 text-slate-400">Aucun contrat : chaque visite est facturée.</div>}
              {c.contracts.map((k: Item) => <div key={String(k.id)} className="mt-2 flex text-[15px]"><span className="flex-1">{String(k.tier)} · {String(k.status)}</span><span className="tabular-nums">{eur(Number(k.annual_fee))} / an</span></div>)}
              <div className="mt-5 text-lg font-semibold">À faire</div>
              {c.open.length === 0 && <div className="mt-2 text-slate-400">Rien dans la file d&apos;actions.</div>}
              {c.open.map((o: Item) => <div key={`${o.tab}${o.id}`} className="mt-2 flex text-[15px]"><span className="flex-1">{String(o.label)} · {String(o.id)}</span><span className="tabular-nums">{eur(Number(o.amount))}</span></div>)}
            </Card>
            <Card>
              <div className="text-lg font-semibold">Machines ({c.machines.length})</div>
              {c.machines.slice(0, 12).map((m: Item) => (
                <div key={String(m.id)} className="mt-2 flex text-[15px]"><span className="flex-1">{String(m.type)} · {String(m.brand)}</span><span className="text-slate-400">{String(m.breakdowns)} pannes · {String(m.returns)} revisites</span></div>
              ))}
            </Card>
          </div>
          <Card>
            <div className="text-lg font-semibold">Dernières visites</div>
            {c.visits.length === 0 && <div className="mt-2 text-slate-400">Aucune visite.</div>}
            {c.visits.map((v: Item, i: number) => <div key={i} className="mt-2 grid grid-cols-[110px_120px_1fr] text-[15px]"><span className="tabular-nums text-slate-400">{String(v.date)}</span><span>{VISIT_FR[String(v.type)] ?? String(v.type)}</span><span className="text-slate-300">{String(v.result)}</span></div>)}
          </Card>
        </>
      )}
    </>
  );
}

function TrustView({ d }: { d: Cockpit }) {
  const conf = usePoll<Conf>("/api/confidence", 60000);
  const ok = conf ? conf.rules.tests.filter((t) => t.ok).length : null;
  const rows = [
    { t: "Provenance", s: "Chaque chiffre porte sa source.", p: "Cliquez sur n'importe quel « ? » : définition, formule et fichier source. Les listes renvoient aux lignes d'origine." },
    { t: "Même question, même réponse", s: "Les euros sont calculés par du code, jamais par l'IA.", p: conf ? `${ok}/${conf.rules.tests.length} tests pièges réussis, rejoués ${conf.rules.runs} fois : ${conf.rules.stable ? "résultats identiques à chaque fois" : "ÉCART DÉTECTÉ"}.` : "Tests en cours…" },
    { t: "Réversible", s: "On prévisualise, on signe, on peut revenir en arrière.", p: "Une décision reprise laisse une nouvelle ligne au journal, avec son motif. Rien n'est effacé, rien ne part vers Sage ou EBP sans signature." },
    { t: "Un nom sous chaque décision", s: "L'IA propose, une personne identifiée signe.", p: `${d.signers.reduce((s, x) => s + x.n, 0)} actions signées, chacune avec un nom et une heure. Aucun agent n'a le droit de valider.` },
    { t: "Période d'essai", s: "Le moteur de facturation a été testé sur le passé avant d'agir.", p: `${pct(d.shadow.rate)} d'accord avec ${num(d.shadow.replayed)} factures réellement émises par Paris.` },
  ];
  return (
    <>
      <p className="text-[17px] text-slate-400">Ce qui rend ce cockpit digne de confiance, et la preuve de chaque point.</p>
      <Card pad={false}><div className="divide-y divide-black/5">
        {rows.map((r) => (
          <div key={r.t} className="grid gap-1 px-6 py-4 md:grid-cols-[220px_1fr]">
            <div className="flex items-center gap-2 font-semibold"><ShieldCheck size={18} className="text-emerald-400" />{r.t}</div>
            <div><div className="font-medium">{r.s}</div><div className="text-[15px] text-slate-400">{r.p}</div></div>
          </div>
        ))}
      </div></Card>
    </>
  );
}

// ================= right panel contents

function JournalList({ items }: { items: J[] }) {
  if (!items.length) return <div className="text-slate-400">Rien de signé pour l&apos;instant.</div>;
  return (
    <ul className="space-y-3">
      {items.map((e, i) => (
        <li key={i} className="flex gap-3 text-[15px]">
          <span className="mt-0.5 shrink-0">{/\(AI\)|agent/i.test(e.actor) ? <Bot size={16} className="text-sky-300" /> : <User size={16} className="text-slate-400" />}</span>
          <div className="min-w-0">
            <div><b>{e.actor}</b> {ACT[e.action] ?? e.action} {e.object} <span className="text-slate-400">{e.id}</span></div>
            {e.detail && <div className="text-slate-400">{e.detail}</div>}
            <div className="text-sm text-slate-400">{time(e.at)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

const WRITERS: Record<string, string> = {
  Client: "Fusion Paris + Lyon (code) ; l'agent de rapprochement propose, la DAF valide une fusion",
  Machine: "Exports du parc, en lecture seule",
  Contrat: "Sellsy et EBP, en lecture seule ; l'agent Relance propose un renouvellement",
  Visite: "Le technicien, à la voix ; l'agent Terrain structure son rapport",
  Pièce: "Catalogue, en lecture seule ; Stock (code) prépare la camionnette",
  Facture: "Moteur de facturation (code), puis une personne signe ; export vers Sage ou EBP",
  Technicien: "Registre du personnel, en lecture seule",
};

const POS: Record<string, [number, number]> = { Client: [50, 12], Contrat: [15, 38], Machine: [50, 45], Facture: [85, 38], Visite: [50, 75], Technicien: [15, 88], Pièce: [85, 88] };

function OntologyMap({ d }: { d: Cockpit }) {
  const [sel, setSel] = useState<string | null>(null);
  const o = d.ontology.objects.find((x) => x.key === sel);
  return (
    <>
      <p className="text-[15px] text-slate-400">Les objets de l&apos;entreprise et leurs liens, Paris et Lyon réunis. Les agents ne lisent et n&apos;écrivent que ces objets, chacun dans son périmètre.</p>
      <svg viewBox="0 0 100 100" className="mt-4 w-full">
        {d.ontology.links.map(([a, verb, b]) => {
          const [x1, y1] = POS[a]; const [x2, y2] = POS[b];
          return (
            <g key={`${a}${b}`}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#475569" strokeWidth={0.5} />
              <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 1} fontSize={2.6} textAnchor="middle" fill="#64748b">{verb}</text>
            </g>
          );
        })}
        {d.ontology.objects.map((x) => {
          const [cx, cy] = POS[x.key];
          return (
            <g key={x.key} onClick={() => setSel(x.key)} className="cursor-pointer">
              <rect x={cx - 12} y={cy - 5.5} width={24} height={11} rx={3} fill={sel === x.key ? "#f1f5f9" : "#111827"} stroke="#94a3b8" strokeWidth={0.4} />
              <text x={cx} y={cy - 0.5} fontSize={3.2} fontWeight={600} textAnchor="middle" fill={sel === x.key ? "#0f172a" : "#f1f5f9"}>{x.key}</text>
              <text x={cx} y={cy + 3.3} fontSize={2.6} textAnchor="middle" fill={sel === x.key ? "#475569" : "#94a3b8"}>{x.count != null ? num(x.count) : "Sage + EBP"}</text>
            </g>
          );
        })}
      </svg>
      {o && (
        <div className="mt-3 rounded-xl bg-white/[0.05] p-4 text-[15px]">
          <div className="font-semibold">{o.key}{o.count != null ? ` · ${num(o.count)}` : ""}</div>
          {o.note && <div className="text-slate-400">{o.note}</div>}
          <div className="mt-2 text-slate-400">Écrit par : {WRITERS[o.key]}</div>
        </div>
      )}
    </>
  );
}

function DefPanel({ id }: { id: string }) {
  const x = DEFS[id];
  if (!x) return <div className="text-slate-400">Définition à venir.</div>;
  return (
    <div className="space-y-4 text-[15px]">
      <div className="text-xl font-semibold">{x.title}</div>
      <Sec t="Ce que c'est">{x.definition}</Sec>
      <Sec t="Comment c'est calculé">{x.formula}</Sec>
      <Sec t="Source">{x.source}</Sec>
      <div className="rounded-xl bg-emerald-500/10 px-4 py-3 text-emerald-200">Calculé par du code sur les fichiers bruts. Aucun modèle d&apos;IA n&apos;a produit ce chiffre.</div>
    </div>
  );
}

function LinesPanel({ items }: { items: Item[] }) {
  return (
    <>
      <div className="text-[15px] text-slate-400">Les {items.length} premières lignes, par montant. La liste complète est dans la file d&apos;actions.</div>
      <ul className="mt-3 divide-y divide-black/5">
        {items.map((i) => (
          <li key={String(i.id)} className="flex gap-3 py-2.5 text-[15px]">
            <div className="min-w-0 flex-1">
              <div className="font-medium">{String(i.client_name ?? i.name ?? i.client ?? i.machine ?? "")}</div>
              <div className="truncate text-slate-400">{String(i.id)}{i.branch ? ` · ${i.branch}` : ""}{i.date ? ` · ${i.date}` : ""}{i.days_late ? ` · ${i.days_late} j de retard` : ""}</div>
            </div>
            <div className="tabular-nums font-semibold">{i.amount != null ? eur(Number(i.amount)) : ""}</div>
          </li>
        ))}
      </ul>
      <Link href={`/admin`} className="mt-4 inline-flex items-center gap-1 text-[15px] font-medium text-sky-300">Ouvrir la file d&apos;actions <ArrowRight size={16} /></Link>
    </>
  );
}

// ================= small parts

function Card({ children, pad = true }: { children: React.ReactNode; pad?: boolean }) {
  return <section className={`rounded-2xl bg-white/[0.04] border border-white/5 ${pad ? "p-6" : "pb-1"}`}>{children}</section>;
}
function Big({ label, value, sub, tone, onWhy, onClick }: { label: string; value: string; sub?: string; tone?: string; onWhy?: () => void; onClick?: () => void }) {
  return (
    <Card>
      <div className="text-[15px] font-medium text-slate-400">{label} {onWhy && <Why onClick={onWhy} />}</div>
      <button onClick={onClick} disabled={!onClick} className={`mt-1 text-left text-3xl font-semibold tracking-tight ${tone ?? ""}`}>{value}</button>
      {sub && <div className="text-[15px] text-slate-400">{sub}</div>}
    </Card>
  );
}
function Mini({ label, value, tone, small }: { label: string; value: string; tone?: string; small?: boolean }) {
  return <div className="rounded-xl bg-white/[0.05] p-4"><div className="text-sm text-slate-400">{label}</div><div className={`${small ? "text-[15px] font-medium" : "text-2xl font-semibold"} ${tone ?? ""}`}>{value}</div></div>;
}
function Sec({ t, children }: { t: string; children: React.ReactNode }) {
  return <div><div className="text-sm font-semibold uppercase tracking-wide text-slate-400">{t}</div><div className="mt-1">{children}</div></div>;
}
function Why({ onClick }: { onClick: () => void }) {
  return <button onClick={(e) => { e.stopPropagation(); onClick(); }} className="inline-flex align-middle text-slate-400 hover:text-slate-100" aria-label="D'où vient ce chiffre ?"><CircleHelp size={16} /></button>;
}
function NavItem({ active, onClick, icon: Icon, label, badge }: { active: boolean; onClick: () => void; icon: React.ComponentType<{ size?: number }>; label: string; badge?: number }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[15px] ${active ? "bg-white font-medium text-slate-900" : "text-slate-300 hover:bg-white/10"}`}>
      <Icon size={18} /><span className="flex-1">{label}</span>
      {badge ? <span className={`rounded-full px-2 text-sm font-semibold ${active ? "bg-slate-900 text-white" : "bg-red-500 text-white"}`}>{badge}</span> : null}
    </button>
  );
}
function TopBtn({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: React.ComponentType<{ size?: number }>; label: string }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[15px] ${active ? "border-white bg-white text-slate-900" : "border-white/15 bg-white/[0.04]"}`}>
      <Icon size={16} /><span className="hidden sm:inline">{label}</span>
    </button>
  );
}
