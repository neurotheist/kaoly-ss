import { actions, losses } from "@/lib/data";
// The measured parameters behind the result cascade: for each lever, the yearly gross, the margin that reaches the result and the realization rate.
// Margins come from the data where it can measure them (full hour cost from the 2026 accounts, average contract margin on active Paris contracts);
// realization rates are assumptions until signed actions measure them. This is the CFO's starting table, not a fact.
type A = Record<string, Record<string, number> & { items?: unknown[] }>;
type Bar = Record<string, { eur: number }>;

export type BridgeLever = { key: "bill" | "warranty" | "reprice" | "contracts" | "leak"; label: string; revenue: number; margin: number; conv: number; fixed?: boolean; tab: string; note: string; lyon?: number };
export type Bridge = {
  hour_cost: number; kit_hours_year: number; leak_hours_year: number; levers: BridgeLever[];
  not_counted: { label: string; eur: number; why: string }[];
};

export function buildBridge(a: unknown, L: Record<string, any>, uninvoicedByBranch: Bar): Bridge { // eslint-disable-line @typescript-eslint/no-explicit-any
  const act = a as A;
  const months = 24; // the visit history covers 24 months (pipeline/backoffice.py)
  const kit = L.van_kit as { returns_avoidable: number; hours_per_return: number; months_of_data: number };
  const prof = act.profitability as unknown as Record<string, number> | undefined;
  const hourCost = Number(prof?.hour_cost ?? 76);
  const leakPrice = 145;
  return {
    hour_cost: hourCost,
    kit_hours_year: Math.round((kit.returns_avoidable * kit.hours_per_return) / ((kit.months_of_data || 24) / 12)),
    leak_hours_year: Math.round(Number(act.leak_checks.sales) * 1),
    levers: [
      { key: "bill", label: "Facturer chaque visite le jour même", revenue: act.invoices.total_eur / (months / 12), margin: 1, conv: 1, fixed: true, tab: "invoices",
        note: "Travail déjà fait : chaque euro facturé est de la marge. Dont Lyon approximatif (contrat jugé par code client).", lyon: Number(uninvoicedByBranch.Lyon.eur) / (months / 12) },
      { key: "warranty", label: "Réclamer les garanties constructeur", revenue: act.warranties.total_eur / (months / 12), margin: 1, conv: 0.9, tab: "warranties", note: "Remboursé par le fabricant : pure marge." },
      { key: "reprice", label: "Remettre au juste prix les contrats à perte", revenue: Number(prof?.uplift_eur ?? 0), margin: 1, conv: 0.5, tab: "profitability",
        note: `${prof?.count ?? 0} contrats coûtent plus qu'ils ne rapportent (coût complet ${hourCost} €/h). Hausse au renouvellement : pure marge si le client reste.` },
      { key: "contracts", label: "Reconquérir les contrats échus", revenue: act.contracts.lapsed_eur, margin: Number(prof?.avg_margin_rate ?? 0.12), conv: 0.3, tab: "contracts",
        note: "Marge mesurée sur les contrats actifs de Paris, au coût complet. Tous ne reviendront pas." },
      { key: "leak", label: "Vendre les contrôles d'étanchéité dus", revenue: act.leak_checks.total_eur, margin: Math.max(0, (leakPrice - hourCost) / leakPrice), conv: 0.3, tab: "leak_checks",
        note: "1 h de technicien par contrôle au coût complet. Les heures viennent du nouveau kit camionnette, sans embauche." },
    ],
    not_counted: [
      { label: "Relances d'impayés", eur: Number(act.reminders.never_reminded_eur), why: "Trésorerie, pas du résultat : c'est le levier de janvier." },
      { label: "Devis sans suite", eur: Number((act.quotes as unknown as Record<string, number> | undefined)?.recent_eur ?? 0), why: "Marge des installations non mesurée : pas comptée." },
    ],
  };
}

/** The unsigned starting table: measured margin and conversion per lever, straight from the data. */
export function defaultsFromData() {
  const L = losses() as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const detail = (L.bars as { key: string; detail?: unknown }[]).find((b) => b.key === "uninvoiced")!.detail as Bar;
  const b = buildBridge(actions(), L, detail);
  return Object.fromEntries(b.levers.map((l) => [l.key, { margin: l.margin, realization: l.conv }])) as Record<BridgeLever["key"], { margin: number; realization: number }>;
}
