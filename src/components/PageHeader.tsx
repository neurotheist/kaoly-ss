import type { LucideIcon } from "lucide-react";

/** The same title row on every page: soft icon, title, one-line purpose, actions on the right. */
export function PageHeader({ icon: Icon, title, sub, children }: { icon: LucideIcon; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="page-hero relative">
    <div className="dk-in relative mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-4 px-4 pb-4 pt-8 sm:px-6">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 via-sky-500 to-sky-700 text-white shadow-lg shadow-sky-600/25"><Icon size={22} /></span>
      <div className="min-w-0">
        <h1 className="text-3xl font-medium tracking-[-0.025em] text-slate-900">{title}</h1>
        {sub && <p className="text-sm text-slate-500">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-4 sm:ml-auto">{children}</div>}
    </div>
    <div aria-hidden className="grad-bar absolute inset-x-0 bottom-0 h-px opacity-70" />
    </div>
  );
}
