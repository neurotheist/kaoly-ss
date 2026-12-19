"use client";
// Paris and Lyon, honestly: what can be measured side by side, what people claim, and what the data says.
// No profit or margin per branch is shown anywhere: Brévane has no cost accounting by site, so it cannot be known.
import { Ban, Check, X } from "lucide-react";
import { Card, Kicker, keur, num, pct0 } from "./ui";
import type { Rec } from "./Receivables";

export type Claim = { who: string; says: string; verdict: "contradicted" | "confirmed" | "unmeasurable"; data: string; source: string };
type FlowStep = { key: string; label: string; Paris: string; Lyon: string; note: string; leak?: Record<string, { count: number; eur: number }> };

const V = {
  contradicted: { label: "Not confirmed", cls: "bg-red-500/15 text-red-700", Icon: X },
  confirmed: { label: "Confirmed", cls: "bg-emerald-500/15 text-emerald-700", Icon: Check },
  unmeasurable: { label: "Cannot be measured", cls: "bg-slate-500/20 text-slate-600", Icon: Ban },
} as const;

export function BranchesView({ steps, rec, claims }: { steps: FlowStep[]; rec: Rec; claims: Claim[] }) {
  const st = Object.fromEntries(steps.map((s) => [s.key, s]));
  const rows: [string, string, string, string][] = [
    ["Request → technician on site (median)", st.request.Paris, st.request.Lyon, "Lyon: date only, no time"],
    ["Share of return visits", st.visit.Paris.replace(/ (de revisites|return visits)/, ""), st.visit.Lyon.replace(/ (de revisites|return visits)/, ""), "Completed jobs"],
    ["Report entered (median)", st.report.Paris, st.report.Lyon, "Lyon: paper job sheets retyped"],
    ["Visit → invoice (median)", st.invoice.Paris, st.invoice.Lyon, "Sage and EBP invoices"],
    ["Completed visits never invoiced, 24 months", `${num(st.invoice.leak!.Paris.count)} · ${keur(st.invoice.leak!.Paris.eur)}`, `${num(st.invoice.leak!.Lyon.count)} · ${keur(st.invoice.leak!.Lyon.eur)}`, "In Lyon, contract judged by client code: approximate"],
    ["Median time to pay", `${rec.by_branch.Paris.median_days_to_pay} days`, `${rec.by_branch.Lyon.median_days_to_pay} days`, "Paid invoices"],
    ["Invoices paid after the due date", pct0(rec.by_branch.Paris.paid_late_share), pct0(rec.by_branch.Lyon.paid_late_share), "Paid invoices"],
    ["Overdue invoices never reminded", `${num(rec.by_branch.Paris.never_reminded)} · ${keur(rec.by_branch.Paris.never_reminded_eur)}`, `${num(rec.by_branch.Lyon.never_reminded)} · ${keur(rec.by_branch.Lyon.never_reminded_eur)}`, "incl. VAT"],
  ];
  return (
    <>
      <p className="text-[17px] text-slate-500">What can be measured on both sides, with the same method. No result or margin per branch is shown: Brévane has no cost accounting per site, so nobody can confirm or deny &quot;Lyon is more profitable&quot; today.</p>
      <Card>
        <Kicker>Paris and Lyon, side by side</Kicker>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[15px]">
            <thead><tr className="text-left text-sm text-slate-500"><th className="pb-2 font-medium">Measure</th><th className="pb-2 text-right font-medium">Paris</th><th className="pb-2 text-right font-medium">Lyon</th><th className="hidden pb-2 pl-4 font-medium md:table-cell">Source</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(([m, p, l, src]) => (
                <tr key={m}><td className="py-2.5 pr-3">{m}</td><td className="py-2.5 text-right font-semibold tabular-nums">{p}</td><td className="py-2.5 text-right font-semibold tabular-nums">{l}</td><td className="hidden py-2.5 pl-4 text-sm text-slate-500 md:table-cell">{src}</td></tr>
              ))}
              <tr><td className="py-2.5 pr-3">Result or margin per branch</td><td colSpan={2} className="py-2.5 text-right text-slate-500">Not available</td><td className="hidden py-2.5 pl-4 text-sm text-slate-500 md:table-cell">No cost accounting</td></tr>
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <Kicker>What is claimed, what the data shows</Kicker>
        <div className="mt-3 space-y-3">
          {claims.map((c) => {
            const v = V[c.verdict];
            return (
              <div key={c.says + c.who} className="rounded-xl bg-white p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1"><div className="text-sm text-slate-500">{c.who}</div><div className="text-[17px] font-medium">&ldquo;{c.says}&rdquo;</div></div>
                  <span className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium ${v.cls}`}><v.Icon size={14} />{v.label}</span>
                </div>
                <div className="mt-2 text-[15px] text-slate-700">{c.data}</div>
                <div className="text-sm text-slate-500">Source: {c.source}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}
