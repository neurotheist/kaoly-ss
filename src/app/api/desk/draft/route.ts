import { guard } from "@/lib/auth";
import { relanceAgent } from "@/lib/agents";
import { MODEL } from "@/lib/agents/llm";
import { overlay, tabOf } from "@/lib/desk/engine";
import { assertAllowed } from "@/lib/gatekeeper";
import { journal, listDecisions, listLifts, saveDraft } from "@/lib/store";
import type { DeskKey } from "@/lib/desk/types";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const day = (s?: string | null) => (s ? new Date(s + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");

/** Optional: the AI rewrites the tone of a message the code already wrote. It sees placeholders only; code inserts every figure and date.
 *  If the AI writes any digit itself, the draft is refused and the code's message stays. */
export async function POST(req: Request) {
  const refused = await guard(req, "message.draft", "desk:draft");
  if (refused) return refused;
  const { desk, card: id } = (await req.json()) as { desk: DeskKey; card: string };
  const [decisions, lifts] = await Promise.all([listDecisions(), listLifts()]);
  const card = overlay(desk, { decisions, lifts: new Set(lifts.map((l) => l.bucket)) }).find((c) => c.id === id);
  if (!card?.message || !["collections", "quotes"].includes(desk)) return Response.json({ error: "No message to rewrite on this card." }, { status: 404 });
  assertAllowed("Relance agent (AI)", "ClientMessage");
  const ph: Record<string, string> = { "{CLIENT}": card.title };
  let kind: string; let situation: string;
  if (desk === "collections") {
    ph["{NB}"] = String(card.rows.length);
    ph["{MONTANT}"] = `${eur(card.eur)} TTC`;
    ph["{FACTURES}"] = card.rows.slice(0, 12).map((r) => `${r.id} (${day(r.a)})`).join(", ");
    const first = card.tags.includes("never_reminded");
    kind = first ? "first friendly payment reminder grouping all of a client's overdue invoices" : "follow-up payment reminder grouping all of a client's overdue invoices";
    situation = `${first ? "The client has never been reminded: assume a simple oversight." : "Previous reminders were sent."} Several invoices are unpaid. Name the client, say how many ({NB}), list them ({FACTURES}), give the total ({MONTANT}), offer to resend them. Use {CLIENT}, {NB}, {FACTURES}, {MONTANT}.`;
  } else {
    const q = card.facts.find((f) => f.k === "quote")?.v ?? "";
    ph["{DEVIS}"] = q; ph["{OBJET}"] = (card.facts.find((f) => f.k === "object")?.v ?? "").toLowerCase(); ph["{MONTANT}"] = `${eur(card.eur)} HT`;
    ph["{DATE_ENVOI}"] = day(card.facts.find((f) => f.k === "sent")?.v);
    const never = card.tags.includes("never_sent");
    kind = never ? "cover email sending a quote the client asked for" : "polite follow-up on a quote that got no answer";
    situation = never
      ? "The client asked for a quote; it was written but never sent. Send it now, apologise briefly for the delay. Use {CLIENT}, {DEVIS}, {OBJET}, {MONTANT}."
      : "Brévane sent a quote and never heard back. Follow up kindly, offer to adjust it or visit. Use {CLIENT}, {DEVIS}, {OBJET}, {MONTANT}, {DATE_ENVOI}.";
    if (never) delete ph["{DATE_ENVOI}"];
  }
  const keys = Object.keys(ph);
  const strip = (t: string) => keys.reduce((s, k) => s.split(k).join(""), t);
  let msg = null;
  try {
    for (let i = 0; i < 2 && !msg; i++) {
      const m = await relanceAgent(kind, situation, keys);
      if (!/\d/.test(strip(m.subject) + strip(m.message_fr))) msg = m;
    }
  } catch {
    return Response.json({ error: "The AI is not available right now. The message written by the code stays." }, { status: 503 });
  }
  if (!msg) return Response.json({ error: "Rewrite refused: the AI wrote a number itself. The message written by the code stays." }, { status: 422 });
  const fill = (t: string) => keys.reduce((s, k) => s.split(k).join(ph[k]), t);
  const draft = { id, tab: tabOf[desk], channel: msg.channel, subject: fill(msg.subject), message: fill(msg.message_fr), at: new Date().toISOString(), model: MODEL, placeholders: ph };
  await saveDraft(draft);
  await journal({ at: draft.at, actor: "Relance agent (AI)", action: "draft", object: "ClientMessage", id, detail: `${msg.channel} · figures filled by code`, model: MODEL });
  return Response.json(draft);
}
