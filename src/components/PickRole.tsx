"use client";

import { useRouter } from "next/navigation";
import { BarChart3, CalendarClock, ClipboardCheck, Phone, Wrench, type LucideIcon } from "lucide-react";
import { useRole, type RoleKey } from "@/components/Role";

type P = { who: string; role: RoleKey | null; icon: LucideIcon; tone: string; actions: [string, string][] };
const PEOPLE: P[] = [
  { who: "I'm a client", role: null, icon: Phone, tone: "from-teal-50 to-sky-50 text-teal-700",
    actions: [["Report a breakdown by voice", "/client"], ["Talk to the AI assistant", "/client"], ["See our maintenance offer", "/contrat"]] },
  { who: "I'm a technician", role: "technician", icon: Wrench, tone: "from-sky-50 to-cyan-50 text-sky-700",
    actions: [["My schedule today", "/tech"], ["Dictate a report", "/tech"], ["Look up a client's machines", "/clients"]] },
  { who: "Back office, contracts, billing", role: "backoffice", icon: ClipboardCheck, tone: "from-indigo-50 to-sky-50 text-indigo-700",
    actions: [["My work queue", "/admin"], ["Collections by payer score", "/collect"], ["Client files and contracts", "/clients"]] },
  { who: "Planner, team lead", role: "planner", icon: CalendarClock, tone: "from-cyan-50 to-teal-50 text-cyan-700",
    actions: [["Technicians and availability", "/techniciens"], ["New requests by email", "/boite"], ["Client files", "/clients"]] },
  { who: "CEO, management", role: "management", icon: BarChart3, tone: "from-violet-50 to-indigo-50 text-violet-700",
    actions: [["The numbers that matter", "/direction"], ["Contracts losing money", "/clients"], ["What is waiting for a signature", "/admin"]] },
];

/** Home: pick who you are in one click. The role is stored in a signed cookie and checked by the server. */
export function PickRole() {
  const { role, choose } = useRole();
  const router = useRouter();
  const go = async (r: RoleKey | null, href: string) => {
    if (r && r !== role) await choose(r);
    router.push(href);
  };
  return (
    <section aria-labelledby="who">
      <h2 id="who" className="max-w-3xl text-3xl font-medium leading-tight text-slate-900 sm:text-[2.6rem]">Who are you? <span className="tone-soft">One click opens your screen. Staff roles are checked by the server on every action.</span></h2>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {PEOPLE.map(({ who, role: r, icon: Icon, actions }) => (
          <div key={who} className={`card-x flex flex-col p-5 ${r && r === role ? "!border-sky-500 ring-2 ring-sky-200" : ""}`}>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 via-sky-500 to-sky-700 text-white shadow-md shadow-sky-600/25"><Icon size={24} /></span>
              <h3 className="text-lg font-semibold leading-tight text-slate-900">{who}</h3>
            </div>
            {r && r === role && <span className="mt-2 text-xs font-semibold text-sky-700">You are acting in this role</span>}
            <div className="mt-4 flex flex-1 flex-col gap-2">
              {actions.map(([label, href], i) => (
                <button key={label} onClick={() => go(r, href)}
                  className={`rounded-lg px-3.5 py-2.5 text-left text-[14px] font-medium transition focus:outline-none focus:ring-2 focus:ring-sky-400 ${i === 0 ? "bg-sky-600 text-white shadow-[0_6px_16px_-8px_rgba(90,78,230,.8)] hover:bg-sky-700" : "text-sky-700 hover:bg-sky-50"}`}>
                  {label} →
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
