"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";

type T = { id: string; name: string; branch: string; jobs?: number };

/** Type a name to find yourself: with dozens of technicians a plain list is too slow. */
export function TechPicker({ techs, value, onPick, size = "lg" }: { techs: T[]; value?: string; onPick: (id: string) => void; size?: "lg" | "md" }) {
  const cur = techs.find((t) => t.id === value);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const hits = techs.filter((t) => !q || norm(`${t.name} ${t.branch}`).includes(norm(q))).slice(0, 8);
  useEffect(() => {
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, []);
  const pick = (t: T) => { onPick(t.id); setQ(""); setOpen(false); };
  return (
    <div ref={box} className="relative min-w-[230px]">
      <div className={`flex items-center gap-2 rounded-xl border bg-white px-3 transition ${open ? "border-sky-400 ring-4 ring-sky-100" : "border-slate-200 hover:border-sky-300"}`}>
        <Search size={15} className="shrink-0 text-slate-400" />
        <input value={open ? q : cur ? `${cur.name} (${cur.branch})` : ""} placeholder="Type your name…" aria-label="Find a technician by name"
          onFocus={() => { setOpen(true); setQ(""); setHi(0); }} onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, hits.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
            else if (e.key === "Enter" && hits[hi]) { e.preventDefault(); pick(hits[hi]); (e.target as HTMLInputElement).blur(); }
            else if (e.key === "Escape") { setOpen(false); (e.target as HTMLInputElement).blur(); }
          }}
          className={`w-full bg-transparent py-2 font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 ${size === "lg" ? "text-lg" : "text-base"}`} />
      </div>
      {open && (
        <ul role="listbox" className="dk-in absolute left-0 right-0 top-full z-30 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {hits.map((t, i) => (
            <li key={t.id} role="option" aria-selected={t.id === value}>
              <button type="button" onMouseEnter={() => setHi(i)} onClick={() => pick(t)} className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm ${i === hi ? "bg-sky-50" : ""}`}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#45a6f2] to-[#5a4ee6] text-[11px] font-semibold text-white">{t.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-900">{t.name}</span><span className="block text-xs text-slate-500">{t.branch}{t.jobs != null ? ` · ${t.jobs} jobs this week` : ""}</span></span>
              </button>
            </li>
          ))}
          {!hits.length && <li className="px-3 py-3 text-sm text-slate-500">No technician with that name.</li>}
          {techs.length > hits.length && !q && <li className="border-t border-slate-100 px-3 py-2 text-xs text-slate-400">{techs.length} technicians · type to narrow down</li>}
        </ul>
      )}
    </div>
  );
}
