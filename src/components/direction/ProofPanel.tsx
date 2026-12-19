"use client";
// The proof path, in the right-hand panel: lever → causes → source lines → the voucher with its calculation.
import { useEffect, useState } from "react";
import { ArrowLeft, Check, TriangleAlert } from "lucide-react";
import { eur, eur2, keur, num, pct0 } from "./ui";
import type { Step } from "./Cascade";

type Cause = { label: string; eur: number; count: number; note: string; tone: "red" | "green" | "blue" };
type Line = { id: string; title: string; sub: string; amount: number; flag?: string };
type Proof = { lever: string; nature: { nature: string; basis: string }; causes: Cause[]; annualisation: string; total: number; shown: number; lines: Line[] };
type Voucher = { id: string; title: string; what: { label: string; value: string }[]; calc: { label: string; value: string }[]; total: string; absence: string; reconciles: boolean; note?: string };

const TONE = { red: "text-red-700", green: "text-emerald-700", blue: "text-sky-700" } as const;

export function ProofPanel({ step, signed }: { step: Step; signed: boolean }) {
  const [p, setP] = useState<Proof | null>(null);
  const [v, setV] = useState<Voucher | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { fetch(`/api/cockpit/proof?lever=${step.key}`).then((r) => r.json()).then(setP).catch(() => setErr("Could not load the rows.")); }, [step.key]);
  const open = (id: string) => fetch(`/api/cockpit/proof?lever=${step.key}&id=${encodeURIComponent(id)}`).then((r) => r.json()).then(setV).catch(() => setErr("Job sheet not found."));

  if (v) {
    return (
      <div className="space-y-4 text-[15px]">
        <button onClick={() => setV(null)} className="flex items-center gap-1 font-medium text-sky-700"><ArrowLeft size={16} /> Back to the rows</button>
        <div className="text-xl font-semibold leading-snug">{v.title}</div>
        <dl className="space-y-1.5">{v.what.map((w) => <div key={w.label} className="flex gap-3"><dt className="w-36 shrink-0 text-slate-500">{w.label}</dt><dd>{w.value}</dd></div>)}</dl>
        <div className="rounded-xl bg-white p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">The calculation, line by line</div>
          {v.calc.map((c) => <div key={c.label} className="flex justify-between gap-4 py-1"><span>{c.label}</span><span className="tabular-nums">{c.value}</span></div>)}
          <div className="mt-2 border-t border-slate-200 pt-2 font-semibold">{v.total}</div>
        </div>
        <div className="flex items-start gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-emerald-800"><Check size={18} className="mt-0.5 shrink-0" /><span>{v.absence}</span></div>
        {!v.reconciles && <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-4 py-3 text-amber-800"><TriangleAlert size={18} className="mt-0.5 shrink-0" />This job sheet does not recompute exactly: check it before any invoice.</div>}
        {v.note && <div className="text-sm text-slate-500">{v.note}</div>}
        <div className="text-sm text-slate-500">Computed by code with the 2026 rate card. No AI model produced this amount.</div>
      </div>
    );
  }
  return (
    <div className="space-y-5 text-[15px]">
      <div>
        <div className="text-xl font-semibold leading-snug">{step.label}</div>
        <div className="text-slate-500">{step.owner}</div>
      </div>
      <div className="rounded-xl bg-white p-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">From gross amount to effect on the result</div>
        <div className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
          <span>Gross amount per year</span><span className="text-right">{eur(step.gross)}</span>
          <span>× margin ({step.nature.toLowerCase()})</span><span className="text-right">{pct0(step.margin)}</span>
          <span>× success rate</span><span className="text-right">{pct0(step.realization)}</span>
          <span className="border-t border-slate-200 pt-1 font-semibold">= effect on the result</span><span className="border-t border-slate-200 pt-1 text-right font-semibold text-sky-700">{eur(step.effect)}</span>
        </div>
        <div className="mt-2 text-sm text-slate-500">{signed ? "Margin and success rate signed by the CFO." : <b className="text-amber-700">Margin and success rate: assumptions not signed.</b>} {p?.nature.basis}</div>
      </div>
      {err && <div className="text-red-600">{err}</div>}
      {!p && !err && <div className="text-slate-500">Loading rows…</div>}
      {p && (
        <>
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">The causes</div>
            <div className="space-y-2">
              {p.causes.map((c) => (
                <div key={c.label} className="rounded-xl bg-white p-3">
                  <div className="flex justify-between gap-3"><span className="font-medium">{c.label}</span><span className={`font-semibold tabular-nums ${TONE[c.tone]}`}>{keur(c.eur)}</span></div>
                  <div className="text-sm text-slate-500">{num(c.count)} rows · {c.note}</div>
                </div>
              ))}
            </div>
            <div className="mt-1 text-sm text-slate-500">{p.annualisation}</div>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">The rows ({p.shown} largest of {num(p.total)})</div>
            <ul className="divide-y divide-slate-100">
              {p.lines.map((l) => (
                <li key={l.id}>
                  <button onClick={() => open(l.id)} className="flex w-full gap-3 py-2.5 text-left hover:bg-white">
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{l.title}</div><div className="truncate text-sm text-slate-500">{l.id} · {l.sub}</div></div>
                    <div className="font-semibold tabular-nums">{eur2(l.amount)}</div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
