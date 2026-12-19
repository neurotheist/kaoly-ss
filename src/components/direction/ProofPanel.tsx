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

const TONE = { red: "text-red-300", green: "text-emerald-300", blue: "text-sky-300" } as const;

export function ProofPanel({ step, signed }: { step: Step; signed: boolean }) {
  const [p, setP] = useState<Proof | null>(null);
  const [v, setV] = useState<Voucher | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { fetch(`/api/cockpit/proof?lever=${step.key}`).then((r) => r.json()).then(setP).catch(() => setErr("Impossible de charger les lignes.")); }, [step.key]);
  const open = (id: string) => fetch(`/api/cockpit/proof?lever=${step.key}&id=${encodeURIComponent(id)}`).then((r) => r.json()).then(setV).catch(() => setErr("Bon introuvable."));

  if (v) {
    return (
      <div className="space-y-4 text-[15px]">
        <button onClick={() => setV(null)} className="flex items-center gap-1 font-medium text-sky-300"><ArrowLeft size={16} /> Retour aux lignes</button>
        <div className="text-xl font-semibold leading-snug">{v.title}</div>
        <dl className="space-y-1.5">{v.what.map((w) => <div key={w.label} className="flex gap-3"><dt className="w-36 shrink-0 text-slate-400">{w.label}</dt><dd>{w.value}</dd></div>)}</dl>
        <div className="rounded-xl bg-white/[0.05] p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Le calcul, ligne par ligne</div>
          {v.calc.map((c) => <div key={c.label} className="flex justify-between gap-4 py-1"><span>{c.label}</span><span className="tabular-nums">{c.value}</span></div>)}
          <div className="mt-2 border-t border-white/10 pt-2 font-semibold">{v.total}</div>
        </div>
        <div className="flex items-start gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-emerald-200"><Check size={18} className="mt-0.5 shrink-0" /><span>{v.absence}</span></div>
        {!v.reconciles && <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-4 py-3 text-amber-200"><TriangleAlert size={18} className="mt-0.5 shrink-0" />Ce bon ne se recalcule pas exactement : à examiner avant toute facture.</div>}
        {v.note && <div className="text-sm text-slate-400">{v.note}</div>}
        <div className="text-sm text-slate-400">Calculé par du code avec la grille 2026. Aucun modèle d&apos;IA n&apos;a produit ce montant.</div>
      </div>
    );
  }
  return (
    <div className="space-y-5 text-[15px]">
      <div>
        <div className="text-xl font-semibold leading-snug">{step.label}</div>
        <div className="text-slate-400">{step.owner}</div>
      </div>
      <div className="rounded-xl bg-white/[0.05] p-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Du montant brut à l&apos;effet sur le résultat</div>
        <div className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
          <span>Montant brut par an</span><span className="text-right">{eur(step.gross)}</span>
          <span>× marge ({step.nature.toLowerCase()})</span><span className="text-right">{pct0(step.margin)}</span>
          <span>× taux de réalisation</span><span className="text-right">{pct0(step.realization)}</span>
          <span className="border-t border-white/10 pt-1 font-semibold">= effet sur le résultat</span><span className="border-t border-white/10 pt-1 text-right font-semibold text-sky-300">{eur(step.effect)}</span>
        </div>
        <div className="mt-2 text-sm text-slate-400">{signed ? "Marge et réalisation signées par la DAF." : <b className="text-amber-300">Marge et réalisation : hypothèses non signées.</b>} {p?.nature.basis}</div>
      </div>
      {err && <div className="text-red-400">{err}</div>}
      {!p && !err && <div className="text-slate-400">Chargement des lignes…</div>}
      {p && (
        <>
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Les causes</div>
            <div className="space-y-2">
              {p.causes.map((c) => (
                <div key={c.label} className="rounded-xl bg-white/[0.05] p-3">
                  <div className="flex justify-between gap-3"><span className="font-medium">{c.label}</span><span className={`font-semibold tabular-nums ${TONE[c.tone]}`}>{keur(c.eur)}</span></div>
                  <div className="text-sm text-slate-400">{num(c.count)} lignes · {c.note}</div>
                </div>
              ))}
            </div>
            <div className="mt-1 text-sm text-slate-400">{p.annualisation}</div>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Les lignes ({p.shown} plus grosses sur {num(p.total)})</div>
            <ul className="divide-y divide-white/5">
              {p.lines.map((l) => (
                <li key={l.id}>
                  <button onClick={() => open(l.id)} className="flex w-full gap-3 py-2.5 text-left hover:bg-white/[0.05]">
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{l.title}</div><div className="truncate text-sm text-slate-400">{l.id} · {l.sub}</div></div>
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
