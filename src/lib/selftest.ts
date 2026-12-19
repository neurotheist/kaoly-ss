// Trap test bench: runs the real rules engine on known edge cases. Shown live in the Confidence panel.
import { bill, redact } from "./rules";
import { checkDecision } from "./decide";
import type { Contract, Machine, VisitReport } from "./ontology";
import { actions, losses, receivables } from "./data";
import { cascade, checkAssumptions, DEFAULT_ASSUMPTIONS, resultEffect, type LeverIn } from "./cockpit/result";
import { causes, lines as proofLines, voucher } from "./cockpit/proof";

const rep = (o: Partial<VisitReport> = {}): VisitReport => ({
  client_hint: "", machine_hint: "", work_done: "", parts: [], minutes_on_site: 60, outcome: "resolu", follow_up: "", report_fr: "", ...o,
});
const mach = (o: Partial<Machine> = {}): Machine => ({
  id: "EQ-TEST", client_id: "C-TEST", branch: "Paris", type: "Chambre froide positive", brand: "Polarys", model: "", installed: "2015-01-01",
  refrigerant: "R404A", charge_kg: 10, contract_id: null, last_leak_check: null, location: "", visits: 0, breakdowns: 0, returns: 0, last_visit: null, ...o,
});
const ct = (tier: Contract["tier"]): Contract => ({ id: "CT-TEST", client_id: "C-TEST", tier, start: "2024-01-01", end: null, renewal: "tacite", annual_fee: 1000, status: "actif" });
const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);

