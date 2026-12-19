import { z } from "zod";
import { runAgent } from "./llm";
import type { Machine, Match, Offer, Request, VisitReport } from "../ontology";

const CONTEXT = `Brévane Froid & Cuisine repairs commercial refrigeration and kitchen equipment for restaurants and hotels in Paris (Gennevilliers) and Lyon (Vénissieux).
Voice notes are in spoken French, often informal, sometimes with transcription errors. Personal data has been replaced by tokens like [PERSONNE_1] or [TEL_1]; keep tokens as-is.`;

// ---------------- Intake agent: client voice note -> Request
const RequestSchema = z.object({
  summary: z.string().describe("one-line summary in English (the staff UI is in English)"),
  client_hint: z.string().describe("business name / address words the client gave, or empty"),
  machine_hint: z.string().describe("the machine as described, e.g. 'chambre froide cuisine'"),
  symptom: z.string().describe("the symptom, short, in English"),
  priority: z.enum(["P1", "P2", "P3"]).describe("P1 = food safety at risk / cold chain broken now; P2 = degraded; P3 = minor"),
  urgency_reason: z.string().describe("in English"),
  language: z.string().describe("language the client wrote or spoke in, ISO 639-1 code: fr, en, es, ar, pt, it, de, zh..."),
  intent: z.enum(["new_breakdown", "where_is_technician", "other"]).describe("where_is_technician = the caller only asks when/whether the technician of a visit already requested or booked will come (no new problem); new_breakdown = a new or worsening problem to fix; other = quote, invoice, dispute, contract"),
});
export const intakeAgent = (redacted: string, clientHint?: string) =>
  runAgent({
    system: `${CONTEXT}\nYou are the Intake agent. Your ONLY job: turn a client's voice note into a service Request. Do not schedule, price or promise anything.`,
    input: `Known caller account (may be empty): ${clientHint ?? ""}\nVoice note: """${redacted}"""`,
    schema: RequestSchema,
  }) as Promise<Request>;

// ---------------- Field agent: technician voice note -> VisitReport
const ReportSchema = z.object({
  client_hint: z.string(),
  machine_hint: z.string(),
  work_done: z.string().describe("what the technician did, in English"),
  parts: z.array(z.object({ ref_or_label: z.string(), qty: z.number() })),
  minutes_on_site: z.number().describe("time on site in minutes; 0 if not said"),
  outcome: z.enum(["resolu", "piece_a_commander", "non_resolu", "devis_a_faire"]),
  follow_up: z.string().describe("what must happen next, or empty. In FRENCH, with the technician's own words for any part (e.g. \"revenir avec un détendeur\"): it feeds the part search in the French catalogue"),
  report_fr: z.string().describe("clean, professional French service report (2-3 sentences) for the client"),
});
export const fieldAgent = (redacted: string, context: string) =>
  runAgent({
    system: `${CONTEXT}\nYou are the Field agent. Your ONLY job: turn a technician's spoken debrief into a structured VisitReport. Never invent parts or times that were not said.`,
    input: `Job context: ${context}\nTechnician voice note: """${redacted}"""`,
    schema: ReportSchema,
  }) as Promise<VisitReport>;

// ---------------- Matcher agent: hints + candidates -> Match
const MatchSchema = z.object({
  candidate: z.string().describe("the candidate key (e.g. 'A') of the client, or 'none'"),
  machine_key: z.string().describe("the machine key (e.g. 'A2') or 'none'"),
  confidence: z.number().describe("0 to 1"),
  reasoning: z.string().describe("one short sentence"),
});
export async function matcherAgent(
  hints: { client_hint: string; machine_hint: string },
  candidates: { key: string; id: string; label: string; machines: { key: string; id: string; label: string }[] }[],
): Promise<Match> {
  if (!candidates.length) return { client_id: null, machine_id: null, confidence: 0, reasoning: "No candidate client found in the merged record." };
  const list = candidates
    .map((c) => `${c.key}: ${c.label}\n${c.machines.map((m) => `   ${m.key}: ${m.label}`).join("\n")}`)
    .join("\n");
  const out = await runAgent({
    system: `${CONTEXT}\nYou are the Matcher agent. Your ONLY job: pick which candidate client and which of its machines the description refers to. If unsure, lower the confidence.`,
    input: `Description — client: "${hints.client_hint}", machine: "${hints.machine_hint}"\nCandidates from the merged Paris+Lyon record:\n${list}`,
    schema: MatchSchema,
  });
  const c = candidates.find((x) => x.key === out.candidate);
  const m = c?.machines.find((x) => x.key === out.machine_key);
  return { client_id: c?.id ?? null, machine_id: m?.id ?? null, confidence: out.confidence, reasoning: out.reasoning };
}

