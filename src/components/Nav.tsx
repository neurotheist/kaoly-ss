"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, X } from "lucide-react";

const PAGES: [string, string, string][] = [
  ["/", "Accueil", ""], ["/client", "Client", "1 · Capter"], ["/boite", "Emails SAV", "1 · Capter"], ["/techniciens", "Profils techniciens", "2 · Dispatcher"],
  ["/tech", "Technicien", "2-3 · Planning et dictée"], ["/console", "Grand écran", "3 · Clôturer"], ["/admin", "Administration", "4 · Encaisser"],
  ["/direction", "Direction", "5 · Développer"], ["/contrat", "Notre offre", ""],
];

/** One menu on every page, so nothing is hard to find during the demo. */
export function Nav() {
  const [open, setOpen] = useState(false);
  const [reset, setReset] = useState<"idle" | "confirm" | "done">("idle");
  const newDemo = async () => {
    if (reset !== "confirm") return setReset("confirm");
    await fetch("/api/reset", { method: "POST" });
    setReset("done");
  };
  const path = usePathname();
  return (
    <div className="fixed bottom-3 left-3 z-50 print:hidden">
      {open && (
        <div className="mb-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-sm text-slate-700 shadow-xl">
          {PAGES.map(([h, l, step]) => (
            <Link key={h} href={h} onClick={() => setOpen(false)} className={`flex items-baseline justify-between gap-2 px-3 py-2 ${path === h ? "bg-sky-50 font-semibold text-sky-700" : "hover:bg-slate-50"}`}>{l}<span className="text-[11px] font-normal text-slate-400">{step}</span></Link>
          ))}
          <button onClick={newDemo} className="mt-1 w-full border-t border-slate-100 px-3 py-2 text-left text-[13px] text-slate-500 hover:bg-slate-50">
            {reset === "idle" ? "Nouvelle démo (archive, ne supprime rien)" : reset === "confirm" ? "Cliquer encore pour confirmer" : "✓ Tout est archivé, démo vierge"}
          </button>
        </div>
      )}
      <button onClick={() => setOpen(!open)} aria-label="Menu" className="flex items-center gap-1.5 rounded-full bg-slate-900/85 px-3 py-2 text-xs font-medium text-white shadow-lg backdrop-blur">
        {open ? <X size={14} /> : <LayoutGrid size={14} />} Pages
      </button>
    </div>
  );
}
