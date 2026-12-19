// Messages written by CODE, in French (they go to French-speaking clients). Same input, same text, always.
// The AI may offer a rewrite (see /api/desk/draft) but it never touches a number: amounts and dates are filled here.
import type { Message } from "./types";

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const day = (s?: string | null) => (s ? new Date(s + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");
const SIGN = "Cordialement,\nLe service administratif de Brévane Froid & Cuisine";

export function reminderMessage(client: string, rows: { id: string; amount: number; due: string | null; reminders: number }[]): Message {
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const already = rows.some((r) => r.reminders > 0);
  const oldest = rows.map((r) => r.due).filter(Boolean).sort()[0] ?? null;
  const list = rows.slice(0, 12).map((r) => `- ${r.id} : ${eur(r.amount)} TTC, échue le ${day(r.due)}`).join("\n") + (rows.length > 12 ? `\n- et ${rows.length - 12} autre(s) facture(s)` : "");
  const subject = rows.length === 1 ? `Facture ${rows[0].id} en attente de règlement` : `${rows.length} factures en attente de règlement`;
  const body = [
    "Bonjour,",
    "",
    already
      ? `Nous vous avons déjà écrit au sujet de ${rows.length === 1 ? "la facture suivante" : "factures restées impayées"}, et nous ne trouvons pas de règlement à ce jour :`
      : `Sauf erreur de notre part, ${rows.length === 1 ? "la facture suivante reste" : "les factures suivantes restent"} à régler pour ${client} :`,
    list,
    "",
    `Montant total : ${eur(total)} TTC${oldest ? ` (échéance la plus ancienne : ${day(oldest)})` : ""}.`,
    "",
    "Si le règlement est déjà parti, merci de ne pas tenir compte de ce message. Sinon, nous pouvons vous renvoyer les factures par retour de mail, et nous restons à votre disposition pour toute question.",
    "",
    SIGN,
  ].join("\n");
  return { channel: "email", subject, body, source: "template" };
}

export function quoteMessage(kind: "send" | "followup", client: string, q: { id: string; object: string; amount: number; sent: string | null }): Message {
  if (kind === "send")
    return { channel: "email", source: "template", subject: `Votre devis ${q.id}`, body: [
      "Bonjour,", "", `Veuillez trouver ci-joint notre devis ${q.id} pour ${client} : ${q.object.toLowerCase()}, d'un montant de ${eur(q.amount)} HT.`, "",
      "Nous vous prions de nous excuser pour le délai. Nous pouvons l'ajuster ou passer sur place pour préciser le besoin.", "", SIGN].join("\n") };
  return { channel: "email", source: "template", subject: `Votre devis ${q.id}`, body: [
    "Bonjour,", "", `Nous vous avons adressé le ${day(q.sent)} le devis ${q.id} (${q.object.toLowerCase()}, ${eur(q.amount)} HT) pour ${client}.`, "",
    "Avez-vous eu le temps d'y jeter un œil ? Nous pouvons l'ajuster ou passer sur place si cela peut aider.", "", SIGN].join("\n") };
}

export function callbackMessage(client: string, visit?: { date: string; slot: string; tech?: string } | null): Message {
  return { channel: "sms", source: "template", subject: "", body: visit
    ? `Brévane Froid & Cuisine : bonjour, nous avons manqué votre appel. Pour ${client}, une intervention est prévue le ${day(visit.date)} (${visit.slot.replace("-", " à ").replace(/:00/g, " h")}). Dites-nous si vous avez une autre demande.`
    : `Brévane Froid & Cuisine : bonjour, nous avons manqué votre appel. Pour ${client}, pouvez-vous nous dire en quelques mots votre besoin ? Nous vous rappelons dans la journée.` };
}
