"use client";

import { useEffect, useMemo, useState } from "react";
import { Bot, ChevronLeft, ChevronRight, Cpu, Database, Lock, Play, ShieldCheck, Sparkles, User, Users } from "lucide-react";
import { usePoll } from "@/lib/useApi";

type Obj = { key: string; count: number; props: string[]; example: string; src: string; liveObj?: boolean };
type Perm = { actor: string; creates: string[]; reads: string; ai: boolean; kind: "AI" | "Code" | "Human" };
type Data = { objects: Obj[]; permissions: Perm[]; rights: Record<string, string[]>; sources: { emails: number } };

// where each object sits on the map (viewBox 1000 x 680)
const POS: Record<string, [number, number]> = {
  Client: [500, 60], Contract: [250, 150], Offer: [740, 130], Quote: [900, 60],
  Machine: [500, 250], Request: [790, 240], Technician: [170, 320],
  Visit: [420, 390], Assignment: [770, 360], Part: [170, 470], "Scheduled visit": [620, 470],
  "Visit report": [420, 540], "Warranty claim": [170, 610], Invoice: [600, 620], Approval: [820, 560], "Audit event": [880, 650],
};
// relations, each with its verb, read "from verb to"
const LINKS: [string, string, string][] = [
  ["Client", "owns", "Machine"], ["Client", "signs", "Contract"], ["Contract", "covers", "Machine"], ["Offer", "is made to", "Client"], ["Quote", "is sent to", "Client"],
  ["Request", "is about", "Machine"], ["Request", "becomes", "Assignment"], ["Assignment", "sends", "Technician"], ["Assignment", "books", "Scheduled visit"],
  ["Technician", "repairs", "Visit"], ["Visit", "is on", "Machine"], ["Visit", "fits", "Part"], ["Visit report", "records", "Visit"],
  ["Visit report", "drafts", "Invoice"], ["Invoice", "claims", "Warranty claim"], ["Warranty claim", "refunds", "Part"], ["Approval", "signs", "Invoice"], ["Audit event", "records", "Approval"],
];
const SOURCES: [string, string[]][] = [
  ["Sellsy CRM (Paris)", ["Client"]], ["EBP (Lyon)", ["Client", "Invoice"]], ["Sage accounting (Paris)", ["Invoice"]], ["Equipment register", ["Machine"]],
  ["Maintenance contracts", ["Contract"]], ["Field app (Paris) + paper slips (Lyon)", ["Visit"]], ["HR roster", ["Technician"]], ["Parts catalogue + van stock", ["Part"]],
  ["Planning", ["Scheduled visit"]], ["Client calls (voice)", ["Request"]], ["Client emails", ["Request"]], ["Quotes file", ["Quote"]], ["Weather forecast", ["Offer"]],
];
const SCREENS: [string, string, string[]][] = [
  ["Client app", "/client", ["Request", "Assignment"]],
  ["Technician", "/tech", ["Scheduled visit", "Machine", "Part", "Visit report"]],
  ["Team", "/techniciens", ["Technician", "Assignment"]],
  ["Big screen", "/console", ["Request", "Assignment", "Invoice", "Audit event"]],
  ["Back office", "/admin", ["Invoice", "Quote", "Warranty claim", "Approval"]],
  ["Clients", "/clients", ["Client", "Contract", "Machine"]],
  ["Growth", "/growth", ["Contract", "Offer", "Part"]],
  ["Management", "/direction", ["Invoice", "Contract", "Offer", "Audit event"]],
];
type Step = { who: "AI" | "Code" | "Human"; actor: string; does: string; on: string[] };
const ACTIONS: { key: string; label: string; steps: Step[] }[] = [
  { key: "call", label: "A client calls", steps: [
    { who: "Code", actor: "Redactor", does: "removes names and phone numbers before any AI sees the call", on: ["Request"] },
    { who: "AI", actor: "Reception + intake agents", does: "ask the questions and draft the request (machine, priority)", on: ["Request", "Machine"] },
    { who: "AI", actor: "Matcher agent", does: "proposes the client and machine, with a confidence score", on: ["Client", "Machine"] },
    { who: "Human", actor: "Client", does: "confirms the summary on their phone: nobody moves before", on: ["Request", "Client"] },
  ] },
  { key: "assign", label: "Assign a technician", steps: [
    { who: "Code", actor: "Dispatch engine", does: "checks skills, branch, attendance and planning, picks the best and keeps the runners-up", on: ["Request", "Technician", "Assignment"] },
    { who: "Code", actor: "Planning", does: "books the slot", on: ["Assignment", "Scheduled visit"] },
    { who: "Human", actor: "Technician", does: "taps on the way, arrived, done", on: ["Assignment", "Visit"] },
  ] },
  { key: "report", label: "Dictate a visit report", steps: [
    { who: "AI", actor: "Field agent", does: "turns the voice note into a report: work, parts, outcome", on: ["Visit report", "Visit"] },
    { who: "Code", actor: "Stock", does: "finds the part in the nearest van", on: ["Part", "Visit report"] },
    { who: "Code", actor: "Billing engine", does: "drafts the invoice line by line from the contract and price list", on: ["Invoice", "Contract", "Warranty claim"] },
  ] },
  { key: "sign", label: "Sign an invoice", steps: [
    { who: "Human", actor: "Back office", does: "reviews and signs (role checked by the server)", on: ["Invoice", "Approval"] },
    { who: "Human", actor: "Second person", does: "signs again above the amount threshold", on: ["Approval"] },
    { who: "Code", actor: "Journal", does: "writes one line that can never be deleted", on: ["Audit event"] },
  ] },
  { key: "renew", label: "Send a contract renewal", steps: [
    { who: "Code", actor: "Growth rules", does: "lists express contracts coming due and drafts the proposal", on: ["Contract", "Offer"] },
    { who: "Human", actor: "Back office", does: "signs the proposals, 25 at a time", on: ["Offer", "Client", "Approval"] },
    { who: "Code", actor: "Journal", does: "logs it (demo: nothing is sent)", on: ["Audit event"] },
  ] },
];
const WHO = {
  AI: { icon: Bot, cls: "bg-[#9d8ef0]/15 text-[#c4baff]", ring: "#9d8ef0", text: "AI: drafts and proposes only" },
  Code: { icon: Cpu, cls: "bg-sky-400/10 text-sky-300", ring: "#38bdf8", text: "Code: fixed rules, same answer every time" },
  Human: { icon: User, cls: "bg-emerald-400/10 text-emerald-300", ring: "#34d399", text: "Human: decides and signs" },
};
const num = (n: number) => n.toLocaleString("en-GB");
const ROLE_NAME: Record<string, string> = { technician: "Technician", backoffice: "Back office", planner: "Planner", management: "Management" };


