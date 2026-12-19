"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowRight, Bot, Building2, CircleDollarSign, FileSignature, FileText, Maximize2, MessageSquareText,
  Package, Play, Receipt, ShieldCheck, Snowflake, UserRound, Wrench,
} from "lucide-react";

/* The Brévane ontology, built step by step: one shared board of objects and links (the ground truth),
   fed by data sources from below, used by agents and screens from above, guarded by rights, signatures
   and a chained journal. Space / arrows / buttons advance the build. */

type Key = "Client" | "Machine" | "Contract" | "Visit" | "Part" | "Invoice" | "Payment" | "Warranty" | "Technician" | "Exchange";

const OBJ: Record<Key, { x: number; y: number; icon: typeof Bot; props: [string, string][] }> = {
  Client:     { x: 12, y: 30, icon: Building2,          props: [["Sites", "Paris · Lyon"], ["Segment", "Restaurant"], ["Health", "At risk 0.62"]] },
  Contract:   { x: 30, y: 12, icon: FileText,           props: [["Tier", "Confort"], ["Annual fee", "€1,480"], ["Renewal", "in 41 days"]] },
  Machine:    { x: 30, y: 52, icon: Snowflake,          props: [["Type", "Cold room"], ["Gas", "R449A · 6.2 kg"], ["Leak check", "due 03/2027"]] },
  Warranty:   { x: 12, y: 80, icon: ShieldCheck,        props: [["Part", "Compressor"], ["Months left", "9"], ["Claim", "€640"]] },
  Technician: { x: 54, y: 12, icon: Wrench,             props: [["Skills", "F-gas cat. 1"], ["Branch", "Lyon"], ["Today", "4 visits"]] },
  Visit:      { x: 54, y: 46, icon: UserRound,          props: [["Status", "On site"], ["Minutes", "72"], ["Outcome", "Resolved"]] },
  Exchange:   { x: 38, y: 84, icon: MessageSquareText,  props: [["Channel", "Voice call"], ["Intent", "New breakdown"], ["Names", "redacted"]] },
  Part:       { x: 72, y: 78, icon: Package,            props: [["Ref", "EV-220"], ["Van stock", "2 · Van 07"], ["Price", "€186"]] },
  Invoice:    { x: 78, y: 40, icon: Receipt,            props: [["Lines", "4"], ["Total", "€1,212 HT"], ["Status", "Awaiting signature"]] },
  Payment:    { x: 92, y: 14, icon: CircleDollarSign,   props: [["Due", "30 days"], ["Reminder", "Drafted"], ["Paid", "No"]] },
};

const LINKS: [Key, string, Key][] = [
  ["Client", "owns", "Machine"], ["Client", "signs", "Contract"], ["Contract", "covers", "Machine"], ["Machine", "is under", "Warranty"],
  ["Technician", "performs", "Visit"], ["Visit", "is on", "Machine"], ["Visit", "fits", "Part"], ["Visit", "produces", "Invoice"],
  ["Invoice", "is settled by", "Payment"], ["Client", "starts", "Exchange"], ["Exchange", "opens", "Visit"], ["Warranty", "refunds", "Part"],
];

const SOURCES = ["Sellsy CRM", "EBP · Lyon", "Sage accounting", "Equipment register", "Field app", "Paper slips", "Van stock", "Planning", "Client calls", "Client emails", "Weather"];

const ACTIONS: { label: string; who: string; path: Key[]; note: string }[] = [
  { label: "Book a visit", who: "Dispatch engine", path: ["Exchange", "Visit", "Technician"], note: "Skills, branch and planning checked. The client confirms before anyone moves." },
  { label: "Dictate a report", who: "Field agent", path: ["Visit", "Machine", "Part"], note: "A voice note becomes a structured report. The part is found in the nearest van." },
  { label: "Draft an invoice", who: "Billing engine", path: ["Visit", "Contract", "Invoice", "Warranty"], note: "Every euro computed from the contract and price list, warranty claim prepared." },
  { label: "Sign an invoice", who: "Back office", path: ["Invoice", "Payment"], note: "A human signs. From €5,000 a second, different person signs. One line goes in the journal." },
];

