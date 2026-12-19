"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { Download, FileCheck2, FileText, Loader2, Mail, ScrollText, ShieldCheck, Snowflake } from "lucide-react";
import { actorFr, actionFr, objectFr } from "@/lib/fr";
import { usePoll } from "@/lib/useApi";
import { Decide, sendDecision, type DecisionView } from "@/components/Decide";
import type { InvoiceDraft, VisitReport } from "@/lib/ontology";
import { en } from "@/lib/en";

type Draft = { channel: string; subject: string; message: string; at: string; model: string };
type Item = Record<string, unknown> & { id: string; amount?: number; decision: DecisionView; draft?: Draft | null };
const GROUPS: [string, string[]][] = [
  ["Invoice", ["invoices", "warranties"]],
  ["Collect", ["reminders", "quotes", "contracts", "payers"]],
  ["Protect margin", ["profitability", "leak_checks"]],
  ["Check", ["callbacks", "duplicates"]],
];
const MSG_TABS = ["reminders", "contracts", "invoices", "quotes"];
type Tab = { label: string; count: number; total_eur: number; items: Item[]; note?: string; [k: string]: unknown };
type Live = { id: string; status: string; client?: string; branch?: string; createdAt: string; invoice: InvoiceDraft | null; report: VisitReport | null; decision: DecisionView };
type Data = { tabs: Record<string, Tab>; live: Live[]; journal: { at: string; actor: string; action: string; object: string; id: string; detail?: string; model?: string }[]; recovered_eur: number; signed_eur: number; saved_eur: number; validated: number; refused: number };

const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR" });
const KIND: Record<string, string> = { breakdown: "Breakdown", return: "Return visit", leak_check: "Leak check", absent: "Client absent", preventive: "Preventive" };
const ACT: Record<string, string> = { archive: "archived", validate: "approved", modify: "edited", refuse: "refused", draft: "drafted", send: "approved sending" };

const tx = (v: React.ReactNode) => (typeof v === "string" ? en(v) : v);

const COLS: Record<string, [string, (i: Item) => React.ReactNode][]> = {
  invoices: [["Job", (i) => i.id], ["Branch", (i) => String(i.branch)], ["Date", (i) => String(i.date ?? "")], ["Type", (i) => KIND[String(i.kind)] ?? String(i.kind)],
    ["Plan", (i) => (i.tier === "Hors contrat" ? "No contract" : String(i.tier))], ["Duration", (i) => `${i.hours} h`], ["Parts", (i) => eur2(Number(i.parts_eur))]],
  reminders: [["Invoice", (i) => i.id], ["Branch", (i) => String(i.branch)], ["Client", (i) => String(i.client_name ?? i.client)], ["Payer", (i) => <Grade g={String(i.grade ?? "?")} />], ["Late", (i) => `${i.days_late} d`], ["Reminders", (i) => String(i.reminders)]],
  profitability: [["Contract", (i) => i.id], ["Client", (i) => String(i.client_name ?? i.client)], ["Plan", (i) => `${i.tier} · ${i.machines} mach.`], ["Price / yr", (i) => eur(Number(i.fee))], ["Real cost / yr", (i) => eur(Number(i.cost_y))], ["Margin / yr", (i) => <span className="text-red-300">{eur(Number(i.margin_y))}</span>], ["Proposed price", (i) => eur(Number(i.proposed))]],
  payers: [["Client", (i) => String(i.client_name ?? i.client)], ["Score", (i) => <Grade g={String(i.grade)} />], ["Invoices", (i) => String(i.invoices)], ["Late", (i) => `${i.late_pct}%`], ["Avg delay", (i) => `${i.avg_late_d} d`], ["1st reminder", (i) => (Number(i.chase) < 0 ? `${-Number(i.chase)} d before due` : `D+${i.chase}`)]],
  warranties: [["Visit", (i) => String(i.visit)], ["Machine", (i) => String(i.machine ?? "")], ["Brand", (i) => String(i.brand)], ["Part", (i) => String(i.part)], ["Fitted on", (i) => String(i.date)]],
  contracts: [["Contract", (i) => i.id], ["Client", (i) => String(i.client_name ?? i.client)], ["Plan", (i) => String(i.tier)], ["Ends", (i) => String(i.end ?? "")], ["Action", (i) => String(i.action)]],
  leak_checks: [["Machine", (i) => i.id], ["Branch", (i) => String(i.branch)], ["Refrigerant", (i) => String(i.fluid)], ["t CO2e", (i) => String(i.t_co2e)], ["Last check", (i) => String(i.last ?? "never")], ["Type", (i) => String(i.action)]],
  quotes: [["Quote", (i) => i.id], ["Branch", (i) => String(i.branch)], ["Client", (i) => String(i.client_name ?? i.client)], ["Subject", (i) => String(i.object)], ["Sent", (i) => (i.sent ? `${i.sent} (${i.age_days} d)` : "never")], ["Action", (i) => String(i.action)]],
  callbacks: [["Call", (i) => i.id], ["Who", (i) => String(i.client_name ?? i.caller)], ["Phone", (i) => String(i.phone_masked)], ["Missed calls", (i) => String(i.calls)], ["Last", (i) => String(i.last)], ["Reason", (i) => String(i.reason)], ["Wait", (i) => `${Math.round(Number(i.wait_s) / 60)} min`]],
  duplicates: [["Unified client", (i) => i.id], ["Name", (i) => String(i.name)], ["Branches", (i) => (i.branches as string[]).join(" + ")], ["Source records", (i) => (i.source_ids as string[]).join(", ")], ["Link", (i) => String(i.match)]],
};

