// One definition of "euros", used on every screen.
// signed = every amount a person validated. saved = only what Brévane would have lost without the tool
// (visits 14+ days without invoice, warranties, invoices never reminded, lapsed contracts won back).
import { actions } from "./data";
import type { Decision } from "./store";

const counts = (d: Decision) => d.decision !== "refuse" && !["cancelled", "pending_second"].includes((d as { status?: string }).status ?? "");

export function tally(decisions: Decision[]) {
  const ok = decisions.filter(counts);
  const inv = new Map((actions().invoices?.items ?? []).map((i) => [String(i.id), Number(i.age_days ?? 0)]));
  const rem = new Map((actions().reminders?.items ?? []).map((i) => [String(i.id), Number(i.reminders ?? 0)]));
  const saved = ok.filter((d) =>
    (d.tab === "invoices" && (inv.get(d.id) ?? 0) >= 14) ||
    d.tab === "warranties" ||
    (d.tab === "reminders" && (rem.get(d.id) ?? 1) === 0) ||
    (d.tab === "contracts"));
  const sum = (x: Decision[]) => +x.reduce((a, d) => a + (d.amount || 0), 0).toFixed(2);
  return { signed_eur: sum(ok), saved_eur: sum(saved), validated: ok.length, refused: decisions.length - ok.length };
}
