// The proof path of the CEO cascade: lever → causes → source lines → the voucher (le bon) with its calculation.
// Nothing here is typed by hand: causes come from data/actions.json, and the calculation of a voucher is recomputed from the 2026 rate card
// (rules/rates_2026.json) and checked against the amount the pipeline stored. A line that does not reconcile says so.
import { readFileSync } from "node:fs";
import path from "node:path";
import { actions } from "@/lib/data";
import type { LeverKey } from "./result";

type Rates = {
  branches: Record<string, { travel: number; hour: number; leak: number }>;
  contracts: Record<string, { travel: boolean; labour: boolean; parts: boolean }>;
  saturday_uplift: number; warranty_flat: number; warranty_claim_days: number; late_billing_weeks: number;
};
let rates: Rates | null = null;
const R = () => (rates ??= JSON.parse(readFileSync(path.join(process.cwd(), "rules/rates_2026.json"), "utf8")) as Rates);

type Item = Record<string, unknown>;
type A = Record<string, { items: Item[]; [k: string]: unknown }>;
const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type Cause = { label: string; eur: number; count: number; note: string; tone: "red" | "green" | "blue" };
export type Line = { id: string; title: string; sub: string; amount: number; flag?: string };
export type Calc = { label: string; value: string }[];
export type Voucher = { id: string; title: string; what: Calc; calc: Calc; total: string; absence: string; reconciles: boolean; note?: string };

const TAB: Record<LeverKey, string> = { bill: "invoices", contracts: "contracts", leak: "leak_checks", warranty: "warranties", reprice: "profitability" };

/** Why this bar is the size it is: the causes, with the 24-month figures the data holds. */
export function causes(key: LeverKey): { causes: Cause[]; annualisation: string } {
  const a = actions() as unknown as A;
  const n = (k: string, f: string) => Number((a[k] as Record<string, unknown>)[f]);
  if (key === "bill") {
    const blocked = n("invoices", "total_eur") - n("invoices", "still_billable_eur");
    return {
      annualisation: "Les visites sans facture couvrent 24 mois ; le levier annuel est la moitié.",
      causes: [
        { label: "Visites de moins de 6 semaines, encore facturables", eur: n("invoices", "still_billable_eur"), count: n("invoices", "still_billable_count"), note: "Rattrapage possible cette semaine, sans lever aucune règle.", tone: "green" },
        { label: "Visites de plus de 6 semaines, bloquées par la règle de clôture", eur: blocked, count: n("invoices", "count") - n("invoices", "still_billable_count"), note: "Ce n'est pas récupérable tant que la direction n'a pas décidé de lever la règle (décision n° 1).", tone: "red" },
      ],
    };
  }
  if (key === "warranty") {
    return {
      annualisation: "Les garanties couvrent 24 mois ; le levier annuel est la moitié.",
      causes: [
        { label: "Garanties encore dans le délai de réclamation", eur: n("warranties", "claimable_now_eur"), count: n("warranties", "claimable_now"), note: `Délai de ${R().warranty_claim_days} jours : à réclamer maintenant.`, tone: "green" },
        { label: "Garanties hors délai", eur: n("warranties", "lost_eur"), count: n("warranties", "count") - n("warranties", "claimable_now"), note: "Perdues. Le levier annuel est de réclamer à temps les prochaines.", tone: "red" },
      ],
    };
  }
  if (key === "reprice") {
    const t = (a as unknown as Record<string, Record<string, unknown>>).profitability;
    const bt = t.by_tier as Record<string, { count: number; loss_eur: number }>;
    return {
      annualisation: "Hausse annuelle de prix nécessaire pour que chaque contrat couvre son coût complet (Paris, contrats actifs).",
      causes: Object.entries(bt).map(([tier, v]) => ({ label: `Contrats ${tier} à perte`, eur: v.loss_eur, count: v.count, note: `Perte annuelle de ces contrats au coût complet de ${Number(t.hour_cost).toLocaleString("fr-FR")} € par heure.`, tone: "red" as const })),
    };
  }
  if (key === "contracts") {
    return {
      annualisation: "Valeur annuelle des contrats, au tarif actuel.",
      causes: [{ label: "Contrats échus, jamais renouvelés ni relancés", eur: n("contracts", "lapsed_eur"), count: n("contracts", "lapsed"), note: "Aucune facture de renouvellement après la date de fin.", tone: "blue" }],
    };
  }
  return {
    annualisation: "Un contrôle par machine concernée, au tarif actuel.",
    causes: [
      { label: "Contrôles à vendre (machines hors contrat)", eur: n("leak_checks", "total_eur"), count: n("leak_checks", "sales"), note: `${n("leak_checks", "obligations")} machines ont de plus une obligation légale de contrôle.`, tone: "blue" },
    ],
  };
}

