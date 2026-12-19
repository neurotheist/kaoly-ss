"use client";

import { useEffect, useMemo, useState } from "react";
import { Bot, Cpu, Network, Play, ShieldCheck, User, Workflow } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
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
  AI: { icon: Bot, cls: "bg-violet-100 text-violet-800", ring: "#7c3aed", text: "AI: drafts and proposes only" },
  Code: { icon: Cpu, cls: "bg-sky-100 text-sky-800", ring: "#0284c7", text: "Code: fixed rules, same answer every time" },
  Human: { icon: User, cls: "bg-emerald-100 text-emerald-800", ring: "#059669", text: "Human: decides and signs" },
};
const num = (n: number) => n.toLocaleString("en-GB");
const ROLE_NAME: Record<string, string> = { technician: "Technician", backoffice: "Back office", planner: "Planner", management: "Management" };

export default function Ontology() {
  const d = usePoll<Data>("/api/ontology", 15000);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string[] | null>(null);
  const [act, setAct] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [agents, setAgents] = useState(false);
  const action = ACTIONS.find((a) => a.key === act) ?? null;
  const cur = action?.steps[step] ?? null;

  useEffect(() => {
    if (!action) return;
    const t = setInterval(() => setStep((s) => (s + 1) % action.steps.length), 2200);
    return () => clearInterval(t);
  }, [action]);

  const lit = useMemo(() => new Set(cur ? cur.on : focus ?? (hover ? [hover, ...LINKS.filter((l) => l[0] === hover || l[2] === hover).flatMap((l) => [l[0], l[2]])] : [])), [cur, focus, hover]);
  const byKey = Object.fromEntries((d?.objects ?? []).map((o) => [o.key, o]));
  const info = byKey[hover ?? cur?.on[0] ?? "Client"];
  const dim = lit.size > 0;

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-800">
      <PageHeader icon={Network} title="How Brévane fits together" sub="One model of the business, Paris and Lyon. Every object is real data; every write is signed or logged." />
      <div className="mx-auto max-w-7xl space-y-4 p-3 sm:p-5">
        {/* who acts banner + actions */}
        <div className="flex flex-wrap items-center gap-2">
          {ACTIONS.map((a) => (
            <button key={a.key} onClick={() => { setAct(act === a.key ? null : a.key); setStep(0); setAgents(false); }}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm ring-1 ${act === a.key ? "bg-sky-600 text-white ring-sky-600" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}><Play size={13} /> {a.label}</button>
          ))}
          <button onClick={() => { setAgents(!agents); setAct(null); }} className={`ml-auto flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm ring-1 ${agents ? "bg-violet-600 text-white ring-violet-600" : "bg-white text-slate-700 ring-slate-200"}`}><Workflow size={14} /> Agents</button>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Who is acting</span>
          {cur ? (
            <>
              {(() => { const W = WHO[cur.who]; const I = W.icon; return <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium ${W.cls}`}><I size={14} /> {cur.who}</span>; })()}
              <span className="text-sm text-slate-800"><b>{cur.actor}</b> {cur.does}</span>
              <span className="ml-auto text-xs text-slate-500">step {step + 1} of {action!.steps.length}</span>
            </>
          ) : (
            <span className="flex flex-wrap gap-2 text-sm text-slate-600">{(["AI", "Code", "Human"] as const).map((k) => { const W = WHO[k]; const I = W.icon; return <span key={k} className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ${W.cls}`}><I size={13} /> {W.text}</span>; })} <span className="self-center text-slate-500">Pick an action above to watch it run.</span></span>
          )}
        </div>

        {agents ? <Agents perms={d?.permissions ?? []} /> : (
          <div className="grid gap-4 lg:grid-cols-[200px_1fr_200px]">
            {/* sources */}
            <aside className="space-y-1.5">
              <div className="px-1 text-xs font-medium uppercase tracking-wide text-slate-500">Where the data comes from</div>
              {SOURCES.map(([s, to]) => (
                <button key={s} onMouseEnter={() => setFocus(to)} onMouseLeave={() => setFocus(null)} className={`block w-full rounded-xl bg-white px-3 py-2 text-left text-xs ring-1 transition ${focus === to ? "ring-sky-400" : "ring-slate-200"}`}>
                  {s}{s === "Client emails" && d ? ` (${num(d.sources.emails)})` : ""}<span className="block text-[10px] text-slate-500">→ {to.join(", ")}</span>
                </button>
              ))}
            </aside>

            {/* the map */}
            <div className="rounded-3xl bg-white p-2 ring-1 ring-slate-200">
              <svg viewBox="0 0 1000 690" className="h-auto w-full" role="img" aria-label="Map of objects and their relations">
                {LINKS.map(([a, v, b]) => {
                  const [x1, y1] = POS[a], [x2, y2] = POS[b];
                  const on = !dim || (lit.has(a) && lit.has(b));
                  return (
                    <g key={a + v + b} opacity={on ? 1 : 0.15}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={on && dim ? "#0284c7" : "#cbd5e1"} strokeWidth={on && dim ? 2 : 1.5} />
                      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 4} textAnchor="middle" fontSize="11" fill="#64748b" style={{ paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}>{v}</text>
                    </g>
                  );
                })}
                {Object.entries(POS).map(([k, [x, y]]) => {
                  const o = byKey[k];
                  const on = !dim || lit.has(k);
                  const w = Math.max(96, k.length * 8.5 + 24);
                  const ring = cur && cur.on.includes(k) ? WHO[cur.who].ring : on && dim ? "#0284c7" : "#cbd5e1";
                  return (
                    <g key={k} transform={`translate(${x - w / 2},${y - 22})`} opacity={on ? 1 : 0.3} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)} style={{ cursor: "pointer" }}>
                      <rect width={w} height={44} rx={22} fill="white" stroke={ring} strokeWidth={cur && cur.on.includes(k) ? 3 : 1.5} />
                      {cur && cur.on.includes(k) && <rect width={w} height={44} rx={22} fill="none" stroke={ring} strokeWidth={2}><animate attributeName="stroke-opacity" values="0.8;0;0.8" dur="1.4s" repeatCount="indefinite" /></rect>}
                      <text x={w / 2} y={19} textAnchor="middle" fontSize="13" fontWeight={600} fill="#0f172a">{k}</text>
                      <text x={w / 2} y={34} textAnchor="middle" fontSize="11" fill="#64748b">{o ? `${num(o.count)}${o.liveObj ? " live" : ""}` : "…"}</text>
                    </g>
                  );
                })}
              </svg>
              {info && (
                <div className="mx-2 mb-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-baseline gap-x-3"><b className="text-slate-900">{info.key}</b><span className="text-slate-500">{num(info.count)} {info.liveObj ? "created live in this demo" : "in the data"} · from {info.src}</span></div>
                  <div className="mt-1 text-slate-600">Properties: {info.props.join(" · ")}</div>
                  <div className="mt-0.5 text-xs text-slate-500">Example: {info.example}</div>
                </div>
              )}
            </div>

            {/* screens */}
            <aside className="space-y-1.5">
              <div className="px-1 text-xs font-medium uppercase tracking-wide text-slate-500">Who uses it</div>
              {SCREENS.map(([s, href, reads]) => (
                <a key={s} href={href} onMouseEnter={() => setFocus(reads)} onMouseLeave={() => setFocus(null)} className={`block rounded-xl bg-white px-3 py-2 text-xs ring-1 transition ${focus === reads ? "ring-sky-400" : "ring-slate-200"}`}>
                  <b className="text-slate-800">{s}</b><span className="block text-[10px] text-slate-500">reads {reads.join(", ")}</span>
                </a>
              ))}
            </aside>
          </div>
        )}

        {/* governance */}
        <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><ShieldCheck size={16} className="text-emerald-600" /> The rules, enforced by the server</div>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            <ul className="space-y-1.5 text-sm text-slate-700">
              <li>• The AI only drafts. Each agent may create one kind of object, nothing else (checked on every write).</li>
              <li>• Names and phone numbers are removed before the AI reads anything.</li>
              <li>• A person signs every invoice, reminder, quote and offer. Above the threshold, a second person signs too.</li>
              <li>• Each role sees and does only its own work; a refused action is itself logged.</li>
              <li>• Nothing is deleted: a cancellation is archived, every write leaves a journal line.</li>
            </ul>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="text-left text-slate-500"><th className="py-1 font-normal">Right</th>{Object.keys(ROLE_NAME).map((r) => <th key={r} className="px-1 py-1 text-center font-normal">{ROLE_NAME[r]}</th>)}</tr></thead>
                <tbody>
                  {Object.entries(d?.rights ?? {}).map(([k, roles]) => (
                    <tr key={k} className="border-t border-slate-100"><td className="py-1 text-slate-700">{RIGHT_NAME[k] ?? k}</td>
                      {Object.keys(ROLE_NAME).map((r) => <td key={r} className="text-center">{roles.includes(r) ? <span className="text-emerald-600">●</span> : <span className="text-slate-300">·</span>}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

const RIGHT_NAME: Record<string, string> = {
  "invoice.decide": "Sign invoices, reminders, quotes", "message.draft": "Ask the AI for a client message", "export.accounting": "Export to accounting",
  "email.intake": "Turn an email into a request", "job.track": "Update a job (on the way, done)", "report.dictate": "Dictate a visit report",
  "technician.edit": "Edit a technician profile", "clients.view": "Open a client file", "direction.decide": "Management decisions",
};

function Agents({ perms }: { perms: Perm[] }) {
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <div className="mb-2 text-sm text-slate-600">Each agent works in its own lane: it reads only what is listed and may create only its own object. Anything else is refused by the gatekeeper.</div>
      <div className="space-y-1.5">
        {perms.map((p, i) => {
          const W = WHO[p.kind]; const I = W.icon;
          return (
            <div key={p.actor} className="grid grid-cols-[minmax(150px,220px)_1fr_auto] items-center gap-3 rounded-xl bg-slate-50 px-3 py-2">
              <span className="flex items-center gap-2 text-sm"><span className={`grid h-6 w-6 place-items-center rounded-full ${W.cls}`}><I size={13} /></span><b className="truncate text-slate-800">{p.actor.replace(/ \((AI|code|human)\)/, "").replace("Technicien", "Technician")}</b></span>
              <div className="relative h-6 overflow-hidden">
                <div className="absolute inset-y-1/2 left-0 right-0 h-px bg-slate-200" />
                <span className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full" style={{ background: W.ring, animation: `lane 2.6s ${(i % 6) * 0.35}s ease-in-out infinite` }} />
                <span className="absolute left-0 top-0 z-10 truncate bg-slate-50 pr-2 text-[11px] leading-6 text-slate-500" style={{ maxWidth: "70%" }}>reads {p.reads}</span>
              </div>
              <span className="flex flex-wrap justify-end gap-1">{p.creates.map((c) => <span key={c} className="rounded-full bg-white px-2 py-0.5 text-[11px] text-slate-700 ring-1 ring-slate-200">{c}</span>)}</span>
            </div>
          );
        })}
      </div>
      <style>{`@keyframes lane { 0% { left: 0%; opacity: 0 } 15% { opacity: 1 } 85% { opacity: 1 } 100% { left: 98%; opacity: 0 } }`}</style>
    </div>
  );
}
