import Link from "next/link";
import { Monitor, Phone, Wrench, Zap } from "lucide-react";

const CARDS = [
  { href: "/console", icon: Monitor, title: "Control Center (DG)", text: "Live board of every request and job, each AI step traced, approvals, audit log, unified Paris + Lyon data.", cta: "Open on the big screen" },
  { href: "/tech", icon: Wrench, title: "Technician app", text: "Today's jobs with a briefing per machine. Close a job by voice in French: report and invoice are drafted automatically.", cta: "Open on a phone" },
  { href: "/client", icon: Phone, title: "Client voice line", text: "A restaurant describes its problem by voice note, checks the summary and coverage, and confirms before anyone is sent.", cta: "Open on a phone" },
];

export default function Home() {
  return (
    <div className="min-h-dvh bg-[#0b1020] text-slate-200">
      <div className="mx-auto max-w-5xl px-6 py-16">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500"><Zap className="text-white" size={20} /></span>
          <span className="text-sm font-medium text-slate-400">Brévane Froid & Cuisine · Version 2</span>
        </div>
        <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-white sm:text-5xl">The van speaks, the company runs.</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-400">
          A voice-first operating system for a 150-person refrigeration company: technicians and clients talk, specialised AI agents with locked permissions do the paperwork, and the director sees everything, traced.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {CARDS.map(({ href, icon: Icon, title, text, cta }) => (
            <Link key={href} href={href} className="group rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-sky-500/50 hover:bg-white/[0.07]">
              <Icon className="text-sky-400" size={22} />
              <h2 className="mt-4 font-semibold text-white">{title}</h2>
              <p className="mt-2 text-sm text-slate-400">{text}</p>
              <span className="mt-4 inline-block text-sm text-sky-400 group-hover:underline">{cta} →</span>
            </Link>
          ))}
        </div>
        <p className="mt-10 text-xs text-slate-500">Demo on the synthetic Brévane data room (Kaoly hackathon, 19 Dec 2026). No login needed.</p>
      </div>
    </div>
  );
}
