"use client";

import { useState } from "react";
import { CloudSun, Loader2, Mail, ThermometerSun } from "lucide-react";
import { post, usePoll } from "@/lib/useApi";

type Live = { replay?: { from: string; to: string; actual_requests: number; normal_requests: number } | null; forecast: { date: string; tmax: number }[] | null; bands: { band: string; days: number; per_day: number }[] | null; factor_hot: number | null; hot_days_ahead: number; extra_breakdowns: number | null; error?: string };
type Target = { client_id: string; client: string; branch: string; tier: string | null; hot_machines: number; machines: number; r404a: number; max_risk: number; worst: string; offer: string; value: number };
type Heat = {
  threshold: number; simulated?: boolean; live: Record<"Paris" | "Lyon", Live>;
  evidence: { breakdowns_uplift: number; calls_uplift: number; missed_summer: number; missed_rest: number; delay_summer: number; delay_rest: number; basis: string };
  campaign: { targets: Target[]; total_targets: number; free_slots_week: Record<string, number>; hot_cold_machines: number; by_branch: Record<string, { clients: number; machines: number; value: number }>; status: "active" | "ready" };
  source: string;
};
type Draft = { subject: string; message: string; channel: string };

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const num = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

export function HeatSection() {
  const [sim, setSim] = useState(false);
  const h = usePoll<Heat>(sim ? "/api/heat?replay=1" : "/api/heat", 600000);
  async function toggleSim() {
    const on = !sim;
    setSim(on);
    await post("/api/heat", { on });
  }
  const [branch, setBranch] = useState<"Paris" | "Lyon">("Paris");
  const [busy, setBusy] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft | { error: string }>>({});

  if (!h) return <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-12"><Loader2 className="animate-spin text-slate-500" size={16} /></section>;
  const L = h.live[branch];
  const E = h.evidence;
  const C = h.campaign;
  const maxT = Math.max(35, ...(L.forecast ?? []).map((d) => d.tmax));
  const maxBand = Math.max(1, ...(L.bands ?? []).map((b) => b.per_day));
  const weeks = C.by_branch[branch].machines / Math.max(1, C.free_slots_week[branch]);

  async function draft(t: Target) {
    setBusy(t.client_id);
    const r = await post<Draft & { error?: string }>("/api/draft", { tab: "canicule", id: t.client_id });
    setDrafts((d) => ({ ...d, [t.client_id]: r }));
    setBusy(null);
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 xl:col-span-12">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ThermometerSun size={15} /> Avant la canicule · météo réelle + historique Brévane</h2>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${C.status === "active" ? "bg-red-500/20 text-red-300" : "bg-emerald-500/15 text-emerald-300"}`}>
          {C.status === "active" ? (h.simulated ? "SIMULATION · canicule réelle rejouée : campagne déclenchée" : "Chaleur prévue : campagne à lancer") : `Aucun jour ≥ ${h.threshold} °C sur 16 jours : campagne prête`}
        </span>
        <button onClick={toggleSim} className={`ml-auto rounded-lg px-3 py-1.5 text-xs font-medium ${sim ? "bg-red-500 text-white" : "border border-red-400/40 text-red-300 hover:bg-red-500/10"}`}>
          {sim ? "Arrêter la simulation" : "Simuler une canicule"}
        </button>
        <div className="flex rounded-lg border border-white/10 p-0.5 text-xs">
          {(["Paris", "Lyon"] as const).map((b) => <button key={b} onClick={() => setBranch(b)} className={`rounded-md px-3 py-1 ${branch === b ? "bg-white/10 text-white" : "text-slate-400"}`}>{b}</button>)}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* what summer costs today, from Brévane's own data */}
        <div className="lg:col-span-4">
          <div className="text-xs font-medium text-slate-300">Ce que l&apos;été fait à Brévane (2 étés réels)</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Kpi v={`×${num(E.breakdowns_uplift)}`} l="pannes en juillet-août" />
            <Kpi v={`×${num(E.calls_uplift)}`} l="appels reçus" />
            <Kpi v={`${num(E.missed_rest)} → ${num(E.missed_summer)} %`} l="appels sans réponse" />
            <Kpi v={`${Math.round(E.delay_rest)} h → ${Math.round(E.delay_summer)} h`} l="délai médian avant visite (Paris)" />
          </div>
          {L.bands && (
            <div className="mt-4">
              <div className="text-xs font-medium text-slate-300">Demandes de dépannage par jour ouvré, selon la température du jour</div>
              <div className="mt-2 space-y-1.5">
                {L.bands.map((b, i) => (
                  <div key={b.band} className="flex items-center gap-2 text-[11px]">
                    <span className="w-16 shrink-0 text-slate-400">{b.band}</span>
                    <div className="h-3 flex-1 rounded-sm bg-white/5"><div className={`h-full rounded-r ${i === 3 ? "bg-red-400" : "bg-sky-400/70"}`} style={{ width: `${(b.per_day / maxBand) * 100}%` }} /></div>
                    <span className="w-24 shrink-0 text-right text-slate-300">{num(b.per_day)} <span className="text-slate-500">({b.days} j)</span></span>
                  </div>
                ))}
              </div>
              {L.factor_hot && <p className="mt-2 text-[11px] text-slate-400">À {branch}, un jour à ≥ {h.threshold} °C amène <b className="text-white">×{num(L.factor_hot)}</b> demandes par rapport à un jour sous 25 °C. Mesuré sur les températures réelles de chaque jour (archives Open-Meteo).</p>}
            </div>
          )}
        </div>

        {/* the live forecast */}
        <div className="lg:col-span-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300"><CloudSun size={13} /> {h.simulated && L.replay ? <span className="text-red-300">SIMULATION : vraies températures du {L.replay.from} au {L.replay.to} à {branch} (archives Open-Meteo), rejouées comme prévision</span> : <>Prévision {branch}, 16 jours (Open-Meteo, en direct)</>}</div>
          {L.forecast ? (
            <div className="relative mt-3 h-40">
              <div className="absolute inset-x-0 border-t border-dashed border-red-400/60" style={{ bottom: `${(h.threshold / maxT) * 100}%` }}>
                <span className="absolute -top-4 right-0 text-[10px] text-red-300">seuil {h.threshold} °C</span>
              </div>
              <div className="flex h-full items-end gap-[2px]">
                {L.forecast.map((d) => (
                  <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.date} : ${d.tmax} °C`}>
                    <div className={`rounded-t-[3px] ${d.tmax >= h.threshold ? "bg-red-400" : "bg-sky-400/70"}`} style={{ height: `${Math.max(2, (Math.max(0, d.tmax) / maxT) * 100)}%` }} />
                    <span className="pointer-events-none absolute -top-5 left-1/2 hidden -translate-x-1/2 rounded bg-black/80 px-1 text-[10px] text-white group-hover:block">{Math.round(d.tmax)}°</span>
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>{L.forecast[0].date.slice(5)}</span><span>{L.forecast[L.forecast.length - 1].date.slice(5)}</span></div>
            </div>
          ) : <p className="mt-3 text-xs text-amber-300">{L.error}</p>}
          <p className="mt-6 text-[11px] text-slate-400">
            {L.hot_days_ahead > 0
              ? <>{L.hot_days_ahead} jour(s) ≥ {h.threshold} °C prévus : environ <b className="text-white">{L.extra_breakdowns} pannes en plus</b> attendues d&apos;après l&apos;historique. Lancer la campagne maintenant.
                  {L.replay && <> Ce qui s&apos;est vraiment passé ces jours-là : <b className="text-white">{L.replay.actual_requests} demandes de dépannage</b> en jours ouvrés, contre environ {L.replay.normal_requests} par temps frais.</>}</>
              : <>Max prévu : {L.forecast ? Math.round(Math.max(...L.forecast.map((d) => d.tmax))) : "?"} °C. Rien à craindre à 16 jours : c&apos;est le bon moment pour faire les visites préventives, au calme.</>}
          </p>
        </div>

        {/* capacity: no hiring */}
        <div className="lg:col-span-4">
          <div className="text-xs font-medium text-slate-300">La campagne, sans embaucher</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Kpi v={num(C.by_branch[branch].machines)} l={`machines froid à risque élevé (${C.by_branch[branch].clients} clients)`} />
            <Kpi v={eur(C.by_branch[branch].value)} l="de contrats par an si tous signent" />
            <Kpi v={num(C.free_slots_week[branch])} l="créneaux libres / semaine (planning réel)" />
            <Kpi v={`${num(weeks)} sem.`} l="pour tout voir avant l'été" />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Ces visites se font sur des créneaux déjà libres. Elles évitent des urgences en juillet, quand l&apos;équipe ne suit plus.</p>
        </div>
      </div>

      <div className="mt-5">
        <div className="text-xs font-medium text-slate-300">Qui appeler en premier ({branch}) · {C.total_targets} clients ciblés au total</div>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="text-slate-500"><tr><th className="py-1.5 font-medium">Client</th><th className="font-medium">Machine la plus fragile</th><th className="font-medium">Risque</th><th className="font-medium">Contrat</th><th className="font-medium">Offre</th><th className="text-right font-medium">€ / an</th><th /></tr></thead>
            <tbody>
              {C.targets.filter((t) => t.branch === branch).slice(0, 8).map((t) => {
                const dr = drafts[t.client_id];
                return [
                  <tr key={t.client_id} className="border-t border-white/5 text-slate-300">
                    <td className="py-1.5">{t.client}</td>
                    <td>{t.worst}{t.r404a ? <span className="ml-1 text-amber-300">R404A</span> : null}</td>
                    <td>{Math.round(t.max_risk * 100)} %</td>
                    <td>{t.tier ?? "aucun"}</td>
                    <td>{t.offer}</td>
                    <td className="text-right">{t.value ? eur(t.value) : "inclus"}</td>
                    <td className="pl-2 text-right">
                      <button onClick={() => draft(t)} disabled={busy === t.client_id} className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-1 text-sky-300 hover:bg-sky-500/25 disabled:opacity-50">
                        {busy === t.client_id ? <Loader2 size={12} className="animate-spin" /> : <Mail size={12} />} Rédiger
                      </button>
                    </td>
                  </tr>,
                  dr ? (
                    <tr key={t.client_id + "d"}><td colSpan={7} className="pb-3">
                      {"error" in dr ? <p className="text-amber-300">{dr.error}</p> : (
                        <div className="rounded-lg border border-white/10 bg-black/20 p-3 text-slate-200">
                          <div className="text-[11px] text-slate-400">Brouillon IA ({dr.channel}) · prix insérés par le code · rien n&apos;est envoyé sans validation</div>
                          <div className="mt-1 font-medium">{dr.subject}</div>
                          <p className="mt-1 whitespace-pre-line">{dr.message}</p>
                        </div>
                      )}
                    </td></tr>
                  ) : null,
                ];
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[10px] text-slate-500">Sources : {h.source}. Le risque vient du score déjà validé sur les pannes passées.</p>
      </div>
    </section>
  );
}

function Kpi({ v, l }: { v: string; l: string }) {
  return <div className="rounded-lg bg-white/[0.04] p-2"><div className="text-sm font-semibold text-white">{v}</div><div className="text-[10px] leading-tight text-slate-400">{l}</div></div>;
}
