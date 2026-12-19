// Collections by payer score. Code decides who gets what and when; the AI may only soften or firm up the wording;
// a person signs every send. Amounts, dates and invoice numbers are always written by code.
import { deskFile, type DeskReminder } from "@/lib/data";

export type Grade = "A" | "B" | "C" | "D" | "?";
export type StepKind = "reminder" | "firm" | "call" | "notice";
export type Step = { day: number; kind: StepKind; label: string; tone: "polite" | "friendly" | "firm" | "formal"; payLink: boolean; instalments: boolean; batch: boolean };

/** day = days after the due date (negative = before it). Steps run in order: an invoice never reminded starts at the first step. */
export const POLICY: Record<Grade, { title: string; who: string; steps: Step[] }> = {
  A: { title: "Pays on time", who: "fewer than 15% of invoices late", steps: [
    { day: 0, kind: "reminder", label: "One polite reminder at the due date", tone: "polite", payLink: true, instalments: false, batch: true },
  ] },
  B: { title: "Sometimes late", who: "15 to 35% of invoices late", steps: [
    { day: 0, kind: "reminder", label: "One polite reminder at the due date", tone: "polite", payLink: true, instalments: false, batch: true },
  ] },
  C: { title: "Often late", who: "35 to 60% late, or 25+ days late on average", steps: [
    { day: -3, kind: "reminder", label: "Friendly note 3 days before the due date", tone: "friendly", payLink: true, instalments: false, batch: true },
    { day: 15, kind: "reminder", label: "Reminder at day 15", tone: "friendly", payLink: true, instalments: false, batch: true },
    { day: 30, kind: "firm", label: "Firm reminder at day 30", tone: "firm", payLink: true, instalments: false, batch: true },
  ] },
  D: { title: "Pays very late", who: "60%+ late, or 45+ days late on average", steps: [
    { day: -5, kind: "reminder", label: "Note 5 days before the due date", tone: "friendly", payLink: true, instalments: false, batch: true },
    { day: 10, kind: "firm", label: "Firm reminder at day 10, with an offer to pay in 2 or 3 instalments", tone: "firm", payLink: true, instalments: true, batch: true },
    { day: 30, kind: "call", label: "Phone call by the back office at day 30", tone: "firm", payLink: false, instalments: true, batch: false },
    { day: 45, kind: "notice", label: "Formal notice letter at day 45, signed by a person", tone: "formal", payLink: false, instalments: false, batch: false },
  ] },
  "?": { title: "Too few invoices", who: "fewer than 3 invoices: treated like B", steps: [
    { day: 0, kind: "reminder", label: "One polite reminder at the due date", tone: "polite", payLink: true, instalments: false, batch: true },
  ] },
};