function Chips({ items, note }: { items: string[][]; note?: string }) {
  return (
    <div className="mb-3">
      <div className="flex flex-wrap gap-2">{items.map(([v, l]) => <div key={l} className="rounded-xl bg-white/[0.05] px-3 py-2"><div className="text-lg font-semibold text-white">{v}</div><div className="text-xs text-slate-400">{l}</div></div>)}</div>
      {note && <details className="mt-1.5 text-xs text-slate-400"><summary className="cursor-pointer">How it is calculated</summary><p className="mt-1">{note}</p></details>}
    </div>
  );
}

function Grade({ g }: { g: string }) {
  const cls = g === "A" ? "bg-emerald-500/20 text-emerald-300" : g === "B" ? "bg-sky-500/20 text-sky-300" : g === "C" ? "bg-amber-500/20 text-amber-300" : g === "D" ? "bg-red-500/20 text-red-300" : "bg-white/10 text-slate-400";
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${cls}`}>{g}</span>;
}

function warnings(tab: string, i: Item): string[] {
  if (tab === "invoices" && i.within_6w === false) return [`${i.age_days} days: beyond the 6-week rule`];
  if (tab === "warranties" && i.in_time === false) return ["Past the 60-day deadline"];
  return [];
}

export default function Admin() {
  const data = usePoll<Data>("/api/actions", 1500);
  const [tab, setTab] = useState("invoices");
  const [filter, setFilter] = useState<"never" | "small" | "all">("never");
  const [batching, setBatching] = useState(false);
  const [drafting, setDrafting] = useState<string | null>(null);
  const [draftErr, setDraftErr] = useState<string | null>(null);
  const draft = async (id: string) => {
    setDrafting(id); setDraftErr(null);
    const r = await fetch("/api/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tab, id }) });
    if (!r.ok) setDraftErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Error");
    setDrafting(null);
  };
  const pending = data?.live.filter((l) => l.status === "awaiting_approval") ?? [];
  const t = data?.tabs[tab];
  const rows = (t?.items ?? []).filter((i) => tab !== "reminders" || filter === "all" || (filter === "never" ? Number(i.reminders) === 0 : Number(i.amount) < 500)).slice(0, 60);

  return (
    <div className="min-h-dvh bg-night text-slate-200">
      <header className="flex flex-wrap items-center gap-4 border-b border-white/10 px-3 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-500"><Snowflake size={16} className="text-white" /></span>
          <div>
            <div className="text-sm font-semibold text-white">Action queue · Back office</div>
            <div className="text-xs text-slate-400">AI proposes, you sign.</div>
          </div>
        </Link>
        <div className="flex w-full items-center justify-between gap-5 sm:ml-auto sm:w-auto">
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wide text-slate-400">Euros signed</div>
            <div className="text-2xl font-semibold tabular-nums text-emerald-400">{eur2(data?.signed_eur ?? 0)}</div>
            <div className="text-[11px] text-slate-400">of which saved: {eur2(data?.saved_eur ?? 0)}</div>
          </div>
          <a href="/api/export" className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-sm"><Download size={15} /> Export Sage / EBP</a>
        </div>
      </header>

      <div className="grid grid-cols-12 gap-4 p-3 sm:p-4">
        <main className="col-span-12 space-y-4 xl:col-span-9">
          {/* live signatures from the technicians' voice reports */}
          <section className={`rounded-2xl border p-4 ${pending.length ? "border-amber-400/40 bg-amber-400/[0.06]" : "border-white/10 bg-white/[0.02]"}`}>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white"><FileCheck2 size={17} className="text-amber-300" /> To sign now{pending.length ? ` · ${pending.length}` : ""}</h2>
            {pending.length === 0 && <p className="mt-1 text-sm text-slate-400">Nothing to sign. Invoices dictated by technicians arrive here.</p>}
            <div className="mt-3 space-y-3">
              {pending.map((l) => (
                <div key={l.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-semibold text-white">{l.client}</span>
                    <span className="text-xs text-slate-400">{l.branch} · {en(l.invoice?.tier)} · {new Date(l.createdAt).toLocaleTimeString("en-GB")}</span>
                    <a href={`/api/invoice/${l.id}`} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs"><FileText size={13} /> Invoice PDF</a>
                    <span className="text-lg font-semibold tabular-nums text-white">{eur2(l.invoice?.total_ht ?? 0)} HT</span>
                  </div>
                  {l.report && <p className="mt-1 text-sm text-slate-300">{l.report.report_fr}</p>}
                  <div className="overflow-x-auto"><table className="mt-2 w-full min-w-[480px] text-xs">
                    <tbody>
                      {l.invoice?.lines.map((x, k) => (
                        <tr key={k} className="border-t border-white/5">
                          <td className="py-1">{en(x.label)}</td>
                          <td className="py-1 text-slate-400">{en(x.rule)}</td>
                          <td className={`py-1 text-right tabular-nums ${x.covered ? "text-slate-500 line-through" : ""}`}>{eur2(x.qty * x.unit)}</td>
                          <td className="py-1 text-right tabular-nums">{eur2(x.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                  {l.invoice?.warranty?.map((w) => (
                    <div key={w.part} className="mt-2 rounded-lg bg-sky-500/10 px-3 py-2 text-xs text-sky-200"><ShieldCheck size={13} className="mr-1 inline" /> Warranty claim ready: {w.label}, {eur2(w.claim_eur)} to claim from {w.brand} before {w.deadline}</div>
                  ))}
                  <div className="mt-3">
                    <Decide amount={l.invoice?.total_ht ?? 0} decision={l.decision} warn={l.invoice?.blocked}
                      onSubmit={(d) => sendDecision(`/api/jobs/${l.id}`, { action: d.decision === "validate" ? "validate" : d.decision === "modify" ? "edit" : "refuse", amount: d.amount, reason: d.reason })} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* back-office backlog */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03]">
            <nav className="grid gap-3 border-b border-white/10 p-3 sm:grid-cols-2 xl:grid-cols-4">
              {GROUPS.map(([g, keys]) => (
                <div key={g}>
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">{g}</div>
                  <div className="space-y-1.5">
                    {keys.filter((k) => data?.tabs[k]).map((k) => { const v = data!.tabs[k]; return (
                      <button key={k} onClick={() => setTab(k)} className={`flex w-full items-baseline justify-between gap-2 rounded-lg px-3 py-2 text-left ${tab === k ? "bg-sky-500/20 text-white ring-1 ring-sky-400/50" : "bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"}`}>
                        <span className="text-sm font-medium">{v.label}</span>
                        <span className="shrink-0 text-right"><span className="block text-sm font-semibold tabular-nums">{v.total_eur ? eur(v.total_eur) : v.count.toLocaleString("en-GB")}</span>{v.total_eur ? <span className="block text-[11px] text-slate-400">{v.count.toLocaleString("en-GB")} rows</span> : null}</span>
                      </button>
                    ); })}
                  </div>
                </div>
              ))}
            </nav>
            {t && (
              <div className="p-3">
                {t.note && <p className="mb-2 text-xs text-slate-400">{t.note}</p>}
                {tab === "reminders" && (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
                    {([["never", `Never reminded (${t.never_reminded})`], ["small", `Small invoices < €500 (${t.small_never_reminded} never reminded)`], ["all", "All"]] as const).map(([k, l]) => (
                      <button key={k} onClick={() => setFilter(k)} className={`rounded-full px-3 py-1 ${filter === k ? "bg-sky-600 text-white" : "bg-white/5 text-slate-300"}`}>{l}</button>
                    ))}
                    {(() => {
                      const small = rows.filter((i) => Number(i.amount) < 500 && !i.decision);
                      return small.length > 1 && (
                        <button disabled={batching} onClick={async () => {
                          setBatching(true);
                          await fetch("/api/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tab: "reminders", batch: small.map((i) => String(i.id)) }) });
                          setBatching(false);
                        }} className="ml-auto rounded-full bg-emerald-600 px-3 py-1 font-semibold text-white disabled:opacity-50">
                          Sign all {small.length} reminders under €500 at once ({eur(small.reduce((a, i) => a + Number(i.amount), 0))})
                        </button>
                      );
                    })()}
                  </div>
                )}
                {tab === "quotes" && <Chips items={[[eur(Number(t.recent_eur)), "with no follow-up in 1 year"], [String(t.never_sent), "never sent"], [`${t.median_send_days} d`, "to send a quote"], [eur(Number(t.expected_eur)), "to recover (estimate)"]]} />}
                {tab === "callbacks" && <Chips items={[[`${t.never_followed_pct}%`, "of missed calls never called back"], [Number(t.never_followed).toLocaleString("en-GB"), "calls in 2 years"], [String(t.count), "to call back this month"]]} />}
                {tab === "profitability" && <Chips items={[[String(t.count), `loss-making contracts out of ${t.contracts_checked}`], [eur(Number(t.total_eur)), "lost per year"], [eur(Number(t.uplift_eur)), "won back at renewal"], [`€${t.hour_cost}/h`, "full cost of one hour"]]} note={String(t.method)} />}
                {tab === "payers" && <Chips items={Object.entries(t.grades as Record<string, number>).filter(([g]) => g !== "?").map(([g, n]) => [String(n), `clients ${g}${(t.backtest_late_pct as Record<string, number>)[g] != null ? ` · ${(t.backtest_late_pct as Record<string, number>)[g]} % late afterwards` : ""}`])} note={String(t.method)} />}
                {MSG_TABS.includes(tab) && <p className="mb-2 text-xs text-sky-300">✉ “Draft”: the AI writes (in French, for French clients), code inserts the amounts, you approve.</p>}
                {draftErr && <p className="mb-2 text-xs text-red-300">{draftErr}</p>}
                <div className="space-y-2 md:hidden">
                  {rows.map((i) => (
                    <div key={i.id} className="rounded-xl border border-white/10 bg-black/20 p-3 text-xs">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-slate-300">{i.id}</span>
                        <span className="text-sm font-semibold tabular-nums text-white">{i.amount ? eur2(Number(i.amount)) : "—"}</span>
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-slate-400">
                        {COLS[tab]?.slice(1).map(([h, f]) => <div key={h}><span className="text-slate-500">{h} : </span><span className="text-slate-200">{tx(f(i))}</span></div>)}
                      </div>
                      {tab === "invoices" && <a href={`/api/invoice/${i.id}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sky-400"><FileText size={12} /> Invoice PDF</a>}
                      {i.draft && (
                        <div className="mt-2 rounded-lg border border-sky-400/30 bg-sky-400/[0.06] p-2">
                          {i.draft.channel !== "sms" && <div className="font-semibold text-white">{i.draft.subject}</div>}
                          <p className="mt-1 whitespace-pre-line text-slate-200">{i.draft.message}</p>
                        </div>
                      )}
                      <div className="mt-2">
                        {MSG_TABS.includes(tab) && !i.draft && !i.decision ? (
                          <button disabled={drafting === i.id} onClick={() => draft(i.id)} className="flex items-center gap-1 rounded-lg bg-sky-500/90 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
                            {drafting === i.id ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />} Draft
                          </button>
                        ) : (
                          <Decide compact amount={Number(i.amount ?? 0)} decision={i.decision} warn={warnings(tab, i)} onSubmit={(d) => sendDecision("/api/actions", { ...d, id: i.id, tab })} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden max-h-[60vh] overflow-auto md:block">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[#0f2236] text-left text-slate-400">
                      <tr>{COLS[tab]?.map(([h]) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}<th className="px-2 py-2 text-right font-medium">Amount</th><th className="px-2 py-2 font-medium">Decision</th></tr>
                    </thead>
                    <tbody>
                      {rows.map((i) => (
                        <Fragment key={i.id}>
                          <tr className="border-t border-white/5 align-top">
                            {COLS[tab]?.map(([h, f]) => <td key={h} className="px-2 py-2">{tx(f(i))}</td>)}
                            <td className="px-2 py-2 text-right tabular-nums text-white">
                              {i.amount ? eur2(Number(i.amount)) : "—"}
                              {tab === "invoices" && <a href={`/api/invoice/${i.id}`} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex align-middle text-sky-400" title="Invoice PDF"><FileText size={13} /></a>}
                            </td>
                            <td className="px-2 py-2">
                              {MSG_TABS.includes(tab) && !i.draft && !i.decision ? (
                                <button disabled={drafting === i.id} onClick={() => draft(i.id)} className="flex items-center gap-1 rounded-lg bg-sky-500/90 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60">
                                  {drafting === i.id ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />} Draft
                                </button>
                              ) : (
                                <Decide compact amount={Number(i.amount ?? 0)} decision={i.decision} warn={warnings(tab, i)}
                                  onSubmit={(d) => sendDecision("/api/actions", { ...d, id: i.id, tab })} />
                              )}
                            </td>
                          </tr>
                          {i.draft && (
                            <tr>
                              <td colSpan={(COLS[tab]?.length ?? 0) + 2} className="px-2 pb-3">
                                <div className="rounded-xl border border-sky-400/30 bg-sky-400/[0.06] p-3 text-xs">
                                  <div className="flex items-center gap-2 text-slate-400"><Mail size={13} /> {i.draft.channel === "sms" ? "SMS" : "E-mail"} drafted by the reminder agent · {i.draft.model} · amounts inserted by code</div>
                                  {i.draft.channel !== "sms" && <div className="mt-1 font-semibold text-white">{i.draft.subject}</div>}
                                  <p className="mt-1 whitespace-pre-line text-slate-200">{i.draft.message}</p>
                                  {i.decision && i.decision.decision !== "refuse" && <div className="mt-2 text-emerald-300">✓ Approved for sending (demo: synthetic data, nothing is actually sent)</div>}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">Amounts computed by the rule engine (2026 rate card, 2026 contract terms, parts catalogue), never by AI. The first 60 rows are shown, sorted by amount.</p>
              </div>
            )}
          </section>
        </main>

        <aside className="col-span-12 xl:col-span-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ScrollText size={15} /> Journal</h2>
            <p className="mt-1 text-[11px] text-slate-400">{data?.validated ?? 0} validées · {data?.refused ?? 0} refusées</p>
            <ol className="mt-3 max-h-[75vh] space-y-2 overflow-auto text-xs">
              {data?.journal.length === 0 && <li className="text-slate-500">Nothing signed yet.</li>}
              {data?.journal.map((e, k) => (
                <li key={k} className="rounded-lg bg-black/20 p-2">
                  <div className="text-slate-400">{new Date(e.at).toLocaleTimeString("en-GB")} · {objectFr(e.object)}</div>
                  <div><span className="text-white">{actorFr(e.actor)}</span> {ACT[e.action] ?? actionFr(e.action)} <span className="font-mono">{e.id}</span></div>
                  {e.detail && <div className="text-slate-300">{e.detail}</div>}
                  {e.model && <div className="text-[10px] text-slate-500">{e.model}</div>}
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
