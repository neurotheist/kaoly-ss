"use client";

import { useCallback, useEffect, useState } from "react";
import { Bot, CheckCircle2, FileWarning, HandCoins, Mail, Phone, Search, ShieldCheck, X } from "lucide-react";
import { CountUp } from "@/components/fx";
import { PageHeader } from "@/components/PageHeader";
import { NeedRole } from "@/components/Role";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Step = { day: number; kind: "reminder" | "firm" | "call" | "notice"; label: string; tone: string; payLink: boolean; instalments: boolean; batch: boolean };
type Row = { client_id: string; name: string; branch: string; grade: string; eur: number; oldest: number; reminded: number; n_invoices: number; next: { index: number; step: Step } | null; paymentFirst: boolean; done: any[] };
type Data = {
  policy: Record<string, { title: string; who: string; steps: Step[] }>; byGrade: Record<string, { clients: number; eur: number; due_now: number }>;
  byKind: Record<string, number>; total_due: number; matched: number; rows: Row[]; as_of: string;
  tracking: { signed_steps: number; chased_eur: number; calls: number; notices: number; instalment_offers: number; dso_days: number; dso_claimed: number; median_days_to_pay: number };
};

const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const GRADE_CLS: Record<string, string> = { A: "bg-sky-100 text-sky-800", B: "bg-blue-100 text-blue-800", C: "bg-violet-100 text-violet-800", D: "bg-[#3c33a3] text-white", "?": "bg-slate-100 text-slate-600" };
const KIND: Record<string, { label: string; icon: typeof Mail }> = {
  reminder: { label: "Reminder", icon: Mail }, firm: { label: "Firm reminder", icon: Mail }, call: { label: "Phone call", icon: Phone }, notice: { label: "Formal notice", icon: FileWarning },
};

