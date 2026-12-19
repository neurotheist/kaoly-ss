"use client";

import { Fragment, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { beforeAfter } from "@/lib/cockpit/beforeafter";

export type BA = ReturnType<typeof beforeAfter>;
const keur = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n) >= 1e6 ? `€${(Math.abs(n) / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 2 })}M` : `€${Math.round(Math.abs(n) / 1000).toLocaleString("en-GB")}k`}`;

/** The CEO's first screen: what is lost every year today, what comes back with the product, and where that leaves the result. */
export function BeforeAfter({ d }: { d: BA }) {
  const [open, setOpen] = useState<string | null>(null);
  const gap = d.result_after;
  return (
    <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
      <div className="text-sm font-medium uppercase tracking-wide text-slate-500">Before and after, per year</div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Big label="Lost every year today" value={keur(d.lost_per_year)} sub="measured in Brévane's own invoices, contracts and visits" tone="text-rose-700" />
        <Big label="Profit brought back each year" value={`+${keur(d.recovered_result)}`} sub="conservative: every assumption is written below" tone="text-emerald-700" />
        <Big label="Net result" value={`${keur(d.result_2026)} → ${keur(gap)}`} sub={`2026 result, then with the product. Court target: ${keur(d.target)}`} tone="text-slate-900" />
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-2 font-normal">Where the money leaks</th>
              <th className="py-2 text-right font-normal">Lost per year (before)</th>
              <th className="py-2 text-right font-normal">Sales won back</th>
              <th className="py-2 text-right font-normal">Profit per year (after)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r) => (
              <Fragment key={r.key}>
                <tr className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => setOpen(open === r.key ? null : r.key)}>
                  <td className="py-2.5"><div className="font-medium text-slate-900">{r.label}</div><div className="text-xs text-slate-500">{r.before_what}</div></td>
                  <td className="py-2.5 text-right text-rose-700">{keur(r.before)}</td>
                  <td className="py-2.5 text-right text-slate-600">{r.after_sales ? keur(r.after_sales) : "·"}</td>
                  <td className="py-2.5 text-right font-semibold text-emerald-700">+{keur(r.after_result)}</td>
                  <td className="w-6 text-slate-400"><ChevronDown size={15} className={open === r.key ? "rotate-180" : ""} /></td>
                </tr>
                {open === r.key && (
                  <tr className="bg-slate-50"><td colSpan={5} className="px-3 py-2 text-xs leading-relaxed text-slate-600"><b className="text-slate-700">How:</b> {r.how} <span className="text-slate-500">Source: {r.source}.</span></td></tr>
                )}
              </Fragment>
            ))}
            <tr className="border-t-2 border-slate-200 font-semibold">
              <td className="py-2.5 text-slate-900">Total</td>
              <td className="py-2.5 text-right text-rose-700">{keur(d.lost_per_year)}</td>
              <td />
              <td className="py-2.5 text-right text-emerald-700">+{keur(d.recovered_result)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {d.cash_once.map((c) => (
          <div key={c.label} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3">
            <ArrowRight size={16} className="shrink-0 text-sky-600" />
            <div><div className="text-sm"><b className="text-slate-900">{keur(c.eur)}</b> · {c.label}</div><div className="text-xs text-slate-500">One-off cash, not counted in the profit above: {c.note}</div></div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">{d.cost.note} Click a line to see how it is calculated. Margins and acceptance rates are assumptions for the CFO to sign; they are replaced by measured values as actions are signed.</p>
    </section>
  );
}

function Big({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-4 py-3">
      <div className={`text-3xl font-semibold ${tone}`}>{value}</div>
      <div className="text-sm text-slate-700">{label}</div>
      <div className="mt-0.5 text-xs text-slate-500">{sub}</div>
    </div>
  );
}
