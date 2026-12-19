"use client";

import Link from "next/link";
import { usePoll } from "@/lib/useApi";
import { FEE, roi } from "@/lib/offer";

const eur = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export default function Contrat() {
  const d = usePoll<{ signed_eur: number; saved_eur: number; validated: number; losses: { total_eur: number } }>("/api/direction", 3000);
  const rec = d?.saved_eur ?? 0;
  const signed = d?.signed_eur ?? 0;
  const yearFee = FEE.monthly * 12;
  const PRICE: [string, string, string][] = [
    ["Set-up and shadow mode (30 days)", "€0", "We carry the start-up risk; the CFO sees the agreement rate before paying."],
    ["Monthly fee", `€${FEE.monthly} excl. VAT / month (€${yearFee.toLocaleString("en-GB")} a year, under the €10,000 threshold)`, "Covers EU hosting and the AI models."],
    ["Result share", "10% of euros collected thanks to an approved action, only on the “saved” base (invoices over 14 days old, warranties, invoices never reminded), capped so the yearly total stays under €10,000; above that, the administrator's written approval is required", "Brévane only pays on cash collected that it would not otherwise have had, never on signed but unpaid amounts."],
    ["Guarantee", "If, over the first 3 months, saved euros collected are lower than what we billed, the difference is refunded", "The risk stays with us."],
    ["Report for the administrator", "Included", "Document required by the court before 30 June 2027."],
    ["Termination", "At any time, 30 days' notice; data and rules returned to Brévane", "No lock-in."],
  ];
  const CLAUSES: [string, string][] = [
    ["Parties", "Our team, an AI agency (the provider), and Brévane Froid & Cuisine SAS, represented by its management, with the court administrator informed."],
    ["Purpose", "Provision of the Brévane Cockpit: client and technician voice, signed action queue, management dashboard."],
    ["Phases", "January: set-up and shadow mode. February: live in Paris. March: rollout to Lyon. April to June: review and court report."],
    ["Price", "As in the table above. Yearly fee: €7,200 excl. VAT. Fee and result share combined do not exceed €9,900 excl. VAT over twelve months without the court administrator's written approval, in line with the safeguard procedure."],
    ["Measuring the result", "A “signed euro” is an amount excl. VAT from an approved action in the journal. Only signed euros from the saved base (what Brévane would not have had without the tool) count for the result share, and only once collected. The CFO can audit every line."],
    ["Data", "Hosted in the EU, masked before AI (names, phones, company IDs), role-based access; fully reversible."],
    ["What we do not promise", "A guaranteed recovery amount (estimates are ranges), or certified regulatory compliance."],
    ["Term and exit", "Twelve months, cancellable with 30 days' notice."],
    ["Signatures", "For Brévane: ____________________     For the provider: ____________________"],
  ];
  return (
    <div className="min-h-dvh bg-[#f7f6f2] text-slate-800">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <div className="flex items-center justify-between print:hidden">
          <Link href="/direction" className="text-sm text-slate-500">← Management</Link>
          <button onClick={() => window.print()} className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">Print / PDF</button>
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Contract proposal · Brévane Cockpit</h1>
        <p className="mt-2 text-slate-600">Almost nothing up front, paid on cash actually collected, with a risk cap for Brévane. Compliant with the safeguard procedure: no investment over €10,000 without approval.</p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Box label="Euros signed to date" value={eur(signed)} sub={`of which saved: ${eur(rec)}`} />
          <Box label="Our matching fees" value={eur(FEE.monthly + FEE.share * rec)} sub={`€${FEE.monthly} fee + 10% of saved, once collected`} />
          <Box label="Return on fees" value={rec ? `× ${roi(rec).toLocaleString("en-GB", { maximumFractionDigits: 1 })}` : "—"} sub="based on actions actually signed" />
        </div>

        <h2 className="mt-10 text-xl font-semibold">Price structure</h2>
        <div className="overflow-x-auto">
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-slate-500"><tr><th className="py-2">Item</th><th>Proposal</th><th>Why</th></tr></thead>
          <tbody>{PRICE.map(([a, b, c]) => <tr key={a} className="border-t border-slate-200 align-top"><td className="py-2 pr-3 font-medium">{a}</td><td className="py-2 pr-3">{b}</td><td className="py-2 text-slate-600">{c}</td></tr>)}</tbody>
        </table></div>

        <h2 className="mt-10 text-xl font-semibold">The contract on one page</h2>
        <ol className="mt-3 space-y-2 text-sm">{CLAUSES.map(([a, b], i) => <li key={a}><b>{i + 1}. {a}:</b> {b}</li>)}</ol>
        <p className="mt-8 text-xs text-slate-500">Demo draft prepared for the Kaoly hackathon, not legal advice. Offer amounts are our team&apos;s working proposal; they do not come from the data.</p>
      </div>
    </div>
  );
}

function Box({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}
