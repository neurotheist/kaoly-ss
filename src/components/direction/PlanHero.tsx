"use client";
// Top of the management cockpit: one headline number, the share of the court target (secured / planned / still to find) as a donut,
// and the effect of each lever as bars that replay. Same visual language as the home page.
import { CountUp, Donut, ReplayBars, Silk } from "@/components/fx";
import type { Result } from "./Cascade";
import { keur } from "./ui";

export function PlanHero({ r, days }: { r: Result; days: number }) {
  const span = r.target - r.start;
  const acq = Math.max(0, Math.min(r.acquired, span));
  const planned = Math.max(0, Math.min(r.retained - acq, span - acq));
  const missing = Math.max(0, span - acq - planned);
  const steps = r.steps.filter((x) => x.effect > 0);
  const endK = Math.round(r.end / 1000);
  return (
    <section className="relative overflow-hidden rounded-3xl border border-hair bg-white">
      <div aria-hidden className="pointer-events-none absolute inset-0"><Silk /></div>
      <div className="relative grid gap-8 p-6 md:p-9 lg:grid-cols-[minmax(0,1.25fr)_auto] lg:items-center">
        <div>
          <p className="text-sm font-medium text-slate-900">Management cockpit <span className="ml-1.5 text-slate-500">{days} days before the plan deadline</span></p>
          <h2 className="mt-4 max-w-2xl text-[2rem] font-medium leading-[1.1] tracking-[-0.03em] text-[#1c1b4b] md:text-[2.7rem]">
            A full year would end at <span className="grad-text"><CountUp to={Math.abs(endK)} prefix={endK > 0 ? "+" : "−"} suffix=" k€" /></span>.{" "}
            <span className="tone-soft">{r.to_target > 0 ? `${keur(r.to_target)} is still missing for the court target.` : "The court target is covered."}</span>
          </h2>
          <div className="mt-7 flex flex-wrap gap-8">
            {[["Signed", r.acquired, "#45a6f2"], ["Planned", Math.max(0, r.retained - r.acquired), "#7065f1"], ["Still to find", r.to_target, "#c6d0de"]].map(([l, v, c]) => (
              <div key={String(l)}><div className="flex items-center gap-2 text-xs text-slate-500"><i className="size-2.5 rounded-sm" style={{ background: String(c) }} />{l}</div>
                <div className="text-3xl font-medium tracking-tight text-slate-900"><CountUp to={Math.round(Number(v) / 1000)} suffix=" k€" /></div></div>
            ))}
          </div>
        </div>
        <div className="mx-auto rounded-2xl bg-white/80 p-4 backdrop-blur">
          <Donut parts={[{ v: acq, color: "#45a6f2", label: "Signed" }, { v: planned, color: "#7065f1", label: "Planned, not started" }, { v: missing, color: "#c6d0de", label: "Still to find" }]}
            center={`${Math.round(((acq + planned) / span) * 100)} %`} sub="of the court target covered" />
        </div>
      </div>
      {steps.length > 0 && (
        <div className="relative border-t border-hair bg-white/85 p-6 backdrop-blur md:px-9">
          <ReplayBars height={120} caption="Effect of each lever on the yearly result (€)" values={steps.map((x) => Math.round(x.effect))} labels={steps.map((x) => x.label)} />
          <div className="mt-2 flex gap-[3px]">{steps.map((x) => <span key={x.key} className="flex-1 truncate text-center text-[10px] text-slate-400" title={x.label}>{x.label.split(" ").slice(0, 2).join(" ")}</span>)}</div>
        </div>
      )}
    </section>
  );
}
