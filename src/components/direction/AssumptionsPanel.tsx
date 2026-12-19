"use client";
// The CFO's table: margin and realization rate per lever. A signature creates a new version; nothing is overwritten.
import { useEffect, useState } from "react";
import type { Result } from "./Cascade";

type A = Record<string, { margin: number; realization: number }>;
type Set = { version: number; values: A; by: string; at: string; reason: string };
const LABEL: Record<string, string> = { reprice: "Loss-making contracts repriced", bill: "Invoice every visit", contracts: "Lapsed contracts won back", leak: "Leak checks", warranty: "Manufacturer warranties", renewals: "Express renewals sent on time" };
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
  if (!cur) return <div className="text-slate-500">Chargement…</div>;

  const sign = async () => {
    setBusy(true); setMsg(null);
    const values = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, { margin: Number(v.margin) / 100, realization: Number(v.realization) / 100 }]));
    const r = await fetch("/api/cockpit/assumptions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ by: SIGNER, values, reason }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setMsg({ ok: false, t: j.error ?? "Erreur" });
    else { setMsg({ ok: true, t: `Version ${j.current.version} signed and written to the journal.` }); setReason(""); await load(); onDone(); }
    setBusy(false);
  };
  return (
    <div className="space-y-4 text-[15px]">
      <p className="text-slate-600">The court&apos;s target is a <b>result</b> (profit). A sale is only worth its margin, and an offer is not always accepted: these two rates turn gross euros into result euros. They are not facts: the CFO signs them, they are dated, and every version stays visible.</p>
      <div className="rounded-xl bg-amber-500/10 px-4 py-3 text-amber-800">{cur.current ? <>Version {cur.current.version} signed by {cur.current.by}, on {new Date(cur.current.at).toLocaleString("en-GB")}.<div className="text-sm">Reason: {cur.current.reason}</div></> : "No signed version: the defaults below are cautious but have not been approved by the CFO."}</div>
      <div className="space-y-3">
        {Object.keys(vals).map((k) => (
          <div key={k} className="rounded-xl bg-white p-3">
            <div className="font-medium">{LABEL[k] ?? k}</div>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(["margin", "realization"] as const).map((f) => (
                <label key={f} className="text-sm text-slate-500">{f === "margin" ? "Share that reaches the result (%)" : "Share actually obtained (%)"}
                  <input inputMode="numeric" value={vals[k][f]} onChange={(e) => setVals({ ...vals, [k]: { ...vals[k], [f]: e.target.value.replace(/[^0-9]/g, "") } })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-[15px] text-slate-800" />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason required: where do these rates come from?" className="w-full rounded-xl border border-slate-200 bg-transparent px-3 py-2" />
      <button disabled={busy || !reason.trim()} onClick={sign} className="w-full rounded-xl bg-sky-600 px-4 py-3 font-medium text-white disabled:opacity-40">Sign as {SIGNER}</button>
      {msg && <div className={msg.ok ? "text-emerald-700" : "text-red-600"}>{msg.t}</div>}
      <div className="text-sm text-slate-500">Starting 2026 result: {result.baseline.source}</div>
      {cur.history.length > 0 && (
        <details className="text-slate-500"><summary className="cursor-pointer">Signed versions ({cur.history.length})</summary>
          <ul className="mt-2 space-y-1">{cur.history.map((h) => <li key={h.version}>v{h.version} · {new Date(h.at).toLocaleString("en-GB")} · {h.by} · {h.reason}</li>)}</ul>
        </details>)}
    </div>
  );
}
