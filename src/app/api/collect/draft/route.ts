import { guard } from "@/lib/auth";
import { relanceAgent } from "@/lib/agents";
import { MODEL } from "@/lib/agents/llm";
import { accounts, message } from "@/lib/collect/policy";
import { assertAllowed } from "@/lib/gatekeeper";
import { collectLog, journal } from "@/lib/store";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const TONE = {
  polite: "very polite, assume a simple oversight, short",
  friendly: "warm and friendly, helpful, short",
  firm: "firm but courteous, clear request to pay now, no threat",
  formal: "",
};

/** The AI adapts the tone to the payer score. It sees placeholders only; code fills every figure. Formal notices are never AI-written. */
export async function POST(req: Request) {
  const refused = await guard(req, "message.draft", "collect:draft");
  if (refused) return refused;
  const { client, split } = (await req.json()) as { client: string; split?: 2 | 3 | null };
  const a = accounts(await collectLog()).find((x) => x.client_id === client);
  if (!a?.next) return Response.json({ error: "No step due for this client." }, { status: 404 });
  const s = a.next.step;
  if (s.kind === "notice" || s.kind === "call") return Response.json({ error: "Formal notices and call scripts are written by code only." }, { status: 422 });
  assertAllowed("Relance agent (AI)", "ClientMessage");
  const base = message(a, s, s.instalments ? split ?? null : null);
  const keys = Object.keys(base.placeholders);
  const situation = `Payer score ${a.grade} (${a.grade === "D" ? "pays very late" : a.grade === "C" ? "often late" : "usually pays on time"}). ${a.reminded + a.done.length ? "Previous reminders were sent." : "Never reminded before."} Tone: ${TONE[s.tone]}. Mention the invoices ({FACTURES}), the count ({NB}) and the total ({MONTANT}).${keys.includes("{LIEN}") ? " Give the payment link {LIEN}." : ""}${keys.includes("{ECHEANCIER}") ? " Offer the instalment plan {ECHEANCIER} if paying at once is hard." : ""} Use ${keys.join(", ")}.`;
  const strip = (t: string) => keys.reduce((x, k) => x.split(k).join(""), t);
  let msg = null;
  try {
    for (let i = 0; i < 2 && !msg; i++) {
      const m = await relanceAgent(`${s.tone} payment reminder`, situation, keys);
      if (!/\d/.test(strip(m.subject) + strip(m.message_fr))) msg = m;
    }
  } catch {
    return Response.json({ error: "The AI is not available right now. The message written by the code stays." }, { status: 503 });
  }
  if (!msg) return Response.json({ error: "Rewrite refused: the AI wrote a number itself. The code's message stays." }, { status: 422 });
  const fill = (t: string) => keys.reduce((x, k) => x.split(k).join(base.placeholders[k]), t);
  await journal({ at: new Date().toISOString(), actor: "Relance agent (AI)", action: "draft", object: "ClientMessage", id: a.client_id, detail: `tone ${s.tone} for grade ${a.grade} · figures filled by code`, model: MODEL });
  return Response.json({ subject: fill(msg.subject), body: fill(msg.message_fr), model: MODEL });
}
