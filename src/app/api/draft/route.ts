import { actions } from "@/lib/data";
import { heatFile } from "@/lib/heat";
import { relanceAgent } from "@/lib/agents";
import { MODEL } from "@/lib/agents/llm";
import { assertAllowed } from "@/lib/gatekeeper";
import { journal, saveDraft } from "@/lib/store";
import { guard } from "@/lib/auth";

export const maxDuration = 60;

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const d = (s?: unknown) => (typeof s === "string" && s ? new Date(s).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");

/** Builds the situation (no numbers) for the agent, and the placeholder values that CODE will insert. */
function brief(tab: string, i: Record<string, unknown>): { kind: string; situation: string; ph: Record<string, string> } {
  const client = String(i.client_name ?? i.client ?? "votre établissement");
  if (tab === "quotes") {
    const never = i.status === "a_envoyer";
    return {
      kind: never ? "cover email sending a quote the client asked for" : "polite follow-up on a quote that got no answer",
      situation: never
        ? "The client asked Brévane for a quote; it was written but never sent. Send it now, apologise briefly for the delay, offer to answer questions or adjust it. Use {CLIENT}, {DEVIS}, {OBJET}, {MONTANT}."
        : "Brévane sent the client a quote and never heard back. Follow up kindly: ask if they had time to look at it, offer to adjust it or to visit, and remind them of the amount. Use {CLIENT}, {DEVIS}, {OBJET}, {MONTANT}, {DATE_ENVOI}.",
      ph: { "{CLIENT}": client, "{DEVIS}": String(i.id), "{OBJET}": String(i.object).toLowerCase(), "{MONTANT}": `${eur(Number(i.amount))} HT`, ...(never ? {} : { "{DATE_ENVOI}": d(i.sent) }) },
    };
  }
  if (tab === "canicule") {
    const included = String(i.offer).startsWith("Visite");
    return {
      kind: "proactive pre-summer preventive check offer",
      situation: `Summer heat is when refrigeration breaks down most (Brévane's own history shows far more breakdowns on hot days, and response times get much longer). One of the client's cold machines is old and at high risk. Propose a preventive check BEFORE the heat, at a calm time, to avoid losing stock during a heatwave. ${included ? "The visit is already included in their maintenance contract: just propose a date." : "Propose the offer named in {OFFRE}, at the price {PRIX}."} Use {CLIENT}, {EQUIPEMENT}, {OFFRE}${included ? "" : ", {PRIX}"}.`,
      ph: { "{CLIENT}": client, "{EQUIPEMENT}": String(i.worst), "{OFFRE}": String(i.offer), ...(included ? {} : { "{PRIX}": `${eur(Number(i.value))} HT par an` }) },
    };
  }
  if (tab === "reminders") {
    const n = Number(i.reminders ?? 0);
    return {
      kind: n === 0 ? "first friendly payment reminder" : "follow-up payment reminder",
      situation: `An invoice is unpaid and past its due date. ${n === 0 ? "The client has never been reminded: assume a simple oversight." : "Previous reminders were sent."} Offer to resend the invoice and give the client service contact. Use {CLIENT}, {FACTURE}, {MONTANT}, {ECHEANCE}, {JOURS_RETARD}.`,
      ph: { "{CLIENT}": client, "{FACTURE}": String(i.id), "{MONTANT}": `${eur(Number(i.amount))} TTC`, "{ECHEANCE}": d(i.due), "{JOURS_RETARD}": `${i.days_late} jours` },
    };
  }
  if (tab === "contracts") {
    const lapsed = String(i.action ?? "").startsWith("Reconq");
    return {
      kind: lapsed ? "contract win-back proposal" : "contract renewal proposal",
      situation: lapsed
        ? "The client's maintenance contract ended and was not renewed (since 2023 renewal must be signed explicitly, so it lapsed by oversight). Propose to reactivate it at the same formula, mention priority response time and included travel. Use {CLIENT}, {FORMULE}, {PRIX_ANNUEL}, {DATE_FIN}."
        : "The client's maintenance contract reaches its end date soon and needs an explicit signature to continue. Propose the renewal. Use {CLIENT}, {FORMULE}, {PRIX_ANNUEL}, {DATE_FIN}.",
      ph: { "{CLIENT}": client, "{FORMULE}": String(i.tier), "{PRIX_ANNUEL}": `${eur(Number(i.amount))} HT par an`, "{DATE_FIN}": d(i.end) },
    };
  }
  return {
    kind: "invoice notice for a completed visit",
    situation: "A technician visit was completed and its invoice is now issued. Thank the client, summarise that the invoice is attached, and give payment terms of 45 days. Use {CLIENT}, {BON}, {DATE_VISITE}, {MONTANT}.",
    ph: { "{CLIENT}": client, "{BON}": String(i.id), "{DATE_VISITE}": d(i.date), "{MONTANT}": `${eur(Number(i.amount))} HT` },
  };
}

export async function POST(req: Request) {
  const { tab, id } = (await req.json()) as { tab: string; id: string };
  const denied = await guard(req, "message.draft", id);
  if (denied) return denied;
  const item = tab === "canicule" ? heatFile().campaign.targets.find((x) => String(x.client_id) === id) : actions()[tab]?.items.find((x) => String(x.id) === id);
  if (!item || !["reminders", "contracts", "invoices", "canicule", "quotes"].includes(tab)) return Response.json({ error: "unknown item" }, { status: 404 });
  assertAllowed("Relance agent (AI)", "ClientMessage");
  const b = brief(tab, item);
  const keys = Object.keys(b.ph);
  let msg = null;
  for (let attempt = 0; attempt < 2 && !msg; attempt++) {
    const m = await relanceAgent(b.kind, b.situation, keys);
    const strip = (t: string) => keys.reduce((s, k) => s.split(k).join(""), t);
    // zero invented numbers: the agent's text may contain no digit outside placeholders
    if (!/\d/.test(strip(m.subject) + strip(m.message_fr))) msg = m;
  }
  if (!msg) return Response.json({ error: "Draft refused: the agent wrote a number itself. A person must write this one." }, { status: 422 });
  // fill placeholders, then drop words the agent repeated after a value ("702 jours jours", "par an par an")
  const fill = (t: string) => keys.reduce((s, k) => s.split(k).join(b.ph[k]), t).replace(/\b(\p{L}+(?: \p{L}+)?)( \1\b)+/gu, "$1");
  const draft = { id, tab, channel: msg.channel, subject: fill(msg.subject), message: fill(msg.message_fr), at: new Date().toISOString(), model: MODEL, placeholders: b.ph };
  await saveDraft(draft);
  await journal({ at: draft.at, actor: "Relance agent (AI)", action: "draft", object: "ClientMessage", id, detail: `${msg.channel} · amounts filled by code`, model: MODEL });
  return Response.json(draft);
}