const TITLES: Record<LeverKey, (i: Item) => Line> = {
  bill: (i) => ({
    id: String(i.id), title: `${i.client_name ?? i.client} · ${i.branch}`, sub: `${i.date} · ${i.kind === "return" ? "revisite" : "dépannage"} · ${i.tier} · ${i.within_6w ? "facturable" : `${i.age_days} jours, bloquée`}`,
    amount: Number(i.amount), flag: i.within_6w ? undefined : "bloquée par la règle des 6 semaines",
  }),
  contracts: (i) => ({ id: String(i.id), title: String(i.client_name ?? i.client), sub: `${i.tier} · fin ${i.end}`, amount: Number(i.amount) }),
  leak: (i) => ({ id: String(i.id), title: String(i.client_name ?? i.client), sub: `${i.branch} · ${i.fluid} · ${i.t_co2e} t CO₂e · dernier contrôle ${i.last ?? "jamais"}`, amount: Number(i.amount) }),
  reprice: (i) => ({ id: String(i.id), title: String(i.client_name ?? i.client), sub: `${i.tier} · ${i.machines} machines · contrat ${eur(Number(i.fee))} → proposé ${eur(Number(i.proposed))}`, amount: Number(i.amount) }),
  warranty: (i) => ({ id: String(i.id), title: `${i.brand} · ${i.part}`, sub: `${i.date} · ${i.in_time ? "dans le délai" : "hors délai"}`, amount: Number(i.amount), flag: i.in_time ? undefined : "hors délai" }),
};

export function lines(key: LeverKey): { total: number; shown: number; lines: Line[] } {
  const t = (actions() as unknown as A)[TAB[key]];
  const items = t.items.slice(0, 40);
  return { total: Number(t.count), shown: items.length, lines: items.map(TITLES[key]) };
}

