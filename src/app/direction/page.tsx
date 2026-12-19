"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowRight, Bot, Check, ChevronRight, CircleHelp, Euro, FileText, Gavel, Handshake, LayoutDashboard, Network,
  ScrollText, Search, ShieldCheck, TrendingUp, Undo2, User, Wallet, Workflow, X,
} from "lucide-react";
import { actorFr, actionFr, objectFr } from "@/lib/fr";
import { usePoll } from "@/lib/useApi";
import { en } from "@/lib/en";
import { DEFS } from "@/lib/cockpit/defs";
import { Verdict, CascadeChart, type Result } from "@/components/direction/Cascade";
import { BeforeAfter, type BA } from "@/components/direction/BeforeAfter";
import { PlanHero } from "@/components/direction/PlanHero";
import { ProofPanel } from "@/components/direction/ProofPanel";
import { AssumptionsPanel } from "@/components/direction/AssumptionsPanel";
import { ReceivablesView, type Rec } from "@/components/direction/Receivables";
import { BranchesView, type Claim } from "@/components/direction/Branches";
import { Stat, dateFr } from "@/components/direction/ui";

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
  before_after: BA;
  bridge: Bridge;
  result: Result; claims: Claim[]; receivables: Rec;
  as_of: string; model: string; target: number; court_deadline: string; days_left: number; levers: Lever[]; waiting: number;
  money: { lost: Line[]; now: Line[]; cash: Line; yearly: Line[] };
  flow: { steps: Step[] }; dg: Dg[]; samples: Record<string, Item[]>;
  ontology: { objects: { key: string; count: number | null; note?: string }[]; links: [string, string, string][] };
  agents: Agent[]; signers: { by: string; n: number; eur: number }[]; journal: J[]; shadow: { replayed: number; rate: number };
  growth: { risk: Record<string, number>; backtest: { cutoff: string; after_until: string; buckets: { bucket: string; machines: number; broke_after: number }[]; lift: number }; hot: Item[]; offers: { type: string; count: number }[] };
};
type Conf = { rules: { runs: number; stable: boolean; tests: { name: string; expect: string; ok: boolean }[] } };

