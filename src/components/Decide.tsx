"use client";

import { useState } from "react";
import { Check, Pencil, X } from "lucide-react";

export type DecisionView = { decision: "validate" | "modify" | "refuse"; amount: number; reason?: string; by: string; at: string } | null;

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

/** Valider / Modifier / Refuser. A refusal always needs a reason; the server enforces the ±10% rule. */
export function Decide({ amount, decision, onSubmit, warn, compact }: {
  amount: number;
  decision: DecisionView;
  onSubmit: (d: { decision: "validate" | "modify" | "refuse"; amount?: number; reason?: string }) => Promise<string | null>;
  warn?: string[];
  compact?: boolean;
}) {
  const [mode, setMode] = useState<"idle" | "modify" | "refuse">("idle");
  const [val, setVal] = useState(String(amount));
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (decision)
    return (
      <div className={`text-xs ${decision.decision === "refuse" ? "text-red-300" : "text-emerald-300"}`}>
        {decision.decision === "refuse" ? "Refusé" : decision.decision === "modify" ? `Modifié · ${eur(decision.amount)}` : `Validé · ${eur(decision.amount)}`}
        {decision.reason ? <span className="text-slate-400"> · {decision.reason}</span> : null}
        <span className="text-slate-500"> · {decision.by}, {new Date(decision.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
      </div>
    );

  const send = async (d: Parameters<typeof onSubmit>[0]) => {
    setBusy(true);
    setErr(await onSubmit(d));
    setBusy(false);
  };
  const needReason = (warn?.length ?? 0) > 0;

  return (
    <div className="space-y-1.5">
      {warn?.map((w) => <div key={w} className="text-[11px] text-amber-300">⚠ {w}</div>)}
      {mode === "idle" && (
        <div className="flex gap-1.5">
          <button disabled={busy || needReason} title={needReason ? "Une vérification humaine écrite est requise : utilisez Modifier" : ""} onClick={() => send({ decision: "validate" })}
            className={`flex items-center gap-1 rounded-lg bg-emerald-500 font-semibold text-emerald-950 disabled:opacity-40 ${compact ? "px-2.5 py-1 text-xs" : "px-4 py-2 text-sm"}`}><Check size={14} /> Valider</button>
          <button disabled={busy} onClick={() => setMode("modify")} className={`flex items-center gap-1 rounded-lg border border-white/15 ${compact ? "px-2.5 py-1 text-xs" : "px-4 py-2 text-sm"}`}><Pencil size={13} /> Modifier</button>
          <button disabled={busy} onClick={() => setMode("refuse")} className={`flex items-center gap-1 rounded-lg border border-red-400/30 text-red-300 ${compact ? "px-2.5 py-1 text-xs" : "px-4 py-2 text-sm"}`}><X size={13} /> Refuser</button>
        </div>
      )}
      {mode !== "idle" && (
        <div className="flex flex-wrap items-center gap-1.5">
          {mode === "modify" && (
            <input value={val} onChange={(e) => setVal(e.target.value)} inputMode="decimal" className="w-24 rounded-lg border border-white/15 bg-black/30 px-2 py-1 text-xs" aria-label="Montant corrigé" />
          )}
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={mode === "refuse" ? "Motif du refus (obligatoire)" : "Motif / ce que j'ai vérifié"} className="min-w-40 flex-1 rounded-lg border border-white/15 bg-black/30 px-2 py-1 text-xs" />
          <button disabled={busy} onClick={() => send(mode === "modify" ? { decision: "modify", amount: Number(val.replace(",", ".")), reason } : { decision: "refuse", reason })}
            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs">Signer</button>
          <button onClick={() => { setMode("idle"); setErr(null); }} className="px-1 text-xs text-slate-400">Annuler</button>
        </div>
      )}
      {err && <div className="text-[11px] text-red-300">{err}</div>}
    </div>
  );
}

export async function sendDecision(url: string, body: unknown): Promise<string | null> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (r.ok) return null;
  return ((await r.json()) as { error?: string }).error ?? "Erreur";
}
