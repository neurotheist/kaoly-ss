"use client";

import { useEffect, useState } from "react";
import { Bot, Check, CheckCircle2, CircleDashed, Code2, Database, FileText, Loader2, Lock, Phone, RotateCcw, ShieldCheck, Smartphone, Sparkles, User, XCircle, Snowflake } from "lucide-react";
import { post, usePoll } from "@/lib/useApi";
import { Decide, sendDecision } from "@/components/Decide";
import type { AuditEvent, Job, Step } from "@/lib/store";
import type { InvoiceDraft, Match, Offer, Request, VisitReport } from "@/lib/ontology";
import { en } from "@/lib/en";

type Meta = {
  model: string; store: string; aiConfigured: boolean;
  merge: { clients: Record<string, number>; lyon_machine_linking: Record<string, number>; totals: Record<string, number> };
  permissions: Record<string, { creates: string[]; reads: string; ai: boolean }>;
};

const STATUS: Record<string, { label: string; cls: string }> = {
  processing: { label: "AI processing", cls: "bg-sky-500/15 text-sky-300" },
  awaiting_client: { label: "Waiting for client", cls: "bg-amber-500/15 text-amber-300" },
  dispatched: { label: "Confirmed · dispatched", cls: "bg-emerald-500/15 text-emerald-300" },
  awaiting_approval: { label: "Needs approval", cls: "bg-amber-500/15 text-amber-300" },
  approved: { label: "Approved", cls: "bg-emerald-500/15 text-emerald-300" },
  rejected: { label: "Rejected", cls: "bg-red-500/15 text-red-300" },
  failed: { label: "Failed", cls: "bg-red-500/15 text-red-300" },
  confirmed: { label: "Confirmed", cls: "bg-emerald-500/15 text-emerald-300" },
};
const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR" });

