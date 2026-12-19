"use client";

import { useEffect, useState } from "react";
import { BarChart3, CalendarClock, ClipboardCheck, ShieldCheck, Wrench } from "lucide-react";

export const ROLE_UI = {
  technician: { label: "Technician", icon: Wrench },
  backoffice: { label: "Back office", icon: ClipboardCheck },
  planner: { label: "Planner", icon: CalendarClock },
  management: { label: "Management", icon: BarChart3 },
} as const;
export type RoleKey = keyof typeof ROLE_UI;

/** Current role of this device, as the server sees it (signed cookie). */
export function useRole() {
  const [role, setRole] = useState<RoleKey | null | undefined>(undefined);
  useEffect(() => {
    const load = () => fetch("/api/role", { cache: "no-store" }).then((r) => r.json()).then((j) => setRole(j.role ?? null)).catch(() => setRole(null));
    load();
    window.addEventListener("role-changed", load);
    return () => window.removeEventListener("role-changed", load);
  }, []);
  const choose = async (r: RoleKey | null) => {
    await fetch("/api/role", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: r }) });
    window.dispatchEvent(new Event("role-changed"));
  };
  return { role, choose };
}

/** Shown on a page when this device is not acting in the role the page's actions need. The server refuses otherwise. */
export function NeedRole({ role: need, does }: { role: RoleKey | RoleKey[]; does: string }) {
  const { role, choose } = useRole();
  const needs = Array.isArray(need) ? need : [need];
  if (role === undefined || (role && needs.includes(role))) return null;
  const first = needs[0];
  const Icon = ROLE_UI[first].icon;
  return (
    <div role="status" className="mx-auto mt-4 flex w-full max-w-[1500px] flex-wrap items-center gap-3 px-4 sm:px-6">
      <div className="flex w-full flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
        <ShieldCheck size={18} className="shrink-0" />
        <span className="flex-1">To {does}, act as <b>{needs.map((n) => ROLE_UI[n].label).join(" or ")}</b>. {role ? `You are acting as ${ROLE_UI[role].label}: the server will refuse.` : "No role chosen on this device yet: the server will refuse."}</span>
        <button onClick={() => choose(first)} className="flex items-center gap-1.5 rounded-full bg-sky-600 px-4 py-2 font-medium text-white hover:bg-sky-700"><Icon size={15} /> Act as {ROLE_UI[first].label}</button>
      </div>
    </div>
  );
}