// ---------- formatting
const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const keur = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 2 })} M€` : `${Math.round(n / 1000).toLocaleString("en-GB")} k€`);
const num = (n: number) => n.toLocaleString("en-GB");
const pct = (n: number) => `${(n * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 })} %`;
const time = (s: string) => new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Priority order for the CEO: where we stand, what needs a decision, where the money is, who owes us. The rest sits under "More".
const VIEWS = [
  { key: "plan", label: "The plan", icon: LayoutDashboard, more: false, what: "Where we stand against the court target: how much profit the product brings back, and what is still missing." },
  { key: "decisions", label: "Your decisions", icon: Gavel, more: false, what: "What the AI cannot decide for you. One card per decision: why, the deadline, the options, your choice." },
  { key: "money", label: "The money", icon: Euro, more: false, what: "Where money is lost, what can be recovered this week, what can be earned every year. Click any line to see the invoices behind it." },
  { key: "receivables", label: "Receivables", icon: Wallet, more: false, what: "Who owes us money, how old the debt is, and who pays late." },
  { key: "flow", label: "Paris and Lyon", icon: Workflow, more: true, what: "How a job moves from the call to the payment in each branch, and where it gets stuck." },
  { key: "growth", label: "Growth", icon: TrendingUp, more: true, what: "Extra revenue: heatwave campaign, offers, contracts to win back." },
  { key: "activity", label: "Who does what", icon: Activity, more: true, what: "People, AI and code: every action, who did it, and what waits for a signature." },
  { key: "explore", label: "Explore", icon: Search, more: true, what: "Browse the raw data behind every number." },
] as const;
type View = (typeof VIEWS)[number]["key"] | "trust";
type Panel = { kind: "journal" } | { kind: "map" } | { kind: "lever"; key: string } | { kind: "assumptions" } | { kind: "def"; id: string } | { kind: "lines"; title: string; tab: string } | null;

export default function Cockpit() {
  const d = usePoll<Cockpit>("/api/cockpit", 4000);
  const [view, setView] = useState<View>(() => {
    // deep link: /direction#receivables (the first render is the loading screen, so there is no hydration mismatch)
    const h = typeof window === "undefined" ? "" : window.location.hash.slice(1);
    return ([...VIEWS.map((v) => v.key), "trust"] as string[]).includes(h) ? (h as View) : "plan";
  });
  const [panel, setPanel] = useState<Panel>(null);

  const go = (v: View) => { setView(v); setPanel(null); window.scrollTo(0, 0); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPanel(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!d) return <div className="grid min-h-dvh place-items-center bg-slate-50 text-slate-500">Loading the cockpit…</div>;
  const open = d.dg.filter((x) => !x.chosen).length;
  const why = (id: string) => setPanel({ kind: "def", id });
  const lines = (title: string, tab: string | null) => tab && setPanel({ kind: "lines", title, tab });
  const title = view === "trust" ? "Trust" : VIEWS.find((v) => v.key === view)!.label;

  return (
    <div className="flex min-h-dvh bg-white text-slate-800">
      {/* ---------- left navigation */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-hair bg-gradient-to-b from-white to-sky-50/50 px-3 py-5 backdrop-blur md:flex">
        <Link href="/" className="mb-6 px-3">
          <div className="text-[17px] font-semibold tracking-tight text-[#1c1b4b]">Brévane</div>
          <div className="text-sm text-slate-500">Management cockpit</div>
        </Link>
        <nav className="space-y-0.5">
          {VIEWS.filter((v) => !v.more).map((v) => (
            <NavItem key={v.key} active={view === v.key} onClick={() => go(v.key)} icon={v.icon} label={v.label}
              badge={v.key === "decisions" && open ? open : undefined} />
          ))}
          <div className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">More</div>
          {VIEWS.filter((v) => v.more).map((v) => (
            <NavItem key={v.key} active={view === v.key} onClick={() => go(v.key)} icon={v.icon} label={v.label}
              badge={v.key === "activity" && d.waiting ? d.waiting : undefined} />
          ))}
        </nav>
        <div className="mt-auto space-y-0.5 border-t border-slate-200 pt-3">
          <NavItem active={view === "trust"} onClick={() => go("trust")} icon={ShieldCheck} label="Trust" />
          <Link href="/dossier" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-slate-500 hover:bg-slate-100"><FileText size={18} /> Court file</Link>
          <Link href="/contrat" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-slate-500 hover:bg-slate-100"><Handshake size={18} /> Our offer</Link>
          <Link href="/direction/detail" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-slate-500 hover:bg-slate-100"><ChevronRight size={18} /> Detailed analysis</Link>
        </div>
      </aside>

      {/* ---------- main */}
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white/85 px-5 py-3 backdrop-blur md:px-8">
          <select value={view} onChange={(e) => go(e.target.value as View)} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm md:hidden" aria-label="View">
            {VIEWS.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
            <option value="trust">Trust</option>
          </select>
          <h1 className="hidden text-2xl font-medium tracking-[-0.025em] text-[#1c1b4b] md:block">{title}</h1>
          <div className="ml-auto flex gap-2">
            <TopBtn active={panel?.kind === "journal"} onClick={() => setPanel(panel?.kind === "journal" ? null : { kind: "journal" })} icon={ScrollText} label="Journal" />
            <TopBtn active={panel?.kind === "map"} onClick={() => setPanel(panel?.kind === "map" ? null : { kind: "map" })} icon={Network} label="Company map" />
          </div>
        </header>

        <div className="mx-auto max-w-6xl space-y-6 px-5 py-6 md:px-8">
          <p className="dk-in text-[17px] leading-snug text-slate-500">{view === "trust" ? "What protects the numbers: fixed rules, signatures and an unchangeable journal." : VIEWS.find((v) => v.key === view)!.what}</p>
          {view === "plan" && <PlanView d={d} why={why} go={go} openLever={(key) => setPanel({ kind: "lever", key })} openAssumptions={() => setPanel({ kind: "assumptions" })} />}
          {view === "receivables" && <ReceivablesView rec={d.receivables} why={why} />}
          {view === "flow" && (
            <>
              <BranchesView steps={d.flow.steps} rec={d.receivables} claims={d.claims} />
              <FlowView d={d} why={why} lines={lines} />
            </>
          )}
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
        <aside className="fixed inset-y-0 right-0 z-20 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center border-b border-slate-200 px-5 py-4">
            <div className="text-lg font-semibold">
              {panel.kind === "journal" ? "Journal" : panel.kind === "map" ? "Company map" : panel.kind === "def" ? "Where this number comes from" : panel.kind === "lever" ? "The proof, line by line" : panel.kind === "assumptions" ? "Result assumptions" : panel.title}
            </div>
            <button onClick={() => setPanel(null)} className="ml-auto rounded-lg p-1.5 hover:bg-slate-100" aria-label="Close"><X size={18} /></button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {panel.kind === "journal" && <JournalList items={d.journal} />}
            {panel.kind === "map" && <OntologyMap d={d} />}
            {panel.kind === "def" && <DefPanel id={panel.id} />}
            {panel.kind === "lever" && <ProofPanel key={panel.key} step={d.result.steps.find((x) => x.key === panel.key)!} signed={d.result.assumptions.signed} />}
            {panel.kind === "assumptions" && <AssumptionsPanel result={d.result} onDone={() => undefined} />}
            {panel.kind === "lines" && <LinesPanel items={d.samples[panel.tab] ?? []} />}
          </div>
        </aside>
      )}
    </div>
  );
}

// ================= capacity: the hours the new van kit frees pay for the new leak checks (no hiring)
function NoHireCard({ b }: { b: Bridge }) {
  const ok = b.kit_hours_year >= b.leak_hours_year;
  return (
    <Card>
      <div className="text-lg font-semibold">No hiring: the hours saved pay for the new sales</div>
      <div className="mt-4 grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
        <div className="rounded-xl bg-white p-4"><div className="text-3xl font-semibold">{num(b.kit_hours_year)} h / year</div><div className="text-sm text-slate-500">freed by the new van kit (estimate: return visits avoided, measured after the 9-van pilot)</div></div>
        <div className="text-center text-3xl text-slate-500">→</div>
        <div className="rounded-xl bg-white p-4"><div className="text-3xl font-semibold">{num(b.leak_hours_year)} h / year</div><div className="text-sm text-slate-500">needed for the leak checks to sell</div></div>
      </div>
      <p className={`mt-3 text-[15px] ${ok ? "text-emerald-700" : "text-amber-700"}`}>{ok ? "The same technicians do the checks, with the time they no longer spend going back to clients." : "The freed hours cover part of the checks."}</p>
    </Card>
  );
}

// ================= views

function PlanView({ d, why, go, openLever, openAssumptions }: { d: Cockpit; why: (id: string) => void; go: (v: View) => void; openLever: (key: string) => void; openAssumptions: () => void }) {
  const r = d.receivables;
  const waiting = d.dg.filter((x) => !x.chosen).slice(0, 3);
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-slate-500">
        <span>Invoices and jobs up to <b className="text-slate-700">{dateFr(r.data_through)}</b></span>
        <span>· {num(d.days_left)} days before 30 June 2027, the plan deadline</span>
        <button onClick={() => why("result_effect")} className="inline-flex items-center gap-1 font-medium text-sky-700">Why profit and not revenue? <CircleHelp size={14} /></button>
      </div>
      <PlanHero r={d.result} days={d.days_left} />
      <BeforeAfter d={d.before_after} />
      <Verdict r={d.result} onAssumptions={openAssumptions} />
      <CascadeChart r={d.result} onLever={openLever} />
      <div className="flex flex-wrap gap-x-8 gap-y-1 px-1 text-sm text-slate-500">
        {d.result.not_counted.map((n) => <span key={n.label}><b className="text-slate-600">Not counted in the result:</b> {n.label} ({keur(n.eur)}), {n.why.toLowerCase()}</span>)}
      </div>
      <NoHireCard b={d.bridge} />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <div className="flex items-center">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">3 · Waiting for you</div>
            <button onClick={() => go("decisions")} className="ml-auto flex items-center gap-1 text-[15px] font-medium text-sky-700">See all <ArrowRight size={16} /></button>
          </div>
          <div className="mt-2 divide-y divide-slate-100">
            {waiting.map((x) => (
              <button key={x.id} onClick={() => go("decisions")} className="flex w-full items-center gap-4 py-3 text-left">
                <Gavel size={18} className="shrink-0 text-slate-500" />
                <div className="min-w-0 flex-1"><div className="font-medium">{x.title}</div><div className="text-[15px] text-slate-500">{x.impact}</div><div className="text-sm text-slate-500">Decides: {x.decides} · {x.deadline}</div></div>
              </button>
            ))}
            {waiting.length === 0 && <div className="py-3 text-slate-500">All decisions are made.</div>}
          </div>
        </Card>
        <Card>
          <div className="flex items-center">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">4 · Cash (never added to the result)</div>
            <button onClick={() => go("receivables")} className="ml-auto flex items-center gap-1 text-[15px] font-medium text-sky-700">Detail <ArrowRight size={16} /></button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Stat label="Open receivables (incl. VAT)" value={keur(r.open.eur)} />
            <Stat label="Of which overdue" value={keur(r.overdue.eur)} tone="text-amber-700" />
            <Stat label="Never reminded" value={keur(r.never_reminded.eur)} tone="text-red-700" />
            <Stat label="DSO computed" value={`${Math.round(r.dso.computed_days)} days`} sub={`${r.dso.claimed_days} days claimed`} />
          </div>
        </Card>
      </div>
    </>
  );
}

function FlowView({ d, why, lines }: { d: Cockpit; why: (id: string) => void; lines: (t: string, tab: string | null) => void }) {
  const [sel, setSel] = useState("invoice");
  const s = d.flow.steps.find((x) => x.key === sel)!;
  return (
    <>
      <p className="text-[17px] text-slate-500">The path of one euro, from the client&apos;s call to payment. In red: where Lyon falls behind, and what leaks.</p>
      <Card>
        <div className="overflow-x-auto">
          <div className="grid min-w-[760px] grid-cols-[80px_repeat(5,1fr)] gap-x-3 gap-y-3">
            <div />
            {d.flow.steps.map((x) => (
              <button key={x.key} onClick={() => setSel(x.key)}
                className={`rounded-xl px-3 py-2 text-left text-[15px] font-semibold ${sel === x.key ? "bg-sky-600 text-white" : "bg-slate-100"} ${x.bottleneck ? "ring-2 ring-red-500" : ""}`}>
                {x.label}{x.bottleneck && <div className={`text-xs font-medium ${sel === x.key ? "text-red-700" : "text-red-600"}`}>Bottleneck</div>}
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
        <p className="mt-1 text-[15px] text-slate-500">{DEFS[s.def]?.definition}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {s.Paris && <Mini label="Paris" value={s.Paris} />}
          {s.Lyon && <Mini label="Lyon" value={s.Lyon} tone={s.worst === "Lyon" ? "text-red-600" : undefined} />}
          <Mini label="What to know" value={s.note} small />
        </div>
        {s.leak && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {Object.entries(s.leak).map(([b, v]) => (
              <button key={b} onClick={() => lines(`Visits never invoiced · ${b}`, "invoices")} className="rounded-xl bg-red-500/10 p-4 text-left">
                <div className="text-sm text-red-700">{b} · never invoiced</div>
                <div className="text-2xl font-semibold text-red-700">{keur(v.eur)}{b === "Lyon" && <span className="ml-2 text-sm font-normal">approximatif</span>}</div>
                <div className="text-[15px] text-red-600">{num(v.count)} visits over 24 months · see the rows</div>
              </button>
            ))}
          </div>
        )}
        {s.cash && (
          <button onClick={() => lines("Invoices never reminded", "reminders")} className="mt-4 rounded-xl bg-amber-500/10 p-4 text-left">
            <div className="text-sm text-amber-700">Cash stuck, Paris and Lyon</div>
            <div className="text-2xl font-semibold text-amber-700">{keur(s.cash)} TTC</div>
          </button>
        )}
      </Card>
    </>
  );
}

function FlowRow({ b, steps }: { b: "Paris" | "Lyon"; steps: Step[] }) {
  return (
    <>
      <div className="self-center text-[15px] font-semibold text-slate-500">{b}</div>
      {steps.map((x) => {
        const bad = x.worst === b;
        const leak = x.leak?.[b];
        return (
          <div key={x.key} className={`rounded-xl border px-3 py-3 ${bad ? "border-red-500/30 bg-red-500/10" : "border-slate-200 bg-white"}`}>
            {x[b] && <div className={`text-lg font-semibold ${bad ? "text-red-700" : ""}`}>{x[b]}</div>}
            {leak && <div className="text-sm text-red-700">{keur(leak.eur)} never invoiced{b === "Lyon" ? " (approximate)" : ""}</div>}
            {x.cash && <div className="text-sm text-amber-700">{b === "Paris" ? `${keur(x.cash)} incl. VAT not reminded` : "total of both sites"}</div>}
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
      <div className="text-[15px] text-slate-500">{sub}</div>
      <div className="mt-4 divide-y divide-black/5">
        {items.map((l) => (
          <div key={l.label} className="flex items-center gap-3 py-3">
            <button onClick={() => lines(l.label, l.tab)} disabled={!l.tab} className="flex-1 text-left">
              <div className="font-medium">{l.label}</div>
              <div className="text-[15px] text-slate-500">{num(l.count)} lines{l.tab ? " · see" : ""}</div>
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
      <p className="text-[15px] text-slate-400">Three kinds of money we never mix. Nearest first: this week, then every year, then what is already lost.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {col("This week", "to invoice or claim now", "text-sky-700", d.money.now)}
        {col("Every year", "sales and contracts, at current prices", "text-[#5a4ee6]", d.money.yearly)}
        {col("Already lost", "over 24 months: we stop the leak", "text-slate-500", d.money.lost)}
      </div>
      <Card>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <div className="text-sm font-semibold uppercase tracking-wide text-amber-700">Cash, not result</div>
            <div className="mt-1 text-[15px] text-slate-500">{d.money.cash.label} · {num(d.money.cash.count)} invoices</div>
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
      <p className="text-[17px] text-slate-500">What only you can decide. Each choice is signed with your name, dated, and can be reversed with a reason: nothing is erased.</p>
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
    if (!r.ok) setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Error");
    else { setUndo(false); setReason(""); }
    setBusy(false);
  };
  const chosen = x.options.find((o) => o.key === x.chosen);
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <div className="text-xl font-semibold tracking-tight">{x.title}</div>
          <p className="mt-1 text-[15px] text-slate-500">{x.why}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium">{x.deadline}</span>
      </div>
      <div className="mt-3 rounded-xl bg-white px-4 py-3 text-[15px]"><b>Impact:</b> {x.impact}</div>
      <div className="mt-3 grid gap-2 text-[15px] md:grid-cols-3">
        <div><span className="text-slate-500">Recommends · </span>{x.recommends}</div>
        <div><span className="text-slate-500">Decides · </span>{x.decides}</div>
        <div><span className="text-slate-500">Carries out · </span>{x.executes}</div>
      </div>
      {chosen ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-emerald-500/10 px-4 py-3">
          <Check size={18} className="text-emerald-600" />
          <div className="flex-1 text-[15px]"><b>{chosen.label}</b> · {chosen.effect}<div className="text-sm text-emerald-700">{x.chosen_by}, {time(x.chosen_at!)}</div></div>
          {!undo && <button onClick={() => setUndo(true)} className="flex items-center gap-1 text-[15px] font-medium text-slate-600"><Undo2 size={16} /> Reverse this choice</button>}
        </div>
      ) : (
        <div className="mt-4 grid gap-2 md:grid-cols-3">
          {x.options.map((o) => (
            <button key={o.key} disabled={busy} onClick={() => send(o.key)}
              className={`rounded-xl border px-4 py-3 text-left transition hover:border-sky-500 ${o.key === x.recommended ? "border-sky-500" : "border-slate-200"}`}>
              <div className="font-semibold">{o.label}{o.key === x.recommended && <span className="ml-2 rounded-full bg-sky-600 px-2 py-0.5 text-xs font-medium text-white">Recommended</span>}</div>
              <div className="mt-0.5 text-[15px] text-slate-500">{o.effect}</div>
            </button>
          ))}
        </div>
      )}
      {undo && (
        <div className="mt-3 flex flex-wrap gap-2">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" className="min-w-60 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-[15px]" />
          <button disabled={busy} onClick={() => send(null)} className="rounded-xl bg-sky-600 px-4 py-2 text-[15px] font-medium text-white">Confirm</button>
          <button onClick={() => setUndo(false)} className="px-2 text-[15px] text-slate-500">Cancel</button>
        </div>
      )}
      {err && <div className="mt-2 text-[15px] text-red-600">{err}</div>}
      {x.history.length > 1 && (
        <details className="mt-3 text-[15px] text-slate-500">
          <summary className="cursor-pointer">History of this decision</summary>
          <ul className="mt-2 space-y-1">{x.history.map((h, i) => <li key={i}>{time(h.at)} · {actorFr(h.actor)} · {h.detail}</li>)}</ul>
        </details>
      )}
    </Card>
  );
}

// The agents' job descriptions, in the CEO's language.
const AGENT_FR: Record<string, { name: string; reads: string; makes: string; signer: string }> = {
  "Intake agent (AI)": { name: "Request intake", reads: "the client's voice note, names masked", makes: "a structured request (machine, symptom, urgency)", signer: "the client confirms before anything is sent" },
  "Field agent (AI)": { name: "Field report", reads: "the technician's dictation, names masked, and the catalogue", makes: "the visit report (work, parts, time)", signer: "the resulting invoice is signed by the back office" },
  "Matcher agent (AI)": { name: "Matching", reads: "candidate clients and machines found by code", makes: "a visit → client → machine link, with its confidence", signer: "below the threshold, a person checks" },
  "Reception agent (AI)": { name: "Phone reception", reads: "the ongoing conversation, names masked", makes: "one question at a time, 3 at most", signer: "the client confirms" },
  "Relance agent (AI)": { name: "Reminders and renewals", reads: "the situation, never amounts or names", makes: "a draft message; code inserts the amounts", signer: "a person signs every send" },
  "Forecast agent (AI)": { name: "Breakdown forecast", reads: "the machine's history and the weather", makes: "a proposed sales offer", signer: "a salesperson decides to send it" },
  "Redactor (code)": { name: "Masking", reads: "the raw text", makes: "the same text, names, phones and SIRET replaced", signer: "automatic, no decision" },
  "Billing engine (code)": { name: "Billing engine", reads: "the report, the contract and the 2026 rate card", makes: "the draft invoice, line by line", signer: "a person in the back office" },
  "Dispatch engine (code)": { name: "Dispatch", reads: "the confirmed request, skills, branch and technicians' schedules", makes: "a technician assignment, with its reasons", signer: "the planner can change it" },
  "Stock (code)": { name: "Van", reads: "the report, the catalogue and the brand", makes: "the part to load for the next visit", signer: "the planner" },
};
const HUMAN_FR: Record<string, string> = { Client: "the client", "Technicien (human)": "the technician (job status)", "Dispatcher (human)": "the planner", "DG / Admin (human)": "the back office and management" };

const ACT: Record<string, string> = { validate: "approved", modify: "edited then approved", refuse: "refused", draft: "drafted", send: "approved sending", archive: "archived", decide: "decided", revoke: "reversed", create: "created", undo: "cancelled", cancel: "cancelled" };

function ActivityView({ d }: { d: Cockpit }) {
  const ai = d.agents.filter((a) => a.ai);
  const code = d.agents.filter((a) => !a.ai && /\(code\)/.test(a.name));
  const humans = d.agents.filter((a) => !a.ai && !/\(code\)/.test(a.name));
  return (
    <>
      <p className="text-[17px] text-slate-500">Each agent has a job, like an employee: what it reads, what it may produce, and a person who signs behind it. No agent approves.</p>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <div className="text-lg font-semibold">Today</div>
          {d.waiting > 0 && <div className="mt-2 rounded-xl bg-amber-500/10 px-4 py-2 text-[15px] text-amber-800">{d.waiting} dictated invoice{d.waiting > 1 ? "s" : ""} wait{d.waiting > 1 ? "" : "s"} for a signature.</div>}
          <div className="mt-3"><JournalList items={d.journal.slice(0, 15)} /></div>
        </Card>
        <Card>
          <div className="text-lg font-semibold">Who signed</div>
          <div className="mt-3 divide-y divide-black/5">
            {d.signers.length === 0 && <div className="py-2 text-slate-500">Nobody has signed yet.</div>}
            {d.signers.map((s) => (
              <div key={s.by} className="flex items-center gap-3 py-2.5"><User size={18} className="text-slate-500" /><div className="flex-1 font-medium">{s.by}</div><div className="tabular-nums text-slate-500">{s.n} · {eur(s.eur)}</div></div>
            ))}
          </div>
        </Card>
      </div>
      <Card>
        <div className="text-lg font-semibold">The agents and their jobs</div>
        <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[...ai, ...code].map((a) => {
            const fr = AGENT_FR[a.name] ?? { name: a.name, reads: a.reads, makes: a.creates.join(", "), signer: "une personne" };
            return (
              <div key={a.name} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center gap-2 font-semibold">{a.ai ? <Bot size={18} className="text-sky-700" /> : <Workflow size={18} className="text-slate-500" />}{fr.name}</div>
                <div className="mt-1 text-sm text-slate-500">{a.ai ? `AI · ${d.model}` : "Code, no AI: same input, same output"}</div>
                <div className="mt-2 text-[15px]"><span className="text-slate-500">Reads · </span>{fr.reads}</div>
                <div className="text-[15px]"><span className="text-slate-500">Produces · </span>{fr.makes}</div>
                <div className="text-[15px]"><span className="text-slate-500">Who signs · </span>{fr.signer}</div>
                {a.name.startsWith("Billing") && <div className="mt-2 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm text-emerald-700">Trial period passed: {pct(d.shadow.rate)} agreement on {num(d.shadow.replayed)} real invoices</div>}
              </div>
            );
          })}
        </div>
        <div className="mt-4 text-[15px] text-slate-500">The people who sign: {humans.map((h) => HUMAN_FR[h.name] ?? h.name).join(", ")}. No line is written to Sage or EBP without them.</div>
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
          <Big key={l.label} label={l.label} value={keur(l.eur)} sub={`${num(l.count)} clients or machines · per year`} tone="text-sky-700" onWhy={() => why(l.def)} onClick={() => lines(l.label, l.tab)} />
        ))}
        <Big label="High-risk machines" value={num(d.growth.risk.high ?? 0)} sub={`out of ${num(Object.values(d.growth.risk).reduce((s, n) => s + n, 0))} machines`} />
      </div>
      <Card>
        <div className="text-lg font-semibold">Is the risk score reliable?</div>
        <p className="mt-1 text-[15px] text-slate-500">Tested on the past: machines ranked on {new Date(bt.cutoff).toLocaleDateString("en-GB")}, breakdowns observed until {new Date(bt.after_until).toLocaleDateString("en-GB")}. &quot;High&quot; machines break down {bt.lift.toLocaleString("en-GB")} times more often than &quot;low&quot; ones.</p>
        <div className="mt-4 space-y-3">
          {bt.buckets.map((b) => (
            <div key={b.bucket} className="grid grid-cols-[90px_1fr_70px] items-center gap-3 text-[15px]">
              <div className="capitalize">{({ "élevé": "high", moyen: "medium", faible: "low" } as Record<string, string>)[b.bucket] ?? b.bucket}</div>
              <div className="h-3 rounded-full bg-slate-100"><div className={`h-3 rounded-full ${b.bucket === "élevé" ? "bg-red-500" : b.bucket === "moyen" ? "bg-amber-400" : "bg-slate-600"}`} style={{ width: `${(b.broke_after / max) * 100}%` }} /></div>
              <div className="text-right tabular-nums">{pct(b.broke_after)}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card pad={false}>
        <div className="px-6 pt-5 text-lg font-semibold">Machines to visit first</div>
        <div className="mt-2 divide-y divide-black/5">
          {d.growth.hot.map((m, i) => (
            <div key={String(m.id)} className="grid grid-cols-[1fr_auto] gap-x-4 px-6 py-3 text-[15px] md:grid-cols-[1.5fr_1.2fr_auto_auto]">
              <div className="font-medium"><span className="mr-2 tabular-nums text-slate-500">{i + 1}.</span>{String(m.client)}</div>
              <div className="hidden text-slate-500 md:block">{en(String(m.type))} · {String(m.brand)} · {Math.round(Number(m.age))} yrs · {String(m.refrigerant)}</div>
              <div className="hidden text-slate-500 md:block">{String(m.breakdowns)} breakdowns · {String(m.returns)} return visits</div>
              <div className="font-semibold tabular-nums text-red-600">{Math.round(Number(m.risk) * 100)}</div>
            </div>
          ))}
        </div>
        <div className="px-6 pb-5 pt-2 text-sm text-slate-500">Risk score out of 100; ties broken by number of breakdowns, then return visits, then age. No &quot;expected&quot; revenue here: no conversion rate has been measured.</div>
      </Card>
      <Link href="/direction/detail" className="flex items-center gap-3 rounded-2xl bg-white p-6 border border-slate-100">
        <TrendingUp size={20} className="text-sky-700" />
        <div className="flex-1"><div className="text-lg font-semibold">Heatwave campaign, on real weather</div><div className="text-[15px] text-slate-500">Clients to warn before the heat, and free slots this week.</div></div>
        <ArrowRight size={18} />
      </Link>
    </>
  );
}

const VISIT_FR: Record<string, string> = { breakdown: "Repair", return: "Return visit", preventive: "Preventive", leak_check: "Leak check", absent: "Client absent", install: "Installation" };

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
        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setSel(null); setC(null); }} placeholder="Search a client: name, town…" className="w-full rounded-2xl border border-slate-200 bg-slate-100 py-4 pl-12 pr-4 text-lg outline-none focus:border-sky-500" />
      </div>
      {!sel && hits.length > 0 && (
        <Card pad={false}><div className="divide-y divide-black/5">
          {hits.map((h) => (
            <button key={h.id} onClick={() => setSel(h.id)} className="flex w-full items-center gap-3 px-6 py-3 text-left">
              <div className="flex-1"><div className="font-medium">{h.name}</div><div className="text-[15px] text-slate-500">{h.address}</div></div>
              <div className="text-sm text-slate-500">{h.branches.join(" + ")}</div><ChevronRight size={18} className="text-slate-500" />
            </button>
          ))}
        </div></Card>
      )}
      {!sel && !hits.length && <p className="text-[17px] text-slate-500">One file per client, Paris and Lyon together: machines, contracts, visits and what is left to do.</p>}
      {c?.client && (
        <>
          <Card>
            <div className="text-2xl font-semibold tracking-tight">{c.client.name}</div>
            <div className="text-[15px] text-slate-500">{c.client.address} · {c.client.branches.join(" + ")}{c.client.segment ? ` · ${en(c.client.segment)}` : ""}</div>
            <div className="mt-2 text-sm text-slate-500">Source records merged: {c.client.source_ids.join(", ")} ({c.client.match})</div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="text-lg font-semibold">Contracts</div>
              {c.contracts.length === 0 && <div className="mt-2 text-slate-500">No contract: every visit is invoiced.</div>}
              {c.contracts.map((k: Item) => <div key={String(k.id)} className="mt-2 flex text-[15px]"><span className="flex-1">{String(k.tier)} · {en(String(k.status))}</span><span className="tabular-nums">{eur(Number(k.annual_fee))} / an</span></div>)}
              <div className="mt-5 text-lg font-semibold">To do</div>
              {c.open.length === 0 && <div className="mt-2 text-slate-500">Nothing in the action queue.</div>}
              {c.open.map((o: Item) => <div key={`${o.tab}${o.id}`} className="mt-2 flex text-[15px]"><span className="flex-1">{String(o.label)} · {String(o.id)}</span><span className="tabular-nums">{eur(Number(o.amount))}</span></div>)}
            </Card>
            <Card>
              <div className="text-lg font-semibold">Machines ({c.machines.length})</div>
              {c.machines.slice(0, 12).map((m: Item) => (
                <div key={String(m.id)} className="mt-2 flex text-[15px]"><span className="flex-1">{en(String(m.type))} · {String(m.brand)}</span><span className="text-slate-500">{String(m.breakdowns)} breakdowns · {String(m.returns)} return visits</span></div>
              ))}
            </Card>
          </div>
          <Card>
            <div className="text-lg font-semibold">Latest visits</div>
            {c.visits.length === 0 && <div className="mt-2 text-slate-500">No visit.</div>}
            {c.visits.map((v: Item, i: number) => <div key={i} className="mt-2 grid grid-cols-[110px_120px_1fr] text-[15px]"><span className="tabular-nums text-slate-500">{String(v.date)}</span><span>{VISIT_FR[String(v.type)] ?? String(v.type)}</span><span className="text-slate-600">{en(String(v.result))}</span></div>)}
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
    { t: "Provenance", s: "Every number carries its source.", p: "Click any \"?\": definition, formula and source file. Lists link to the original rows." },
    { t: "Same question, same answer", s: "Euros are computed by code, never by AI.", p: conf ? `${ok}/${conf.rules.tests.length} trap tests passed, replayed ${conf.rules.runs} times: ${conf.rules.stable ? "identical results every time" : "DIFFERENCE DETECTED"}.` : "Tests en cours…" },
    { t: "Reversible", s: "Preview, sign, and go back if needed.", p: "A reversed decision leaves a new journal line, with its reason. Nothing is erased, nothing goes to Sage or EBP without a signature." },
    { t: "A name under every decision", s: "AI proposes, a named person signs.", p: `${d.signers.reduce((s, x) => s + x.n, 0)} signed actions, each with a name and a time. No agent may approve.` },
    { t: "Trial period", s: "The billing engine was tested on the past before acting.", p: `${pct(d.shadow.rate)} agreement with ${num(d.shadow.replayed)} invoices actually issued by Paris.` },
  ];
  return (
    <>
      <p className="text-[17px] text-slate-500">What makes this cockpit trustworthy, and the proof for each point.</p>
      <Card pad={false}><div className="divide-y divide-black/5">
        {rows.map((r) => (
          <div key={r.t} className="grid gap-1 px-6 py-4 md:grid-cols-[220px_1fr]">
            <div className="flex items-center gap-2 font-semibold"><ShieldCheck size={18} className="text-emerald-600" />{r.t}</div>
            <div><div className="font-medium">{r.s}</div><div className="text-[15px] text-slate-500">{r.p}</div></div>
          </div>
        ))}
      </div></Card>
    </>
  );
}

// ================= right panel contents

function JournalList({ items }: { items: J[] }) {
  if (!items.length) return <div className="text-slate-500">Nothing signed yet.</div>;
  return (
    <ul className="space-y-3">
      {items.map((e, i) => (
        <li key={i} className="flex gap-3 text-[15px]">
          <span className="mt-0.5 shrink-0">{/\(AI\)|agent/i.test(e.actor) ? <Bot size={16} className="text-sky-700" /> : <User size={16} className="text-slate-500" />}</span>
          <div className="min-w-0">
            <div><b>{actorFr(e.actor)}</b> {ACT[e.action] ?? actionFr(e.action)} {objectFr(e.object)} <span className="text-slate-500">{e.id}</span></div>
            {e.detail && <div className="text-slate-500">{e.detail}</div>}
            <div className="text-sm text-slate-500">{time(e.at)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

const WRITERS: Record<string, string> = {
  Client: "Paris + Lyon merge (code); the matcher agent proposes, the CFO approves a merge",
  Machine: "Fleet exports, read-only",
  Contrat: "Sellsy and EBP, read-only; the reminder agent proposes a renewal",
  Visite: "The technician, by voice; the field agent structures the report",
  Pièce: "Catalogue, read-only; Stock (code) prepares the van",
  Facture: "Billing engine (code), then a person signs; export to Sage or EBP",
  Technicien: "Staff register, read-only",
};

const OBJ_EN: Record<string, string> = { Contrat: "Contract", Visite: "Visit", Facture: "Invoice", Technicien: "Technician", "Pièce": "Part" };
const POS: Record<string, [number, number]> = { Client: [50, 12], Contrat: [15, 38], Machine: [50, 45], Facture: [85, 38], Visite: [50, 75], Technicien: [15, 88], Pièce: [85, 88] };

function OntologyMap({ d }: { d: Cockpit }) {
  const [sel, setSel] = useState<string | null>(null);
  const o = d.ontology.objects.find((x) => x.key === sel);
  return (
    <>
      <p className="text-[15px] text-slate-500">The company&apos;s objects and their links, Paris and Lyon together. Agents only read and write these objects, each within its scope.</p>
      <svg viewBox="0 0 100 100" className="mt-4 w-full">
        {d.ontology.links.map(([a, verb, b]) => {
          const [x1, y1] = POS[a]; const [x2, y2] = POS[b];
          return (
            <g key={`${a}${b}`}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#cbd5e1" strokeWidth={0.5} />
              <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 1} fontSize={2.6} textAnchor="middle" fill="#64748b">{({ "possède": "owns", signe: "signs", couvre: "covers", sur: "on", "réalise": "does", utilise: "uses", produit: "produces", "adressée à": "sent to" } as Record<string, string>)[verb] ?? verb}</text>
            </g>
          );
        })}
        {d.ontology.objects.map((x) => {
          const [cx, cy] = POS[x.key];
          return (
            <g key={x.key} onClick={() => setSel(x.key)} className="cursor-pointer">
              <rect x={cx - 12} y={cy - 5.5} width={24} height={11} rx={3} fill={sel === x.key ? "#0e7490" : "#ffffff"} stroke="#94a3b8" strokeWidth={0.4} />
              <text x={cx} y={cy - 0.5} fontSize={3.2} fontWeight={600} textAnchor="middle" fill={sel === x.key ? "#ffffff" : "#0f172a"}>{OBJ_EN[x.key] ?? x.key}</text>
              <text x={cx} y={cy + 3.3} fontSize={2.6} textAnchor="middle" fill={sel === x.key ? "#e0f2fe" : "#64748b"}>{x.count != null ? num(x.count) : "Sage + EBP"}</text>
            </g>
          );
        })}
      </svg>
      {o && (
        <div className="mt-3 rounded-xl bg-white p-4 text-[15px]">
          <div className="font-semibold">{OBJ_EN[o.key] ?? o.key}{o.count != null ? ` · ${num(o.count)}` : ""}</div>
          {o.note && <div className="text-slate-500">{o.note}</div>}
          <div className="mt-2 text-slate-500">Written by: {WRITERS[o.key]}</div>
        </div>
      )}
    </>
  );
}

function DefPanel({ id }: { id: string }) {
  const x = DEFS[id];
  if (!x) return <div className="text-slate-500">Definition coming.</div>;
  return (
    <div className="space-y-4 text-[15px]">
      <div className="text-xl font-semibold">{x.title}</div>
      <Sec t="What it is">{x.definition}</Sec>
      <Sec t="How it is computed">{x.formula}</Sec>
      <Sec t="Source">{x.source}</Sec>
      <div className="rounded-xl bg-emerald-500/10 px-4 py-3 text-emerald-800">Computed by code on the raw files. No AI model produced this number.</div>
    </div>
  );
}

function LinesPanel({ items }: { items: Item[] }) {
  return (
    <>
      <div className="text-[15px] text-slate-500">The {items.length} first lines, by amount. The full list is in the action queue.</div>
      <ul className="mt-3 divide-y divide-black/5">
        {items.map((i) => (
          <li key={String(i.id)} className="flex gap-3 py-2.5 text-[15px]">
            <div className="min-w-0 flex-1">
              <div className="font-medium">{String(i.client_name ?? i.name ?? i.client ?? i.machine ?? "")}</div>
              <div className="truncate text-slate-500">{String(i.id)}{i.branch ? ` · ${i.branch}` : ""}{i.date ? ` · ${i.date}` : ""}{i.days_late ? ` · ${i.days_late} j de retard` : ""}</div>
            </div>
            <div className="tabular-nums font-semibold">{i.amount != null ? eur(Number(i.amount)) : ""}</div>
          </li>
        ))}
      </ul>
      <Link href={`/admin`} className="mt-4 inline-flex items-center gap-1 text-[15px] font-medium text-sky-700">Open the action queue <ArrowRight size={16} /></Link>
    </>
  );
}

// ================= small parts

function Card({ children, pad = true }: { children: React.ReactNode; pad?: boolean }) {
  return <section className={`card-hatch card-x !rounded-2xl !transform-none ${pad ? "p-6" : "pb-1"}`}>{children}</section>;
}
function Big({ label, value, sub, tone, onWhy, onClick }: { label: string; value: string; sub?: string; tone?: string; onWhy?: () => void; onClick?: () => void }) {
  return (
    <Card>
      <div className="text-[15px] font-medium text-slate-500">{label} {onWhy && <Why onClick={onWhy} />}</div>
      <button onClick={onClick} disabled={!onClick} className={`mt-1 text-left text-3xl font-semibold tracking-tight ${tone ?? ""}`}>{value}</button>
      {sub && <div className="text-[15px] text-slate-500">{sub}</div>}
    </Card>
  );
}
function Mini({ label, value, tone, small }: { label: string; value: string; tone?: string; small?: boolean }) {
  return <div className="rounded-xl bg-white p-4"><div className="text-sm text-slate-500">{label}</div><div className={`${small ? "text-[15px] font-medium" : "text-2xl font-semibold"} ${tone ?? ""}`}>{value}</div></div>;
}
function Sec({ t, children }: { t: string; children: React.ReactNode }) {
  return <div><div className="text-sm font-semibold uppercase tracking-wide text-slate-500">{t}</div><div className="mt-1">{children}</div></div>;
}
function Why({ onClick }: { onClick: () => void }) {
  return <button onClick={(e) => { e.stopPropagation(); onClick(); }} className="inline-flex align-middle text-slate-500 hover:text-slate-100" aria-label="Where does this number come from?"><CircleHelp size={16} /></button>;
}
function NavItem({ active, onClick, icon: Icon, label, badge }: { active: boolean; onClick: () => void; icon: React.ComponentType<{ size?: number }>; label: string; badge?: number }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[15px] ${active ? "bg-gradient-to-r from-[#2b86d4] to-[#5a4ee6] font-medium text-white shadow-md shadow-sky-600/25" : "text-slate-600 hover:bg-sky-50 hover:text-sky-800"} transition-all`}>
      <Icon size={18} /><span className="flex-1">{label}</span>
      {badge ? <span className={`rounded-full px-2 text-sm font-semibold ${active ? "bg-white/25 text-white" : "bg-[#5a4ee6] text-white"}`}>{badge}</span> : null}
    </button>
  );
}
function TopBtn({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: React.ComponentType<{ size?: number }>; label: string }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[15px] ${active ? "border-sky-500 bg-sky-600 text-white" : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50"} transition`}>
      <Icon size={16} /><span className="hidden sm:inline">{label}</span>
    </button>
  );
}
