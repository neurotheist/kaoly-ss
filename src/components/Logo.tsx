import { Snowflake } from "lucide-react";

/** Brévane wordmark: a frost tile with a snowflake, the name, and the trade line. */
export function Logo({ size = "md", dark = true }: { size?: "sm" | "md" | "lg"; dark?: boolean }) {
  const box = size === "lg" ? "h-12 w-12 rounded-2xl" : size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-xl";
  const icon = size === "lg" ? 24 : size === "sm" ? 16 : 20;
  return (
    <span className="inline-flex items-center gap-3">
      <span className={`grid place-items-center bg-gradient-to-br from-sky-300 via-sky-500 to-indigo-600 shadow-lg shadow-sky-500/20 ring-1 ring-white/20 ${box}`}>
        <Snowflake size={icon} className="text-white" strokeWidth={2.2} />
      </span>
      <span className="leading-tight">
        <span className={`block font-semibold tracking-tight ${size === "lg" ? "text-xl" : "text-base"} ${dark ? "text-white" : "text-slate-900"}`}>Brévane</span>
        <span className={`block text-[11px] uppercase tracking-[0.14em] ${dark ? "text-sky-200/70" : "text-slate-500"}`}>Froid & Cuisine · Paris · Lyon</span>
      </span>
    </span>
  );
}
