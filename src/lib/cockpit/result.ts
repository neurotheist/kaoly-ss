// From euros of sales to euros of RESULT. Pure functions, no I/O: the CEO cascade, the API and the tests all use these.
//
// Why this file exists: the court's target is +1 M€ of net RESULT per year. The levers found in the data are
// euros of SALES (invoices to issue, contracts, leak checks) or of warranty claims. A sale is only worth its margin,
// so the screen never compares the two directly. Margin and realization are ASSUMPTIONS: they are stored in a table,
// signed by the CFO, dated, journaled, and replaced by the observed value as soon as signed actions measure it.

export type LeverKey = "bill" | "contracts" | "leak" | "warranty" | "reprice";
export type Assumption = { margin: number; realization: number };
export type Assumptions = Record<LeverKey, Assumption>;

/** 2026 net result and the court's target, from the simplified accounts (comptes_simplifies_2024-2026) and the CODIR of 19 Nov. */
export const BASELINE = {
  net_result_2026: -660_000,
  target_gain: 1_000_000,
  source: "Comptes simplifiés 2024-2026 (résultat net 2026 : −660 k€) ; comité de direction du 19 novembre (objectif : environ +1 M€ de résultat par an).",
} as const;
export const TARGET_RESULT = BASELINE.net_result_2026 + BASELINE.target_gain; // +340 k€

/** What each lever is, in money terms. The margins quoted here are the measured ones (see bridge.ts); the screen shows the live value. */
export const LEVER_NATURE: Record<LeverKey, { nature: string; basis: string }> = {
  bill: { nature: "Coût déjà payé", basis: "Le technicien s'est déplacé et a été payé : facturer la visite ne coûte rien de plus, chaque euro facturé est de la marge. Le levier annuel est le rythme de fuite observé sur 24 mois, à stopper." },
  warranty: { nature: "Avoir du fabricant", basis: "La pièce est déjà achetée et posée : la garantie rembourse le prix d'achat. Marge de 100 %, avec une part de demandes refusées." },
  reprice: { nature: "Hausse de prix", basis: "Les contrats à perte coûtent plus qu'ils ne rapportent au coût complet d'une heure de technicien. Une hausse au renouvellement est de la marge pure si le client reste ; tous ne resteront pas." },
  contracts: { nature: "Vente à servir", basis: "Un contrat reconquis doit être servi : seule la marge mesurée sur les contrats actifs de Paris, au coût complet, arrive au résultat. Tous les clients ne reviendront pas." },
  leak: { nature: "Vente à servir", basis: "Un contrôle mobilise un technicien déjà en poste, une heure au coût complet. Les heures viennent du nouveau kit camionnette, sans embauche. Tous les clients n'accepteront pas." },
};

/** Fallback table, used only if the data cannot supply the measured margins (the API passes the measured ones from bridge.ts). */
export const DEFAULT_ASSUMPTIONS: Assumptions = {
  bill: { margin: 1, realization: 1 },
  warranty: { margin: 1, realization: 0.9 },
  reprice: { margin: 1, realization: 0.5 },
  contracts: { margin: 0.125, realization: 0.3 },
  leak: { margin: 0.52, realization: 0.3 },
};

export const LEVER_KEYS: LeverKey[] = ["bill", "contracts", "leak", "warranty", "reprice"];

/** Returns an error message, or null if the set is valid: every lever present, every rate a number between 0 and 1. */
export function checkAssumptions(a: unknown): string | null {
  if (!a || typeof a !== "object") return "Hypothèses absentes.";
  for (const k of LEVER_KEYS) {
    const v = (a as Record<string, Assumption | undefined>)[k];
    if (!v) return `Hypothèse manquante : ${k}.`;
    for (const f of ["margin", "realization"] as const) {
      if (typeof v[f] !== "number" || !Number.isFinite(v[f]) || v[f] < 0 || v[f] > 1) return `${k} · ${f} doit être un nombre entre 0 et 1.`;
    }
  }
  return null;
}

/** Gross euros (sales or claims, per year) → effect on the yearly result. */
export const resultEffect = (gross: number, a: Assumption) => Math.round(gross * a.margin * a.realization);

export type LeverIn = { key: LeverKey; label: string; owner: string; gross: number; signed: number };
export type CascadeStep = {
  key: LeverKey; label: string; owner: string; gross: number; margin: number; realization: number; effect: number;
  acquired: number; nature: string; from: number; to: number;
};
export type Cascade = {
  start: number; target: number; steps: CascadeStep[]; retained: number; acquired: number; end: number;
  to_break_even: number; to_target: number; gross_total: number;
};

/** The waterfall: start at the 2026 result, add each lever's effect on the result, say what is still missing.
 *  `acquired` = signed euros × margin (what is real already; no realization rate applies to what is signed). */
export function cascade(levers: LeverIn[], a: Assumptions, start = BASELINE.net_result_2026, target = TARGET_RESULT): Cascade {
  const sorted = [...levers]
    .map((l) => ({ l, effect: resultEffect(l.gross, a[l.key]) }))
    .sort((x, y) => y.effect - x.effect);
  let cum = start;
  const steps: CascadeStep[] = sorted.map(({ l, effect }) => {
    const from = cum;
    cum += effect;
    return {
      key: l.key, label: l.label, owner: l.owner, gross: Math.round(l.gross), margin: a[l.key].margin, realization: a[l.key].realization,
      effect, acquired: Math.round(l.signed * a[l.key].margin), nature: LEVER_NATURE[l.key].nature, from, to: cum,
    };
  });
  const retained = steps.reduce((s, x) => s + x.effect, 0);
  return {
    start, target, steps, retained, acquired: steps.reduce((s, x) => s + x.acquired, 0), end: cum,
    to_break_even: Math.max(0, -cum), to_target: Math.max(0, target - cum), gross_total: Math.round(levers.reduce((s, l) => s + l.gross, 0)),
  };
}
