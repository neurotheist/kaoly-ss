"use client";
// Paris and Lyon, honestly: what can be measured side by side, what people claim, and what the data says.
// No profit or margin per branch is shown anywhere: Brévane has no cost accounting by site, so it cannot be known.
import { Ban, Check, X } from "lucide-react";
import { Card, Kicker, keur, num, pct0 } from "./ui";
import type { Rec } from "./Receivables";

export type Claim = { who: string; says: string; verdict: "contradicted" | "confirmed" | "unmeasurable"; data: string; source: string };
type FlowStep = { key: string; label: string; Paris: string; Lyon: string; note: string; leak?: Record<string, { count: number; eur: number }> };

const V = {
  contradicted: { label: "Non confirmé", cls: "bg-red-500/15 text-red-300", Icon: X },
  confirmed: { label: "Confirmé", cls: "bg-emerald-500/15 text-emerald-300", Icon: Check },
  unmeasurable: { label: "Non mesurable", cls: "bg-slate-500/20 text-slate-300", Icon: Ban },
} as const;

export function BranchesView({ steps, rec, claims }: { steps: FlowStep[]; rec: Rec; claims: Claim[] }) {
  const st = Object.fromEntries(steps.map((s) => [s.key, s]));
  const rows: [string, string, string, string][] = [
    ["Délai demande → technicien sur place (médiane)", st.request.Paris, st.request.Lyon, "Lyon : date seule, sans l'heure"],
    ["Part de revisites", st.visit.Paris.replace(" de revisites", ""), st.visit.Lyon.replace(" de revisites", ""), "Interventions terminées"],
    ["Rapport saisi (médiane)", st.report.Paris, st.report.Lyon, "Lyon : bons papier retapés"],
    ["Délai visite → facture (médiane)", st.invoice.Paris, st.invoice.Lyon, "Factures Sage et EBP"],
    ["Visites terminées jamais facturées, 24 mois", `${num(st.invoice.leak!.Paris.count)} · ${keur(st.invoice.leak!.Paris.eur)}`, `${num(st.invoice.leak!.Lyon.count)} · ${keur(st.invoice.leak!.Lyon.eur)}`, "À Lyon, contrat jugé par code client : approximatif"],
    ["Délai de paiement médian", `${rec.by_branch.Paris.median_days_to_pay} j`, `${rec.by_branch.Lyon.median_days_to_pay} j`, "Factures payées"],
    ["Factures payées après l'échéance", pct0(rec.by_branch.Paris.paid_late_share), pct0(rec.by_branch.Lyon.paid_late_share), "Factures payées"],
    ["Factures échues jamais relancées", `${num(rec.by_branch.Paris.never_reminded)} · ${keur(rec.by_branch.Paris.never_reminded_eur)}`, `${num(rec.by_branch.Lyon.never_reminded)} · ${keur(rec.by_branch.Lyon.never_reminded_eur)}`, "TTC"],
  ];
  return (
    <>
      <p className="text-[17px] text-slate-400">Ce qui se mesure des deux côtés, avec la même méthode. Aucun résultat ni marge par agence n&apos;est affiché : Brévane n&apos;a pas de comptabilité analytique par site, donc personne ne peut aujourd&apos;hui confirmer ni contredire « Lyon est plus rentable ».</p>
      <Card>
        <Kicker>Paris et Lyon, côte à côte</Kicker>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[15px]">
            <thead><tr className="text-left text-sm text-slate-400"><th className="pb-2 font-medium">Mesure</th><th className="pb-2 text-right font-medium">Paris</th><th className="pb-2 text-right font-medium">Lyon</th><th className="hidden pb-2 pl-4 font-medium md:table-cell">Source</th></tr></thead>
            <tbody className="divide-y divide-white/5">
              {rows.map(([m, p, l, src]) => (
                <tr key={m}><td className="py-2.5 pr-3">{m}</td><td className="py-2.5 text-right font-semibold tabular-nums">{p}</td><td className="py-2.5 text-right font-semibold tabular-nums">{l}</td><td className="hidden py-2.5 pl-4 text-sm text-slate-400 md:table-cell">{src}</td></tr>
              ))}
              <tr><td className="py-2.5 pr-3">Résultat ou marge par agence</td><td colSpan={2} className="py-2.5 text-right text-slate-400">Non disponible</td><td className="hidden py-2.5 pl-4 text-sm text-slate-400 md:table-cell">Pas de comptabilité analytique</td></tr>
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <Kicker>Ce qu&apos;on affirme, ce que montrent les données</Kicker>
        <div className="mt-3 space-y-3">
          {claims.map((c) => {
            const v = V[c.verdict];
            return (
              <div key={c.says + c.who} className="rounded-xl bg-white/[0.05] p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1"><div className="text-sm text-slate-400">{c.who}</div><div className="text-[17px] font-medium">« {c.says} »</div></div>
                  <span className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium ${v.cls}`}><v.Icon size={14} />{v.label}</span>
                </div>
                <div className="mt-2 text-[15px] text-slate-200">{c.data}</div>
                <div className="text-sm text-slate-400">Source : {c.source}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}