export default function Console() {
  const [tab, setTab] = useState<"live" | "agents" | "data">("live");
  const jobs = usePoll<Job[]>("/api/jobs", 1000) ?? [];
  const meta = usePoll<Meta>("/api/meta", 600000);
  const recovered = usePoll<{ signed_eur: number }>("/api/actions", 2000);
  const [sel, setSel] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const [origin, setOrigin] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read host on mount
  useEffect(() => setOrigin(window.location.host), []);

  const newest = jobs[0]?.id;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- auto-follow the newest job for the live demo
    if (follow && newest) setSel(newest);
  }, [newest, follow]);
  const job = jobs.find((j) => j.id === sel) ?? null;

  return (
    <div className="flex min-h-dvh flex-col bg-night text-slate-200">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-3 py-3 sm:gap-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-500"><Snowflake size={16} className="text-white" /></span>
          <div>
            <div className="text-sm font-semibold text-white">Brévane Cockpit · Big screen</div>
            <div className="text-[11px] text-slate-400">Paris + Lyon together · every AI step traced</div>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto rounded-lg bg-white/5 p-1 text-sm lg:ml-4">
          {([["live", "Live"], ["agents", "Agents and permissions"], ["data", "Unified data"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 ${tab === k ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"}`}>{l}</button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-xs text-slate-400">
          <span className="hidden items-center gap-1.5 md:flex"><Smartphone size={14} /> {origin}/tech · {origin}/client</span>
          <span className={`flex items-center gap-1.5 ${meta?.aiConfigured ? "text-emerald-400" : "text-red-400"}`}><span className="h-2 w-2 rounded-full bg-current" /> {meta?.model ?? "…"}</span>
        </div>
      </header>

      {tab === "live" && <Chain jobs={jobs} recovered={recovered?.signed_eur ?? 0} />}
      {tab === "live" && (
        <div className="grid flex-1 grid-cols-12 gap-4 p-3 sm:p-4">
          {/* feed */}
          <aside className="col-span-12 max-h-64 space-y-2 overflow-y-auto lg:col-span-3 lg:max-h-none">
            <div className="flex items-center justify-between px-1 text-xs text-slate-400">
              <span>Incoming · live</span>
              <span className="flex gap-2">
                <label className="flex items-center gap-1"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> follow</label>
                <button title="Archive the demo (nothing is deleted)" onClick={() => post("/api/reset", {})}><RotateCcw size={13} /></button>
              </span>
            </div>
            {jobs.length === 0 && <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500">Waiting for a call or a dictation…</div>}
            {jobs.map((j) => (
              <button key={j.id} onClick={() => { setSel(j.id); setFollow(false); }} className={`w-full rounded-xl border p-3 text-left transition ${j.id === sel ? "border-sky-500/60 bg-sky-500/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}>
                <div className="flex items-center gap-2 text-xs">
                  {j.kind === "client_request" ? <Phone size={13} className="text-amber-300" /> : <User size={13} className="text-sky-300" />}
                  <span className="text-slate-400">{j.kind === "client_request" ? "Client request" : "Technician report"}</span>
                  <span className="ml-auto text-slate-500">{new Date(j.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <div className="mt-1 truncate text-sm font-medium text-white">{j.clientName ?? "Identifying client…"}</div>
                <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] ${STATUS[j.status]?.cls}`}>{STATUS[j.status]?.label}</span>
              </button>
            ))}
          </aside>

          {/* pipeline */}
          <main className="col-span-12 rounded-2xl lg:col-span-5 border border-white/10 bg-white/[0.03] p-5">
            {!job ? (
              <Empty />
            ) : (
              <>
                <div className="mb-4">
                  <div className="text-xs text-slate-400">{job.id} · {job.kind === "client_request" ? "Client voice request" : "Technician voice report"}</div>
                  {job.call ? (
                    <div className="mt-2 space-y-1.5 rounded-xl bg-black/30 p-3 text-[14px] leading-relaxed">
                      <div className="text-[11px] uppercase tracking-wide text-emerald-300">📞 Appel en direct · agent d&apos;accueil</div>
                      {job.call.map((t, i) => (
                        <div key={i} className={t.who === "ai" ? "text-sky-200" : "italic text-slate-100"}><b className="not-italic text-slate-400">{t.who === "ai" ? "Assistant" : "Client"} :</b> {t.text}</div>
                      ))}
                    </div>
                  ) : (
                    <blockquote className="mt-2 rounded-xl bg-black/30 p-3 text-[15px] italic leading-relaxed text-slate-100">“{job.transcript}”</blockquote>
                  )}
                </div>
                <ol className="space-y-2">
                  {job.steps.map((s, i) => <StepRow key={s.key} s={s} i={i} job={job} />)}
                </ol>
              </>
            )}
          </main>

          {/* outputs */}
          <section className="col-span-12 space-y-4 overflow-y-auto lg:col-span-4">
            {job ? <Outputs job={job} /> : null}
          </section>
        </div>
      )}

      {tab === "agents" && meta && <Agents meta={meta} jobs={jobs} />}
      {tab === "data" && meta && <DataTab meta={meta} />}
    </div>
  );
}

function Empty() {
  return (
    <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
      <Smartphone size={40} className="text-slate-600" />
      <p className="mt-3 max-w-xs text-sm">Send a voice note from <b className="text-slate-300">/tech</b> or <b className="text-slate-300">/client</b> on a phone. Each AI step lights up here in real time.</p>
    </div>
  );
}

function StepRow({ s, i, job }: { s: Step; i: number; job: Job }) {
  const icon =
    s.status === "done" ? <CheckCircle2 size={18} className="text-emerald-400" /> :
    s.status === "running" ? <Loader2 size={18} className="animate-spin text-sky-400" /> :
    s.status === "blocked" ? <XCircle size={18} className="text-red-400" /> : <CircleDashed size={18} className="text-slate-600" />;
  const ai = s.actor.includes("(AI)");
  const human = s.actor.includes("human") || s.actor === "Client";
  return (
    <li className={`rounded-xl border p-3 transition ${s.status === "running" ? "border-sky-500/50 bg-sky-500/5" : s.status === "done" ? "border-white/10 bg-white/[0.02]" : "border-white/5"}`}>
      <div className="flex items-center gap-3">
        {icon}
        <div className="min-w-0 flex-1">
          <div className={`text-sm ${s.status === "pending" ? "text-slate-500" : "text-white"}`}>{i + 1}. {s.label}</div>
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            {ai ? <Bot size={11} className="text-violet-300" /> : human ? <User size={11} className="text-amber-300" /> : <Code2 size={11} className="text-slate-400" />}
            {s.actor}{s.ms !== undefined ? ` · ${(s.ms / 1000).toFixed(1)} s` : ""}
          </div>
        </div>
      </div>
      {s.status === "done" && <StepDetail s={s} job={job} />}
      {s.status === "blocked" && s.output ? <div className="mt-2 text-xs text-red-300">{JSON.stringify(s.output)}</div> : null}
    </li>
  );
}

function StepDetail({ s, job }: { s: Step; job: Job }) {
  const o = s.output as Record<string, unknown>;
  const box = (c: React.ReactNode) => <div className="mt-2 ml-8 rounded-lg bg-black/25 p-2.5 text-xs leading-relaxed text-slate-300">{c}</div>;
  if (s.key === "redact") {
    const r = o as { redacted: string; replaced: { token: string; kind: string }[] };
    return box(<>{r.replaced.length ? <>Replaced {r.replaced.map((x) => `${x.kind} → ${x.token}`).join(", ")}. The AI never sees the original.</> : "No personal data detected."}</>);
  }
  if (s.key === "understand" && job.kind === "client_request") {
    const r = o as unknown as Request;
    return box(<><b className="text-white">{r.summary}</b><br />Machine: {r.machine_hint} · Priority <b className={r.priority === "P1" ? "text-red-300" : "text-amber-300"}>{r.priority}</b> ({r.urgency_reason})</>);
  }
  if (s.key === "understand") {
    const r = o as unknown as VisitReport;
    return box(<><b className="text-white">{r.work_done}</b><br />Parts: {r.parts.map((p) => `${p.qty}× ${p.ref_or_label}`).join(", ") || "none"} · {r.minutes_on_site} min · outcome <b>{r.outcome}</b></>);
  }
  if (s.key === "match") {
    const m = o as unknown as Match & { client: { name: string; branches: string[]; source_ids: string[] } | null; machine: { type: string; location: string; brand: string; refrigerant: string } | null };
    return box(<>
      {m.client ? <><b className="text-white">{m.client.name}</b> · {m.client.branches.join(" + ")} · source IDs {m.client.source_ids.join(", ")}<br /></> : "No client matched. "}
      {m.machine ? <>{m.machine.type}, {m.machine.location} · {m.machine.brand} · {m.machine.refrigerant}<br /></> : null}
      <span className={m.confidence >= 0.8 ? "text-emerald-300" : "text-amber-300"}>Confidence {(m.confidence * 100).toFixed(0)}%</span> · {m.reasoning}
    </>);
  }
  if (s.key === "contract") {
    const c = o as { tier: string | null; coverage: string; response_promise: string; proposed_slot: string };
    return box(<>{c.tier ? `Contract ${c.tier}` : "No contract"}: {c.coverage}. Guaranteed response {c.response_promise}. Slot offered: {c.proposed_slot}.</>);
  }
  if (s.key === "bill") {
    const inv = o as unknown as InvoiceDraft;
    return box(<>Tier <b className="text-white">{inv.tier}</b> · {inv.lines.length} lines · <b className="text-white">{eur(inv.total_ht)} HT</b></>);
  }
  if (s.key === "forecast" && "title" in o) {
    const f = o as unknown as Offer;
    return box(<>Risk <b className="text-white">{(f.risk_score * 100).toFixed(0)}%</b> ({f.drivers.join(", ")}) → <b className="text-violet-300">{f.title}</b></>);
  }
  return null;
}

function Outputs({ job }: { job: Job }) {
  const inv = job.objects.InvoiceDraft as InvoiceDraft | undefined;
  const offer = job.objects.Offer as Offer | undefined;
  const report = job.objects.VisitReport as VisitReport | undefined;

  return (
    <>
      {job.kind === "client_request" && (
        <Panel title="Client confirmation" icon={<Phone size={15} />}>
          {job.status === "awaiting_client" ? <p className="text-sm text-amber-300">Summary sent to the client&apos;s phone. No technician moves until they confirm.</p>
            : job.status === "dispatched" ? <p className="text-sm text-emerald-300">Client confirmed. Job added to the dispatch board.</p>
            : <p className="text-sm text-slate-400">Preparing summary…</p>}
        </Panel>
      )}
      {report && (
        <Panel title="Service report (for the client)" icon={<FileText size={15} />}>
          <p className="text-sm text-slate-300">{report.report_fr}</p>
        </Panel>
      )}
      {inv && (
        <Panel title="Invoice draft · rule-based" icon={<FileText size={15} />}>
          <table className="w-full text-xs">
            <tbody>
              {inv.lines.map((l, i) => (
                <tr key={i} className="border-b border-white/5 align-top">
                  <td className="py-1.5 pr-2"><div className="text-slate-200">{l.label}</div><div className="text-[10px] text-slate-500">{l.rule}</div></td>
                  <td className={`py-1.5 text-right whitespace-nowrap ${l.covered ? "text-emerald-300" : "text-slate-200"}`}>{l.covered ? "included" : eur(l.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex justify-between text-sm"><span className="text-slate-400">Total HT · TTC</span><span className="font-semibold text-white">{eur(inv.total_ht)} · {eur(inv.total_ttc)}</span></div>
          <a href={`/api/invoice/${job.id}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-sky-400"><FileText size={12} /> View invoice PDF</a>
          {inv.warranty?.map((w) => <div key={w.part} className="mt-2 rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">Warranty claim ready: {w.label}, {eur(w.claim_eur)} from {w.brand} before {w.deadline}</div>)}
          {inv.blocked?.map((b) => <div key={b} className="mt-1 text-[11px] font-medium text-red-300">⛔ {en(b)}</div>)}
          {inv.notes.map((n) => <div key={n} className="mt-1 text-[11px] text-amber-200/80">• {en(n)}</div>)}
        </Panel>
      )}
      {offer && (
        <Panel title="Proactive offer · Forecast agent" icon={<Sparkles size={15} />} accent>
          <div className="text-sm font-semibold text-white">{offer.title}</div>
          <div className="mt-0.5 text-xs text-violet-300">≈ {eur(offer.est_value_eur)} · risk {(offer.risk_score * 100).toFixed(0)}%</div>
          <p className="mt-2 rounded-lg bg-black/25 p-2.5 text-xs italic text-slate-300">{offer.message_fr}</p>
        </Panel>
      )}
      {job.status === "awaiting_approval" && inv && (
        <Panel title="Signature (human)" icon={<Check size={15} />}>
          <Decide amount={inv.total_ht} decision={null} warn={inv.blocked}
            onSubmit={(d) => sendDecision(`/api/jobs/${job.id}`, { action: d.decision === "validate" ? "validate" : d.decision === "modify" ? "edit" : "refuse", amount: d.amount, reason: d.reason })} />
        </Panel>
      )}
      <Panel title="Audit trail" icon={<ShieldCheck size={15} />}>
        <AuditList events={job.audit} />
      </Panel>
    </>
  );
}

function AuditList({ events }: { events: AuditEvent[] }) {
  if (!events.length) return <p className="text-xs text-slate-500">No writes yet.</p>;
  return (
    <ul className="space-y-1 text-[11px]">
      {events.map((e, i) => (
        <li key={i} className="flex gap-2">
          <span className="text-slate-500">{new Date(e.at).toLocaleTimeString("en-GB")}</span>
          <span className={e.allowed ? "text-slate-300" : "text-red-300"}>{e.actor} → {e.action} <b>{e.object}</b></span>
        </li>
      ))}
    </ul>
  );
}

function Panel({ title, icon, children, accent }: { title: string; icon: React.ReactNode; children: React.ReactNode; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${accent ? "border-violet-500/30 bg-violet-500/[0.06]" : "border-white/10 bg-white/[0.03]"}`}>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300"><span className="text-slate-400">{icon}</span>{title}</div>
      {children}
    </div>
  );
}

function Agents({ meta, jobs }: { meta: Meta; jobs: Job[] }) {
  const objects = ["Redaction", "Request", "VisitReport", "Match", "InvoiceDraft", "Offer", "Confirmation", "Approval"];
  const audit = jobs.flatMap((j) => j.audit.map((a) => ({ ...a, job: j.id }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
  return (
    <div className="grid flex-1 grid-cols-12 gap-4 p-3 sm:p-6">
      <div className="col-span-12 overflow-x-auto rounded-2xl lg:col-span-8 border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><Lock size={15} /> Permission matrix: who may create what</h2>
        <p className="mt-1 text-xs text-slate-400">Enforced by the gatekeeper on every write. Each AI agent has one job and a strict output schema; anything else is refused and logged.</p>
        <table className="mt-4 w-full text-xs">
          <thead><tr className="text-slate-400"><th className="py-2 text-left font-medium">Actor</th><th className="text-left font-medium">Reads</th>{objects.map((o) => <th key={o} className="px-1 font-medium">{o}</th>)}</tr></thead>
          <tbody>
            {Object.entries(meta.permissions).map(([actor, p]) => (
              <tr key={actor} className="border-t border-white/5">
                <td className="py-2 pr-2 whitespace-nowrap text-slate-200">{p.ai ? <Bot size={12} className="mr-1 inline text-violet-300" /> : <Code2 size={12} className="mr-1 inline text-slate-400" />}{actor}</td>
                <td className="pr-2 text-slate-400">{p.reads}</td>
                {objects.map((o) => <td key={o} className="text-center">{p.creates.includes(o) ? <Check size={14} className="mx-auto text-emerald-400" /> : <span className="text-slate-700">·</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 grid grid-cols-3 gap-3 text-xs text-slate-300">
          <Rule t="Money is never AI">Invoices come from a rule engine built on the 2026 price list and contract terms.</Rule>
          <Rule t="AI sees tokens, not people">Names, phones and emails are replaced before any model call.</Rule>
          <Rule t="Humans close the loop">Clients confirm requests; management approves invoices and offers.</Rule>
        </div>
      </div>
      <div className="col-span-12 rounded-2xl lg:col-span-4 border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ShieldCheck size={15} /> Live audit log</h2>
        <ul className="mt-3 space-y-1.5 text-[11px]">
          {audit.map((e, i) => (
            <li key={i} className={e.allowed ? "text-slate-300" : "text-red-300"}>
              <span className="text-slate-500">{new Date(e.at).toLocaleTimeString("en-GB")} {e.job}</span><br />{e.actor} → {e.action} {e.object}
            </li>
          ))}
          {!audit.length && <li className="text-slate-500">No activity yet.</li>}
        </ul>
      </div>
    </div>
  );
}
const Rule = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <div className="rounded-xl bg-black/25 p-3"><div className="mb-1 font-semibold text-white">{t}</div><div className="text-slate-400">{children}</div></div>
);

function DataTab({ meta }: { meta: Meta }) {
  const c = meta.merge.clients, l = meta.merge.lyon_machine_linking, t = meta.merge.totals;
  const tiles = [
    ["Client records in", `${c.source_rows.toLocaleString()}`, `${c.paris_rows.toLocaleString()} Sellsy (Paris) + ${c.lyon_rows.toLocaleString()} EBP (Lyon)`],
    ["Unique clients out", c.golden_clients.toLocaleString(), `${c.merged_duplicates} duplicates merged · ${c.cross_branch_clients} served by both branches`],
    ["Lyon paper slips with free-text machine", l.free_text_machine_visits.toLocaleString(), `“le frigo cuisine”, “la CF neg comptoir”…`],
    ["Now linked to a real machine", l.auto_linked.toLocaleString(), `${l.sent_to_matcher_agent} sent to Matcher agent · ${l.unmatched} unmatched`],
    ["Technician initials resolved", l.tech_initials_resolved.toLocaleString(), "via who was on shift in Lyon that day"],
    ["Unified objects", `${t.machines.toLocaleString()} machines`, `${t.visits.toLocaleString()} visits · ${t.contracts.toLocaleString()} contracts · ${t.parts} parts`],
  ];
  return (
    <div className="p-6">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><Database size={15} /> Paris + Lyon, merged into one ontology</h2>
      <p className="mt-1 text-xs text-slate-400">Clean (code) → exact links: SIRET, phone + postcode, shift roster (code) → fuzzy links: free-text machines (rules + Matcher agent, with confidence). Every record keeps its original source IDs.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {tiles.map(([a, b, cc]) => (
          <div key={a} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="text-xs text-slate-400">{a}</div>
            <div className="mt-2 text-3xl font-semibold text-white">{b}</div>
            <div className="mt-1 text-xs text-slate-500">{cc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const CHAIN = ["Call", "Understood", "Confirmed", "Technician on site", "Report dictated", "Contract checked", "Invoice prepared", "Signed", "Part in the van"];

/** The one story of the demo, lit from the newest client call and the newest technician report. */
function Chain({ jobs, recovered }: { jobs: Job[]; recovered: number }) {
  const c = jobs.find((j) => j.kind === "client_request");
  const t = jobs.find((j) => j.kind === "tech_report");
  const done = (j: Job | undefined, k: string) => j?.steps.find((s) => s.key === k)?.status === "done";
  const lit = [
    !!c, done(c, "understand"), c?.status === "dispatched",
    !!t, done(t, "understand"), done(t, "bill"), done(t, "bill"),
    t?.status === "approved", done(t, "van") && !!t?.objects.VanPick,
  ];
  return (
    <div className="flex flex-col gap-3 border-b border-white/10 px-3 py-3 sm:flex-row sm:items-center sm:px-6">
      <ol className="flex flex-1 flex-wrap items-center gap-1.5">
        {CHAIN.map((l, i) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-500 sm:px-3 sm:py-1.5 sm:text-sm ${lit[i] ? "bg-emerald-500 text-emerald-950 shadow-[0_0_18px_rgba(16,185,129,.55)]" : "bg-white/5 text-slate-500"}`}>{l}</span>
            {i < CHAIN.length - 1 && <span className={lit[i] ? "text-emerald-400" : "text-slate-600"}>→</span>}
          </li>
        ))}
      </ol>
      <div className="sm:text-right">
        <div className="text-[10px] uppercase tracking-wide text-slate-400">Euros signed</div>
        <div className="text-2xl font-semibold tabular-nums text-emerald-400">{recovered.toLocaleString("en-GB", { style: "currency", currency: "EUR" })}</div>
      </div>
    </div>
  );
}
