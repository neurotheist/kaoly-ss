"use client";
// The cascade: from the 2026 result to the court's target, one bar per lever, in euros of RESULT per year.
// Each bar opens its proof (causes → lines → voucher). The last bar says what is still missing, and says so plainly.
import { Card, Kicker, keur, sgn, num } from "./ui";

export type Step = { key: string; label: string; owner: string; gross: number; margin: number; realization: number; effect: number; acquired: number; nature: string; from: number; to: number };
export type Result = {
  start: number; target: number; steps: Step[]; retained: number; acquired: number; end: number; to_break_even: number; to_target: number; gross_total: number;
  baseline: { net_result_2026: number; target_gain: number; source: string };
  assumptions: { signed: boolean; version: number; by: string | null; at: string | null; reason: string | null };
  not_counted: { label: string; eur: number; why: string }[];
};

const KIND: Record<string, string> = { bill: "of visits done but not invoiced", warranty: "of warranties to claim", contracts: "of contracts to win back", reprice: "of price rises on loss-making contracts", leak: "of checks to sell", renewals: "of express contracts kept by renewing on time" };

export function Verdict({ r, onAssumptions }: { r: Result; onAssumptions: () => void }) {
  const span = r.target - r.start; // 1 M€: the gap the court asks to close
  const acq = Math.max(0, Math.min(r.acquired, span));
  const planned = Math.max(0, Math.min(r.retained - acq, span - acq));
  const missing = Math.max(0, span - acq - planned);
  const reached = r.end >= r.target;
  const sentence = reached
    ? <>With the chosen levers, a full year would end at <b>{sgn(r.end)}</b>: the court target (<b>{sgn(r.target)}</b>) is covered.</>
    : r.end >= 0
      ? <>With the chosen levers, a full year would end at <b>{sgn(r.end)}</b>: break-even is reached, but <b>{keur(r.to_target)}</b> is still missing for the court target.</>
      : <>With the chosen levers, a full year would end at <b>{sgn(r.end)}</b>. <b>{keur(r.to_break_even)}</b> is missing for break-even and <b>{keur(r.to_target)}</b> for the court target.</>;
  const w = (x: number) => `${(x / span) * 100}%`;
  return (
    <Card>
      <Kicker>1 · Where we stand against the court target</Kicker>
      <div className="mt-2 text-xl leading-snug md:text-2xl">{sentence}</div>
      <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="Share of the target secured, planned and still to find">
        <div className="dk-bar bg-gradient-to-r from-[#45a6f2] to-[#7ec8ff]" style={{ width: w(acq), minWidth: acq > 0 ? 3 : 0 }} />
        <div className="dk-bar bg-gradient-to-r from-[#7065f1] to-[#b06cf5]" style={{ width: w(planned), animationDelay: ".15s" }} />
        <div style={{ width: w(missing), backgroundImage: "repeating-linear-gradient(45deg,#8f86fb 0 2px,transparent 2px 7px)" }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
        <span><i className="mr-1.5 inline-block size-2.5 rounded-sm bg-[#45a6f2]" />Already secured (signed): <b>{keur(r.acquired)}</b></span>
        <span><i className="mr-1.5 inline-block size-2.5 rounded-sm bg-[#7065f1]" />Planned, not started yet: <b>{keur(Math.max(0, r.retained - r.acquired))}</b></span>
        <span><i className="mr-1.5 inline-block size-2.5 rounded-sm" style={{ backgroundImage: "repeating-linear-gradient(45deg,#64748b 0 3px,transparent 3px 6px)" }} />Still to find: <b>{keur(r.to_target)}</b></span>
      </div>
      <div className="mt-3 text-sm text-slate-500">
        Target: 2026 net result from {sgn(r.start)} → {sgn(r.target)} (+{keur(r.baseline.target_gain)} per year).{" "}
        {r.assumptions.signed
          ? <>Margin assumptions signed by {r.assumptions.by} (version {r.assumptions.version}). <button onClick={onAssumptions} className="font-medium text-sky-700 underline-offset-2 hover:underline">See</button></>
          : <><b className="text-amber-700">Assumptions not signed</b>: margins measured on the data, cautious success rates, to be approved by the CFO. <button onClick={onAssumptions} className="font-medium text-sky-700 underline-offset-2 hover:underline">See and sign them</button></>}
      </div>
    </Card>
  );
}

type RowProps = { sc: { vmin: number; span: number; target: number }; label: string; sub?: string; from: number; to: number; tone: string; onClick?: () => void; valueLabel: string; hatched?: boolean };
function Row({ sc, label, sub, from, to, tone, onClick, valueLabel, hatched }: RowProps) {
  const x = (v: number) => ((v - sc.vmin) / sc.span) * 100;
  const left = x(Math.min(from, to)), width = Math.max(x(Math.max(from, to)) - left, 0.6);
  const inner = (
    <>
      <div className="min-w-0 md:w-[38%]">
        <div className="text-[15px] font-medium leading-snug">{label}</div>
        {sub && <div className="text-sm leading-snug text-slate-500">{sub}</div>}
      </div>
      <div className="relative mt-1 h-8 w-full md:mt-0 md:flex-1">
        <div className="absolute inset-y-0 w-px bg-slate-400" style={{ left: `${x(0)}%` }} />
        <div className="absolute inset-y-[-2px] w-0 border-l border-dashed border-emerald-400" style={{ left: `${x(sc.target)}%` }} />
        <div className={`dk-bar absolute inset-y-1 rounded ${tone}`} style={{ transformOrigin: left < x(0) && width > 0 && left + width <= x(0) + 0.01 ? "right" : "left", left: `${left}%`, width: `${width}%`, ...(hatched ? { backgroundImage: "repeating-linear-gradient(45deg,#64748b 0 4px,#1e293b 4px 8px)" } : {}) }} />
        <div className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-white/80 px-1 text-sm font-semibold tabular-nums" style={left + width > 80 ? { left: `calc(${left}% - 6px)`, transform: "translate(-100%,-50%)" } : { left: `calc(${left + width}% + 6px)` }}>{valueLabel}</div>
      </div>
    </>
  );
  const cls = "flex w-full flex-col gap-0 rounded-lg px-2 py-2 text-left md:flex-row md:items-center md:gap-3";
  return onClick
    ? <button onClick={onClick} className={`${cls} hover:bg-slate-50 focus-visible:bg-slate-50`}>{inner}</button>
    : <div className={cls}>{inner}</div>;
}

export function CascadeChart({ r, onLever }: { r: Result; onLever: (key: string) => void }) {
  // horizontal waterfall: easy to read on a phone, labels never collide
  const vmin = Math.min(r.start, r.end, 0) * 1.08;
  const vmax = Math.max(r.target, r.end, 0) * 1.12;
  const span = vmax - vmin;
  const sc = { vmin, span, target: r.target };
  return (
    <Card>
      <Kicker>2 · Where the money comes from (effect on the yearly result)</Kicker>
      <div className="mt-1 text-sm text-slate-500">Click a bar: the causes, the rows, then the job sheet with its calculation. Grey line: break-even. Green line: court target ({sgn(r.target)}).</div>
      <div className="mt-3 space-y-0.5">
        <Row sc={sc} label="2026 net result" sub="simplified accounts" from={0} to={r.start} tone="bg-red-500/80" valueLabel={sgn(r.start)} />
        {r.steps.map((s) => (
          <Row sc={sc} key={s.key} label={s.label} sub={`${s.owner} · ${keur(s.gross)} ${KIND[s.key]} per year`}
            from={s.from} to={s.to} tone="bg-sky-500" onClick={() => onLever(s.key)} valueLabel={`+${keur(s.effect)}`} />
        ))}
        <Row sc={sc} label={r.to_target > 0 ? "Still to find" : "Beyond the target"} sub="no lever identified yet" from={r.end} to={r.target} tone="bg-transparent ring-1 ring-slate-500" hatched valueLabel={r.to_target > 0 ? keur(r.to_target) : "—"} />
      </div>
      <div className="mt-3 text-sm text-slate-500">
        The {num(r.steps.length)} levers add up to {keur(r.gross_total)} of gross sales and refunds per year; they are worth <b>{keur(r.retained)}</b> of result after margin and success rate.
      </div>
    </Card>
  );
}
