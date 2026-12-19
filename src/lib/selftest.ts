// Trap test bench: runs the real rules engine on known edge cases. Shown live in the Confidence panel.
import { bill, redact } from "./rules";
import { checkDecision } from "./decide";
import type { Contract, Machine, VisitReport } from "./ontology";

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
];

export function runSelftest() {
  return TESTS.map((t) => {
    let ok = false;
    let error: string | undefined;
    try { ok = t.run(); } catch (e) { error = String(e); }
    return { name: t.name, expect: t.expect, ok, ...(error ? { error } : {}) };
  });
}
