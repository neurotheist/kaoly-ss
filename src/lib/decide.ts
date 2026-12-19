// The human signature rules, shared by the live queue and the back-office queue.
import { RULES } from "./rules";

export type DecisionInput = { decision: "validate" | "modify" | "refuse"; amount?: number; reason?: string };

/** Returns an error message, or null if the decision may be recorded. */
export function checkDecision(d: DecisionInput, gridAmount: number, blocked: string[] = []): string | null {
  if (d.decision === "refuse") return d.reason?.trim() ? null : "A reason is required to refuse.";
  if (blocked.length && !d.reason?.trim()) return "This action was blocked by a doubt check: write what you verified before signing.";
  if (d.decision === "modify") {
    if (typeof d.amount !== "number" || !isFinite(d.amount) || d.amount < 0) return "Enter the corrected amount.";
    const tol = RULES.anomaly_tolerance;
    const off = gridAmount > 0 ? Math.abs(d.amount - gridAmount) / gridAmount : d.amount > 0 ? 1 : 0;
    if (off > tol && !d.reason?.trim())
      return `The new amount is ${Math.round(off * 100)}% away from the rate card (limit ±${tol * 100}%): a reason is required.`;
  }
  return null;
}
