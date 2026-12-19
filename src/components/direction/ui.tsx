"use client";
// Shared bits of the Direction screen (kept apart from page.tsx so each view stays readable).
export const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
export const eur2 = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const keur = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} M€` : `${Math.round(n / 1000).toLocaleString("fr-FR")} k€`);
export const sgn = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${keur(Math.abs(n))}`;
export const num = (n: number) => n.toLocaleString("fr-FR");
export const pct0 = (n: number) => `${Math.round(n * 100)} %`;
export const dateFr = (s: string) => new Date(s).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-white/5 bg-white/[0.04] p-5 md:p-6 ${className}`}>{children}</section>;
}
export const Kicker = ({ children }: { children: React.ReactNode }) => (
  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">{children}</div>
);
export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-white/[0.05] p-4">
      <div className={`text-2xl font-semibold tracking-tight tabular-nums ${tone ?? ""}`}>{value}</div>
      <div className="text-[15px] text-slate-300">{label}</div>
      {sub && <div className="text-sm text-slate-400">{sub}</div>}
    </div>
  );
}
