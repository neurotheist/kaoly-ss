"use client";

import { useEffect, useState } from "react";
import { Bot, Check, CheckCircle2, CircleDashed, Code2, Database, FileText, Loader2, Lock, Phone, RotateCcw, ShieldCheck, Smartphone, Sparkles, User, XCircle, MonitorPlay } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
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
  processing: { label: "AI processing", cls: "bg-sky-500/15 text-sky-700" },
  awaiting_client: { label: "Waiting for client", cls: "bg-amber-500/15 text-amber-700" },
  answered: { label: "Answered from the planning", cls: "bg-emerald-500/15 text-emerald-700" },
  dispatched: { label: "Confirmed · dispatched", cls: "bg-emerald-500/15 text-emerald-700" },
  awaiting_approval: { label: "Needs approval", cls: "bg-amber-500/15 text-amber-700" },
  approved: { label: "Approved", cls: "bg-emerald-500/15 text-emerald-700" },
  rejected: { label: "Rejected", cls: "bg-red-500/15 text-red-700" },
  failed: { label: "Failed", cls: "bg-red-500/15 text-red-700" },
  confirmed: { label: "Confirmed", cls: "bg-emerald-500/15 text-emerald-700" },
};
type Live = { tech_id: string; tech_name: string; branch: string; date: string; slot: string; priority: string; reasons: string[]; alternatives: { tech: string; why_not: string }[]; tracking: { state: string; at: string; by: string }[]; tech_level: string | null };
type JobL = Job & { live?: Live };
type Preview = { id: string; name: string; date: string; slot: string; reasons: string[] };
const TRACK = [["assigned", "Assigned"], ["en_route", "On the way"], ["arrived", "On site"], ["done", "Done"]] as const;
const TRACK_CLS: Record<string, string> = { assigned: "bg-sky-100 text-sky-800", en_route: "bg-amber-100 text-amber-800", arrived: "bg-violet-100 text-violet-800", done: "bg-emerald-100 text-emerald-800" };
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const dayOf = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const techLink = (id: string, branch?: string) => `/techniciens?id=${encodeURIComponent(id)}${branch ? `&branch=${branch}` : ""}`;
/** Who goes: the live assignment, or else the technician the engine would book (not reserved), or else the planning answer. */
function whoGoes(j: JobL): { name: string; id?: string; branch?: string; when: string; state: string; stateLabel: string; firm: boolean } | null {
  if (j.live) {
    const st = j.live.tracking[j.live.tracking.length - 1]?.state ?? "assigned";
    return { name: j.live.tech_name, id: j.live.tech_id, branch: j.live.branch, when: `${dayOf(j.live.date)} · ${j.live.slot.replace("-", "–")}`, state: st, stateLabel: TRACK.find((t) => t[0] === st)?.[1] ?? st, firm: true };
  }
  const pv = (j.objects.Coverage as { preview_tech?: Preview | null } | undefined)?.preview_tech;
  if (pv && j.status === "awaiting_client") return { name: pv.name, id: pv.id, branch: j.branch, when: `${dayOf(pv.date)} · ${pv.slot.replace("-", "–")}`, state: "proposed", stateLabel: "Proposed, not booked", firm: false };
  const vs = j.objects.VisitStatus as { found?: boolean; tech?: string; day?: string; slot?: string; state?: string } | undefined;
  if (vs?.found && vs.tech) return { name: vs.tech, when: `${vs.day} · ${vs.slot}`, state: "planning", stateLabel: vs.state ?? "booked", firm: true };
  return null;
}
function Avatar({ name, firm, size = 28 }: { name: string; firm: boolean; size?: number }) {
  return <span style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-full text-[11px] font-semibold ${firm ? "bg-sky-600 text-white" : "border border-dashed border-sky-400 text-sky-700"}`}>{initials(name)}</span>;
}
const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR" });

export default function Console() {
  const [tab, setTab] = useState<"live" | "agents" | "data">("live");
  const jobs = usePoll<JobL[]>("/api/jobs", 1000) ?? [];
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
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-700">
      <PageHeader icon={MonitorPlay} title="Big screen" sub="Every AI step, live, from the first word to the signed invoice">
        <nav className="flex gap-1 rounded-full bg-white p-1 text-sm shadow-sm ring-1 ring-slate-200">
          {([["live", "Live"], ["agents", "Agents and permissions"], ["data", "Unified data"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-full px-3.5 py-1.5 ${tab === k ? "bg-sky-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>{l}</button>
          ))}
        </nav>
        <span className={`flex items-center gap-1.5 text-xs ${meta?.aiConfigured ? "text-emerald-600" : "text-red-600"}`}><span className="h-2 w-2 animate-pulse rounded-full bg-current" /> {meta?.model ?? "…"}</span>
      </PageHeader>

      {tab === "live" && <Chain jobs={jobs} recovered={recovered?.signed_eur ?? 0} />}
      {tab === "live" && (
        <div className="grid flex-1 grid-cols-12 gap-4 p-3 sm:p-4">
          {/* feed */}
          <aside className="col-span-12 max-h-64 space-y-2 overflow-y-auto lg:col-span-3 lg:max-h-none">
            <div className="flex items-center justify-between px-1 text-xs text-slate-500">
              <span>Incoming · live</span>
              <span className="flex gap-2">
                <label className="flex items-center gap-1"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> follow</label>
                <button title="Archive the demo (nothing is deleted)" onClick={() => post("/api/reset", {})}><RotateCcw size={13} /></button>
              </span>
            </div>
            {jobs.length === 0 && <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">Waiting for a call or a dictation…</div>}
            {jobs.map((j) => (
              <button key={j.id} onClick={() => { setSel(j.id); setFollow(false); }} className={`w-full rounded-xl border p-3 text-left transition ${j.id === sel ? "border-sky-500/60 bg-sky-500/10" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
                <div className="flex items-center gap-2 text-xs">
                  {j.kind === "client_request" ? <Phone size={13} className="text-amber-700" /> : <User size={13} className="text-sky-700" />}
                  <span className="text-slate-500">{j.kind === "client_request" ? "Client request" : "Technician report"}</span>
                  <span className="ml-auto text-slate-500">{new Date(j.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <div className="mt-1 truncate text-sm font-medium text-slate-900">{j.clientName ?? "Identifying client…"}</div>
                <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] ${STATUS[j.status]?.cls}`}>{STATUS[j.status]?.label}</span>
                {(() => { const w = whoGoes(j); return w ? (
                  <div className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-2 text-xs">
                    <Avatar name={w.name} firm={w.firm} size={24} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-800">{w.name}</span><span className="block truncate text-slate-500">{w.when}</span></span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ${TRACK_CLS[w.state] ?? "bg-slate-100 text-slate-600"}`}>{w.stateLabel}</span>
                  </div>) : j.kind === "client_request" && j.status !== "processing" ? <div className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">No technician yet</div> : null; })()}
              </button>
            ))}
          </aside>

          {/* pipeline */}
          <main className="col-span-12 rounded-2xl lg:col-span-5 border border-slate-200 bg-white p-5">
            {!job ? (
              <Empty />
            ) : (
              <>
                <div className="mb-4">
                  <div className="text-xs text-slate-500">{job.id} · {job.kind === "client_request" ? "Client voice request" : "Technician voice report"}</div>
                  {job.call ? (
                    <div className="mt-2 space-y-1.5 rounded-xl bg-white p-3 text-[14px] leading-relaxed">
                      <div className="text-[11px] uppercase tracking-wide text-emerald-700">📞 Appel en direct · agent d&apos;accueil</div>
                      {job.call.map((t, i) => (
                        <div key={i} className={t.who === "ai" ? "text-sky-800" : "italic text-slate-800"}><b className="not-italic text-slate-500">{t.who === "ai" ? "Assistant" : "Client"} :</b> {t.text}</div>
                      ))}
                    </div>
                  ) : (
                    <blockquote className="mt-2 rounded-xl bg-white p-3 text-[15px] italic leading-relaxed text-slate-800">“{job.transcript}”</blockquote>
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
      <Smartphone size={40} className="text-slate-400" />
      <p className="mt-3 max-w-xs text-sm">Send a voice note from <b className="text-slate-600">/tech</b> or <b className="text-slate-600">/client</b> on a phone. Each AI step lights up here in real time.</p>
    </div>
  );
}

function StepRow({ s, i, job }: { s: Step; i: number; job: Job }) {
  const icon =
    s.status === "done" ? <CheckCircle2 size={18} className="text-emerald-600" /> :
    s.status === "running" ? <Loader2 size={18} className="animate-spin text-sky-600" /> :
    s.status === "blocked" ? <XCircle size={18} className="text-red-600" /> : <CircleDashed size={18} className="text-slate-400" />;
  const ai = s.actor.includes("(AI)");
  const human = s.actor.includes("human") || s.actor === "Client";
  return (
    <li className={`rounded-xl border p-3 transition ${s.status === "running" ? "border-sky-500/50 bg-sky-500/5" : s.status === "done" ? "border-slate-200 bg-white" : "border-slate-100"}`}>
      <div className="flex items-center gap-3">
        {icon}
        <div className="min-w-0 flex-1">
          <div className={`text-sm ${s.status === "pending" ? "text-slate-500" : "text-slate-900"}`}>{i + 1}. {en(s.label)}</div>
          <div className="flex items-center gap-1 text-[11px] text-slate-500">
            {ai ? <Bot size={11} className="text-violet-700" /> : human ? <User size={11} className="text-amber-700" /> : <Code2 size={11} className="text-slate-500" />}
            {s.actor}{s.ms !== undefined ? ` · ${(s.ms / 1000).toFixed(1)} s` : ""}
          </div>
        </div>
      </div>
      {s.status === "done" && <StepDetail s={s} job={job} />}
      {s.status === "blocked" && s.output ? <div className="mt-2 text-xs text-red-700">{JSON.stringify(s.output)}</div> : null}
    </li>
  );
}

function StepDetail({ s, job }: { s: Step; job: Job }) {
  const o = s.output as Record<string, unknown>;
  const box = (c: React.ReactNode) => <div className="mt-2 ml-8 rounded-lg bg-sky-50/70 p-2.5 text-xs leading-relaxed text-slate-600">{c}</div>;
  if (s.key === "redact") {
    const r = o as { redacted: string; replaced: { token: string; kind: string }[] };
    return box(<>{r.replaced.length ? <>Replaced {r.replaced.map((x) => `${x.kind} → ${x.token}`).join(", ")}. The AI never sees the original.</> : "No personal data detected."}</>);
  }
  if (s.key === "understand" && job.kind === "client_request") {
    const r = o as unknown as Request;
    return box(<><b className="text-slate-900">{r.summary}</b><br />Machine: {r.machine_hint} · Priority <b className={r.priority === "P1" ? "text-red-700" : "text-amber-700"}>{r.priority}</b> ({r.urgency_reason})</>);
  }
  if (s.key === "understand") {
    const r = o as unknown as VisitReport;
    return box(<><b className="text-slate-900">{r.work_done}</b><br />Parts: {r.parts.map((p) => `${p.qty}× ${p.ref_or_label}`).join(", ") || "none"} · {r.minutes_on_site} min · outcome <b>{r.outcome}</b></>);
  }
  if (s.key === "match") {
    const m = o as unknown as Match & { client: { name: string; branches: string[]; source_ids: string[] } | null; machine: { type: string; location: string; brand: string; refrigerant: string } | null };
    return box(<>
      {m.client ? <><b className="text-slate-900">{m.client.name}</b> · {m.client.branches.join(" + ")} · source IDs {m.client.source_ids.join(", ")}<br /></> : "No client matched. "}
      {m.machine ? <>{m.machine.type}, {m.machine.location} · {m.machine.brand} · {m.machine.refrigerant}<br /></> : null}
      <span className={m.confidence >= 0.8 ? "text-emerald-700" : "text-amber-700"}>Confidence {(m.confidence * 100).toFixed(0)}%</span> · {m.reasoning}
    </>);
  }
  if (s.key === "contract") {
    const c = o as { tier: string | null; coverage: string; response_promise: string; proposed_slot: string };
    return box(<>{c.tier ? `Contract ${c.tier}` : "No contract"}: {c.coverage}. Guaranteed response {c.response_promise}. Slot offered: {c.proposed_slot}.</>);
  }
  if (s.key === "bill") {
    const inv = o as unknown as InvoiceDraft;
    return box(<>Tier <b className="text-slate-900">{inv.tier}</b> · {inv.lines.length} lines · <b className="text-slate-900">{eur(inv.total_ht)} HT</b></>);
  }
  if (s.key === "forecast" && "title" in o) {
    const f = o as unknown as Offer;
    return box(<>Risk <b className="text-slate-900">{(f.risk_score * 100).toFixed(0)}%</b> ({f.drivers.join(", ")}) → <b className="text-violet-700">{f.title}</b></>);
  }
  return null;
}

function Outputs({ job }: { job: JobL }) {
  const inv = job.objects.InvoiceDraft as InvoiceDraft | undefined;
  const offer = job.objects.Offer as Offer | undefined;
  const report = job.objects.VisitReport as VisitReport | undefined;

  return (
    <>
      {job.kind === "client_request" && <TechPanel job={job} />}
      {job.kind === "client_request" && (
        <Panel title="Client confirmation" icon={<Phone size={15} />}>
          {job.status === "awaiting_client" ? <p className="text-sm text-amber-700">Summary sent to the client&apos;s phone. No technician moves until they confirm.</p>
            : job.status === "dispatched" ? <p className="text-sm text-emerald-700">Client confirmed. Job added to the dispatch board.</p>
            : <p className="text-sm text-slate-500">Preparing summary…</p>}
        </Panel>
      )}
      {report && (
        <Panel title="Service report (for the client)" icon={<FileText size={15} />}>
          <p className="text-sm text-slate-600">{report.report_fr}</p>
        </Panel>
      )}
      {inv && (
        <Panel title="Invoice draft · rule-based" icon={<FileText size={15} />}>
          <table className="w-full text-xs">
            <tbody>
              {inv.lines.map((l, i) => (
                <tr key={i} className="border-b border-slate-100 align-top">
                  <td className="py-1.5 pr-2"><div className="text-slate-700">{l.label}</div><div className="text-[10px] text-slate-500">{l.rule}</div></td>
                  <td className={`py-1.5 text-right whitespace-nowrap ${l.covered ? "text-emerald-700" : "text-slate-700"}`}>{l.covered ? "included" : eur(l.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex justify-between text-sm"><span className="text-slate-500">Total HT · TTC</span><span className="font-semibold text-slate-900">{eur(inv.total_ht)} · {eur(inv.total_ttc)}</span></div>
          <a href={`/api/invoice/${job.id}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-sky-600"><FileText size={12} /> View invoice PDF</a>
          {inv.warranty?.map((w) => <div key={w.part} className="mt-2 rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-800">Warranty claim ready: {w.label}, {eur(w.claim_eur)} from {w.brand} before {w.deadline}</div>)}
          {inv.blocked?.map((b) => <div key={b} className="mt-1 text-[11px] font-medium text-red-700">⛔ {en(b)}</div>)}
          {inv.notes.map((n) => <div key={n} className="mt-1 text-[11px] text-amber-700">• {en(n)}</div>)}
        </Panel>
      )}
      {offer && (
        <Panel title="Proactive offer · Forecast agent" icon={<Sparkles size={15} />} accent>
          <div className="text-sm font-semibold text-slate-900">{offer.title}</div>
          <div className="mt-0.5 text-xs text-violet-700">≈ {eur(offer.est_value_eur)} · risk {(offer.risk_score * 100).toFixed(0)}%</div>
          <p className="mt-2 rounded-lg bg-sky-50/70 p-2.5 text-xs italic text-slate-600">{offer.message_fr}</p>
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
          <span className={e.allowed ? "text-slate-600" : "text-red-700"}>{e.actor} → {e.action} <b>{e.object}</b></span>
        </li>
      ))}
    </ul>
  );
}

function Panel({ title, icon, children, accent }: { title: string; icon: React.ReactNode; children: React.ReactNode; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${accent ? "border-violet-200 bg-violet-50" : "border-slate-200 bg-white"}`}>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-600"><span className="text-slate-500">{icon}</span>{title}</div>
      {children}
    </div>
  );
}

function Agents({ meta, jobs }: { meta: Meta; jobs: Job[] }) {
  const objects = ["Redaction", "Request", "VisitReport", "Match", "InvoiceDraft", "Offer", "Confirmation", "Approval"];
  const audit = jobs.flatMap((j) => j.audit.map((a) => ({ ...a, job: j.id }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
  return (
    <div className="grid flex-1 grid-cols-12 gap-4 p-3 sm:p-6">
      <div className="col-span-12 overflow-x-auto rounded-2xl lg:col-span-8 border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Lock size={15} /> Permission matrix: who may create what</h2>
        <p className="mt-1 text-xs text-slate-500">Enforced by the gatekeeper on every write. Each AI agent has one job and a strict output schema; anything else is refused and logged.</p>
        <table className="mt-4 w-full text-xs">
          <thead><tr className="text-slate-500"><th className="py-2 text-left font-medium">Actor</th><th className="text-left font-medium">Reads</th>{objects.map((o) => <th key={o} className="px-1 font-medium">{o}</th>)}</tr></thead>
          <tbody>
            {Object.entries(meta.permissions).map(([actor, p]) => (
              <tr key={actor} className="border-t border-slate-100">
                <td className="py-2 pr-2 whitespace-nowrap text-slate-700">{p.ai ? <Bot size={12} className="mr-1 inline text-violet-700" /> : <Code2 size={12} className="mr-1 inline text-slate-500" />}{actor}</td>
                <td className="pr-2 text-slate-500">{p.reads}</td>
                {objects.map((o) => <td key={o} className="text-center">{p.creates.includes(o) ? <Check size={14} className="mx-auto text-emerald-600" /> : <span className="text-slate-700">·</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 grid grid-cols-3 gap-3 text-xs text-slate-600">
          <Rule t="Money is never AI">Invoices come from a rule engine built on the 2026 price list and contract terms.</Rule>
          <Rule t="AI sees tokens, not people">Names, phones and emails are replaced before any model call.</Rule>
          <Rule t="Humans close the loop">Clients confirm requests; management approves invoices and offers.</Rule>
        </div>
      </div>
      <div className="col-span-12 rounded-2xl lg:col-span-4 border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><ShieldCheck size={15} /> Live audit log</h2>
        <ul className="mt-3 space-y-1.5 text-[11px]">
          {audit.map((e, i) => (
            <li key={i} className={e.allowed ? "text-slate-600" : "text-red-700"}>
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
  <div className="rounded-xl bg-sky-50/70 p-3"><div className="mb-1 font-semibold text-slate-900">{t}</div><div className="text-slate-500">{children}</div></div>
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
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Database size={15} /> Paris + Lyon, merged into one ontology</h2>
      <p className="mt-1 text-xs text-slate-500">Clean (code) → exact links: SIRET, phone + postcode, shift roster (code) → fuzzy links: free-text machines (rules + Matcher agent, with confidence). Every record keeps its original source IDs.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {tiles.map(([a, b, cc]) => (
          <div key={a} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="text-xs text-slate-500">{a}</div>
            <div className="mt-2 text-3xl font-semibold text-slate-900">{b}</div>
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
    <div className="flex flex-col gap-3 border-b border-slate-200 px-3 py-3 sm:flex-row sm:items-center sm:px-6">
      <ol className="flex flex-1 flex-wrap items-center gap-1.5">
        {CHAIN.map((l, i) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-500 sm:px-3 sm:py-1.5 sm:text-sm ${lit[i] ? "bg-emerald-500 text-white shadow-[0_0_18px_rgba(16,185,129,.55)]" : "bg-slate-100 text-slate-500"}`}>{l}</span>
            {i < CHAIN.length - 1 && <span className={lit[i] ? "text-emerald-600" : "text-slate-400"}>→</span>}
          </li>
        ))}
      </ol>
      <div className="sm:text-right">
        <div className="text-[10px] uppercase tracking-wide text-slate-500">Euros signed</div>
        <div className="text-2xl font-semibold tabular-nums text-emerald-600">{recovered.toLocaleString("en-GB", { style: "currency", currency: "EUR" })}</div>
      </div>
    </div>
  );
}

function TechPanel({ job }: { job: JobL }) {
  const w = whoGoes(job);
  const a = job.live;
  const pv = (job.objects.Coverage as { preview_tech?: Preview | null } | undefined)?.preview_tech;
  if (!w) return (
    <Panel title="Technician" icon={<User size={15} />}>
      <p className="text-sm text-slate-500">{job.status === "processing" ? "The dispatch engine picks a technician once the request is understood." : job.status === "confirmed" ? "Confirmed by the client. No technician was free: a human dispatcher takes over." : "No technician assigned."}</p>
    </Panel>
  );
  const reasons = a?.reasons ?? (!w.firm ? pv?.reasons : undefined) ?? [];
  const cur = TRACK.findIndex((t) => t[0] === w.state);
  return (
    <Panel title={w.firm ? "Technician assigned" : "Technician proposed"} icon={<User size={15} />}>
      <div className="flex items-center gap-3">
        <Avatar name={w.name} firm={w.firm} size={44} />
        <div className="min-w-0 flex-1">
          {w.id ? <a href={techLink(w.id, w.branch)} className="block truncate text-base font-semibold text-slate-900 hover:text-sky-700">{w.name} →</a> : <div className="text-base font-semibold text-slate-900">{w.name}</div>}
          <div className="text-sm text-slate-600">{w.when}{w.branch ? ` · ${w.branch}` : ""}{a?.tech_level ? ` · ${a.tech_level}` : ""}</div>
        </div>
      </div>
      {!w.firm && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">Shown to the client as the proposed slot. Nothing is booked until they confirm.</p>}
      {a && (
        <ol className="mt-3 grid grid-cols-4 gap-1 text-center text-[11px]">
          {TRACK.map(([k, l], i) => {
            const t = a.tracking.find((x) => x.state === k);
            return (
              <li key={k} className={`rounded-lg px-1 py-1.5 ${i <= cur ? TRACK_CLS[k] : "bg-slate-50 text-slate-400"}`}>
                <div className="font-medium">{l}</div>
                <div className="text-[10px] opacity-80">{t ? new Date(t.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "·"}</div>
              </li>
            );
          })}
        </ol>
      )}
      {w.state === "planning" && <p className="mt-2 text-xs text-slate-500">Read from the existing planning: status {w.stateLabel}. Nothing new was booked.</p>}
      {reasons.length > 0 && (
        <div className="mt-3">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Why this technician</div>
          <ul className="mt-1 space-y-0.5 text-xs text-slate-700">{reasons.map((r) => <li key={r} className="flex gap-1.5"><Check size={13} className="mt-0.5 shrink-0 text-emerald-600" />{en(r)}</li>)}</ul>
        </div>
      )}
      {a && a.alternatives.length > 0 && (
        <div className="mt-3">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Runners-up</div>
          <ul className="mt-1 space-y-0.5 text-xs text-slate-600">{a.alternatives.map((x) => <li key={x.tech}><b className="text-slate-800">{x.tech}</b>: {en(x.why_not)}</li>)}</ul>
        </div>
      )}
    </Panel>
  );
}
