// Deterministic parts of the pipeline: redaction, billing rules, risk scoring, weather.
// Money and personal data are never left to an LLM.
import type {
  Contract,
  InvoiceDraft,
  InvoiceLine,
  Machine,
  VisitReport,
} from "./ontology";
import { bestParts, partByRef, searchParts } from "./data";
import RATES_FILE from "../../rules/rates_2026.json";

export const RULES = RATES_FILE;

// ---------------- Redactor
export function redact(text: string): {
  redacted: string;
  replaced: { token: string; kind: string }[];
} {
  const replaced: { token: string; kind: string }[] = [];
  let i = 0;
  let out = text.replace(/(\+33\s?|0)[1-9]([\s.-]?\d{2}){4}/g, () => {
    const t = `[TEL_${++i}]`;
    replaced.push({ token: t, kind: "phone" });
    return t;
  });
  out = out.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, () => {
    const t = `[EMAIL_${++i}]`;
    replaced.push({ token: t, kind: "email" });
    return t;
  });
  // Person names after "je m'appelle / c'est / Monsieur / Madame" (case-sensitive capital, never articles or business words)
  const NOT_NAME =
    /^(Monsieur|Madame|Mme|Le|La|Les|Du|De|Des|Un|Une|Chez|Restaurant|Brasserie|Pizzeria|Café|Hôtel|Hotel|Boulangerie|Bistrot|Comptoir)$/;
  for (const intro of [
    /\b([Mm]onsieur|[Mm]adame|Mme|M\.)\s+/,
    /\b([Jj]e m'appelle|[Cc]'est)\s+/,
  ])
    out = out.replace(
      new RegExp(
        intro.source +
          "([A-ZÉÈ][a-zéèêëàâîïôöûüç-]+)(\\s+[A-ZÉÈ][a-zéèêëàâîïôöûüç-]+)?",
        "g",
      ),
      (m: string, p1: string, n1: string) => {
        if (NOT_NAME.test(n1)) return m;
        const t = `[PERSONNE_${++i}]`;
        replaced.push({ token: t, kind: "person name" });
        return `${p1} ${t}`;
      },
    );
  // Email signatures: a line that is only "Firstname Lastname"
  out = out.replace(/^([A-ZÉÈ][a-zéèêëàâîïôöûüç-]+)(\s+[A-ZÉÈ][a-zéèêëàâîïôöûüç-]+){1,2}\s*$/gm, (m: string, first: string) => {
    if (NOT_NAME.test(first) || /^(Bonjour|Merci|Cordialement|Cdt|Bonne|Salut|Urgent)$/.test(first)) return m;
    const t = `[PERSONNE_${++i}]`;
    replaced.push({ token: t, kind: "person name (signature)" });
    return t;
  });
  return { redacted: out, replaced };
}

// ---------------- Billing engine (2026 rate card + 2026 contract terms)
const RATES = RULES.branches;
export function coverageText(tier: string | null | undefined, branch: "Paris" | "Lyon") {
  const r = RATES[branch];
  if (tier === "Premium") return "déplacement, main-d'œuvre et pièces inclus";
  if (tier === "Confort") return "déplacement et main-d'œuvre inclus, pièces facturées";
  if (tier) return "déplacement inclus, main-d'œuvre et pièces facturées";
  return `hors contrat : ${r.travel} € de déplacement + ${r.hour} €/h + pièces (grille ${branch} 2026)`;
}