const X = (x: number) => x * 1.4 + 20, Y = (y: number) => y * 0.86 + 20;
const LAYERS = ["Actors", "Screens", "Consequence layer", "Objects", "Links", "Actions", "Security layer", "Sources"];
const panel = "rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur";

export default function Ontology() {
  const d = usePoll<Data>("/api/ontology", 15000);
  const [stage, setStage] = useState(LAYERS.length);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string[] | null>(null);
  const [act, setAct] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [swarm, setSwarm] = useState(false);
  const action = ACTIONS.find((a) => a.key === act) ?? null;
  const cur = action?.steps[step] ?? null;
  const show = (k: string) => stage > LAYERS.indexOf(k);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " " || e.key === "ArrowRight") { e.preventDefault(); setStage((s) => (s >= LAYERS.length ? 1 : s + 1)); }
      if (e.key === "ArrowLeft") setStage((s) => Math.max(1, s - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!action) return;
    const t = setInterval(() => setStep((s) => (s + 1) % action.steps.length), 2200);
    return () => clearInterval(t);
  }, [action]);

  const lit = useMemo(() => new Set(cur ? cur.on : focus ?? (hover ? [hover, ...LINKS.filter((l) => l[0] === hover || l[2] === hover).flatMap((l) => [l[0], l[2]])] : [])), [cur, focus, hover]);
  const byKey = Object.fromEntries((d?.objects ?? []).map((o) => [o.key, o]));
  const info = hover ? byKey[hover] : null;
  const dim = lit.size > 0;
  const kinds = (k: string) => (d?.permissions ?? []).filter((p) => p.kind === k).length;
  const appr = byKey["Approval"]?.count ?? 0, audit = byKey["Audit event"]?.count ?? 0;

  return (
    <div className="min-h-dvh text-white/90" style={{ background: "linear-gradient(180deg,#18181b 0%,#0e0e10 60%)" }}>
      <div className="pointer-events-none fixed left-1/2 top-[45%] h-[560px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(closest-side, rgba(130,114,230,0.45), rgba(130,114,230,0.08) 60%, transparent)" }} />
      <div className="relative mx-auto max-w-[1500px] space-y-3 p-3 sm:p-5">
        {/* title + build controls */}
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-white/40">Brévane · Paris + Lyon</div>
            <h1 className="text-2xl font-semibold text-white sm:text-3xl">The ontology</h1>
            <p className="text-sm text-white/50">One model of the business. Every object is real data; every write is signed or logged.</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setSwarm(!swarm)} className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm ${swarm ? "border-[#9d8ef0] bg-[#9d8ef0]/20 text-white" : "border-white/15 text-white/70 hover:bg-white/5"}`}><Sparkles size={14} /> Swarm</button>
            <div className="flex items-center gap-1 rounded-full border border-white/15 px-1 py-1 text-xs text-white/60">
              <button aria-label="previous layer" onClick={() => setStage((s) => Math.max(1, s - 1))} className="rounded-full p-1 hover:bg-white/10"><ChevronLeft size={15} /></button>
              <span className="w-36 text-center">{stage >= LAYERS.length ? "All layers" : `${stage} / ${LAYERS.length} · ${LAYERS[stage - 1]}`}</span>
              <button aria-label="next layer" onClick={() => setStage((s) => (s >= LAYERS.length ? 1 : s + 1))} className="rounded-full p-1 hover:bg-white/10"><ChevronRight size={15} /></button>
            </div>
          </div>
        </div>
        <div className="text-[11px] text-white/35">Space or arrows to build it layer by layer.</div>

        {/* 1 actors */}
        <Layer on={show("Actors")}>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {[
              [Users, "Humans", `${kinds("Human")} roles`, "decide and sign"],
              [Bot, "Agents", `${kinds("AI")} AI agents`, "draft only"],
              [Cpu, "Automations", `${kinds("Code")} engines`, "compute every euro"],
              [Lock, "Delegation", "4 roles", "rights checked by the server"],
              [ShieldCheck, "Approvals", `${num(appr)} signed`, "second signature above threshold"],
              [Database, "Audit", `${num(audit)} lines`, "append-only, nothing deleted"],
            ].map(([I, t, n, s]) => { const Icon = I as typeof Users; return (
              <div key={t as string} className={`${panel} px-3 py-2.5`}>
                <div className="flex items-center gap-1.5 text-sm text-white"><Icon size={14} className="text-[#9d8ef0]" /> {t as string}</div>
                <div className="text-lg font-semibold text-white">{n as string}</div>
                <div className="text-[11px] text-white/45">{s as string}</div>
              </div>); })}
          </div>
        </Layer>

        {/* 2 screens */}
        <Layer on={show("Screens")}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {SCREENS.map(([s, href, reads]) => (
              <a key={s} href={href} onMouseEnter={() => setFocus(reads)} onMouseLeave={() => setFocus(null)} className={`${panel} px-3 py-2 transition hover:border-[#9d8ef0]/60`}>
                <div className="text-sm font-medium text-white">{s}</div>
                <div className="text-[10px] leading-snug text-white/45">reads {reads.join(", ")}</div>
              </a>
            ))}
          </div>
        </Layer>

        {/* 3 consequence layer */}
        <Layer on={show("Consequence layer")}>
          <Band title="Consequence layer" text="Role-based rights · the client confirms before anyone moves · a person signs every euro · double signature above the threshold · spend capped at €10,000 by the court" tone="purple" />
        </Layer>

        {/* 4-6 board + actions */}
        <Layer on={show("Objects")}>
          <div className="grid gap-3 lg:grid-cols-[260px_1fr]">
            <div className={`${panel} space-y-2 p-3 ${show("Actions") ? "" : "invisible"}`}>
              <div className="text-xs uppercase tracking-[0.15em] text-white/40">Actions</div>
              {ACTIONS.map((a) => (
                <button key={a.key} onClick={() => { setAct(act === a.key ? null : a.key); setStep(0); }} className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm ${act === a.key ? "border-[#9d8ef0] bg-[#9d8ef0]/15 text-white" : "border-white/10 text-white/75 hover:bg-white/5"}`}>
                  {a.label} <Play size={12} />
                </button>
              ))}
              <div className="mt-2 rounded-xl border border-white/10 bg-black/20 p-3 text-xs">
                <div className="mb-1 uppercase tracking-[0.15em] text-white/40">Who is acting</div>
                {cur ? (
                  <>
                    {(() => { const W = WHO[cur.who]; const I = W.icon; return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${W.cls}`}><I size={12} /> {cur.who}</span>; })()}
                    <div className="mt-1.5 text-white/85"><b className="text-white">{cur.actor}</b> {cur.does}</div>
                    <div className="mt-1.5 text-white/40">step {step + 1} of {action!.steps.length} · audit entry written</div>
                  </>
                ) : <div className="space-y-1">{(["AI", "Code", "Human"] as const).map((k) => { const W = WHO[k]; const I = W.icon; return <div key={k} className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 ${W.cls}`}><I size={12} /> {W.text}</div>; })}</div>}
              </div>
            </div>

            <div className={`${panel} relative overflow-hidden`}>
              <svg viewBox="0 0 1440 640" className="h-auto w-full" role="img" aria-label="Objects of the business and how they link">
                <defs>
                  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                </defs>
                {show("Links") && LINKS.map(([a, v, b], i) => {
                  const x1 = X(POS[a][0]), y1 = Y(POS[a][1]), x2 = X(POS[b][0]), y2 = Y(POS[b][1]);
                  const on = !dim || (lit.has(a) && lit.has(b));
                  return (
                    <g key={a + v + b} opacity={on ? 1 : 0.12}>
                      <path id={`l${i}`} d={`M${x1},${y1} L${x2},${y2}`} stroke={on && dim ? "#9d8ef0" : "rgba(255,255,255,0.18)"} strokeWidth={on && dim ? 1.8 : 1} fill="none" />
                      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 5} textAnchor="middle" fontSize="12" fill="rgba(255,255,255,0.5)" style={{ paintOrder: "stroke", stroke: "#111113", strokeWidth: 5 }}>{v}</text>
                      {swarm && <circle r="3.5" fill="#9d8ef0" filter="url(#glow)"><animateMotion dur={`${2.4 + (i % 5) * 0.5}s`} repeatCount="indefinite" begin={`${(i % 7) * 0.3}s`}><mpath href={`#l${i}`} /></animateMotion></circle>}
                    </g>
                  );
                })}
                {Object.entries(POS).map(([k, [px, py]]) => {
                  const o = byKey[k];
                  const x = X(px), y = Y(py);
                  const on = !dim || lit.has(k);
                  const w = Math.max(112, k.length * 9 + 30);
                  const active = cur?.on.includes(k);
                  const ring = active ? WHO[cur!.who].ring : on && dim ? "#9d8ef0" : "rgba(255,255,255,0.18)";
                  return (
                    <g key={k} transform={`translate(${x - w / 2},${y - 24})`} opacity={on ? 1 : 0.28} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)} style={{ cursor: "pointer" }}>
                      <rect width={w} height={48} rx={12} fill="#16161a" stroke={ring} strokeWidth={active ? 2.5 : 1.2} filter={active ? "url(#glow)" : undefined} />
                      <text x={w / 2} y={21} textAnchor="middle" fontSize="14" fontWeight={600} fill="#f4f4f5">{k}</text>
                      <text x={w / 2} y={37} textAnchor="middle" fontSize="11" fill="rgba(255,255,255,0.45)">{o ? `${num(o.count)}${o.liveObj ? " live" : ""}` : "…"}</text>
                    </g>
                  );
                })}
              </svg>
              {info && (
                <div className="pointer-events-none absolute right-3 top-3 w-72 rounded-2xl border border-white/15 bg-[#16161a]/95 p-4 text-sm shadow-2xl">
                  <div className="flex items-baseline justify-between"><b className="text-white">{info.key}</b><span className="text-white/50">{num(info.count)}</span></div>
                  <div className="mt-0.5 text-[11px] text-white/40">{info.liveObj ? "created live in this demo" : "in the data"} · from {info.src}</div>
                  <div className="mt-2 text-[11px] uppercase tracking-[0.15em] text-white/40">Properties</div>
                  <div className="mt-1 flex flex-wrap gap-1">{info.props.map((p) => <span key={p} className="rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] text-white/75">{p}</span>)}</div>
                  <div className="mt-2 text-[11px] text-white/50">Example: {info.example}</div>
                </div>
              )}
            </div>
          </div>
        </Layer>

        {/* 7 security */}
        <Layer on={show("Security layer")}>
          <Band title="Security layer" text="Names and phones removed before any AI call · each agent may create one object type, checked on every write · refused attempts are logged · nothing is deleted, cancellations are archived" tone="coral" />
        </Layer>

        {/* 8 sources */}
        <Layer on={show("Sources")}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {SOURCES.map(([s, to]) => (
              <button key={s} onMouseEnter={() => setFocus(to)} onMouseLeave={() => setFocus(null)} className={`${panel} px-3 py-2 text-left transition hover:border-[#9d8ef0]/60`}>
                <div className="text-xs text-white">{s}{s === "Client emails" && d ? ` (${num(d.sources.emails)})` : ""}</div>
                <div className="text-[10px] text-white/40">feeds {to.join(", ")}</div>
              </button>
            ))}
          </div>
        </Layer>

        {stage >= LAYERS.length && (
          <section className={`${panel} p-4`}>
            <div className="text-xs uppercase tracking-[0.15em] text-white/40">Rights by role, as enforced in the code</div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="text-left text-white/40"><th className="py-1 font-normal">Right</th>{Object.keys(ROLE_NAME).map((r) => <th key={r} className="px-1 py-1 text-center font-normal">{ROLE_NAME[r]}</th>)}</tr></thead>
                <tbody>
                  {Object.entries(d?.rights ?? {}).map(([k, roles]) => (
                    <tr key={k} className="border-t border-white/5"><td className="py-1 text-white/75">{RIGHT_NAME[k] ?? k}</td>
                      {Object.keys(ROLE_NAME).map((r) => <td key={r} className="text-center">{roles.includes(r) ? <span className="text-[#9d8ef0]">●</span> : <span className="text-white/15">·</span>}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Layer({ on, children }: { on: boolean; children: React.ReactNode }) {
  return <div className={`transition-all duration-500 ${on ? "translate-y-0 opacity-100" : "pointer-events-none h-0 -translate-y-2 overflow-hidden opacity-0"}`}>{children}</div>;
}
function Band({ title, text, tone }: { title: string; text: string; tone: "purple" | "coral" }) {
  const c = tone === "purple" ? "rgba(130,114,230" : "rgba(224,110,104";
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl px-4 py-2.5" style={{ background: `linear-gradient(90deg, ${c},0.18), ${c},0.04))`, border: `1px solid ${c},0.35)` }}>
      <span className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: `${c},1)` }}>{title}</span>
      <span className="text-sm text-white/75">{text}</span>
    </div>
  );
}

const RIGHT_NAME: Record<string, string> = {
  "invoice.decide": "Sign invoices, reminders, quotes", "message.draft": "Ask the AI for a client message", "export.accounting": "Export to accounting",
  "email.intake": "Turn an email into a request", "job.track": "Update a job (on the way, done)", "report.dictate": "Dictate a visit report",
  "technician.edit": "Edit a technician profile", "clients.view": "Open a client file", "direction.decide": "Management decisions",
};

