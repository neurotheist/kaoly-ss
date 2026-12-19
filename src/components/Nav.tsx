"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookUser, ChevronDown, HandCoins, ClipboardCheck, Handshake, Home, Inbox, LayoutGrid, MonitorPlay, Phone, RotateCcw, Users, Wrench, X, Sprout, Network } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ROLE_UI, useRole, type RoleKey } from "@/components/Role";

// The pages used in the demo, in the order they are shown; everything else sits under "More".
const PAGES = [
  { h: "/client", l: "Client app", icon: Phone, step: "1 · Capture" },
  { h: "/boite", l: "Emails", icon: Inbox, step: "1 · Capture" },
  { h: "/techniciens", l: "Dispatcher", icon: Users, step: "2 · Dispatch" },
  { h: "/tech", l: "Technician", icon: Wrench, step: "2-3 · Schedule" },
  { h: "/admin", l: "Back office", icon: ClipboardCheck, step: "3 · Sign" },
  { h: "/collect", l: "Collections", icon: HandCoins, step: "4 · Collect" },
  { h: "/growth", l: "Growth", icon: Sprout, step: "5 · Grow" },
  { h: "/clients", l: "Profitability", icon: BookUser, step: "5 · Grow" },
  { h: "/direction", l: "Management", icon: BarChart3, step: "5 · Grow" },
];
const MORE = [
  { h: "/", l: "Home", icon: Home, step: "" },
  { h: "/console", l: "Big screen", icon: MonitorPlay, step: "" },
  { h: "/ontology", l: "How it fits", icon: Network, step: "" },
  { h: "/contrat", l: "Our offer", icon: Handshake, step: "" },
];

function useReset() {
  const [reset, setReset] = useState<"idle" | "confirm" | "done">("idle");
  const click = async () => {
    if (reset !== "confirm") return setReset("confirm");
    await fetch("/api/reset", { method: "POST" });
    setReset("done");
    setTimeout(() => setReset("idle"), 4000);
  };
  return { reset, click };
}

/** One header on every staff page: the Brévane mark, the pages in workflow order, and the demo reset. */
export function Nav() {
  const path = usePathname();
  const { reset, click } = useReset();
  const [open, setOpen] = useState(false);
  const isActive = (h: string) => (h === "/" ? path === "/" : path === h || path.startsWith(h + "/"));
  if (path === "/words") return null; // side screen for the live demo: no chrome
  // the client app and the CEO cockpit have their own full-screen layouts: they only get the floating menu
  if (path === "/client" || path.startsWith("/client/") || path === "/direction") {
    return (
      <div className="fixed bottom-3 left-3 z-50 print:hidden">
        {open && (
          <div className="mb-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white/95 py-1 text-sm text-slate-700 shadow-xl backdrop-blur">
            {[...PAGES, ...MORE].map(({ h, l, icon: Icon, step }) => (
              <Link key={h} href={h} onClick={() => setOpen(false)} className={`flex items-center gap-2 px-3 py-2 ${isActive(h) ? "bg-canvas font-semibold text-ink" : "hover:bg-canvas"}`}><Icon size={15} />{l}<span className="ml-auto text-[11px] font-normal text-slate-400">{step}</span></Link>
            ))}
          </div>
        )}
        <button onClick={() => setOpen(!open)} aria-label="Menu" className="flex items-center gap-1.5 rounded-lg bg-slate-900/85 px-3 py-2 text-xs font-medium text-white shadow-lg backdrop-blur">
          {open ? <X size={14} /> : <LayoutGrid size={14} />} Pages
        </button>
      </div>
    );
  }
  return (
    <header className="sticky top-0 z-40 border-b border-hair/70 bg-white/80 backdrop-blur-xl backdrop-saturate-150 print:hidden">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <Link href="/" className="mr-auto shrink-0 md:mr-0"><Logo size="sm" dark={false} /></Link>
        <nav className="order-last flex min-w-0 basis-full gap-1 overflow-x-auto md:order-none md:flex-1 md:basis-auto [scrollbar-width:none]">
          {PAGES.map(({ h, l, icon: Icon }) => (
            <Link key={h} href={h} title={l} className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${isActive(h) ? "bg-sky-50 font-medium text-sky-700" : "text-mute hover:bg-slate-50 hover:text-ink"}`}>
              <Icon size={15} /><span className={isActive(h) ? "hidden lg:inline" : "hidden xl:inline"}>{l}</span>
            </Link>
          ))}
        </nav>
        <More isActive={isActive} />
        <RolePicker />
        <button onClick={click} title="Archives everything, deletes nothing" className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${reset === "confirm" ? "border-amber-400 bg-amber-50 text-amber-800" : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}>
          <RotateCcw size={13} /> <span className={reset === "idle" ? "hidden 2xl:inline" : ""}>{reset === "idle" ? "New demo" : reset === "confirm" ? "Click to confirm" : "Archived ✓"}</span>
        </button>
      </div>
    </header>
  );
}

/** Which role this device acts in. No password in the demo, but the server signs the choice and checks it on every write. */
function RolePicker() {
  const { role, choose } = useRole();
  return (
    <label className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600">
      <span className="hidden sm:inline">Acting as</span>
      <select aria-label="Acting as" value={role ?? ""} onChange={(e) => choose((e.target.value || null) as RoleKey | null)} className="bg-transparent font-medium text-slate-900 outline-none">
        <option value="">Choose a role</option>
        {Object.entries(ROLE_UI).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
    </label>
  );
}

/** The pages that are not part of the demo path, kept out of the way. */
function More({ isActive }: { isActive: (h: string) => boolean }) {
  const [on, setOn] = useState(false);
  const here = MORE.some((m) => isActive(m.h));
  return (
    <div className="relative shrink-0">
      <button onClick={() => setOn(!on)} onBlur={() => setTimeout(() => setOn(false), 150)} className={`flex items-center gap-1 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${here ? "bg-sky-50 font-medium text-sky-700" : "text-mute hover:bg-slate-50 hover:text-ink"}`}>More <ChevronDown size={14} className={`transition-transform ${on ? "rotate-180" : ""}`} /></button>
      {on && (
        <div className="dk-in absolute right-0 top-full z-50 mt-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {MORE.map(({ h, l, icon: Icon }) => <Link key={h} href={h} className={`flex items-center gap-2 px-3 py-2 text-sm ${isActive(h) ? "bg-sky-50 font-medium text-sky-700" : "text-slate-700 hover:bg-slate-50"}`}><Icon size={15} />{l}</Link>)}
        </div>
      )}
    </div>
  );
}