export function bill(
  report: VisitReport,
  branch: "Paris" | "Lyon",
  contract: Contract | null,
  isReturn: boolean,
  machine?: Machine | null,
  matchConfidence = 1,
): InvoiceDraft {
  const warranty: InvoiceDraft["warranty"] = [];
  const blocked: string[] = [];
  if (!machine) blocked.push("Machine non identifiée : une personne doit vérifier avant toute proposition");
  else if (matchConfidence < 0.6) blocked.push(`Rapprochement machine incertain (${Math.round(matchConfidence * 100)} %) : envoyé à une personne`);
  const r = RATES[branch];
  const tier = contract?.tier ?? "Hors contrat";
  const lines: InvoiceLine[] = [];
  const notes: string[] = [];

  const travelCovered = !!contract || isReturn;
  lines.push({
    label: `Déplacement ${branch}`,
    qty: 1,
    unit: r.travel,
    total: travelCovered ? 0 : r.travel,
    covered: travelCovered,
    rule: isReturn
      ? "Revisite : déplacement jamais refacturé"
      : contract
        ? `Déplacement inclus (${tier})`
        : "Forfait déplacement hors contrat",
  });

  const hours = Math.max(1, Math.ceil((report.minutes_on_site || 60) / 30) / 2);
  const laborCovered =
    contract?.tier === "Confort" || contract?.tier === "Premium";
  lines.push({
    label: `Main-d'œuvre (${String(hours).replace(".", ",")} h)`,
    qty: hours,
    unit: r.hour,
    total: laborCovered ? 0 : +(hours * r.hour).toFixed(2),
    covered: laborCovered,
    rule: laborCovered
      ? `Main-d'œuvre incluse (${tier})`
      : "Par demi-heure entamée, 1 h minimum",
  });

  const partsCovered = contract?.tier === "Premium";
  for (const p of report.parts) {
    // never bill another brand's part on this machine: same brand first, then a universal part
    const cands = bestParts(p.ref_or_label);
    const found =
      partByRef(p.ref_or_label.toUpperCase()) ??
      cands.find((c) => machine && c.brand === machine.brand) ??
      cands.find((c) => /-UNI-/.test(c.ref)) ??
      cands[0];
    if (!found) {
      blocked.push(`Pièce « ${p.ref_or_label} » absente du catalogue : une personne doit la chiffrer`);
      continue;
    }
    // Manufacturer warranty (garanties_fabricants.md): non-consumable part on a machine still under warranty
    const months = machine ? (RULES.warranty_months as Record<string, number>)[machine.brand] : undefined;
    if (machine?.installed && months && !RULES.consumable_families.includes(found.family)) {
      const end = new Date(machine.installed);
      end.setMonth(end.getMonth() + months);
      if (end.getTime() >= Date.now()) {
        const deadline = new Date(Date.now() + RULES.warranty_claim_days * 864e5).toISOString().slice(0, 10);
        warranty.push({
          part: found.ref, label: found.label, brand: machine.brand, months,
          claim_eur: +((found.cost ?? 0) * (p.qty || 1) + RULES.warranty_flat).toFixed(2), deadline,
          rule: `${machine.brand} ${months}-month warranty (installed ${machine.installed}); purchase price + €${RULES.warranty_flat}, claim before ${deadline}`,
        });
      }
    }
    lines.push({
      label: `${found.label} (${found.ref})`,
      qty: p.qty || 1,
      unit: found.price,
      total: partsCovered ? 0 : +((p.qty || 1) * found.price).toFixed(2),
      covered: partsCovered,
      rule: partsCovered
        ? "Pièces incluses (Premium)"
        : "Prix de vente catalogue",
    });
  }
  if (report.outcome === "piece_a_commander")
    notes.push(
      "Pièce à commander : revisite à planifier (déplacement non refacturé).",
    );
  if (!contract)
    notes.push(
      "Client hors contrat : offre de contrat proposée par l'agent de prévision.",
    );

  if (new Date().getDay() === 6)
    notes.push("Samedi : majoration de 50 % possible sur la main-d'œuvre (hypothèse, non appliquée).");
  notes.push(`Règle des ${RULES.late_billing_weeks} semaines : facture préparée le jour même.`);
  const total_ht = +lines.reduce((a, l) => a + l.total, 0).toFixed(2);
  const vat = +(total_ht * RULES.vat).toFixed(2);
  return {
    tier,
    lines,
    total_ht,
    vat,
    total_ttc: +(total_ht + vat).toFixed(2),
    notes,
    warranty,
    blocked,
    rates_version: "rules/rates_2026.json",
  };
}

// ---------------- Risk scoring (feeds the Forecast agent)
export function machineRisk(
  m: Machine,
  heatwaveDays: number,
): { risk: number; drivers: string[] } {
  const drivers: string[] = [];
  let s = 0;
  const age = m.installed
    ? (Date.now() - Date.parse(m.installed)) / (365.25 * 864e5)
    : 0;
  if (age > 10) {
    s += 0.25;
    drivers.push(`${Math.round(age)} years old`);
  } else if (age > 6) {
    s += 0.12;
    drivers.push(`${Math.round(age)} years old`);
  }
  if (m.refrigerant === "R404A") {
    s += 0.2;
    drivers.push("R404A refrigerant (F-gas phase-out)");
  }
  if (m.breakdowns >= 4) {
    s += 0.25;
    drivers.push(`${m.breakdowns} breakdowns in 2 years`);
  } else if (m.breakdowns >= 2) {
    s += 0.12;
    drivers.push(`${m.breakdowns} breakdowns in 2 years`);
  }
  if (m.returns >= 2) {
    s += 0.1;
    drivers.push(`${m.returns} return visits`);
  }
  if (!m.contract_id) {
    s += 0.05;
    drivers.push("no maintenance contract");
  }
  const cold =
    /froid|réfrig|vitrine|glaçons|saladette|condensation|cellule|armoire/i.test(
      m.type,
    );
  if (cold && heatwaveDays > 0) {
    s += 0.15;
    drivers.push(`heat forecast: ${heatwaveDays} hot day(s) ahead`);
  }
  return { risk: Math.min(1, +s.toFixed(2)), drivers };
}

// ---------------- Live weather (Open-Meteo, no key)
const COORDS = { Paris: [48.93, 2.3], Lyon: [45.71, 4.89] } as const;
export async function weather(
  branch: "Paris" | "Lyon",
): Promise<{ maxTemps: number[]; hotDays: number; summary: string }> {
  try {
    const [lat, lon] = COORDS[branch];
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max&forecast_days=7&timezone=Europe%2FParis`,
      { signal: AbortSignal.timeout(3000) },
    );
    const j = await res.json();
    const t: number[] = j.daily.temperature_2m_max;
    const hot = t.filter((x) => x >= 28).length;
    return {
      maxTemps: t,
      hotDays: hot,
      summary: `${branch} 7-day max: ${Math.max(...t).toFixed(0)}°C, ${hot} day(s) ≥ 28°C (live Open-Meteo)`,
    };
  } catch {
    return {
      maxTemps: [],
      hotDays: 0,
      summary: `${branch}: weather feed unavailable`,
    };
  }
}