// ---------------- Forecast agent: machine + signals -> Offer
const OfferSchema = z.object({
  offer_type: z.enum(["contract_upgrade", "new_contract", "replacement_quote", "preventive_visit", "none"]),
  title: z.string().describe("short offer title in English, for staff"),
  message_fr: z.string().describe("short, warm French message to the client owner (max 70 words), no pressure tactics"),
  est_value_eur: z.number().describe("estimated annual or one-off value excl. VAT"),
});
export async function forecastAgent(machine: Machine, signals: { risk: number; drivers: string[]; contractTier: string | null; heatwave: string }): Promise<Offer> {
  const out = await runAgent({
    system: `${CONTEXT}\nYou are the Forecast agent. Your ONLY job: given a machine's risk signals, propose ONE proactive offer Brévane could make to the client. Contract prices: Essentiel €480+€60/machine, Confort €890+€110/machine, Premium €1,450+€190/machine per year. R404A is being phased out under EU F-gas rules.`,
    input: JSON.stringify({ machine: { type: machine.type, brand: machine.brand, installed: machine.installed, refrigerant: machine.refrigerant, breakdowns: machine.breakdowns, returns: machine.returns }, ...signals }),
    schema: OfferSchema,
  });
  return { risk_score: signals.risk, drivers: signals.drivers, ...out };
}

// ---------------- Relance agent: writes client messages ONLY. It never sees or writes a number:
// amounts, dates and references are placeholders filled in afterwards by code.
const MessageSchema = z.object({
  channel: z.enum(["email", "sms"]),
  subject: z.string().describe("email subject in French, with placeholders, no digits"),
  message_fr: z.string().describe("the message in French, polite and short (max 90 words), using ONLY the placeholders given for any amount, date or reference; no digits at all"),
});
export type DraftMessage = z.infer<typeof MessageSchema>;
export const relanceAgent = (kind: string, situation: string, placeholders: string[]) =>
  runAgent({
    system: `${CONTEXT}\nYou are the Relance agent. Your ONLY job: write ONE short, courteous message from Brévane to a business client (restaurant, hotel, shop). You never decide amounts, never threaten, never invent facts. Any amount, date, invoice number or contract reference MUST be written as one of these placeholders, exactly: ${placeholders.join(", ")}. Write no digits. Sign "Le service client Brévane".`,
    input: `Message type: ${kind}\nSituation: ${situation}`,
    schema: MessageSchema,
  }) as Promise<DraftMessage>;

// ---------------- Reception agent: holds the phone conversation, asks at most 3 short questions.
// It never promises a time, a price or a technician: it only gathers what the Intake agent needs.
const CallSchema = z.object({
  reply_fr: z.string().describe("what to say next, spoken French, one or two short sentences, one question at most"),
  done: z.boolean().describe("true when establishment, equipment and symptom are known, or after 3 questions"),
  known: z.object({ establishment: z.string(), equipment: z.string(), symptom: z.string(), food_at_risk: z.string() }),
});
export type CallTurn = z.infer<typeof CallSchema>;
export const receptionAgent = (dialogue: string, questionsAsked: number) =>
  runAgent({
    system: `${CONTEXT}\nYou are the Reception agent answering Brévane's breakdown line by voice. Your ONLY job: understand the problem by asking short, natural questions, one at a time, in spoken French (vouvoiement). You need: the establishment name and city, which equipment, the symptom, and whether food is at risk (temperature inside if relevant). Ask only what is missing. If the caller only asks when the technician of an existing request will come, you need just the establishment name and city: then set done=true and say you are checking the planning. Maximum 3 questions in total. Never promise a time, a price or a technician. When done, say you will show a summary to confirm on their phone.`,
    input: `Questions already asked: ${questionsAsked}\nConversation so far:\n${dialogue}`,
    schema: CallSchema,
  }) as Promise<CallTurn>;
