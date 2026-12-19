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

const KIND: Record<string, string> = { bill: "de visites déjà faites, non facturées", warranty: "de garanties à réclamer", contracts: "de contrats à reconquérir", reprice: "de hausse sur les contrats à perte", leak: "de contrôles à vendre" };

export function Verdict({ r, onAssumptions }: { r: Result; onAssumptions: () => void }) {
  const span = r.target - r.start; // 1 M€: the gap the court asks to close
  const acq = Math.max(0, Math.min(r.acquired, span));
  const planned = Math.max(0, Math.min(r.retained - acq, span - acq));
  const missing = Math.max(0, span - acq - planned);
  const reached = r.end >= r.target;
  const sentence = reached
    ? <>Avec les leviers retenus, un exercice complet finirait à <b>{sgn(r.end)}</b> : l&apos;objectif du tribunal (<b>{sgn(r.target)}</b>) est couvert.</>
    : r.end >= 0
      ? <>Avec les leviers retenus, un exercice complet finirait à <b>{sgn(r.end)}</b> : l&apos;équilibre est atteint, mais il manque <b>{keur(r.to_target)}</b> pour l&apos;objectif du tribunal.</>
      : <>Avec les leviers retenus, un exercice complet finirait à <b>{sgn(r.end)}</b>. Il manque <b>{keur(r.to_break_even)}</b> pour l&apos;équilibre et <b>{keur(r.to_target)}</b> pour l&apos;objectif du tribunal.</>;
  const w = (x: number) => `${(x / span) * 100}%`;
  return (
    <Card>
      <Kicker>1 · Où en est-on par rapport au tribunal</Kicker>
      <div className="mt-2 text-xl leading-snug md:text-2xl">{sentence}</div>
      <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-white/10" role="img" aria-label="Part acquise, retenue et restant à trouver de l'objectif">
        <div className="bg-emerald-400" style={{ width: w(acq), minWidth: acq > 0 ? 3 : 0 }} />
        <div className="bg-sky-400/60" style={{ width: w(planned) }} />
        <div style={{ width: w(missing), backgroundImage: "repeating-linear-gradient(45deg,#475569 0 4px,transparent 4px 8px)" }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-300">
        <span><i className="mr-1.5 inline-block size-2.5 rounded-sm bg-emerald-400" />Déjà acquis (signé) : <b>{keur(r.acquired)}</b></span>
        <span><i className="mr-1.5 inline-block size-2.5 rounded-sm bg-sky-400/60" />Retenu, pas encore lancé : <b>{keur(Math.max(0, r.retained - r.acquired))}</b></span>
        <span><i className="mr-1.5 inline-block size-2.5 rounded-sm" style={{ backgroundImage: "repeating-linear-gradient(45deg,#64748b 0 3px,transparent 3px 6px)" }} />Reste à trouver : <b>{keur(r.to_target)}</b></span>
      </div>
      <div className="mt-3 text-sm text-slate-400">
        Objectif : résultat net 2026 de {sgn(r.start)} → {sgn(r.target)} (+{keur(r.baseline.target_gain)} par an).{" "}
        {r.assumptions.signed
          ? <>Hypothèses de marge signées par {r.assumptions.by} (version {r.assumptions.version}). <button onClick={onAssumptions} className="font-medium text-sky-300 underline-offset-2 hover:underline">Voir</button></>
          : <><b className="text-amber-300">Hypothèses non signées</b> : marges mesurées sur les données, taux de réalisation prudents, à faire valider par la DAF. <button onClick={onAssumptions} className="font-medium text-sky-300 underline-offset-2 hover:underline">Les voir et les signer</button></>}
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
        {sub && <div className="text-sm leading-snug text-slate-400">{sub}</div>}
      </div>
      <div className="relative mt-1 h-8 w-full md:mt-0 md:flex-1">
        <div className="absolute inset-y-0 w-px bg-white/70" style={{ left: `${x(0)}%` }} />
        <div className="absolute inset-y-[-2px] w-0 border-l border-dashed border-emerald-400" style={{ left: `${x(sc.target)}%` }} />
        <div className={`absolute inset-y-1 rounded ${tone}`} style={{ left: `${left}%`, width: `${width}%`, ...(hatched ? { backgroundImage: "repeating-linear-gradient(45deg,#64748b 0 4px,#1e293b 4px 8px)" } : {}) }} />
        <div className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-[#0b1020]/80 px-1 text-sm font-semibold tabular-nums" style={left + width > 80 ? { left: `calc(${left}% - 6px)`, transform: "translate(-100%,-50%)" } : { left: `calc(${left + width}% + 6px)` }}>{valueLabel}</div>
      </div>
    </>
  );
  const cls = "flex w-full flex-col gap-0 rounded-lg px-2 py-2 text-left md:flex-row md:items-center md:gap-3";
  return onClick
    ? <button onClick={onClick} className={`${cls} hover:bg-white/[0.06] focus-visible:bg-white/[0.06]`}>{inner}</button>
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
      <Kicker>2 · D&apos;où vient l&apos;argent (effet sur le résultat annuel)</Kicker>
      <div className="mt-1 text-sm text-slate-400">Cliquez une barre : les causes, les lignes, puis le bon avec son calcul. Trait blanc : équilibre. Trait vert : objectif du tribunal ({sgn(r.target)}).</div>
      <div className="mt-3 space-y-0.5">
        <Row sc={sc} label="Résultat net 2026" sub="comptes simplifiés" from={0} to={r.start} tone="bg-red-500/80" valueLabel={sgn(r.start)} />
        {r.steps.map((s) => (
          <Row sc={sc} key={s.key} label={s.label} sub={`${s.owner} · ${keur(s.gross)} ${KIND[s.key]} par an`}
            from={s.from} to={s.to} tone="bg-sky-500" onClick={() => onLever(s.key)} valueLabel={`+${keur(s.effect)}`} />
        ))}
        <Row sc={sc} label={r.to_target > 0 ? "Reste à trouver" : "Au-delà de l'objectif"} sub="aucun levier identifié pour l'instant" from={r.end} to={r.target} tone="bg-transparent ring-1 ring-slate-500" hatched valueLabel={r.to_target > 0 ? keur(r.to_target) : "—"} />
      </div>
      <div className="mt-3 text-sm text-slate-400">
        Les {num(r.steps.length)} leviers représentent {keur(r.gross_total)} de ventes et de remboursements bruts par an ; ils valent <b>{keur(r.retained)}</b> de résultat après marge et taux de réalisation.
      </div>
    </Card>
  );
}
