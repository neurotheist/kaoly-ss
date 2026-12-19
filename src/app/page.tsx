import Link from "next/link";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { RIGHTS, ROLES as ROLE_NAMES } from "@/lib/auth";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ArrowRight, BarChart3, ChevronRight, ClipboardCheck, Phone, Users, Wrench } from "lucide-react";
import { CountUp, DrawLine, ReplayBars, Reveal, Silk, TypeLines, Wave } from "@/components/fx";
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
  const monthly = JSON.parse(readFileSync(path.join(process.cwd(), "data", "heat.json"), "utf8")).monthly as { month: string; breakdowns_paris: number; breakdowns_lyon: number; calls: number; missed_pct: number }[];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mLabel = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(2, 4)}`;
  const TICKER: [string, string][] = [
    [a.invoices.count.toLocaleString("en-GB"), "visits never invoiced"],
    [eur(Number(a.reminders.never_reminded_eur)), "unpaid, never reminded"],
    [inbox.repair_threads.toLocaleString("en-GB"), "emails retyped by hand"],
    [heat.hot_cold_machines.toLocaleString("en-GB"), "machines at risk this summer"],
    [a.profitability.count.toLocaleString("en-GB"), "contracts losing money"],
    [a.warranties.count.toLocaleString("en-GB"), "warranty claims to file"],
    ["5,290", "clients in one file"],
    ["62", "technicians, Paris + Lyon"],
  ];
  return (
    <div className="min-h-dvh bg-white text-slate-700">
      {/* ---------- hero */}
      <section className="relative overflow-hidden">
        <Silk />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[6.8%] w-px bg-hair" /><div aria-hidden className="pointer-events-none absolute inset-y-0 right-[10.6%] w-px bg-hair" />
        <div className="relative mx-auto max-w-[1500px] px-4 pb-28 pt-24 sm:px-6 sm:pt-32 lg:px-[11%] lg:pb-36">
          <div className="dk-in">
            <p className="text-sm font-medium text-slate-900">Visits never invoiced, found in Brévane&apos;s data <span className="ml-1.5 text-slate-500"><CountUp to={a.invoices.count} /></span></p>
          </div>
          <div className="dk-in" style={{ animationDelay: "120ms" }}>
            <h1 className="mt-7 max-w-[62rem] text-[2.4rem] font-medium leading-[1.1] tracking-[-0.035em] text-[#1c1b4b] sm:text-[3.1rem] lg:text-[3.6rem]">
              From the client&apos;s first word to payment, nothing gets lost.{" "}
              <span className="tone-soft">Technicians and clients talk, AI agents prepare the paperwork and a person signs, with every step traced.</span>
            </h1>
          </div>
          <div className="dk-in" style={{ animationDelay: "260ms" }}>
            <div className="mt-10 flex flex-wrap gap-3">
              <Link href="/client" className="group inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-[15px] font-medium text-white shadow-[0_8px_24px_-8px_rgba(90,78,230,.7)] transition hover:bg-sky-700">
                Report a breakdown by voice <ChevronRight size={16} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link href="/direction" className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-white/80 px-5 py-3 text-[15px] font-medium text-sky-700 backdrop-blur transition hover:border-sky-400">
                Open the management cockpit
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- moving strip of facts */}
      <div className="relative overflow-hidden border-y border-hair bg-white py-5">
        <div className="marquee flex w-max gap-14 whitespace-nowrap">
          {[...TICKER, ...TICKER].map(([v, l], i) => (
            <span key={i} className="flex items-baseline gap-2 text-lg"><b className="font-semibold tabular-nums text-slate-900">{v}</b><span className="text-slate-500">{l}</span></span>
          ))}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-white to-transparent" />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-white to-transparent" />
      </div>

      <div className="bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <Reveal>
            <h2 className="max-w-3xl text-3xl font-medium leading-tight text-slate-900 sm:text-[2.6rem]">One flow for the whole company. <span className="tone-soft">Every screen below is live, on Brévane&apos;s real files.</span></h2>
          </Reveal>

          {/* ---------- bento */}
          <div className="mt-12 grid gap-5 lg:grid-cols-3">
            <Reveal className="lg:col-span-2">
              <div className="card-x relative h-full overflow-hidden p-7">
                <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-indigo-400/30 via-sky-400/30 to-[#c37cf5]/30 blur-3xl" />
                <h3 className="relative max-w-lg text-2xl font-medium leading-snug text-slate-900">The technician talks, the report and the invoice write themselves</h3>
                <div className="relative mt-6 grid gap-5 md:grid-cols-2">
                  <div className="rounded-xl border border-hair bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><span className="ping-soft h-2 w-2 rounded-full bg-sky-500" /> Dictating · Lyon 3e</div>
                    <Wave className="mt-3" />
                    <div className="mt-3">
                      <TypeLines lines={[
                        { who: "Tech", text: "Cold room at 9 °C, compressor relay burnt, replaced it." },
                        { who: "AI", text: "Machine found: cold room CF-2 · under contract", tone: "bg-sky-50 text-sky-900" },
                        { who: "AI", text: "Part from the van: relay 230 V · 1 h 30 labour", tone: "bg-sky-50 text-sky-900" },
                        { who: "✓", text: "Draft invoice ready. Waiting for a signature.", tone: "bg-emerald-50 text-emerald-800" },
                      ]} />
                    </div>
                  </div>
                  <div className="rounded-xl border border-hair bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between"><span className="text-sm font-semibold text-slate-900">Invoice draft</span><span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">to sign</span></div>
                    <dl className="mt-3 divide-y divide-slate-100 text-[13px]">
                      {[["Relay 230 V", "48.00 €"], ["Labour 1 h 30", "97.50 €"], ["Travel", "35.00 €"], ["Total excl. VAT", "180.50 €"]].map(([k, v], i) => (
                        <div key={k} className={`flex justify-between py-2 ${i === 3 ? "font-semibold text-slate-900" : "text-slate-600"}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>
                      ))}
                    </dl>
                    <div className="mt-4 text-xs text-slate-500">Confidence of the match</div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="grad-bar dk-bar h-full w-[86%] rounded-full" /></div>
                    <Link href="/tech" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:text-sky-900">Try it on the technician screen <ArrowRight size={14} /></Link>
                  </div>
                </div>
                <p className="relative mt-4 text-xs text-slate-400">Example of a dictation. The live demo runs on the technician screen.</p>
              </div>
            </Reveal>

            <Reveal delay={120}>
              <div className="card-x h-full p-7">
                <h3 className="text-2xl font-medium leading-snug text-slate-900">Unpaid and never reminded</h3>
                <div className="mt-6 text-5xl font-medium tracking-tight text-slate-900"><CountUp to={Math.round(Number(a.reminders.never_reminded_eur) / 1000)} suffix=" k€" /></div>
                <p className="mt-2 text-sm text-slate-500">Reminders go out by payer score. Nothing is sent without a person.</p>
                <div className="mt-6 text-xs text-slate-500">Calls per month, last 24 months</div>
                <DrawLine values={monthly.map((m) => m.calls)} />
                <Link href="/collect" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:text-sky-900">Collections <ArrowRight size={14} /></Link>
              </div>
            </Reveal>

            <Reveal className="lg:col-span-2" delay={60}>
              <div className="card-x h-full p-7">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <h3 className="max-w-md text-2xl font-medium leading-snug text-slate-900">Breakdowns jump with the summer heat</h3>
                  <div className="text-right"><div className="text-3xl font-medium text-slate-900"><CountUp to={heat.hot_cold_machines} /></div><div className="text-xs text-slate-500">machines to check before summer</div></div>
                </div>
                <div className="mt-6">
                  <ReplayBars caption="Breakdowns per month, Paris + Lyon (summer in violet)" values={monthly.map((m) => m.breakdowns_paris + m.breakdowns_lyon)} labels={monthly.map((m) => mLabel(m.month))} highlight={monthly.map((m) => ["06", "07", "08"].includes(m.month.slice(5)))} />
                  <div className="mt-2 flex justify-between text-[11px] text-slate-400"><span>{mLabel(monthly[0].month)}</span><span>{mLabel(monthly[monthly.length - 1].month)}</span></div>
                </div>
                <Link href="/growth" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:text-sky-900">Heatwave campaign <ArrowRight size={14} /></Link>
              </div>
            </Reveal>

            <Reveal delay={180}>
              <div className="card-x h-full p-7">
                <h3 className="text-2xl font-medium leading-snug text-slate-900">Contracts that lose money</h3>
                <div className="mt-6 text-5xl font-medium tracking-tight text-slate-900"><CountUp to={a.profitability.count} /></div>
                <p className="mt-2 text-sm text-slate-500">Hours spent compared with the price paid, contract by contract.</p>
                <div className="mt-6 space-y-3">
                  {[["Visits never invoiced", a.invoices.count, 4000], ["Warranty claims to file", a.warranties.count, 400], ["Renewals and lapsed contracts", a.contracts.count, 400]].map(([l, v, m], i) => (
                    <div key={String(l)}>
                      <div className="flex justify-between text-[13px]"><span className="text-slate-600">{l}</span><b className="tabular-nums text-slate-900">{Number(v).toLocaleString("en-GB")}</b></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="grad-bar dk-bar h-full rounded-full" style={{ width: `${Math.min(100, (Number(v) / Number(m)) * 100)}%`, animationDelay: `${i * 150}ms` }} /></div>
                    </div>
                  ))}
                </div>
                <Link href="/clients" className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:text-sky-900">Client files <ArrowRight size={14} /></Link>
              </div>
            </Reveal>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <PickRole />

        <Reveal>
          <h2 className="mt-24 max-w-3xl text-3xl font-medium leading-tight text-slate-900 sm:text-[2.6rem]">How a job flows. <span className="tone-soft">Five steps, one line, from the call to the cash.</span></h2>
        </Reveal>
        <ol className="relative mt-12 grid gap-5 md:grid-cols-5">
          <div aria-hidden className="grad-bar absolute left-6 right-6 top-[3.25rem] hidden h-[2px] rounded-full md:block" />
          {STEPS.map(({ n, verb, what, kpi, kpiL, icon: Icon, links }, i) => (
            <li key={verb}>
              <Reveal delay={i * 110}>
                <div className="card-x relative h-full p-5">
                  <span className="relative z-10 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 via-sky-500 to-sky-700 text-white shadow-lg shadow-sky-600/25">
                    <Icon size={22} />
                  </span>
                  <div className="mt-4 text-xs font-semibold uppercase tracking-wider text-sky-600">Step {n}</div>
                  <h3 className="mt-1 text-xl font-semibold text-slate-900">{verb}</h3>
                  <p className="mt-1 text-[14px] leading-snug text-slate-600">{what}</p>
                  <div className="mt-4 text-3xl font-medium tabular-nums text-slate-900">{kpi}</div>
                  <div className="text-xs text-slate-500">{kpiL}</div>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {links.map(([h, l], k) => (
                      <Link key={h + l} href={h} className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition ${k === 0 ? "bg-sky-600 text-white hover:bg-sky-700" : "text-sky-700 hover:bg-sky-50"}`}>{l} →</Link>
                    ))}
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>

        <h2 className="mt-24 text-sm font-semibold uppercase tracking-wider text-slate-500">Who sees what</h2>
        <div className="mt-4 grid gap-8 md:grid-cols-2 xl:grid-cols-4">
          {ROLES.map((r, i) => {
            const Icon = [Phone, Wrench, ClipboardCheck, BarChart3][i];
            return (
              <div key={r.role} className="flex gap-3 text-sm">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-50 to-indigo-400/20 text-sky-700"><Icon size={18} /></span>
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
        <details className="card-x mt-10 p-5">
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