export type Done = { step: number; kind: StepKind; at: string; by: string; eur: number; invoices: number; note?: string; instalments?: number };
export type Account = {
  client_id: string; name: string; branch: string; grade: Grade; invoices: DeskReminder[]; eur: number; oldest: number; reminded: number;
  done: Done[]; next: { index: number; step: Step } | null; waitingFor: { day: number; label: string } | null; paymentFirst: boolean;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/** One account per client with overdue invoices. The client's step is driven by its oldest overdue invoice. */
export function accounts(log: Record<string, Done[]>): Account[] {
  const by = new Map<string, DeskReminder[]>();
  for (const r of deskFile().reminders) {
    const k = r.client_id ?? `RAW:${r.client}`;
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  return [...by.entries()].map(([k, inv]) => {
    inv.sort((a, b) => b.days_late - a.days_late);
    const grade = (inv[0].grade || "?") as Grade;
    const steps = POLICY[grade].steps;
    const oldest = inv[0].days_late;
    const reminded = Math.max(...inv.map((x) => x.reminders));
    const done = log[k] ?? [];
    // past reminders found in the files count as steps already taken (pre-due steps cannot be sent any more)
    const post = steps.map((s, i) => ({ s, i })).filter((x) => x.s.day >= 0);
    const taken = reminded + done.length;
    const passed = post.filter((x) => x.s.day <= oldest);
    const nx = passed[taken];
    const upcoming = post[Math.max(taken, passed.length)];
    return {
      client_id: k, name: inv[0].client_name ?? inv[0].client, branch: inv[0].branch, grade, invoices: inv, eur: r2(inv.reduce((a, x) => a + x.amount, 0)), oldest, reminded,
      done, next: nx ? { index: nx.i, step: nx.s } : null,
      waitingFor: !nx && upcoming ? { day: upcoming.s.day, label: upcoming.s.label } : null,
      paymentFirst: grade === "D",
    };
  });
}

/** 2 or 3 equal instalments, 30 days apart, the last one absorbs the rounding. */
export function instalments(total: number, n: 2 | 3, start = new Date()) {
  const part = Math.floor((total / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + 30 * i);
    return { date: d.toISOString().slice(0, 10), eur: i === n - 1 ? r2(total - part * (n - 1)) : part };
  });
}

const eurFr = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const dayFr = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** The message written by code, in French (it goes to the client). Every figure here comes from the files. */
export function message(a: Account, step: Step, split: 2 | 3 | null): { subject: string; body: string; placeholders: Record<string, string> } {
  const list = a.invoices.slice(0, 12).map((x) => `${x.id} (${eurFr(x.amount)}, échue le ${x.due ? dayFr(x.due) : "—"})`).join(", ");
  const ph: Record<string, string> = { "{CLIENT}": a.name, "{NB}": String(a.invoices.length), "{FACTURES}": list, "{MONTANT}": `${eurFr(a.eur)} TTC` };
  if (step.payLink) ph["{LIEN}"] = `https://pay.brevane.example/${encodeURIComponent(a.client_id)}`;
  if (split) ph["{ECHEANCIER}"] = instalments(a.eur, split).map((p, i) => `${i + 1}) ${eurFr(p.eur)} le ${dayFr(p.date)}`).join(" ; ");
  const f = (t: string) => Object.entries(ph).reduce((s, [k, v]) => s.split(k).join(v), t);
  let subject = "", body = "";
  if (step.kind === "notice") {
    subject = "Mise en demeure de payer";
    body = `Madame, Monsieur,\n\nMalgré nos relances, les factures suivantes restent impayées : {FACTURES}, pour un total de {MONTANT}.\n\nNous vous mettons en demeure de régler cette somme sous huit jours à compter de la réception de ce courrier. À défaut, nous serons contraints d'engager une procédure de recouvrement.\n\nNous restons disponibles pour convenir d'un échéancier si votre situation le nécessite.\n\nLe service client Brévane`;
  } else if (step.kind === "call") {
    subject = "Appel de suivi";
    body = `Script d'appel (pour la personne qui appelle) :\n- Rappeler les {NB} factures impayées, total {MONTANT}.\n- Demander une date de paiement précise.\n- Proposer un paiement en plusieurs fois si besoin${split ? " : {ECHEANCIER}" : ""}.\n- Noter la réponse dans le journal.`;
  } else if (step.tone === "firm") {
    subject = "Factures impayées : merci de régulariser";
    body = `Bonjour,\n\nSauf erreur de notre part, {NB} facture(s) restent impayées malgré l'échéance : {FACTURES}, soit {MONTANT}.\n\nMerci de procéder au règlement dès réception${step.payLink ? " : {LIEN}" : ""}.${split ? `\n\nSi un paiement en une fois est difficile, nous pouvons vous proposer un échéancier : {ECHEANCIER}. Il suffit de répondre à ce message pour l'accepter.` : ""}\n\nLe service client Brévane`;
  } else {
    subject = "Petit rappel de paiement";
    body = `Bonjour,\n\nNous nous permettons de vous rappeler que {NB} facture(s) sont arrivées à échéance : {FACTURES}, soit {MONTANT}. Il s'agit sans doute d'un simple oubli.\n\nVous pouvez régler en ligne${step.payLink ? " : {LIEN}" : ""}, ou nous écrire si une facture pose question.\n\nMerci et belle journée,\nLe service client Brévane`;
  }
  return { subject: f(subject), body: f(body), placeholders: ph };
}

let _pf: Set<string> | null = null;
/** Clients with overdue invoices and payer score D: non-urgent visits and quotes need payment or a deposit first. */
export const paymentFirst = (clientId?: string | null) => {
  _pf ??= new Set(deskFile().reminders.filter((r) => r.grade === "D" && r.client_id).map((r) => r.client_id as string));
  return !!clientId && _pf.has(clientId);
};