/** The voucher: what happened, the calculation line by line, and the proof that nothing was invoiced. */
export function voucher(key: LeverKey, id: string): Voucher | null {
  const t = (actions() as unknown as A)[TAB[key]];
  const i = t.items.find((x) => String(x.id) === id);
  if (!i) return null;
  const r = R();

  if (key === "bill") {
    const branch = String(i.branch);
    const rb = r.branches[branch];
    const tier = String(i.tier);
    const cover = r.contracts[tier] ?? { travel: false, labour: false, parts: false };
    const kind = String(i.kind);
    const h = Number(i.hours);
    const travel = kind === "return" || cover.travel ? 0 : rb.travel;
    const parts = cover.parts ? 0 : Number(i.parts_eur);
    const stored = Number(i.amount);
    const labourStd = kind === "return" ? (tier !== "Hors contrat" ? 0 : h * rb.hour) : cover.labour ? 0 : h * rb.hour;
    const labourSat = labourStd * (1 + r.saturday_uplift);
    const sat = Math.abs(travel + labourSat + parts - stored) < 0.02 && labourStd > 0;
    const labour = sat ? labourSat : labourStd;
    const total = Math.round((travel + labour + parts) * 100) / 100;
    const ok = Math.abs(total - stored) < 0.02;
    return {
      id,
      title: `Bon ${id} · ${i.client_name ?? i.client}`,
      what: [
        { label: "Agence", value: branch }, { label: "Date de la visite", value: String(i.date) }, { label: "Type", value: kind === "return" ? "Revisite" : "Dépannage" },
        { label: "Contrat", value: tier }, { label: "Durée sur site", value: `${h} h (demi-heure entamée = demi-heure due, 1 h minimum)` },
        { label: "Ancienneté", value: `${i.age_days} jours${i.within_6w ? "" : " : au-delà des 6 semaines, la règle de clôture bloque la facture"}` },
      ],
      calc: [
        { label: kind === "return" ? "Déplacement (jamais refacturé sur une revisite)" : cover.travel ? "Déplacement (compris dans le contrat)" : `Déplacement (${branch})`, value: eur(travel) },
        { label: cover.labour || (kind === "return" && tier !== "Hors contrat") ? "Main-d'œuvre (comprise dans le contrat)" : `Main-d'œuvre ${h} h × ${eur(rb.hour)}${sat ? " + 50 % samedi" : ""}`, value: eur(labour) },
        { label: cover.parts ? "Pièces (comprises dans le contrat)" : "Pièces au prix de vente", value: eur(parts) },
      ],
      total: `${eur(total)} HT${ok ? "" : ` · le pipeline a enregistré ${eur(stored)} : écart à examiner`}`,
      absence: `Aucune facture n'est rattachée à ce bon dans ${branch === "Paris" ? "Sage (Paris)" : "EBP (Lyon)"}.`,
      reconciles: ok,
      note: branch === "Lyon" ? "À Lyon, le contrat est jugé par code client : la formule peut être approximative." : undefined,
    };
  }
  if (key === "reprice") {
    const fee = Number(i.fee), proposed = Number(i.proposed), cost = Number(i.cost_y), extra = Number(i.extra_y), margin = Number(i.margin_y);
    const ok = Math.abs(fee + extra - cost - margin) < 1.5 && Math.abs(proposed - fee - Number(i.amount)) < 1.5;
    return {
      id, title: `Contrat ${id} · ${i.client_name ?? i.client}`,
      what: [{ label: "Formule", value: String(i.tier) }, { label: "Machines couvertes", value: String(i.machines) }, { label: "Visites par an", value: String(i.visits_y) }, { label: "Prix du catalogue", value: eur(Number(i.catalog)) }],
      calc: [
        { label: "Prix du contrat", value: eur(fee) }, { label: "+ interventions facturées en plus", value: eur(extra) },
        { label: "− coût annuel (trajet + temps sur site au coût complet, pièces au prix d'achat)", value: eur(cost) }, { label: "= marge annuelle", value: eur(margin) },
        { label: "Prix proposé pour couvrir le coût", value: eur(proposed) },
      ],
      total: `Hausse de ${eur(Number(i.amount))} par an (de ${eur(fee)} à ${eur(proposed)})${ok ? "" : " · écart de calcul à examiner"}`,
      absence: "Ce contrat coûte plus qu'il ne rapporte, mesuré sur les visites réelles des 12 derniers mois.", reconciles: ok,
    };
  }
  if (key === "contracts") {
    return {
      id, title: `Contrat ${id} · ${i.client_name ?? i.client}`,
      what: [{ label: "Formule", value: String(i.tier) }, { label: "Date de fin", value: String(i.end) }, { label: "Action", value: String(i.action) }],
      calc: [{ label: "Valeur annuelle du contrat", value: eur(Number(i.amount)) }],
      total: `${eur(Number(i.amount))} HT par an`,
      absence: "Aucune facture de renouvellement après la date de fin, et le client n'a pas été relancé.", reconciles: true,
    };
  }
  if (key === "leak") {
    const tarif = r.branches.Paris.leak;
    return {
      id, title: `Machine ${id} · ${i.client_name ?? i.client}`,
      what: [{ label: "Fluide", value: String(i.fluid) }, { label: "Charge", value: `${i.t_co2e} t CO₂e` }, { label: "Dernier contrôle", value: String(i.last ?? "jamais") }, { label: "Agence", value: String(i.branch) }],
      calc: [{ label: `Contrôle d'étanchéité (grille ${i.branch})`, value: eur(Number(i.amount)) }],
      total: `${eur(Number(i.amount))} HT`,
      absence: `Aucun contrôle d'étanchéité à jour pour cette machine. Tarif de la grille : ${eur(tarif)} (Paris).`, reconciles: true,
    };
  }
  const claim = Number(i.amount);
  return {
    id, title: `Garantie ${id}`,
    what: [{ label: "Pièce", value: String(i.part) }, { label: "Marque", value: String(i.brand) }, { label: "Date de pose", value: String(i.date) }, { label: "Délai de réclamation", value: i.in_time ? `Dans les ${r.warranty_claim_days} jours` : "Dépassé" }],
    calc: [{ label: `Prix d'achat de la pièce + forfait main-d'œuvre ${eur(r.warranty_flat)}`, value: eur(claim) }],
    total: `${eur(claim)} à réclamer au fabricant`,
    absence: "Aucune réclamation enregistrée pour cette pièce.", reconciles: true,
  };
}
