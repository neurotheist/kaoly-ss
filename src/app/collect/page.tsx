"use client";

import { useCallback, useEffect, useState } from "react";
import { Bot, CheckCircle2, FileWarning, HandCoins, Mail, Phone, ShieldCheck, X } from "lucide-react";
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

  return (
    <main className="pb-16">
      <PageHeader icon={HandCoins} title="Collections" sub="Each client gets the treatment its payer score calls for. Code picks the step, the AI adapts the tone, a person signs." />
      <NeedRole role={["backoffice", "management"]} does="sign reminders" />
      {err && !d && <p className="mx-auto mt-6 max-w-[1500px] px-6 text-slate-600">{err}</p>}
      {d && (
        <div className="mx-auto mt-4 max-w-[1500px] space-y-6 px-4 sm:px-6">
          {/* the policy, drawn as one timeline per score */}
          <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">The plan for each payer score</h2>
            <p className="text-sm text-slate-500">Days before and after the due date. Steps run in order; an invoice never reminded starts at the first step after the due date.</p>
            <div className="mt-4 space-y-4">
              {(["A", "C", "D"] as const).map((g) => <PolicyLine key={g} g={g} p={d.policy[g]} n={d.byGrade[g]} extra={g === "A" ? d.byGrade.B : undefined} />)}
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-950">
              <ShieldCheck size={16} className="mt-0.5 shrink-0" /> <span><b>Next visit for grade D clients:</b> urgent breakdowns are still served (food safety). Non-urgent visits and quotes need payment or a deposit first. The technician&apos;s schedule and the client file show a &quot;Payment first&quot; flag.</span>
            </p>
          </section>

          {/* tracking */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Tile label="Steps signed (this demo)" value={String(d.tracking.signed_steps)} />
            <Tile label="Amount chased" value={eur(d.tracking.chased_eur)} />
            <Tile label="Calls logged" value={String(d.tracking.calls)} />
            <Tile label="Instalment offers" value={String(d.tracking.instalment_offers)} />
            <Tile label="Formal notices" value={String(d.tracking.notices)} />
            <Tile label="DSO today" value={`${d.tracking.dso_days} days`} sub={`${d.tracking.dso_claimed} days claimed · median payment ${d.tracking.median_days_to_pay} days`} />
          </section>

          {/* queue */}
          <section>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-2 text-lg font-semibold text-slate-900">Due now · {d.total_due.toLocaleString("en-GB")} clients</h2>
              {["", "A", "B", "C", "D", "?"].map((g) => (
                <button key={g} onClick={() => { setGrade(g); setSel(new Set()); }} aria-pressed={grade === g}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${grade === g ? "bg-sky-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
                  {g === "" ? "All" : `${g} · ${d.byGrade[g].due_now}`}
                </button>
              ))}
              <span className="ml-auto text-sm text-slate-500">{Object.entries(d.byKind).map(([k, n]) => `${n} ${KIND[k].label.toLowerCase()}${n > 1 ? "s" : ""}`).join(" · ")}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button onClick={() => setSel(new Set(batchable.map((r) => r.client_id)))} className="rounded-full bg-white px-3.5 py-1.5 text-sm ring-1 ring-slate-200">Select all reminders on this page ({batchable.length})</button>
              <button disabled={!sel.size} onClick={signBatch} className="rounded-full bg-sky-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40">Sign {sel.size || ""} selected reminder{sel.size > 1 ? "s" : ""}</button>
              <span className="text-xs text-slate-500">Calls and formal notices are signed one by one.</span>
              {msg && <span className="text-sm text-emerald-700">{msg}</span>}
            </div>
            <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
              {d.rows.map((r) => {
                const s = r.next!.step; const K = KIND[s.kind];
                return (
                  <li key={r.client_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                    <input type="checkbox" aria-label={`Select ${r.name}`} disabled={!s.batch} checked={sel.has(r.client_id)}
                      onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(r.client_id); else n.delete(r.client_id); setSel(n); }} className="h-5 w-5 accent-sky-600 disabled:opacity-30" />
                    <button onClick={() => setOpen(r.client_id)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-base font-semibold text-slate-900">{r.name}</span>
                      <span className="block text-sm text-slate-500">{r.branch} · {r.n_invoices} invoice{r.n_invoices > 1 ? "s" : ""} · oldest {r.oldest} days late · {r.reminded + r.done.length ? `${r.reminded + r.done.length} reminder(s) so far` : "never reminded"}</span>
                    </button>
                    <span className={`rounded-full px-3 py-1 text-sm font-semibold ${GRADE_CLS[r.grade]}`}>{r.grade}</span>
                    {r.paymentFirst && <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 ring-1 ring-violet-200">Payment first</span>}
                    <span className="flex items-center gap-1.5 text-sm text-slate-700"><K.icon size={15} /> {s.label}</span>
                    <span className="w-24 text-right font-semibold tabular-nums text-slate-900">{eur(r.eur)}</span>
                    <button onClick={() => setOpen(r.client_id)} className="rounded-full bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-800 hover:bg-sky-100">Open</button>
                  </li>
                );
              })}
              {!d.rows.length && <li className="px-5 py-8 text-center text-slate-500">Nothing due now.</li>}
            </ul>
            {d.matched > d.rows.length && <p className="mt-2 text-sm text-slate-500">The 60 largest of {d.matched.toLocaleString("en-GB")}, by amount overdue.</p>}
            <p className="mt-4 text-xs text-slate-400">Source: Sage (Paris) and EBP (Lyon) overdue invoices up to {d.as_of}; payer score from every invoice due. Demo: signing writes to the journal, no email or letter is sent.</p>
          </section>
        </div>
      )}
      {open && <Account id={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); load(); }} />}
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

function Account({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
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
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside role="dialog" aria-label="Collection step" onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-2xl overflow-y-auto bg-slate-50 shadow-2xl">
        <div className="sticky top-0 flex items-center gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-semibold text-slate-900">{a?.name ?? "Loading…"}</h2>
            {a && <p className="text-sm text-slate-500">Payer score {a.grade} · {a.invoices.length} overdue invoice{a.invoices.length > 1 ? "s" : ""} · {eur(a.eur)} incl. VAT</p>}
          </div>
          <button onClick={onClose} aria-label="Close (Esc)" className="rounded-full p-2 hover:bg-slate-100"><X size={20} /></button>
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