export default function CollectPage() {
  const [grade, setGrade] = useState("");
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/collect?grade=${encodeURIComponent(grade)}`, { cache: "no-store" }).then(async (r) => { const j = await r.json(); if (r.ok) setD(j); else setErr(j.error); });
  }, [grade]);
  useEffect(() => { load(); }, [load]);

  const batchable = (d?.rows ?? []).filter((r) => r.next?.step.batch);
  const signBatch = async () => {
    const r = await fetch("/api/collect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sign", clients: [...sel], split: 3 }) });
    const j = await r.json();
    setMsg(r.ok ? `${j.signed} reminder${j.signed > 1 ? "s" : ""} signed and written to the journal (demo: nothing is sent).` : j.error);
    setSel(new Set());
    load();
  };

  const [q, setQ] = useState("");
  const rows = (d?.rows ?? []).filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  const cur = open ?? rows[0]?.client_id ?? null;
  const totalEur = d ? Object.values(d.byGrade).reduce((a, g) => a + g.eur, 0) : 0;
  const totalClients = d ? Object.values(d.byGrade).reduce((a, g) => a + g.clients, 0) : 0;
  const FOLDERS: [string, string, string][] = [["", "All due now", "Everyone with an overdue invoice"], ["D", "Pays very late", "Grade D"], ["C", "Often late", "Grade C"], ["B", "Pays almost on time", "Grade B"], ["A", "Pays on time", "Grade A"], ["?", "Not scored yet", "No payment history"]];
  const next = () => { const i = rows.findIndex((r) => r.client_id === cur); return rows[i + 1]?.client_id ?? rows[i - 1]?.client_id ?? null; };

  return (
    <main className="pb-10">
      <PageHeader icon={HandCoins} title="Collections" sub="Chase the invoices clients have not paid. Pick a client, check the message, sign: nothing is sent without a person." />
      <NeedRole role={["backoffice", "management"]} does="sign reminders" />
      {err && !d && <p className="mx-auto mt-6 max-w-[1500px] px-6 text-slate-600">{err}</p>}
      {d && (
        <div className="mx-auto mt-3 max-w-[1700px] space-y-4 px-4 sm:px-6">
          {/* what this is, in three numbers */}
          <section className="grid gap-3 md:grid-cols-3">
            <div className="card-x card-hatch p-5"><div className="text-sm text-slate-500">Overdue invoices, all clients</div><div className="mt-1 text-4xl font-medium tracking-tight text-slate-900"><CountUp to={Math.round(totalEur / 1000)} suffix=" k€" /></div><div className="text-sm text-slate-500">{totalClients.toLocaleString("en-GB")} clients owe us money</div></div>
            <div className="card-x card-hatch p-5"><div className="text-sm text-slate-500">To chase now</div><div className="mt-1 text-4xl font-medium tracking-tight text-slate-900"><CountUp to={d.total_due} /></div><div className="text-sm text-slate-500">clients whose next reminder is due</div></div>
            <div className="card-x card-hatch p-5"><div className="text-sm text-slate-500">Typical wait for payment</div><div className="mt-1 text-4xl font-medium tracking-tight text-slate-900"><CountUp to={d.tracking.dso_days} suffix=" days" /></div><div className="text-sm text-slate-500">the plan below aims to cut it · median client pays in {d.tracking.median_days_to_pay} days</div></div>
          </section>

          {/* mailbox: folders | list | detail */}
          <section className="card-x !transform-none overflow-hidden !rounded-2xl">
            <div className="grid min-h-[620px] lg:h-[calc(100dvh-240px)] lg:grid-cols-[210px_minmax(340px,430px)_minmax(0,1fr)]">
              <nav aria-label="Payer score" className="border-b border-hair bg-gradient-to-b from-sky-50/60 to-white p-3 lg:border-b-0 lg:border-r">
                <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Folders</div>
                {FOLDERS.map(([g, label, hint]) => {
                  const n = g === "" ? d.total_due : d.byGrade[g]?.due_now ?? 0;
                  const on = grade === g;
                  return (
                    <button key={g} onClick={() => { setGrade(g); setSel(new Set()); setOpen(null); }} title={hint} aria-pressed={on}
                      className={`mb-0.5 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${on ? "bg-gradient-to-r from-[#2b86d4] to-[#5a4ee6] font-medium text-white shadow-md shadow-sky-600/25" : "text-slate-700 hover:bg-sky-50"}`}>
                      {g && <span className={`grid h-5 w-5 place-items-center rounded text-[10px] font-bold ${on ? "bg-white/25 text-white" : GRADE_CLS[g]}`}>{g}</span>}
                      <span className="flex-1 truncate">{label}</span><span className={`tabular-nums ${on ? "text-white/80" : "text-slate-400"}`}>{n}</span>
                    </button>
                  );
                })}
                <div className="mt-4 border-t border-slate-100 px-2 pt-3 text-xs leading-relaxed text-slate-500">The score says how a client usually pays. The worse the score, the earlier and firmer the reminders.</div>
              </nav>

              <div className="flex min-h-0 flex-col border-b border-hair lg:border-b-0 lg:border-r">
                <div className="space-y-2 border-b border-hair p-3">
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 focus-within:border-sky-400 focus-within:ring-4 focus-within:ring-sky-100"><Search size={15} className="text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a client…" className="w-full bg-transparent py-2 text-sm outline-none" /></div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button onClick={() => setSel(new Set(rows.filter((r) => r.next?.step.batch).map((r) => r.client_id)))} className="rounded-md px-2 py-1 font-medium text-sky-700 hover:bg-sky-50">Select all reminders ({rows.filter((r) => r.next?.step.batch).length})</button>
                    <button disabled={!sel.size} onClick={signBatch} className="rounded-md bg-gradient-to-r from-[#2b86d4] to-[#5a4ee6] px-3 py-1.5 font-medium text-white shadow-sm disabled:opacity-40">Sign {sel.size || ""} selected</button>
                    {msg && <span className="text-sky-700">{msg}</span>}
                  </div>
                </div>
                <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
                  {rows.map((r, i) => {
                    const st = r.next!.step; const K = KIND[st.kind]; const on = r.client_id === cur;
                    return (
                      <li key={r.client_id} className={`dk-in flex items-start gap-2.5 px-3 py-3 transition ${on ? "bg-sky-50/70 shadow-[inset_3px_0_0_#5a4ee6]" : "hover:bg-slate-50"}`} style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}>
                        <input type="checkbox" aria-label={`Select ${r.name}`} disabled={!st.batch} checked={sel.has(r.client_id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(r.client_id); else n.delete(r.client_id); setSel(n); }} className="mt-1 h-4 w-4 accent-sky-600 disabled:opacity-25" />
                        <button onClick={() => setOpen(r.client_id)} className="min-w-0 flex-1 text-left">
                          <span className="flex items-center gap-2"><span className={`grid h-5 w-5 shrink-0 place-items-center rounded text-[10px] font-bold ${GRADE_CLS[r.grade]}`}>{r.grade}</span><span className="truncate text-[15px] font-semibold text-slate-900">{r.name}</span><span className="ml-auto shrink-0 font-semibold tabular-nums text-slate-900">{eur(r.eur)}</span></span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-sky-800"><K.icon size={13} /> {st.label}{r.paymentFirst && <span className="ml-1 rounded bg-violet-100 px-1.5 text-[10px] font-medium text-violet-700">Payment first</span>}</span>
                          <span className="block truncate text-xs text-slate-500">{r.branch} · {r.n_invoices} invoice{r.n_invoices > 1 ? "s" : ""} · {r.oldest} days late · {r.reminded + r.done.length ? `${r.reminded + r.done.length} reminder(s) so far` : "never reminded"}</span>
                        </button>
                      </li>
                    );
                  })}
                  {!rows.length && <li className="px-5 py-10 text-center text-slate-500">Nothing due in this folder.</li>}
                </ul>
                <div className="border-t border-hair px-3 py-2 text-[11px] text-slate-400">{d.matched > d.rows.length ? `The 60 largest of ${d.matched.toLocaleString("en-GB")}, by amount overdue. ` : ""}Source: Sage (Paris) and EBP (Lyon), up to {d.as_of}.</div>
              </div>

              <div className="min-h-0 overflow-y-auto bg-slate-50/50">
                {cur ? <Account key={cur} id={cur} inline onClose={() => setOpen(null)} onDone={() => { setOpen(next()); load(); }} /> : (
                  <div className="grid h-full place-items-center p-10 text-center text-slate-500"><div><HandCoins className="mx-auto mb-3 text-sky-500" />Pick a client on the left to see the message and sign.</div></div>
                )}
              </div>
            </div>
          </section>

          {/* how the plan works, one timeline per score: open it when you want the detail */}
          <details className="card-x !transform-none !rounded-2xl p-5 open:pb-6">
            <summary className="cursor-pointer text-lg font-medium text-slate-900">How the plan works <span className="text-sm font-normal text-slate-500">· one sequence of reminders per payer score</span></summary>
            <p className="mt-2 text-sm text-slate-500">Days before and after the due date. Steps run in order; an invoice never reminded starts at the first step after the due date.</p>
            <div className="mt-4 space-y-4">
              {(["A", "C", "D"] as const).map((g) => <PolicyLine key={g} g={g} p={d.policy[g]} n={d.byGrade[g]} extra={g === "A" ? d.byGrade.B : undefined} />)}
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-950"><ShieldCheck size={16} className="mt-0.5 shrink-0" /> <span><b>Next visit for grade D clients:</b> urgent breakdowns are still served (food safety). Non-urgent visits and quotes need payment or a deposit first.</span></p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Tile label="Steps signed (this demo)" value={String(d.tracking.signed_steps)} />
              <Tile label="Amount chased" value={eur(d.tracking.chased_eur)} />
              <Tile label="Calls logged" value={String(d.tracking.calls)} />
              <Tile label="Instalment offers" value={String(d.tracking.instalment_offers)} />
              <Tile label="Formal notices" value={String(d.tracking.notices)} />
            </div>
          </details>
        </div>
      )}
    </main>
  );
}

function PolicyLine({ g, p, n, extra }: { g: string; p: { title: string; who: string; steps: Step[] }; n: { clients: number; eur: number }; extra?: { clients: number; eur: number } }) {
  const x = (day: number) => ((day + 8) / 58) * 100;
  return (
    <div className="grid items-center gap-3 md:grid-cols-[220px_1fr]">
      <div>
        <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${GRADE_CLS[g]}`}>{g === "A" ? "A and B" : g}</span> <b className="text-slate-900">{g === "A" ? "Pay on time or nearly" : p.title}</b>
        <div className="text-xs text-slate-500">{(n.clients + (extra?.clients ?? 0)).toLocaleString("en-GB")} clients with overdue invoices · {eur(n.eur + (extra?.eur ?? 0))}</div>
      </div>
      <div className="relative h-[5.25rem]">
        <div className="grad-bar absolute left-0 right-0 top-[1.85rem] h-1 rounded-full opacity-40" />
        <div className="absolute top-4 h-8 w-px bg-slate-400" style={{ left: `${x(0)}%` }} />
        <span className="absolute top-0 -translate-x-1/2 text-[10px] font-semibold uppercase tracking-wider text-slate-500" style={{ left: `${x(0)}%` }}>due</span>
        {p.steps.map((s) => {
          const K = KIND[s.kind];
          return (
            <div key={s.day} className="dk-in absolute top-4 flex -translate-x-1/2 flex-col items-center" style={{ left: `${x(s.day)}%`, animationDelay: `${Math.max(0, s.day + 8) * 18}ms` }}>
              <span className={`grid h-7 w-7 place-items-center rounded-full text-white ring-4 ring-white ${s.kind === "notice" ? "bg-[#3c33a3]" : s.kind === "call" ? "bg-[#8f5cf0]" : s.tone === "firm" ? "bg-[#4a3ecb]" : "bg-[#45a6f2]"}`}><K.icon size={14} /></span>
              <span className="mt-1 whitespace-nowrap text-[11px] text-slate-600">{s.day > 0 ? `day ${s.day}` : s.day < 0 ? `${-s.day} days before` : "due date"}{s.instalments ? " · instalments" : ""}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card-x px-4 py-3">
      <div className="text-2xl font-semibold text-slate-900">{value}</div>
      <div className="text-sm text-slate-500">{label}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
    </div>
  );
}

function Account({ id, onClose, onDone, inline = false }: { id: string; onClose: () => void; onDone: () => void; inline?: boolean }) {
  const [got, setGot] = useState<{ id: string; a: any } | null>(null);
  const [split, setSplit] = useState<2 | 3>(3);
  const [note, setNote] = useState("");
  const [ai, setAi] = useState<{ subject: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { fetch(`/api/collect?id=${encodeURIComponent(id)}&split=${split}`, { cache: "no-store" }).then((r) => r.json()).then((j) => setGot({ id, a: j.account })); }, [id, split]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const a = got?.id === id ? got.a : null;
  const s: Step | undefined = a?.next?.step;
  const draft = ai ?? a?.draft;
  const sign = async () => {
    setBusy(true); setErr(null);
    const r = await fetch("/api/collect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sign", clients: [id], split: s?.instalments ? split : null, note }) });
    setBusy(false);
    if (r.ok) onDone(); else setErr((await r.json()).error);
  };
  const rewrite = async () => {
    setBusy(true); setErr(null);
    const r = await fetch("/api/collect/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client: id, split: s?.instalments ? split : null }) });
    const j = await r.json(); setBusy(false);
    if (r.ok) setAi(j); else setErr(j.error);
  };
  return (
    <div className={inline ? "contents" : "fixed inset-0 z-50 flex justify-end bg-slate-900/30"} onClick={inline ? undefined : onClose}>
      <aside role={inline ? undefined : "dialog"} aria-label="Collection step" onClick={(e) => e.stopPropagation()} className={inline ? "dk-slide" : "h-full w-full max-w-2xl overflow-y-auto bg-slate-50 shadow-2xl"}>
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-semibold text-slate-900">{a?.name ?? "Loading…"}</h2>
            {a && <p className="text-sm text-slate-500">Payer score {a.grade} · {a.invoices.length} overdue invoice{a.invoices.length > 1 ? "s" : ""} · {eur(a.eur)} incl. VAT</p>}
          </div>
          {!inline && <button onClick={onClose} aria-label="Close (Esc)" className="rounded-full p-2 hover:bg-slate-100"><X size={20} /></button>}
        </div>
        {a && (
          <div className="space-y-4 p-6">
            <ol className="flex flex-wrap gap-2">
              {(a.done as any[]).map((x, i) => <li key={i} className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-800"><CheckCircle2 size={13} /> {KIND[x.kind].label} · {x.by} · {x.at.slice(0, 10)}</li>)}
              {s ? <li className="rounded-full bg-sky-600 px-3 py-1 text-xs font-medium text-white">Now: {s.label}</li> : <li className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">{a.waitingFor ? `Next: ${a.waitingFor.label}` : "All steps done"}</li>}
            </ol>
            {a.paymentFirst && <p className="rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-950"><b>Payment first:</b> urgent breakdowns are still served; non-urgent visits and quotes need payment or a deposit.</p>}
            {s?.instalments && (
              <div className="flex items-center gap-2 text-sm"><span className="font-medium text-slate-700">Offer to pay in</span>
                {[2, 3].map((n) => <button key={n} onClick={() => { setSplit(n as 2 | 3); setAi(null); }} className={`rounded-full px-3 py-1 ${split === n ? "bg-sky-600 text-white" : "bg-white ring-1 ring-slate-200"}`}>{n} instalments</button>)}
              </div>
            )}
            {draft && (
              <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{s?.kind === "call" ? "Call script" : "Message to the client (French)"} {ai && <span className="flex items-center gap-1 normal-case text-sky-700"><Bot size={13} /> tone adapted by AI, figures by code</span>}</div>
                <div className="mt-2 font-semibold text-slate-900">{draft.subject}</div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-[15px] leading-relaxed text-slate-700">{draft.body}</pre>
              </section>
            )}
            {s?.kind === "call" && <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did the client say? (required)" className="h-24 w-full rounded-2xl border border-slate-200 bg-white p-3 text-[15px]" />}
            {err && <p className="text-sm text-rose-700">{err}</p>}
            {s && (
              <div className="flex flex-wrap gap-2">
                {(s.kind === "reminder" || s.kind === "firm") && <button disabled={busy} onClick={rewrite} className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-800 ring-1 ring-slate-200"><Bot size={15} /> Adapt the tone with AI</button>}
                <button disabled={busy} onClick={sign} className="rounded-full bg-sky-600 px-5 py-2 text-sm font-medium text-white disabled:opacity-40">{s.kind === "call" ? "Log the call" : s.kind === "notice" ? "Sign the formal notice" : "Sign and send"}</button>
              </div>
            )}
            <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
              <h3 className="font-semibold text-slate-900">Overdue invoices</h3>
              <ul className="mt-2 space-y-1 text-sm text-slate-700">
                {(a.invoices as any[]).map((x) => <li key={x.id} className="flex justify-between gap-3"><span>{x.id} · {x.branch} · due {x.due ?? "—"} ({x.days_late} days)</span><span className="tabular-nums">{eur(x.amount)}</span></li>)}
              </ul>
            </section>
          </div>
        )}
      </aside>
    </div>
  );
}