const AGENTS = [
  { name: "Reception", reads: "Exchange", writes: "Request" },
  { name: "Matcher", reads: "Client · Machine", writes: "Match" },
  { name: "Field", reads: "Visit", writes: "Visit report" },
  { name: "Collections", reads: "Invoice · Payment", writes: "Reminder draft" },
];
const ROLES: [string, string][] = [["Technician", "dictate, track jobs"], ["Planner", "dispatch, edit planning"], ["Back office", "sign, export"], ["Management", "decide, see all"]];
const SCREENS: [string, string][] = [["Client voice", "/client"], ["Technician", "/tech"], ["Dispatcher", "/techniciens"], ["Back office", "/admin"], ["Collections", "/collect"], ["Management", "/direction"]];

type Step = { title: string; body: string; enables: string; words: string[] };
const STEPS: Step[] = [
  { title: "Ground truth", body: "One board for Paris and Lyon. Two CRMs, two accounting tools and paper slips collapse into a single model of the business.", enables: "Everyone, human or agent, reads the same truth.", words: ["Ground truth", "Single source of truth"] },
  { title: "Objects", body: "Ten business objects, each with real properties: clients, machines, contracts, visits, parts, invoices, payments, warranties, technicians, exchanges.", enables: "The AI reasons on business objects, not on tables.", words: ["Business knowledge", "Digital twin"] },
  { title: "Links", body: "Twelve named links. A visit is on a machine, a contract covers it, a warranty refunds the part.", enables: "Follow a breakdown to the euro it costs, in one hop.", words: ["Knowledge graph", "Legible"] },
  { title: "Data sources", body: "Eleven sources feed the board from below and are reconciled: same client in Sellsy and EBP becomes one object, with provenance.", enables: "Every value can be traced back to its source.", words: ["Provenance", "Data fusion"] },
  { title: "Signed actions", body: "Nothing changes the board except an action. Each action has an owner, a rule and leaves a trace. Click one to play it.", enables: "Writes are deliberate, reviewable and reversible.", words: ["Decision-making", "Deterministic"] },
  { title: "Agents", body: "Four AI agents read the board and draft. Each may create exactly one object type, checked by the server on every write.", enables: "Automation without giving the keys away.", words: ["Agentic AI", "Least privilege"] },
  { title: "Roles and rights", body: "Four roles, rights enforced by the server, not the screen. A technician cannot sign, an agent cannot send.", enables: "The right person decides, and only them.", words: ["Role-based access", "Governance"] },
  { title: "Shadow mode", body: "A new agent runs in the shadow first: it proposes, a human decides, the gap is measured. Autonomy is earned category by category.", enables: "Trust the AI on evidence, not on faith.", words: ["Shadow mode", "Earned autonomy"] },
  { title: "Signature thresholds", body: "Under €5,000 one signature. From €5,000, a second, different person. Over €10,000, the court administrator decides. The client confirms before a technician moves.", enables: "Consequence matches responsibility.", words: ["Human in the loop", "Symbiotic"] },
  { title: "Chained journal", body: "Every action writes one line, hashed to the previous one. Nothing is deleted; a cancellation is a new line.", enables: "Who did what, when, on whose authority. Provable.", words: ["Traceability", "Tamper-evident"] },
  { title: "Screens on top", body: "Six screens use the same board: the client speaks, the technician dictates, the back office signs, management decides.", enables: "One model, every role, end to end.", words: ["Value creation", "Operational AI"] },
];

const ALL_WORDS = ["Ground truth", "Business knowledge", "Knowledge graph", "Provenance", "Deterministic", "Agentic AI", "Governance", "Shadow mode", "Human in the loop", "Traceability", "Value creation", "Legible", "Symbiotic"];

