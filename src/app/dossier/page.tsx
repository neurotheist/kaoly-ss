"use client";

import Link from "next/link";
import { usePoll } from "@/lib/useApi";

type D = {
  losses: { as_of: string; total_eur: number; bars: { label: string; eur: number }[]; cash_stuck: { label: string; eur: number }; bottlenecks: { label: string; Paris: string; Lyon: string }[] };
  shadow: { invoices_replayed: number; agreement_rate: number };
  merge: { clients: Record<string, number>; totals: Record<string, number> };
  recovered_eur: number; signed_eur: number; saved_eur: number; validated: number;
};
type L = { label: string; eur: number; count: number };
type M = { money: { lost: L[]; now: L[]; cash: L; yearly: L[] } };
const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export default function Dossier() {
  const d = usePoll<D>("/api/direction", 10000);
  const c = usePoll<M>("/api/cockpit", 10000);
  if (!d || !c) return <div className="p-10 text-slate-500">Loading…</div>;
  return (
    <div className="min-h-dvh bg-white text-slate-800">
      <div className="mx-auto max-w-3xl px-6 py-10 text-sm leading-relaxed">
        <div className="flex items-center justify-between print:hidden">
          <Link href="/direction" className="text-slate-500">← Management</Link>
          <button onClick={() => window.print()} className="rounded-lg bg-slate-900 px-3 py-2 text-white">Print / PDF</button>
        </div>
        <h1 className="mt-6 text-2xl font-semibold">Brévane Froid & Cuisine · Report for the court administrator</h1>
        <p className="text-slate-500">Generated from the Brévane Cockpit on {new Date().toLocaleDateString("en-GB")} · data as of 30/11/2026</p>

        <h2 className="mt-6 text-lg font-semibold">1. What the data shows</h2>
        <p className="text-slate-500">Three amounts of a different nature: they do not add up.</p>
        <Block title="Lost over the last 24 months (cannot be recovered)" rows={c.money.lost} />
        <Block title="Recoverable now (one-off)" rows={[...c.money.now, c.money.cash]} note="Overdue invoices are cash (incl. VAT), not profit." />
        <Block title="To win every year (revenue, before margin)" rows={c.money.yearly} />
        <p className="mt-2 text-slate-500">Lyon unbilled visits: approximate amount (contract matched by client code).</p>

        <h2 className="mt-6 text-lg font-semibold">2. Actions taken</h2>
        <p>{d.validated} actions signed by a person in the action queue, for <b>{eur(d.signed_eur)}</b> excl. VAT signed, of which <b>{eur(d.saved_eur)}</b> Brévane would not have had without the tool (invoices over 14 days old, warranties, invoices never reminded). Every action is in the journal (who, when, amount, reason) and in the Sage / EBP export file.</p>

        <h2 className="mt-6 text-lg font-semibold">3. Reliability of the amounts</h2>
        <p>Amounts are computed by a rule engine (2026 rate card, 2026 contract terms, catalogue), never by AI. Replayed on {d.shadow.invoices_replayed.toLocaleString("en-GB")} real Paris invoices, it agrees on {(d.shadow.agreement_rate * 100).toFixed(1)}% (±10% tolerance).</p>

        <h2 className="mt-6 text-lg font-semibold">4. One client file for Paris + Lyon</h2>
        <p>{d.merge.clients.source_rows?.toLocaleString("en-GB")} source records merged into {d.merge.clients.golden_clients?.toLocaleString("en-GB")} clients; {d.merge.totals.machines?.toLocaleString("en-GB")} machines and {d.merge.totals.visits?.toLocaleString("en-GB")} jobs linked.</p>

        <h2 className="mt-6 text-lg font-semibold">5. Measured bottlenecks</h2>
        <ul className="mt-2 list-disc pl-5">{d.losses.bottlenecks.map((b) => <li key={b.label}>{b.label}: Paris {b.Paris}, Lyon {b.Lyon}</li>)}</ul>

        <h2 className="mt-6 text-lg font-semibold">6. Compliance with the safeguard procedure</h2>
        <p>No hiring, no layoffs. Cost: €600 excl. VAT per month (€7,200 a year), plus 10% of amounts saved and collected. The yearly total is capped at €9,900 excl. VAT; above that, the administrator&apos;s written approval is required. Data hosted in the EU, masked before any AI processing.</p>
      </div>
    </div>
  );
}

function Block({ title, rows, note }: { title: string; rows: L[]; note?: string }) {
  return (
    <div className="mt-3 rounded-lg border border-slate-200 p-3">
      <div className="font-semibold">{title}</div>
      <ul className="mt-1 list-disc pl-5">{rows.map((r) => <li key={r.label}>{r.label}: <b>{eur(r.eur)}</b> ({r.count.toLocaleString("en-GB")} rows)</li>)}</ul>
      {note && <p className="mt-1 text-slate-500">{note}</p>}
    </div>
  );
}
