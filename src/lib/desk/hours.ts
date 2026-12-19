// "Hours returned": validated cards × (manual minutes − minutes with the tool). The minutes are standards, not measures:
// each one says whether it was declared in an interview or is an estimate, and the Direction can change them (signed).
import { deskFile } from "../data";
import type { Decision } from "../store";
import type { DeskKey } from "./types";
import { standardOf } from "./standards";
import type { StandardsView } from "./standards";

const DESK_OF_TAB: Record<string, DeskKey> = { reminders: "collections", invoices: "billing", quotes: "quotes", callbacks: "service", warranties: "warranties" };

export function hoursReturned(decisions: Decision[], std: StandardsView) {
  const quoteKind = new Map(deskFile().quotes.map((q) => [q.id, q.status === "a_envoyer" ? "send" : "followup"]));
  const by: Record<string, { cards: number; minutes: number }> = {};
  let declared = 0; let total = 0;
  for (const d of decisions) {
    if (d.decision === "refuse" || d.status === "pending_second" || !DESK_OF_TAB[d.tab]) continue;
    const desk = DESK_OF_TAB[d.tab];
    const key = standardOf(desk, d.tab === "quotes" ? quoteKind.get(d.id) ?? "followup" : "");
    const s = std[key];
    if (!s) continue;
    const saved = Math.max(0, s.manual - s.tool);
    (by[desk] ??= { cards: 0, minutes: 0 }).cards++;
    by[desk].minutes += saved;
    total += saved;
    if (s.basis === "declared") declared += saved;
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    hours: round(total / 60), declared_share: total ? Math.round((declared / total) * 100) : 0,
    by_desk: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { cards: v.cards, hours: round(v.minutes / 60) }])),
  };
}
