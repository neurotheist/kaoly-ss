"use client";
// Créances: the CFO's request ("a receivables dashboard by customer and a collections follow-up plan"), as a view of the CEO cockpit.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Card, Kicker, Stat, eur, eur2, keur, num, pct0, dateFr } from "./ui";

export type Rec = {
  as_of: string; data_through: string;
  open: { count: number; eur: number; not_due_eur: number }; overdue: { count: number; eur: number }; never_reminded: { count: number; eur: number };
  over_180: { count: number; eur: number };
  aging: { key: string; label: string; count: number; eur: number; never_reminded: number; never_eur: number }[];
  dso: { computed_days: number; claimed_days: number; open_ttc: number; revenue_12m_ttc: number };
  payment: { median_terms_days: number; median_days_to_pay: number; paid_late_share: number; median_days_late_when_late: number; reminders_per_invoice: number };
  by_branch: Record<string, { overdue_count: number; overdue_eur: number; never_reminded: number; never_reminded_eur: number; median_days_to_pay: number; paid_late_share: number }>;
  top10_share: number; customers_total: number;
};
type Cust = { client_id: string; name: string; overdue_eur: number; overdue_n: number; oldest_days_late: number; reminders: number; never_n: number; never_eur: number; branches: string[]; grade: string | null };
type L = { id: string; branch: string; amount: number; due: string; days_late: number; reminders: number };
const GRADE = "A: pays on time · B: sometimes late · C: often late · D: almost always late";

