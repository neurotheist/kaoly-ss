// Time standards: minutes per card without the tool (manual) and with it (tool).
// "declared" = said by a person in the 1 December interviews. "estimate" = Claude's hypothesis, to be replaced by the shadow-mode measure.
// The Direction can change them (signed, versioned, journaled) — see /api/desk/standards.
import type { DeskKey } from "./types";

export type Standard = { manual: number; tool: number; basis: "declared" | "estimate"; source: string };

export const DEFAULT_STANDARDS: Record<string, Standard> = {
  // one reminder e-mail per invoice, 3 h a day (interview 11): the group card replaces one e-mail per invoice
  collections_invoice: { manual: 6, tool: 0.5, basis: "estimate", source: "Interview 11: reminders sent one invoice at a time, 3 h/day" },
  // visit → invoice by hand in Sage/EBP
  billing: { manual: 12, tool: 2, basis: "estimate", source: "No figure in the interviews: hypothesis to measure in shadow mode" },
  // interview 13: 25 simple replacement quotes a week at 30 min
  quote_prepare: { manual: 30, tool: 5, basis: "declared", source: "Interview 13: 30 min per simple quote; 5 min to validate a prepared one is a hypothesis" },
  quote_send: { manual: 5, tool: 1, basis: "estimate", source: "Interview 13: quotes written and never sent" },
  quote_followup: { manual: 8, tool: 2, basis: "estimate", source: "Interview 13: 1 h/day answering 'have you sent my quote?'" },
  // interview 05: client + contract lookup 1 min + 1-2 min per call
  callback: { manual: 5, tool: 2.5, basis: "declared", source: "Interview 05: finding the client 1 min and the contract 1-2 min per call" },
  // interview 10: Polarys portal 5 min per claim
  warranty: { manual: 5, tool: 1, basis: "declared", source: "Interview 10: 5 min per claim on the supplier portal" },
};

export const STANDARD_KEYS = Object.keys(DEFAULT_STANDARDS);

export type StandardsView = Record<string, Standard>;
export function withOverrides(over?: Record<string, { manual: number; tool: number }>): StandardsView {
  const out: StandardsView = {};
  for (const [k, s] of Object.entries(DEFAULT_STANDARDS)) out[k] = over?.[k] ? { ...s, ...over[k], basis: "estimate", source: `${s.source} · changed by the Direction` } : s;
  return out;
}

export function checkStandards(m: unknown): string | null {
  if (!m || typeof m !== "object") return "Missing values.";
  for (const k of STANDARD_KEYS) {
    const v = (m as Record<string, { manual: number; tool: number }>)[k];
    if (!v || typeof v.manual !== "number" || typeof v.tool !== "number") return `Missing value for ${k}.`;
    if (!(v.manual >= 0 && v.manual <= 480) || !(v.tool >= 0 && v.tool <= 480)) return `${k}: minutes must be between 0 and 480.`;
  }
  return null;
}

/** Which standard a decided card is counted under. */
export function standardOf(desk: DeskKey, cardKind: string): string {
  if (desk === "collections") return "collections_invoice";
  if (desk === "billing") return "billing";
  if (desk === "quotes") return cardKind === "send" ? "quote_send" : cardKind === "prepare" ? "quote_prepare" : "quote_followup";
  if (desk === "service") return "callback";
  return "warranty";
}
