"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, X } from "lucide-react";

const PAGES: [string, string][] = [
  ["/", "Accueil"], ["/client", "Client"], ["/tech", "Technicien"], ["/techniciens", "Profils techniciens"], ["/boite", "Boîte mail SAV"],
  ["/console", "Grand écran"], ["/admin", "Administration"], ["/direction", "Direction"], ["/contrat", "Notre offre"],
];

/** One menu on every page, so nothing is hard to find during the demo. */
export function Nav() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  return (
    <div className="fixed bottom-3 left-3 z-50 print:hidden">
      {open && (
        <div className="mb-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-sm text-slate-700 shadow-xl">
          {PAGES.map(([h, l]) => (
            <Link key={h} href={h} onClick={() => setOpen(false)} className={`block px-3 py-2 ${path === h ? "bg-sky-50 font-semibold text-sky-700" : "hover:bg-slate-50"}`}>{l}</Link>
          ))}
        </div>
      )}
      <button onClick={() => setOpen(!open)} aria-label="Menu" className="flex items-center gap-1.5 rounded-full bg-slate-900/85 px-3 py-2 text-xs font-medium text-white shadow-lg backdrop-blur">
        {open ? <X size={14} /> : <LayoutGrid size={14} />} Pages
      </button>
    </div>
  );
}