export function ReceivablesView({ rec, why }: { rec: Rec; why: (id: string) => void }) {
  const [custs, setCusts] = useState<Cust[] | null>(null);
  const [q, setQ] = useState("");
  const [onlyNever, setOnlyNever] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lines, setLines] = useState<Record<string, L[]>>({});
  useEffect(() => { fetch("/api/cockpit/receivables").then((r) => r.json()).then((j) => setCusts(j.customers)); }, []);
  const maxAging = Math.max(...rec.aging.map((a) => a.eur));
  const a = Object.fromEntries(rec.aging.map((x) => [x.key, x]));
  const old = a["91-180"].never_eur + a[">180"].never_eur;
  const oldN = a["91-180"].never_reminded + a[">180"].never_reminded;
  const young = a["0-30"].never_eur + a["31-60"].never_eur + a["61-90"].never_eur;
  const youngN = a["0-30"].never_reminded + a["31-60"].never_reminded + a["61-90"].never_reminded;
  const asked = ["61-90", "91-180", ">180"].reduce((s, k) => s + (a[k].eur - a[k].never_eur), 0);
  const askedN = ["61-90", "91-180", ">180"].reduce((s, k) => s + (a[k].count - a[k].never_reminded), 0);
  const rows = (custs ?? []).filter((c) => (!onlyNever || c.never_n > 0) && (!q || c.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 60);
  const toggle = async (id: string) => {
    setOpenId(openId === id ? null : id);
    if (!lines[id]) { const j = await fetch(`/api/cockpit/receivables?client=${id}`).then((r) => r.json()); setLines((m) => ({ ...m, [id]: j.lines })); }
  };
  return (
    <>
      <p className="text-[17px] text-slate-500">Money already earned but not yet collected. This is <b>cash</b>, not result: these numbers do not count in the cascade. Invoices up to {dateFr(rec.data_through)}.</p>
      <Card>
        <Kicker>The five cash numbers</Kicker>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Open receivables (incl. VAT)" value={keur(rec.open.eur)} sub={`${num(rec.open.count)} invoices`} />
          <Stat label="Of which overdue" value={keur(rec.overdue.eur)} sub={`${num(rec.overdue.count)} invoices`} tone="text-amber-700" />
          <Stat label="Never reminded" value={keur(rec.never_reminded.eur)} sub={`${num(rec.never_reminded.count)} invoices`} tone="text-red-700" />
          <Stat label="Over 180 days" value={keur(rec.over_180.eur)} sub={`${num(rec.over_180.count)} invoices`} tone="text-red-700" />
          <Stat label="DSO computed" value={`${Math.round(rec.dso.computed_days)} days`} sub={`${rec.dso.claimed_days} days claimed`} />
        </div>
        <button onClick={() => why("dso")} className="mt-3 text-sm font-medium text-sky-700">Why {Math.round(rec.dso.computed_days)} days and not {rec.dso.claimed_days}? How it is computed</button>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <Kicker>Age of overdue invoices (days after due date)</Kicker>
          <div className="mt-3 space-y-2.5">
            {rec.aging.map((x) => (
              <div key={x.key}>
                <div className="flex justify-between text-[15px]"><span>{x.key.startsWith(">") ? `Over ${x.key.slice(1)} days` : `${x.key.replace("-", " to ")} days`}</span><span className="tabular-nums"><b>{keur(x.eur)}</b> · {num(x.count)} invoices</span></div>
                <div className="mt-1 h-2.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-400" style={{ width: `${(x.eur / maxAging) * 100}%` }} /></div>
                <div className="text-sm text-slate-500">of which {num(x.never_reminded)} never reminded ({keur(x.never_eur)})</div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <Kicker>The reminder plan, oldest first</Kicker>
          <ol className="mt-3 space-y-3 text-[15px]">
            <li className="rounded-xl bg-white p-3"><b>1 · Never reminded, over 90 days</b><div className="tabular-nums">{keur(old)} · {num(oldN)} invoices</div><div className="text-sm text-slate-500">The longer we wait, the less we recover. One reminder per invoice, drafted by the agent, signed by a person.</div></li>
            <li className="rounded-xl bg-white p-3"><b>2 · Never reminded, 0 to 90 days</b><div className="tabular-nums">{keur(young)} · {num(youngN)} invoices</div><div className="text-sm text-slate-500">The bulk: no reminder today, even for small amounts.</div></li>
            <li className="rounded-xl bg-white p-3"><b>3 · Already reminded, unpaid over 60 days</b><div className="tabular-nums">{keur(asked)} · {num(askedN)} invoices</div><div className="text-sm text-slate-500">Call from the CFO, then formal notice.</div></li>
          </ol>
          <Link href="/admin?desk=collections" className="mt-3 inline-flex items-center gap-1 text-[15px] font-medium text-sky-700">Prepare the reminders in the action queue <ArrowRight size={16} /></Link>
        </Card>
      </div>

      <Card>
        <Kicker>What the data shows</Kicker>
        <ul className="mt-2 space-y-1.5 text-[15px] text-slate-700">
          <li>The 10 largest debtors are only <b>{pct0(rec.top10_share)}</b> of overdue invoices, spread over {num(rec.customers_total)} clients: the problem is the bulk, not a few accounts.</li>
          <li><b>{pct0(rec.payment.paid_late_share)}</b> of paid invoices were paid after the due date (median delay {rec.payment.median_days_late_when_late} days). Median time to pay: {rec.payment.median_days_to_pay} days, for median contract terms of {rec.payment.median_terms_days} days.</li>
          <li>An invoice gets {rec.payment.reminders_per_invoice.toLocaleString("en-GB")} reminders on average.</li>
        </ul>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <Kicker>By client (Paris and Lyon together)</Kicker>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a client" className="ml-auto min-w-44 rounded-lg border border-slate-200 bg-transparent px-3 py-1.5 text-[15px]" />
          <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" checked={onlyNever} onChange={(e) => setOnlyNever(e.target.checked)} /> Never reminded</label>
        </div>
        {!custs ? <div className="mt-3 text-slate-500">Chargement…</div> : (
          <div className="mt-3 divide-y divide-slate-100">
            {rows.map((c) => (
              <div key={c.client_id}>
                <button onClick={() => toggle(c.client_id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 py-2.5 text-left hover:bg-white md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                  <div className="min-w-0"><div className="truncate font-medium">{c.name}</div><div className="text-sm text-slate-500">{c.branches.join(" + ")}{c.grade ? ` · payeur ${c.grade}` : ""}</div></div>
                  <div className="text-right font-semibold tabular-nums">{eur(c.overdue_eur)}</div>
                  <div className="hidden text-right text-slate-500 md:block">{c.overdue_n} fact. · {c.oldest_days_late} j</div>
                  <div className="hidden text-right text-slate-500 md:block">{c.never_n ? `${c.never_n} never reminded` : "reminded"}</div>
                  <ChevronDown size={16} className={`hidden text-slate-500 md:block ${openId === c.client_id ? "rotate-180" : ""}`} />
                </button>
                {openId === c.client_id && (
                  <div className="mb-3 rounded-xl bg-white p-3 text-[15px]">
                    {(lines[c.client_id] ?? []).map((l) => <div key={l.id} className="flex justify-between gap-3 py-1"><span>{l.id} · {l.branch} · due {l.due} ({l.days_late} days)</span><span className="tabular-nums">{eur2(l.amount)} · {l.reminders} reminder{l.reminders > 1 ? "s" : ""}</span></div>)}
                    {!lines[c.client_id] && <span className="text-slate-500">Chargement…</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 text-sm text-slate-500">First 60 of {num(rec.customers_total)} clients, by overdue amount. {GRADE}.</div>
      </Card>
    </>
  );
}
