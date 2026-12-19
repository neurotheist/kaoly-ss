import { actions, forecast, losses, mergeReport, receivables, shadow } from "@/lib/data";
import { buildBridge } from "@/lib/cockpit/bridge";
import { BASELINE, cascade, LEVER_NATURE, type Assumptions, type LeverKey } from "@/lib/cockpit/result";
import { dgDecisions } from "@/lib/cockpit/decisions";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { MODEL } from "@/lib/agents/llm";
import { listAssumptionSets, listDecisions, listJobs, readJournal, type Decision } from "@/lib/store";

export const dynamic = "force-dynamic";

/** A decision counts once it is signed by everyone required and not cancelled (fields added by the signature work, if present). */
const counts = (d: Decision) => d.decision !== "refuse" && !["cancelled", "pending_second"].includes((d as { status?: string }).status ?? "");

/** Everything the CEO cockpit needs, in one call. Every figure is read from data/*.json or from signed decisions. */
export async function GET() {
  const [decisions, log, jobs, asSets] = await Promise.all([listDecisions(), readJournal(400), listJobs(60), listAssumptionSets()]);
  const a = actions() as unknown as Record<string, Record<string, number> & { label: string; items: Record<string, unknown>[] }>;
  const L = losses() as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const f = forecast() as unknown as { summary: { risk_buckets: Record<string, number>; by_type: { type: string; count: number; value: number }[] }; top: Record<string, unknown>[]; hot_machines?: Record<string, unknown>[] };
  const m = mergeReport() as unknown as Record<string, Record<string, number>>;
  const bar = (key: string) => (L.bars as { key: string; eur: number; detail?: Record<string, { count: number; eur: number }> }[]).find((b) => b.key === key)!;

  // Signed euros per lever
  const signed = (tabs: string[]) => decisions.filter((d) => counts(d) && tabs.includes(d.tab)).reduce((s, d) => s + (d.amount || 0), 0);
  const nSigned = (tabs: string[]) => decisions.filter((d) => counts(d) && tabs.includes(d.tab)).length;

  const months = 24; // the visit history covers 24 months (pipeline/backoffice.py)
  const levers = [
    { key: "bill", label: "Facturer chaque visite, le jour même", owner: "Direction financière", potential: a.invoices.total_eur / (months / 12), signed: signed(["invoices", "live"]), actions: nSigned(["invoices", "live"]), def: "lever_bill" },
    { key: "contracts", label: "Reconquérir les contrats échus", owner: "Direction commerciale", potential: a.contracts.lapsed_eur, signed: signed(["contracts"]), actions: nSigned(["contracts"]), def: "lever_contracts" },
    { key: "leak", label: "Vendre les contrôles d'étanchéité dus", owner: "Direction des opérations", potential: a.leak_checks.total_eur, signed: signed(["leak_checks"]), actions: nSigned(["leak_checks"]), def: "lever_leak" },
    { key: "warranty", label: "Réclamer chaque garantie constructeur", owner: "Achats et garanties", potential: a.warranties.total_eur / (months / 12), signed: signed(["warranties"]), actions: nSigned(["warranties"]), def: "lever_warranty" },
  ];

  // Measured margins and conversion rates per lever (src/lib/cockpit/bridge.ts)
  const bridge = buildBridge(a, L, bar("uninvoiced").detail as Record<string, { eur: number }>);

  // From sales to result: the cascade the CEO reads first (src/lib/cockpit/result.ts). Assumptions = the CFO's latest signed set, else the unsigned defaults.
  const cur = asSets[0] ?? null;
  const OWNER: Record<LeverKey, string> = { bill: "Direction financière", warranty: "Achats et garanties", reprice: "Direction commerciale", contracts: "Direction commerciale", leak: "Direction des opérations" };
  const TABS: Record<LeverKey, string[]> = { bill: ["invoices", "live"], warranty: ["warranties"], reprice: ["profitability"], contracts: ["contracts"], leak: ["leak_checks"] };
  const defaults = Object.fromEntries(bridge.levers.map((l) => [l.key, { margin: l.margin, realization: l.conv }])) as Assumptions;
  const result = {
    ...cascade(bridge.levers.map((l) => ({ key: l.key as LeverKey, label: l.label, owner: OWNER[l.key], gross: l.revenue, signed: signed(TABS[l.key]) })), cur?.values ?? defaults),
    baseline: BASELINE,
    nature: LEVER_NATURE,
    assumptions: { signed: !!cur, version: cur?.version ?? 0, by: cur?.by ?? null, at: cur?.at ?? null, reason: cur?.reason ?? null },
    not_counted: bridge.not_counted,
    hour_cost: bridge.hour_cost, kit_hours_year: bridge.kit_hours_year, leak_hours_year: bridge.leak_hours_year,
  };

  // What people say, next to what the data says. Never a verdict on what the data cannot show.
  const R = receivables();
  const revisits = L.bottlenecks[3] as { Paris: string; Lyon: string };
  const claims = [
    { who: "Directeur de l'agence de Lyon", says: "Lyon est plus rentable que Paris, avec deux fois moins de revisites.", verdict: "contradicted", data: `Part de revisites : Paris ${revisits.Paris}, Lyon ${revisits.Lyon}. Quasi identique.`, source: "Interventions terminées Paris et Lyon (type revisite / retour)" },
    { who: "Directeur de l'agence de Lyon", says: "Lyon est plus rentable que Paris.", verdict: "unmeasurable", data: "Aucun résultat par agence n'est affiché : il n'existe pas de comptabilité analytique par site. La DAF dit ne pouvoir ni confirmer ni contredire.", source: "Entretien de la DAF" },
    { who: "Présidente", says: "Tout ce qu'on fait est facturé.", verdict: "contradicted", data: `${(a.invoices.count).toLocaleString("fr-FR")} visites terminées sans facture sur 24 mois (${Math.round(a.invoices.total_eur / 1000)} k€ HT).`, source: "Interventions et factures Sage et EBP" },
    { who: "DAF", says: `Le DSO est d'environ ${R.dso.claimed_days} jours.`, verdict: "contradicted", data: `${Math.round(R.dso.computed_days)} jours en comptant les factures encore ouvertes (créances ${(R.dso.open_ttc / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} M€ ÷ ventes TTC des 12 derniers mois × 365).`, source: "Factures Sage et EBP" },
  ];

  // DG decisions: state = last journal line about it (choices are never overwritten)
  const dg = dgDecisions().map((d) => {
    const hist = log.filter((e) => e.object === "Décision de direction" && e.id === d.id);
    const last = hist[0];
    const chosen = last?.action === "decide" ? d.options.find((o) => last.detail?.startsWith(o.label))?.key ?? null : null;
    return { ...d, chosen, chosen_by: chosen ? last.actor : null, chosen_at: chosen ? last.at : null, history: hist.slice(0, 6) };
  });

  const uninv = bar("uninvoiced");
  const flow = {
    steps: [
      { key: "request", label: "Demande → technicien sur place", Paris: L.bottlenecks[2].Paris, Lyon: L.bottlenecks[2].Lyon, worst: "Paris", note: `Promesse Premium : 4 h. À Lyon seule la date est connue : pas comparable heure par heure.`, def: "flow_request" },
      { key: "visit", label: "Intervention", Paris: `${L.bottlenecks[3].Paris} de revisites`, Lyon: `${L.bottlenecks[3].Lyon} de revisites`, worst: null, // 20 % vs 21 %: no real gap, so nothing is painted red
        note: `${Math.round(L.time_bank.parts_cause_share * 100)} % faute de pièce dans le camion`, def: "flow_visit" },
      { key: "report", label: "Rapport saisi", Paris: L.bottlenecks[1].Paris, Lyon: L.bottlenecks[1].Lyon, worst: "Lyon", note: `${L.time_bank.lyon_slips.toLocaleString("fr-FR")} bons papier retapés à Lyon`, def: "flow_report" },
      { key: "invoice", label: "Facture émise", Paris: L.bottlenecks[0].Paris, Lyon: L.bottlenecks[0].Lyon, worst: "Lyon", bottleneck: true,
        leak: { Paris: uninv.detail!.Paris, Lyon: uninv.detail!.Lyon }, note: "Après 6 semaines, la visite n'est jamais facturée", def: "flow_invoice" },
      { key: "payment", label: "Paiement", Paris: "", Lyon: "", worst: null, note: `${a.reminders.never_reminded.toLocaleString("fr-FR")} factures échues jamais relancées`, cash: a.reminders.never_reminded_eur, def: "flow_payment" },
    ],
  };

  const money = {
    lost: [
      { label: "Visites jamais facturées, au-delà de 6 semaines", eur: a.invoices.total_eur - a.invoices.still_billable_eur, count: a.invoices.count - a.invoices.still_billable_count, tab: "invoices_lost", def: "lost_invoices" },
      { label: "Garanties hors délai, jamais réclamées", eur: a.warranties.lost_eur, count: a.warranties.count - a.warranties.claimable_now, tab: "warranties_lost", def: "lost_warranties" },
      { label: "Facturé sous la grille (Paris)", eur: bar("underbilled").eur, count: (bar("underbilled").detail as unknown as { invoices: number }).invoices, tab: null, def: "lost_underbilled" },
    ],
    now: [
      { label: "Visites de moins de 6 semaines à facturer", eur: a.invoices.still_billable_eur, count: a.invoices.still_billable_count, tab: "invoices", def: "now_invoices" },
      { label: "Garanties encore dans les délais", eur: a.warranties.claimable_now_eur, count: a.warranties.claimable_now, tab: "warranties", def: "now_warranties" },
    ],
    cash: { label: "Factures échues jamais relancées (TTC)", eur: a.reminders.never_reminded_eur, count: a.reminders.never_reminded, tab: "reminders", def: "cash" },
    yearly: [
      { label: "Contrats échus par oubli, à reconquérir", eur: a.contracts.lapsed_eur, count: a.contracts.lapsed, tab: "contracts", def: "lever_contracts" },
      { label: "Contrôles d'étanchéité à vendre", eur: a.leak_checks.total_eur, count: a.leak_checks.sales, tab: "leak_checks", def: "lever_leak" },
    ],
  };

  const samples: Record<string, unknown[]> = Object.fromEntries(Object.entries(a).map(([key, t]) => [key, t.items.slice(0, 25)]));
  // "beyond 6 weeks" panels show only rows that really are beyond 6 weeks / out of warranty time
  for (const k of ["invoices", "warranties"]) samples[`${k}_lost`] = ((a as unknown as Record<string, { lost_items?: unknown[] }>)[k].lost_items ?? []);

  const ontology = {
    objects: [
      { key: "Client", count: m.clients.golden_clients, note: `${m.clients.cross_branch_clients} clients présents à Paris et à Lyon, réunis` },
      { key: "Machine", count: m.totals.machines },
      { key: "Contrat", count: m.totals.contracts },
      { key: "Visite", count: m.totals.visits, note: `${m.lyon_machine_linking.auto_linked.toLocaleString("fr-FR")} bons de Lyon reliés à leur machine par règle, ${m.lyon_machine_linking.unmatched} « à vérifier »` },
      { key: "Pièce", count: m.totals.parts },
      { key: "Facture", count: null },
      { key: "Technicien", count: m.totals.staff, note: "salariés" },
    ],
    links: [
      ["Client", "possède", "Machine"], ["Client", "signe", "Contrat"], ["Contrat", "couvre", "Machine"], ["Visite", "sur", "Machine"],
      ["Technicien", "réalise", "Visite"], ["Visite", "utilise", "Pièce"], ["Visite", "produit", "Facture"], ["Facture", "adressée à", "Client"],
    ],
  };

  const agents = Object.entries(PERMISSIONS).map(([name, p]) => ({ name, ...p }));
  const signers = Object.values(decisions.filter(counts).reduce<Record<string, { by: string; n: number; eur: number }>>((acc, d) => {
    const s = (acc[d.by] ??= { by: d.by, n: 0, eur: 0 });
    s.n++; s.eur += d.amount || 0;
    return acc;
  }, {}));

  return Response.json(
    {
      as_of: L.as_of, model: MODEL, target: 1_000_000, court_deadline: "2027-06-30", days_left: Math.ceil((Date.parse("2027-06-30") - Date.now()) / 864e5),
      result, claims, bridge, levers, money, flow, dg, samples, ontology, agents, signers,
      waiting: jobs.filter((j) => j.status === "awaiting_approval").length,
      journal: log.slice(0, 80),
      shadow: { replayed: (shadow() as { invoices_replayed: number }).invoices_replayed, rate: (shadow() as { agreement_rate: number }).agreement_rate },
      growth: {
        risk: f.summary.risk_buckets, backtest: L.risk_backtest, hot: (f.hot_machines ?? []).slice(0, 12),
        offers: f.summary.by_type.map((t) => ({ type: t.type, count: t.count })),
      },
      van_kit: L.van_kit,
      receivables: { as_of: R.as_of, data_through: R.data_through, open: R.open, overdue: R.overdue, never_reminded: R.never_reminded, over_180: R.over_180, aging: R.aging, dso: R.dso, payment: R.payment, by_branch: R.by_branch, top10_share: R.top10_share, customers_total: R.customers_total },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
