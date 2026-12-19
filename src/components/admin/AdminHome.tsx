"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileText, HandCoins, ListOrdered, Loader2, PhoneCall, ShieldCheck, Sprout, Wrench } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";

type Sum = { desk: string; counts: Record<string, number>; eur: Record<string, number>; extra?: Record<string, number> };
const eur = (n: number) => (n >= 1e6 ? `€${(n / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 1 })}M` : n.toLocaleString("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
const num = (n: number) => n.toLocaleString("en-GB");

/** Back office front door: one card per job, one number, one sentence, one button. The full desks open on click. */
export function AdminHome() {
  const [s, setS] = useState<Record<string, Sum> | null>(null);
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/desk?priority=1&limit=1", { cache: "no-store" }).then((r) => r.json()).then((j: { summaries: Sum[]; total: number }) => {
      setS(Object.fromEntries(j.summaries.map((x) => [x.desk, x]))); setTop(j.total);
    }).catch(() => setS({}));
  }, []);
  const now = (k: string, f: "counts" | "eur") => (s?.[k]?.[f].ready ?? 0) + (s?.[k]?.[f].todo ?? 0);

  const cards: { href: string; icon: typeof FileText; title: string; value: string; line: string; tone?: string }[] = s ? [
    { href: "/admin?desk=collections", icon: HandCoins, title: "Unpaid invoices", value: eur(now("collections", "eur")), line: `${num(now("collections", "counts"))} reminders ready. Sign them in batches.`, tone: "text-rose-700" },
    { href: "/admin?desk=billing", icon: FileText, title: "Visits to invoice", value: eur(now("billing", "eur")), line: `${num(now("billing", "counts"))} visits done, still billable this week.`, tone: "text-rose-700" },
    { href: "/admin?desk=quotes", icon: Wrench, title: "Quotes to follow up", value: eur(now("quotes", "eur")), line: `${num(now("quotes", "counts"))} open quotes. ${Math.round((s.quotes?.extra?.accept_rate ?? 0) * 100)}% usually say yes.` },
    { href: "/admin?desk=warranties", icon: ShieldCheck, title: "Warranties to claim", value: eur(now("warranties", "eur")), line: `${num(now("warranties", "counts"))} claims before the 60-day deadline.` },
    { href: "/admin?desk=service", icon: PhoneCall, title: "Calls to return", value: num(now("service", "counts")), line: "Clients waiting for a call back." },
    { href: "/growth", icon: Sprout, title: "Contracts", value: "Renewals", line: "Renewals due, lost contracts, prospects." },
  ] : [];

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-800">
      <PageHeader icon={ListOrdered} title="Back office" sub="What to sign today, biggest money first. Click a card to open the list." />
      <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-5">
        {!s ? <div className="grid h-40 place-items-center"><Loader2 className="animate-spin text-sky-600" /></div> : (
          <>
            <Link href="/admin?desk=priority" className="flex items-center gap-4 rounded-3xl bg-white p-5 ring-1 ring-slate-200 transition hover:ring-sky-300">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sky-50 text-sky-600"><ListOrdered size={22} /></span>
              <span className="flex-1"><span className="block text-lg font-semibold text-slate-900">Start with the priority queue</span><span className="text-sm text-slate-500">All jobs mixed, most urgent first{top ? ` · ${num(top)} items` : ""}.</span></span>
              <ArrowRight className="text-sky-600" />
            </Link>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {cards.map((c) => { const I = c.icon; return (
                <Link key={c.title} href={c.href} className="flex flex-col rounded-3xl bg-white p-4 ring-1 ring-slate-200 transition hover:ring-sky-300">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700"><I size={15} className="text-sky-600" /> {c.title}</span>
                  <span className={`mt-2 text-2xl font-semibold ${c.tone ?? "text-slate-900"}`}>{c.value}</span>
                  <span className="mt-1 flex-1 text-xs leading-snug text-slate-500">{c.line}</span>
                  <span className="mt-3 text-xs font-medium text-sky-700">Open →</span>
                </Link>); })}
            </div>
            <p className="text-center text-xs text-slate-500">Every signature is checked by role and written to the journal. Demo: nothing is sent.</p>
          </>
        )}
      </div>
    </div>
  );
}
