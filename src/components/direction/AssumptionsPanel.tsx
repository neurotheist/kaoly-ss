"use client";
// The CFO's table: margin and realization rate per lever. A signature creates a new version; nothing is overwritten.
import { useEffect, useState } from "react";
import type { Result } from "./Cascade";

type A = Record<string, { margin: number; realization: number }>;
type Set = { version: number; values: A; by: string; at: string; reason: string };
const LABEL: Record<string, string> = { reprice: "Contrats à perte remis au juste prix", bill: "Facturer chaque visite", contracts: "Contrats échus reconquis", leak: "Contrôles d'étanchéité", warranty: "Garanties constructeur" };
const SIGNER = "Lina Poirier (DAF)";

export function AssumptionsPanel({ result, onDone }: { result: Result; onDone: () => void }) {
  const [cur, setCur] = useState<{ current: Set | null; defaults: A; history: Set[] } | null>(null);
  const [vals, setVals] = useState<Record<string, { margin: string; realization: string }>>({});
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => fetch("/api/cockpit/assumptions").then((r) => r.json()).then((j) => {
    setCur(j);
    const base: A = j.current?.values ?? j.defaults;
    setVals(Object.fromEntries(Object.entries(base).map(([k, v]) => [k, { margin: String(Math.round(v.margin * 100)), realization: String(Math.round(v.realization * 100)) }])));
  });
  useEffect(() => { load(); }, []);
  if (!cur) return <div className="text-slate-400">Chargement…</div>;

  const sign = async () => {
    setBusy(true); setMsg(null);
    const values = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, { margin: Number(v.margin) / 100, realization: Number(v.realization) / 100 }]));
    const r = await fetch("/api/cockpit/assumptions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ by: SIGNER, values, reason }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setMsg({ ok: false, t: j.error ?? "Erreur" });
    else { setMsg({ ok: true, t: `Version ${j.current.version} signée et inscrite au journal.` }); setReason(""); await load(); onDone(); }
    setBusy(false);
  };
  return (
    <div className="space-y-4 text-[15px]">
      <p className="text-slate-300">L&apos;objectif du tribunal est un <b>résultat</b>. Une vente ne vaut que sa marge, et une proposition n&apos;est pas toujours acceptée : ces deux taux transforment les euros bruts en euros de résultat. Ce ne sont pas des faits : la DAF les signe, ils sont datés, et chaque version reste consultable.</p>
      <div className="rounded-xl bg-amber-500/10 px-4 py-3 text-amber-200">{cur.current ? <>Version {cur.current.version} signée par {cur.current.by}, le {new Date(cur.current.at).toLocaleString("fr-FR")}.<div className="text-sm">Motif : {cur.current.reason}</div></> : "Aucune version signée : les valeurs par défaut ci-dessous sont prudentes mais n'ont pas été validées par la DAF."}</div>
      <div className="space-y-3">
        {Object.keys(vals).map((k) => (
          <div key={k} className="rounded-xl bg-white/[0.05] p-3">
            <div className="font-medium">{LABEL[k] ?? k}</div>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(["margin", "realization"] as const).map((f) => (
                <label key={f} className="text-sm text-slate-400">{f === "margin" ? "Part qui arrive au résultat (%)" : "Part réellement obtenue (%)"}
                  <input inputMode="numeric" value={vals[k][f]} onChange={(e) => setVals({ ...vals, [k]: { ...vals[k], [f]: e.target.value.replace(/[^0-9]/g, "") } })}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-transparent px-3 py-2 text-[15px] text-slate-100" />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif obligatoire : d'où viennent ces taux ?" className="w-full rounded-xl border border-white/15 bg-transparent px-3 py-2" />
      <button disabled={busy || !reason.trim()} onClick={sign} className="w-full rounded-xl bg-white px-4 py-3 font-medium text-slate-900 disabled:opacity-40">Signer en tant que {SIGNER}</button>
      {msg && <div className={msg.ok ? "text-emerald-300" : "text-red-400"}>{msg.t}</div>}
      <div className="text-sm text-slate-400">Résultat 2026 de départ : {result.baseline.source}</div>
      {cur.history.length > 0 && (
        <details className="text-slate-400"><summary className="cursor-pointer">Versions signées ({cur.history.length})</summary>
          <ul className="mt-2 space-y-1">{cur.history.map((h) => <li key={h.version}>v{h.version} · {new Date(h.at).toLocaleString("fr-FR")} · {h.by} · {h.reason}</li>)}</ul>
        </details>)}
    </div>
  );
}
