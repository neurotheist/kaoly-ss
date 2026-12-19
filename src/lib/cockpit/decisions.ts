// The decisions only the CEO can take. Every number comes from data/*.json (computed by pipeline/*.py), never typed by hand.
import { actions, losses } from "@/lib/data";

export type DgOption = { key: string; label: string; effect: string };
export type DgDecision = {
  id: string; title: string; why: string; impact: string; deadline: string;
  recommends: string; decides: string; executes: string; recommended: string; options: DgOption[]; source: string;
};

type VanKit = { returns_avoidable: number; hours_per_return: number; stock_cost_all_vans: number; freed_stock_value: number; safeguard_limit: number; return_visits_total: number; months_of_data: number };
const n = (x: number) => Math.round(x).toLocaleString("fr-FR");
const k = (x: number) => `${Math.round(x / 1000).toLocaleString("fr-FR")} k€`;

export function dgDecisions(): DgDecision[] {
  const a = actions() as unknown as Record<string, Record<string, number>>;
  const L = losses() as unknown as { van_kit: VanKit; time_bank: { parts_cause_share: number } };
  const v = L.van_kit;
  const net = v.stock_cost_all_vans - v.freed_stock_value;
  return [
    {
      id: "dg-6-semaines",
      title: "Lever la règle des 6 semaines ?",
      why: `Un rapport non facturé après 6 semaines n'est jamais facturé. ${n(a.invoices.count - a.invoices.still_billable_count)} visites sont bloquées par cette règle.`,
      impact: `${k(a.invoices.total_eur - a.invoices.still_billable_eur)} HT de visites bloquées sur 24 mois ; ${k(a.invoices.still_billable_eur)} encore facturables sans lever la règle.`,
      deadline: "Avant le 31 décembre",
      recommends: "Moteur de facturation (code) + DAF", decides: "Marion Kone, PDG", executes: "Administration Paris et Lyon",
      recommended: "case",
      options: [
        { key: "keep", label: "Garder la règle", effect: "Seules les visites de moins de 6 semaines sont facturées." },
        { key: "case", label: "Lever au cas par cas", effect: "Chaque visite ancienne passe en file, avec une signature et un motif." },
        { key: "lift", label: "Lever pour tout", effect: "Toutes les visites bloquées entrent dans la file (risque de litiges clients)." },
      ],
      source: "data/actions.json › invoices (still_billable_*), règle late_billing_weeks de rules/rates_2026.json",
    },
    {
      id: "dg-kit-camionnette",
      title: "Réviser le kit camionnette de 2019 ?",
      why: `${n(v.return_visits_total)} revisites en ${Math.round(v.months_of_data)} mois, dont ${Math.round(L.time_bank.parts_cause_share * 100)} % faute de pièce dans le camion.`,
      impact: `${n(v.returns_avoidable)} revisites évitables, soit ≈ ${n(v.returns_avoidable * v.hours_per_return)} h de technicien. Coût net de l'échange de stock : ${k(net)}.`,
      deadline: "Avant la tournée de janvier",
      recommends: "Stock (code) + acheteuse", decides: "Marion Kone, PDG", executes: "Magasin, 62 camionnettes",
      recommended: net < v.safeguard_limit ? "go" : "court",
      options: [
        { key: "no", label: "Ne rien changer", effect: "Le kit de 2019 reste tel quel." },
        { key: "go", label: "Réviser le kit", effect: net < v.safeguard_limit ? "Sous le seuil de 10 000 € : décision interne." : "Au-dessus de 10 000 € : il faut l'accord de l'administratrice." },
        { key: "court", label: "Soumettre à l'administratrice", effect: "La dépense passe dans le dossier tribunal avant exécution." },
      ],
      source: "data/losses.json › van_kit (pipeline/backoffice.py)",
    },
    {
      id: "dg-relances",
      title: "Relancer les factures jamais relancées ?",
      why: `${n(a.reminders.never_reminded)} factures échues n'ont jamais reçu de relance, dont ${n(a.reminders.small_never_reminded)} petites (moins de 500 €).`,
      impact: `${k(a.reminders.never_reminded_eur)} TTC de trésorerie bloquée.`,
      deadline: "Cette semaine",
      recommends: "Agent Relance (IA, brouillon) + chargée de recouvrement", decides: "Marion Kone, PDG", executes: "Recouvrement, une signature par relance",
      recommended: "all",
      options: [
        { key: "big", label: "Gros montants seulement", effect: "La pratique actuelle : les petites factures restent sans relance." },
        { key: "all", label: "Toutes, petites comprises", effect: "L'agent rédige, le code met les montants, une personne signe chaque envoi." },
      ],
      source: "data/actions.json › reminders",
    },
    {
      id: "dg-reconquete",
      title: "Lancer la reconquête des contrats échus ?",
      why: `Depuis 2023, un contrat ne se renouvelle plus tout seul. ${n(a.contracts.lapsed)} contrats ont expiré par oubli.`,
      impact: `${k(a.contracts.lapsed_eur)} HT de chiffre d'affaires par an au prix actuel.`,
      deadline: "Janvier",
      recommends: "Agent Relance (IA) + directrice commerciale", decides: "Marion Kone, PDG", executes: "Commerciaux terrain",
      recommended: "go",
      options: [
        { key: "wait", label: "Attendre", effect: "Les contrats restent échus." },
        { key: "go", label: "Lancer la campagne", effect: "Une proposition par client, signée par un commercial avant envoi." },
      ],
      source: "data/actions.json › contracts",
    },
  ];
}
