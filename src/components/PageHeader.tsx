import type { LucideIcon } from "lucide-react";

/** The same title row on every page: soft icon, title, one-line purpose, actions on the right. */
export function PageHeader({ icon: Icon, title, sub, children }: { icon: LucideIcon; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-4 px-4 pb-2 pt-6 sm:px-6">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-700"><Icon size={22} /></span>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {sub && <p className="text-sm text-slate-500">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-4 sm:ml-auto">{children}</div>}
    </div>
  );
}