export default function OntologyPage() {
  const [s, setS] = useState(0); // 0 = intro, 1..STEPS.length
  const [hover, setHover] = useState<Key | null>(null);
  const [act, setAct] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const N = STEPS.length;
  const next = useCallback(() => setS((v) => Math.min(N, v + 1)), [N]);
  const prev = useCallback(() => setS((v) => Math.max(0, v - 1)), []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); next(); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); prev(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [next, prev]);
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), 900); return () => clearInterval(t); }, []);
  useEffect(() => { if (s !== 5) setAct(null); }, [s]);

  const on = (n: number) => s >= n;
  const step = s > 0 ? STEPS[s - 1] : null;
  const action = act !== null ? ACTIONS[act] : null;
  const actLit = action ? action.path.slice(0, (tick % (action.path.length + 1)) + 1) : [];
  const lit = useMemo(() => {
    if (actLit.length) return new Set<Key>(actLit);
    if (hover) return new Set<Key>([hover, ...LINKS.filter((l) => l[0] === hover || l[2] === hover).flatMap((l) => [l[0], l[2]])]);
    return null;
  }, [hover, actLit.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const full = () => document.documentElement.requestFullscreen?.();

  return (
    <div className="relative min-h-[calc(100dvh-56px)] overflow-hidden text-white" style={{ background: "radial-gradient(1100px 620px at 50% 46%, #1b1740 0%, #0b0b14 58%, #07070c 100%)" }}>
      {/* header row */}
      <div className="relative z-20 flex items-center justify-between px-6 pt-5 sm:px-10">
        <div className="text-[22px] tracking-tight"><span className="font-light text-white/70">The</span><span className="font-semibold">Ontology</span></div>
        <div className="flex items-center gap-2 text-xs text-white/50"><span className="h-1.5 w-1.5 rounded-full bg-[#8f86fb]" /> Brévane · Paris + Lyon</div>
      </div>

      <div className="relative z-10 grid min-h-[calc(100dvh-140px)] grid-cols-1 lg:grid-cols-[1fr_300px]">
        {/* stage */}
        <div className="relative flex flex-col items-center justify-center px-4" onClick={(e) => { if ((e.target as HTMLElement).closest("button,a")) return; if (s === 0) next(); }}>
          {s === 0 && <Intro onStart={next} />}

          {s > 0 && (
            <div className="relative w-full max-w-[940px]" style={{ perspective: "1400px" }}>
              {/* layers above the board */}
              <div className="mb-3 grid gap-2">
                <Fade show={on(11)}>
                  <Panel title="Screens">
                    {SCREENS.map(([n, h]) => <Link key={h} href={h} className="rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/80 hover:border-[#8f86fb]">{n}</Link>)}
                  </Panel>
                </Fade>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Fade show={on(8)}><Mini title="Shadow mode" tone="#45a6f2" lines={["Agent proposes · human decides", "Replayed on 28,347 Paris invoices: 97.8% match", "Autonomy unlocked per category"]} /></Fade>
                  <Fade show={on(9)}><Mini title="Signature thresholds" tone="#f0b429" lines={["< €5,000 · one signature", "≥ €5,000 · a second, different person", "Over €10,000 · court administrator"]} /></Fade>
                  <Fade show={on(10)}><Mini title="Chained journal" tone="#34d399" lines={[`#${4812 + (tick % 9)} sign invoice · a91f…`, `#${4811 + (tick % 9)} draft report · 3c07…`, "prev-hash → hash · append-only"]} mono /></Fade>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Fade show={on(6)}>
                    <Panel title="Agents · draft only">
                      {AGENTS.map((a) => <span key={a.name} className="flex items-center gap-1 rounded-md border border-[#8f86fb]/40 bg-[#8f86fb]/10 px-2 py-1 text-[11px]"><Bot size={11} className="text-[#b1aaff]" />{a.name}<span className="text-white/40">→ {a.writes}</span></span>)}
                    </Panel>
                  </Fade>
                  <Fade show={on(7)}>
                    <Panel title="Roles · rights checked by the server">
                      {ROLES.map(([r, d]) => <span key={r} className="rounded-md border border-white/15 px-2 py-1 text-[11px]"><b className="font-medium">{r}</b> <span className="text-white/45">{d}</span></span>)}
                    </Panel>
                  </Fade>
                </div>
              </div>

              {/* the board */}
              <div className="relative mx-auto transition-transform duration-1000" style={{ transform: `rotateX(${s >= 6 ? 48 : 52}deg)`, transformStyle: "preserve-3d", transformOrigin: "50% 60%" }}>
                <div className="relative aspect-[2.3/1] w-full rounded-[18px] border border-white/15" style={{ transformStyle: "preserve-3d", background: "linear-gradient(180deg,#1a1830 0%,#12111f 100%)", boxShadow: "0 60px 120px -30px rgba(90,78,230,0.45), inset 0 0 0 1px rgba(255,255,255,0.04)" }}>
                  <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <defs><pattern id="g" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.15" /></pattern></defs>
                    <rect width="100" height="100" fill="url(#g)" />
                    {on(3) && LINKS.map(([a, , b], i) => {
                      const A = OBJ[a], B = OBJ[b];
                      const hit = !lit || (lit.has(a) && lit.has(b));
                      return <line key={i} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={hit && lit ? "#b1aaff" : "rgba(255,255,255,0.35)"} strokeWidth={hit && lit ? 0.45 : 0.22} strokeDasharray="0.9 0.7" vectorEffect="non-scaling-stroke" opacity={hit ? 1 : 0.15} className="ont-dash" />;
                    })}
                    {on(6) && LINKS.map(([a, , b], i) => (
                      <circle key={"p" + i} r="0.7" fill="#b1aaff">
                        <animate attributeName="cx" values={`${OBJ[a].x};${OBJ[b].x}`} dur={`${2.2 + (i % 4) * 0.6}s`} repeatCount="indefinite" />
                        <animate attributeName="cy" values={`${OBJ[a].y};${OBJ[b].y}`} dur={`${2.2 + (i % 4) * 0.6}s`} repeatCount="indefinite" />
                      </circle>
                    ))}
                  </svg>
                  {on(3) && LINKS.map(([a, v, b]) => {
                    const A = OBJ[a], B = OBJ[b];
                    const hit = !lit || (lit.has(a) && lit.has(b));
                    return <span key={a + v + b} className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[10px] italic text-white/55 transition-opacity" style={{ left: `${(A.x + B.x) / 2}%`, top: `${(A.y + B.y) / 2}%`, opacity: hit ? 1 : 0.15 }}>{v}</span>;
                  })}
                  {(Object.keys(OBJ) as Key[]).map((k, i) => {
                    const o = OBJ[k]; const I = o.icon;
                    const hit = !lit || lit.has(k);
                    return (
                      <div key={k} className="absolute" style={{ left: `${o.x}%`, top: `${o.y}%`, transform: "translate(-50%,-80%)", transformStyle: "preserve-3d" }}>
                        <button
                          onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)}
                          className="flex flex-col items-center gap-1 transition-all duration-700"
                          style={{ transform: `rotateX(-${s >= 6 ? 48 : 52}deg)`, transformOrigin: "50% 100%", opacity: on(2) ? (hit ? 1 : 0.25) : 0, transitionDelay: on(2) ? `${i * 70}ms` : "0ms" }}
                        >
                          <span className={`grid h-12 w-12 place-items-center rounded-xl border bg-[#191733] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.8)] ${lit?.has(k) ? "border-[#b1aaff] shadow-[0_0_24px_rgba(143,134,251,0.6)]" : "border-white/25"}`}>
                            <I size={22} className="text-white/90" strokeWidth={1.6} />
                          </span>
                          <span className="rounded border border-white/20 bg-black/60 px-2 py-[2px] text-[12px] font-medium text-white">{k}</span>
                        </button>
                        {hover === k && (
                          <div className="absolute left-1/2 top-0 z-30 w-48 -translate-x-1/2 -translate-y-[115%] rounded-lg border border-white/15 bg-[#0e0d1c]/95 p-2.5 text-left shadow-2xl" style={{ transform: `translate(-50%,-115%) rotateX(-${s >= 6 ? 48 : 52}deg)` }}>
                            <div className="mb-1 text-[11px] font-semibold">{k} <span className="font-normal text-white/40">· example</span></div>
                            {o.props.map(([p, v]) => <div key={p} className="flex justify-between text-[10px]"><span className="text-white/45">{p}</span><span className="text-white/85">{v}</span></div>)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div className="absolute bottom-0 left-0 right-0 translate-y-full border-t border-white/10 bg-[#100f1d] py-1 text-center text-[10px] tracking-[0.3em] text-white/40">GROUND TRUTH</div>
                </div>
              </div>

              {/* sources below */}
              <Fade show={on(4)}>
                <div className="relative mx-auto mt-8 max-w-[640px]">
                  <div className="absolute -top-8 left-1/2 flex -translate-x-1/2 gap-10">{[0, 1, 2, 3].map((i) => <span key={i} className="h-7 border-l border-dashed border-white/30" />)}</div>
                  <Panel title="Data sources" center>
                    {SOURCES.map((x) => <span key={x} className="rounded-md border border-white/15 bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/75">{x}</span>)}
                  </Panel>
                </div>
              </Fade>

              {/* actions */}
              {s === 5 && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {ACTIONS.map((a, i) => (
                    <button key={a.label} onClick={() => { setAct(act === i ? null : i); setTick(0); }} className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs ${act === i ? "border-[#b1aaff] bg-[#8f86fb]/25" : "border-white/20 hover:bg-white/5"}`}>
                      <Play size={11} /> {a.label}
                    </button>
                  ))}
                  {action && <div className="w-full text-center text-xs text-white/65"><FileSignature size={12} className="mr-1 inline text-[#b1aaff]" /><b className="text-white">{action.who}</b> · {action.note}</div>}
                </div>
              )}
            </div>
          )}

          {/* caption */}
          {step && (
            <div key={s} className="ont-rise mt-6 w-full max-w-[760px] pb-16 text-center">
              <div className="text-[11px] uppercase tracking-[0.25em] text-[#b1aaff]">Step {s} of {N}</div>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{step.title}</h2>
              <p className="mx-auto mt-2 max-w-[620px] text-[15px] leading-relaxed text-white/65">{step.body}</p>
              <p className="mt-2 text-sm text-white"><span className="text-white/45">What it enables · </span>{step.enables}</p>
            </div>
          )}
        </div>

        {/* buzzword column */}
        <aside className="hidden flex-col items-end justify-center gap-1 pr-10 lg:flex">
          {(step ? [...step.words, ...ALL_WORDS.filter((w) => !step.words.includes(w))] : ALL_WORDS).map((w, i) => {
            const hot = step?.words.includes(w);
            return <div key={w} className={`text-right transition-all duration-500 ${hot ? "text-[30px] font-semibold leading-tight text-white" : "text-[15px] text-white/35"}`} style={hot ? { textShadow: "0 0 30px rgba(143,134,251,0.6)" } : { transitionDelay: `${i * 20}ms` }}>{w}</div>;
          })}
        </aside>
      </div>

      {/* controls */}
      <div className="absolute bottom-5 right-6 z-20 flex gap-2 sm:right-10">
        <Ctrl onClick={prev} disabled={s === 0} label="Previous step"><ArrowLeft size={15} /></Ctrl>
        <Ctrl onClick={next} disabled={s === N} label="Next step"><ArrowRight size={15} /></Ctrl>
        <Ctrl onClick={full} label="Full screen"><Maximize2 size={14} /></Ctrl>
      </div>
      <div className="absolute bottom-6 left-6 z-20 flex items-center gap-1.5 sm:left-10">
        {Array.from({ length: N }, (_, i) => <button key={i} aria-label={`Go to step ${i + 1}`} onClick={() => setS(i + 1)} className={`h-1.5 rounded-full transition-all ${s === i + 1 ? "w-6 bg-[#b1aaff]" : s > i ? "w-1.5 bg-white/60" : "w-1.5 bg-white/20"}`} />)}
        <Link href="/ontology/detail" className="ml-4 text-[11px] text-white/40 hover:text-white/80">Detailed view</Link>
      </div>

      <style>{`
        @keyframes ontRise { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
        .ont-rise { animation: ontRise .6s ease both }
        @keyframes ontDash { to { stroke-dashoffset: -16 } }
        .ont-dash { animation: ontDash 6s linear infinite }
        @keyframes ontSpin { to { transform: rotate(360deg) } }
      `}</style>
    </div>
  );
}

function Intro({ onStart }: { onStart: () => void }) {
  // a small constellation drawn from the ten objects
  const pts = Array.from({ length: 46 }, (_, i) => { const a = i * 2.39996, r = 8 + 72 * Math.sqrt((i + 0.5) / 46); return [100 + r * Math.cos(a), 100 + r * Math.sin(a) * 0.92]; });
  return (
    <button onClick={onStart} className="flex flex-col items-center">
      <div className="relative h-[220px] w-[220px]">
        <div className="absolute inset-0 rounded-full blur-2xl" style={{ background: "radial-gradient(closest-side, rgba(112,101,241,0.55), transparent)" }} />
        <svg viewBox="0 0 200 200" className="relative h-full w-full" style={{ animation: "ontSpin 60s linear infinite" }}>
          {pts.map(([x, y], i) => i % 3 === 0 && pts[i + 4] ? <line key={"l" + i} x1={x} y1={y} x2={pts[i + 4][0]} y2={pts[i + 4][1]} stroke="rgba(255,255,255,0.18)" strokeWidth="0.5" /> : null)}
          {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 2.2 : 1.2} fill="white" opacity={i % 5 === 0 ? 0.95 : 0.6} />)}
        </svg>
      </div>
      <div className="mt-6 text-lg text-white/70"><b className="font-semibold text-white">Space</b> to build<br />the ontology</div>
    </button>
  );
}

function Fade({ show, children }: { show: boolean; children: React.ReactNode }) {
  return <div className={`transition-all duration-700 ${show ? "max-h-[400px] translate-y-0 opacity-100" : "pointer-events-none max-h-0 -translate-y-2 overflow-hidden opacity-0"}`}>{children}</div>;
}
function Panel({ title, children, center }: { title: string; children: React.ReactNode; center?: boolean }) {
  return (
    <div className="rounded-xl border border-white/12 bg-white/[0.035] px-3 py-2 backdrop-blur" style={{ borderColor: "rgba(255,255,255,0.12)" }}>
      <div className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-white/80 ${center ? "justify-center" : ""}`}><span className="h-1.5 w-1.5 rounded-full bg-[#8f86fb]" />{title}</div>
      <div className={`flex flex-wrap gap-1.5 ${center ? "justify-center" : ""}`}>{children}</div>
    </div>
  );
}
function Mini({ title, lines, tone, mono }: { title: string; lines: string[]; tone: string; mono?: boolean }) {
  return (
    <div className="h-full rounded-xl border bg-white/[0.035] px-3 py-2" style={{ borderColor: tone + "55" }}>
      <div className="mb-1 text-[11px] font-semibold" style={{ color: tone }}>{title}</div>
      {lines.map((l) => <div key={l} className={`text-[10.5px] leading-snug text-white/70 ${mono ? "font-mono" : ""}`}>{l}</div>)}
    </div>
  );
}
function Ctrl({ onClick, disabled, label, children }: { onClick: () => void; disabled?: boolean; label: string; children: React.ReactNode }) {
  return <button aria-label={label} onClick={onClick} disabled={disabled} className="grid h-9 w-9 place-items-center border border-white/30 text-white hover:bg-white/10 disabled:opacity-30">{children}</button>;
}
