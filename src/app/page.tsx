import Link from "next/link";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { RIGHTS, ROLES as ROLE_NAMES } from "@/lib/auth";
import { readFileSync } from "node:fs";
import path from "node:path";
import { BarChart3, ClipboardCheck, Phone, Users, Wrench } from "lucide-react";
import { actions } from "@/lib/data";
import { PickRole } from "@/components/PickRole";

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
    <div className="min-h-dvh bg-slate-50 text-slate-700">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="grid items-end gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-3 py-1 text-xs font-medium text-sky-800"><span className="h-1.5 w-1.5 rounded-full bg-sky-600" /> Operations cockpit · Paris + Lyon</span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl">From the client&apos;s first word to payment, nothing gets lost.</h1>
            <p className="mt-3 text-lg text-slate-600">AI prepares, a person signs. Every step is traced.</p>
          </div>
          <div className="flex gap-6 lg:justify-end">
            {[["5,290", "clients, one file"], ["62", "technicians"], ["0", "hires needed"]].map(([v, l]) => (
              <div key={l}><div className="text-3xl font-semibold tabular-nums text-slate-900">{v}</div><div className="text-sm text-slate-500">{l}</div></div>
            ))}
          </div>
        </div>

        <PickRole />

        <h2 className="mt-16 text-2xl font-semibold text-slate-900">How a job flows</h2>
        {/* the workflow as one timeline: no boxes, one line from capture to growth */}
        <ol className="relative mt-8 grid gap-10 md:grid-cols-5 md:gap-6">
          <div aria-hidden className="absolute left-7 top-7 hidden h-1 w-[calc(100%-3.5rem)] rounded-full bg-gradient-to-r from-sky-300 via-sky-500 to-indigo-500 md:block" />
          {STEPS.map(({ n, verb, what, kpi, kpiL, icon: Icon, links }) => (
            <li key={verb} className="relative flex gap-4 md:flex-col md:gap-0">
              <span className="relative z-10 grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-sky-700 shadow-md shadow-sky-900/10 ring-4 ring-slate-50">
                <Icon size={24} />
                <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-sky-600 text-[11px] font-bold text-white">{n}</span>
              </span>
              <div className="md:mt-5">
                <h2 className="text-xl font-semibold text-slate-900">{verb}</h2>
                <p className="mt-1 text-[15px] leading-snug text-slate-600">{what}</p>
                <div className="mt-4 text-3xl font-semibold tabular-nums text-sky-700">{kpi}</div>
                <div className="text-sm text-slate-500">{kpiL}</div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {links.map(([h, l], i) => (
                    <Link key={h + l} href={h} className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${i === 0 ? "bg-sky-600 text-white hover:bg-sky-700" : "text-sky-700 hover:bg-sky-50"}`}>{l} →</Link>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>

        <h2 className="mt-16 text-sm font-semibold uppercase tracking-wider text-slate-500">Who sees what</h2>
        <div className="mt-4 grid gap-8 md:grid-cols-2 xl:grid-cols-4">
          {ROLES.map((r, i) => {
            const Icon = [Phone, Wrench, ClipboardCheck, BarChart3][i];
            return (
              <div key={r.role} className="flex gap-3 text-sm">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-700"><Icon size={18} /></span>
                <div>
                  <div className="font-semibold text-slate-900">{r.role}</div>
                  <div className="mt-0.5 text-slate-600">{r.sees}</div>
                  <div className="mt-2 flex gap-1.5 text-emerald-700"><span>✓</span>{r.can}</div>
                  <div className="mt-1 flex gap-1.5 text-red-700"><span>✗</span>{r.cannot}</div>
                </div>
              </div>
            );
          })}
        </div>
        <details className="mt-10 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <summary className="cursor-pointer text-sm font-semibold text-slate-900">Permissions, checked by the server</summary>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-1.5">Action</th><th>Allowed roles (everyone else gets a refusal, logged)</th></tr></thead>
              <tbody>{Object.entries(RIGHTS).map(([k, roles]) => (
                <tr key={k} className="border-t border-slate-100"><td className="py-1.5 pr-3 font-mono text-sky-700">{k}</td><td className="text-slate-700">{roles.map((r) => ROLE_NAMES[r]).join(", ")}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="mt-6 text-sm font-semibold text-slate-900">AI agents and code: what each may create</div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-1.5">Actor</th><th>Creates</th><th>Reads</th></tr></thead>
              <tbody>{Object.entries(PERMISSIONS).map(([k, p]) => (
                <tr key={k} className="border-t border-slate-100"><td className="py-1.5 pr-3 text-slate-700">{p.ai ? "🤖 " : "⚙️ "}{k}</td><td className="pr-3 font-mono text-sky-700">{p.creates.join(", ")}</td><td className="text-slate-500">{p.reads}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">No passwords in the demo (hackathon rule): pick a role in the header. The server signs that choice in a cookie and checks it on every write. A technician cannot approve an invoice, the back office cannot take a management decision, and every refusal is written to the journal. The client confirms through the private link of their own request.</p>
        </details>
        <p className="mt-8 text-xs text-slate-500">Brévane synthetic data · Kaoly hackathon, 19 December 2026.</p>
      </div>
    </div>
  );
}