type T = { name: string; run: () => boolean; expect: string };
const LV: LeverIn[] = [
  { key: "bill", label: "Facturer", owner: "DAF", gross: 382_000, signed: 0 }, { key: "contracts", label: "Contrats", owner: "Commerciale", gross: 306_000, signed: 0 },
  { key: "leak", label: "Contrôles", owner: "Opérations", gross: 478_000, signed: 0 }, { key: "warranty", label: "Garanties", owner: "Achats", gross: 17_000, signed: 0 },
  { key: "reprice", label: "Juste prix", owner: "Commerciale", gross: 230_000, signed: 0 },
];
const TESTS: T[] = [
  { name: "Revisite : le déplacement n'est jamais refacturé", expect: "travel = 0 €", run: () => bill(rep(), "Paris", null, true, mach()).lines[0].total === 0 },
  { name: "Hors contrat Paris : 79 € + 1 h à 92 €", expect: "171 € HT", run: () => bill(rep(), "Paris", null, false, mach()).total_ht === 171 },
  { name: "Lyon : grille lyonnaise (69 € + 86 €/h)", expect: "155 € HT", run: () => bill(rep(), "Lyon", null, false, mach({ branch: "Lyon" })).total_ht === 155 },
  { name: "Demi-heure entamée : 61 min = 1,5 h", expect: "1,5 h", run: () => bill(rep({ minutes_on_site: 61 }), "Paris", null, false, mach()).lines[1].qty === 1.5 },
  { name: "Une heure minimum : 9 min = 1 h", expect: "1 h", run: () => bill(rep({ minutes_on_site: 9 }), "Paris", null, false, mach()).lines[1].qty === 1 },
  { name: "Confort : main-d'œuvre incluse", expect: "labour = 0 €", run: () => bill(rep(), "Paris", ct("Confort"), false, mach()).lines[1].total === 0 },
  { name: "Premium : rien à facturer, pièces comprises", expect: "0 € HT", run: () => bill(rep({ parts: [{ ref_or_label: "COMP-POL-100", qty: 1 }] }), "Paris", ct("Premium"), false, mach()).total_ht === 0 },
  { name: "Garantie Polarys 24 mois : réclamation prix d'achat + 65 €", expect: "552,72 €", run: () => bill(rep({ parts: [{ ref_or_label: "COMP-POL-100", qty: 1 }] }), "Paris", null, false, mach({ installed: yearAgo })).warranty[0]?.claim_eur === 552.72 },
  { name: "Consommable (fluide) : jamais sous garantie", expect: "aucune réclamation", run: () => bill(rep({ parts: [{ ref_or_label: "FLUID-UNI-100", qty: 1 }] }), "Paris", null, false, mach({ installed: yearAgo })).warranty.length === 0 },
  { name: "Machine 12 ans : garantie expirée", expect: "aucune réclamation", run: () => bill(rep({ parts: [{ ref_or_label: "COMP-POL-100", qty: 1 }] }), "Paris", null, false, mach({ installed: "2014-01-01" })).warranty.length === 0 },
  { name: "Machine introuvable : rien n'est proposé", expect: "bloqué", run: () => bill(rep(), "Paris", null, false, null).blocked.length > 0 },
  { name: "Rapprochement incertain (40 %) : envoyé à une personne", expect: "bloqué", run: () => bill(rep(), "Paris", null, false, mach(), 0.4).blocked.length > 0 },
  { name: "Pièce absente du catalogue : jamais de prix inventé", expect: "bloqué", run: () => bill(rep({ parts: [{ ref_or_label: "xqzw", qty: 1 }] }), "Paris", null, false, mach()).blocked.length > 0 },
  { name: "Montant modifié de +25 % sans motif : refusé", expect: "signature refusée", run: () => checkDecision({ decision: "modify", amount: 213.75 }, 171) !== null },
  { name: "Montant modifié de +5 % : accepté", expect: "signature acceptée", run: () => checkDecision({ decision: "modify", amount: 179.55 }, 171) === null },
  { name: "Refus sans motif : impossible", expect: "motif obligatoire", run: () => checkDecision({ decision: "refuse" }, 171) !== null },
  { name: "Masquage : téléphone remplacé avant l'IA", expect: "[TEL_1]", run: () => redact("rappelez au 06 12 34 56 78").redacted.includes("[TEL_1]") },
  { name: "Masquage : un nom d'établissement n'est pas une personne", expect: "inchangé", run: () => redact("Bonjour, ici le Comptoir de Jeanne à Lyon").redacted === "Bonjour, ici le Comptoir de Jeanne à Lyon" },

  // ---------- Tranche 2: the CEO cascade (sales → result), the proof path, the receivables
  { name: "Résultat : facturer des visites déjà faites vaut 100 % de marge", expect: "382 000 € → 382 000 €", run: () => resultEffect(382_000, DEFAULT_ASSUMPTIONS.bill) === 382_000 },
  { name: "Résultat : une vente à servir ne vaut que sa marge mesurée (12,5 % × 30 %)", expect: "306 000 € → 11 475 €", run: () => resultEffect(306_000, DEFAULT_ASSUMPTIONS.contracts) === 11_475 },
  { name: "Cascade : fin = départ + somme des effets, aucune barre inventée", expect: "égalité exacte", run: () => { const c = cascade(LV, DEFAULT_ASSUMPTIONS); return c.end === c.start + c.steps.reduce((x, y) => x + y.effect, 0) && c.steps.every((x, i) => x.from === (i ? c.steps[i - 1].to : c.start)); } },
  { name: "Cascade sans levier : tout l'objectif reste à trouver", expect: "660 k€ puis 1 M€", run: () => { const c = cascade([], DEFAULT_ASSUMPTIONS); return c.to_break_even === 660_000 && c.to_target === 1_000_000; } },
  { name: "Cascade : le résultat retenu est toujours inférieur aux ventes brutes", expect: "retenu < brut", run: () => { const c = cascade(LV, DEFAULT_ASSUMPTIONS); return c.retained < c.gross_total; } },
  { name: "Hypothèse hors limites (marge de 120 %) : refusée", expect: "signature refusée", run: () => checkAssumptions({ ...DEFAULT_ASSUMPTIONS, bill: { margin: 1.2, realization: 0.8 } }) !== null },
  { name: "Hypothèse manquante pour un levier : refusée", expect: "signature refusée", run: () => checkAssumptions({ bill: DEFAULT_ASSUMPTIONS.bill }) !== null },
  { name: "Créances : les 1 790 factures jamais relancées égalent la file de relances", expect: "1 589 107,65 €", run: () => { const r = receivables(), a = actions().reminders as unknown as { never_reminded: number; never_reminded_eur: number }; return r.never_reminded.count === a.never_reminded && Math.abs(r.never_reminded.eur - a.never_reminded_eur) < 0.01; } },
  { name: "Créances : les tranches d'ancienneté s'additionnent au total échu", expect: "somme exacte", run: () => { const r = receivables(); return r.aging.reduce((s, x) => s + x.count, 0) === r.overdue.count && Math.abs(r.aging.reduce((s, x) => s + x.eur, 0) - r.overdue.eur) < 0.05; } },
  { name: "DSO : calculé avec les factures ouvertes, pas seulement les payées", expect: "supérieur aux 50 j annoncés", run: () => receivables().dso.computed_days > receivables().dso.claimed_days },
  { name: "Preuve : chaque levier de la cascade a ses causes et ses lignes", expect: "5 leviers", run: () => (["bill", "contracts", "leak", "warranty", "reprice"] as const).every((k) => causes(k).causes.length > 0 && proofLines(k).lines.length > 0) },
  { name: "Preuve : chaque ligne s'ouvre sur un bon avec son calcul", expect: "toutes les lignes", run: () => (["bill", "contracts", "leak", "warranty", "reprice"] as const).every((k) => proofLines(k).lines.every((l) => voucher(k, l.id) !== null)) },
  { name: "Preuve : le calcul de chaque bon à facturer retombe sur le montant du pipeline", expect: "écart de 0 € sur toutes les lignes", run: () => proofLines("bill").lines.every((l) => voucher("bill", l.id)?.reconciles === true) },
  { name: "Preuve : la marge de chaque contrat à perte se recalcule", expect: "écart < 1,5 € sur toutes les lignes", run: () => proofLines("reprice").lines.every((l) => voucher("reprice", l.id)?.reconciles === true) },
  { name: "Affirmation « Lyon a deux fois moins de revisites » : contredite par les données", expect: "écart < 3 points", run: () => { const b = (losses() as unknown as { bottlenecks: { Paris: string; Lyon: string }[] }).bottlenecks[3]; return Math.abs(parseFloat(b.Paris) - parseFloat(b.Lyon)) < 3; } },
];

export function runSelftest() {
  return TESTS.map((t) => {
    let ok = false;
    let error: string | undefined;
    try { ok = t.run(); } catch (e) { error = String(e); }
    return { name: t.name, expect: t.expect, ok, ...(error ? { error } : {}) };
  });
}
