import Link from "next/link";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { readFileSync } from "node:fs";
import path from "node:path";
import { BarChart3, ClipboardCheck, Phone, Users, Wrench } from "lucide-react";
import { actions } from "@/lib/data";
import { Logo } from "@/components/Logo";

const ROLES: { role: string; sees: string; can: string; cannot: string }[] = [
  { role: "Client", sees: "Their own request and its summary", can: "Confirm or change it before any technician is sent", cannot: "See other clients or internal prices" },
  { role: "Technician", sees: "Their schedule, the machine record, their van", can: "Dictate a report", cannot: "Set a price or approve an invoice" },
  { role: "Back office", sees: "The action queue, invoices, the journal", can: "Approve, edit (reason needed beyond ±10%), refuse (reason required), export to Sage/EBP", cannot: "Erase a journal line" },
  { role: "Management", sees: "Everything: losses, bottlenecks, trust, journal", can: "Lift the 6-week rule, set the assumptions", cannot: "Change a computed amount without signing" },
];

const eur = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 1 })} M€` : `${Math.round(n / 1000).toLocaleString("en-GB")} k€`);

export default function Home() {
  const a = actions() as Record<string, { count: number; total_eur: number; [k: string]: unknown }>;
  const inbox = JSON.parse(readFileSync(path.join(process.cwd(), "data", "inbox.json"), "utf8")).stats as { repair_threads: number };
  const heat = JSON.parse(readFileSync(path.join(process.cwd(), "data", "heat.json"), "utf8")).campaign as { hot_cold_machines: number };
  const STEPS = [
    { n: 1, verb: "Capture", what: "Voice, AI call or email. The client confirms.", kpi: inbox.repair_threads.toLocaleString("en-GB"), kpiL: "emails retyped by hand", icon: Phone,
      links: [["/client", "Client"], ["/boite", "Emails"]] },
    { n: 2, verb: "Dispatch", what: "The best free technician. Live tracking.", kpi: "62", kpiL: "technician profiles", icon: Users,
      links: [["/techniciens", "Profiles"], ["/tech", "Schedule"]] },
    { n: 3, verb: "Close", what: "Dictated report, correct invoice the same day.", kpi: a.invoices.count.toLocaleString("en-GB"), kpiL: "visits never invoiced", icon: Wrench,
      links: [["/tech", "Technician"], ["/console", "Big screen"]] },
    { n: 4, verb: "Collect", what: "Reminders, quotes, contracts, warranties.", kpi: eur(Number(a.reminders.never_reminded_eur)), kpiL: "unpaid, never reminded", icon: ClipboardCheck,
      links: [["/admin", "Back office"]] },
    { n: 5, verb: "Grow", what: "Heatwave, offers, contracts to reprice.", kpi: heat.hot_cold_machines.toLocaleString("en-GB"), kpiL: "at-risk machines before summer", icon: BarChart3,
      links: [["/direction", "Management"]] },
  ] as const;
  return (
    <div className="min-h-dvh bg-night text-slate-200">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-14">
        <div className="flex items-center justify-between">
          <Logo size="lg" />
          <span className="hidden rounded-full border border-sky-300/20 bg-sky-400/10 px-3 py-1 text-xs font-medium text-sky-200 sm:inline">Operations cockpit</span>
        </div>
        <h1 className="mt-10 max-w-3xl text-3xl font-semibold tracking-tight text-white sm:text-5xl">From the client&apos;s first word to payment, nothing gets lost.</h1>
        <p className="mt-3 text-lg text-sky-100/70">Paris and Lyon in one place. AI prepares, a person signs.</p>

        <ol className="mt-10 grid gap-3 md:grid-cols-5">
          {STEPS.map(({ n, verb, what, kpi, kpiL, icon: Icon, links }) => (
            <li key={verb} className="flex flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-5 shadow-xl shadow-black/10 backdrop-blur transition hover:border-sky-300/30">
              <div className="flex items-center gap-2 text-sky-300"><span className="grid h-7 w-7 place-items-center rounded-full bg-sky-500/15 text-sm font-bold">{n}</span><Icon size={18} /></div>
              <h2 className="mt-3 text-xl font-semibold text-white">{verb}</h2>
              <p className="mt-1 text-[15px] leading-snug text-slate-300">{what}</p>
              <div className="mt-4 text-3xl font-semibold text-white">{kpi}</div>
              <div className="text-sm text-slate-400">{kpiL}</div>
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                {links.map(([h, l], i) => (
                  <Link key={h + l} href={h} className={`rounded-lg px-3 py-2 text-sm font-medium ${i === 0 ? "bg-sky-600 text-white hover:bg-sky-500" : "border border-white/15 text-slate-200 hover:bg-white/5"}`}>{l} →</Link>
                ))}
              </div>
            </li>
          ))}
        </ol>

        <details className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <summary className="cursor-pointer text-base font-semibold text-white">Who sees what · the AI agents and their permissions</summary>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {ROLES.map((r) => (
              <div key={r.role} className="rounded-xl border border-white/10 p-4 text-sm">
                <div className="font-semibold text-white">{r.role}</div>
                <div className="mt-2 text-slate-300">{r.sees}</div>
                <div className="mt-1 text-emerald-300">✓ {r.can}</div>
                <div className="mt-1 text-red-300">✗ {r.cannot}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-1.5">Actor</th><th>Creates</th><th>Reads</th></tr></thead>
              <tbody>{Object.entries(PERMISSIONS).map(([k, p]) => (
                <tr key={k} className="border-t border-white/5"><td className="py-1.5 pr-3 text-slate-200">{p.ai ? "🤖 " : "⚙️ "}{k}</td><td className="pr-3 font-mono text-sky-300">{p.creates.join(", ")}</td><td className="text-slate-400">{p.reads}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">Demo without login (hackathon rule). In production each role signs in; permissions are already enforced by the server.</p>
        </details>
        <p className="mt-8 text-xs text-slate-500">Brévane synthetic data · Kaoly hackathon, 19 December 2026.</p>
      </div>
    </div>
  );
}
