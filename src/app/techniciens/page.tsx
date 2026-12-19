"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Award, Clock, Loader2, Package, Search, Users, Wrench } from "lucide-react";
import { usePoll } from "@/lib/useApi";
import type { Profile } from "@/lib/dispatch";

type T = Profile & { live_jobs: { id: string; client: string; date: string; slot: string; state: string }[] };
type Data = { techs: T[]; source: string };

const pct = (x: number | null | undefined) => (x == null ? "—" : `${Math.round(x * 100)} %`);
const STATUS_FR: Record<string, string> = { travail: "présent", conge: "congé", maladie: "arrêt", formation: "formation" };
const STATE_FR: Record<string, string> = { assigned: "assignée", en_route: "en route", arrived: "sur place", done: "terminée" };
const DAY = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" });

export default function Techniciens() {
  const data = usePoll<Data>("/api/technicians", 10000);
  const [branch, setBranch] = useState<"Paris" | "Lyon">("Paris");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);

  if (!data) return <div className="grid min-h-dvh place-items-center bg-slate-50"><Loader2 className="animate-spin text-sky-600" /></div>;
  const list = data.techs.filter((t) => t.branch === branch && (!q || `${t.name} ${t.types.map((x) => x.type).join(" ")}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (b.first_time_fix ?? 0) - (a.first_time_fix ?? 0));
  const t = data.techs.find((x) => x.id === sel) ?? list[0];
  const byLevel = (lvl: string) => { const r = data.techs.filter((x) => x.level === lvl && x.first_time_fix != null); return r.reduce((s, x) => s + x.first_time_fix!, 0) / Math.max(1, r.length); };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-800">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <Link href="/" className="text-slate-400"><ArrowLeft size={18} /></Link>
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-600 text-white"><Users size={16} /></span>
        <div>
          <div className="text-sm font-semibold">Techniciens · les profils qu&apos;utilise le dispatch</div>
          <div className="text-[11px] text-slate-500">Construits à partir de 2 ans d&apos;interventions réelles, du planning RH et du stock des camionnettes</div>
        </div>
        <div className="ml-auto flex rounded-lg border border-slate-200 p-0.5 text-xs">
          {(["Paris", "Lyon"] as const).map((b) => <button key={b} onClick={() => { setBranch(b); setSel(null); }} className={`rounded-md px-3 py-1 ${branch === b ? "bg-sky-600 text-white" : "text-slate-500"}`}>{b}</button>)}
        </div>
      </header>

      <div className="grid gap-3 px-4 py-4 sm:grid-cols-3 sm:px-6">
        <Kpi v={`${pct(byLevel("senior"))} / ${pct(byLevel("confirmé"))} / ${pct(byLevel("junior"))}`} l="réparé du premier coup : senior / confirmé / junior" />
        <Kpi v={String(data.techs.filter((x) => x.branch === branch).length)} l={`techniciens à ${branch} (frigoristes + cuisine pro)`} />
        <Kpi v="Qui envoyer ?" l="Le dispatch choisit d'abord qui est présent et libre, puis qui répare le mieux CE type de machine et cette marque, un senior pour les urgences." />
      </div>

      <div className="grid gap-4 px-4 pb-8 sm:px-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2"><Search size={14} className="text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom ou machine (ex. glaçons)" className="w-full bg-transparent text-sm outline-none" /></div>
          <div className="max-h-[68vh] overflow-y-auto">
            {list.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left ${t?.id === x.id ? "bg-sky-50" : "hover:bg-slate-50"}`}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${x.skill === "froid" ? "bg-sky-100 text-sky-700" : "bg-amber-100 text-amber-700"}`}>{x.name.split(" ").map((w) => w[0]).join("")}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{x.name}</span>
                  <span className="block text-[11px] text-slate-500">{x.skill === "froid" ? "Frigoriste" : "Cuisine pro"} · {x.level ?? "—"} · {x.week_jobs + x.live_jobs.length} interv. cette semaine</span>
                </span>
                <span className="text-right text-xs"><span className="block font-semibold">{pct(x.first_time_fix)}</span><span className="text-[10px] text-slate-400">1er coup</span></span>
              </button>
            ))}
          </div>
        </aside>

        {t && (
          <main className="space-y-4">
            <div className="rounded-2xl bg-slate-900 p-4 text-white">
              <div className="text-xs text-sky-300">{t.role} · {t.branch} · depuis {new Date(t.since).getFullYear()} ({Math.round(t.years)} ans)</div>
              <h1 className="mt-1 text-xl font-semibold">{t.name}</h1>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Dark v={t.level ?? "—"} l="niveau (fiche RH)" icon={<Award size={13} />} />
                <Dark v={pct(t.first_time_fix)} l={`réparé du 1er coup (${t.breakdowns_2y} dépannages)`} icon={<Wrench size={13} />} />
                <Dark v={t.avg_minutes ? `${t.avg_minutes} min` : "—"} l="temps moyen sur site" icon={<Clock size={13} />} />
                <Dark v={t.van.complete_pct != null ? `${t.van.complete_pct} %` : "—"} l="du kit camionnette au complet" icon={<Package size={13} />} />
              </div>
              {t.jobs_2y === 0 && <p className="mt-2 text-[11px] text-amber-300">Pas d&apos;historique exploitable : à Lyon, les bons papier ne portent que des initiales, et les siennes sont partagées avec un collègue.</p>}
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold text-slate-700">Par type de machine (dépannages, 2 ans)</div>
                <div className="mt-2 space-y-1.5">
                  {t.types.slice(0, 8).map((x) => (
                    <div key={x.type} className="flex items-center gap-2 text-xs">
                      <span className="w-40 shrink-0 truncate text-slate-600">{x.type}</span>
                      <div className="h-2.5 flex-1 rounded-sm bg-slate-100"><div className={`h-full rounded-r ${x.fix >= 0.7 ? "bg-emerald-500" : x.fix >= 0.6 ? "bg-sky-500" : "bg-amber-500"}`} style={{ width: `${x.fix * 100}%` }} /></div>
                      <span className="w-20 shrink-0 text-right text-slate-700">{pct(x.fix)} <span className="text-slate-400">({x.n})</span></span>
                    </div>
                  ))}
                  {!t.types.length && <p className="text-xs text-slate-400">Pas de données.</p>}
                </div>
                {t.brands.length > 0 && (
                  <>
                    <div className="mt-4 text-xs font-semibold text-slate-700">Marques les plus réparées</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">{t.brands.slice(0, 6).map((b) => <span key={b.brand} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{b.brand} · {b.n} · {pct(b.fix)}</span>)}</div>
                  </>
                )}
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-700">Cette semaine (planning RH réel)</div>
                  <div className="mt-2 flex gap-1.5">
                    {Object.entries(t.status).map(([d, s]) => <span key={d} className={`flex-1 rounded-lg px-2 py-1.5 text-center text-[11px] ${s === "travail" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{DAY(d)}<br /><b>{STATUS_FR[s] ?? s}</b>{t.oncall[d] ? <><br />astreinte</> : null}</span>)}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">{t.week_jobs} interventions planifiées{t.live_jobs.length ? `, + ${t.live_jobs.length} assignée(s) par le dispatch` : ""}.</p>
                  {t.live_jobs.map((j) => <div key={j.id} className="mt-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] text-sky-800">Nouvelle demande · {j.client} · {DAY(j.date)} {j.slot} · {STATE_FR[j.state] ?? j.state}</div>)}
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-700">Camionnette · {t.van.refs} références</div>
                  {t.van.missing.length ? (
                    <ul className="mt-2 space-y-1">{t.van.missing.map((m) => <li key={m.ref} className="flex justify-between gap-2 text-[11px]"><span className="text-slate-600">{m.label} <span className="text-slate-400">({m.ref})</span></span><span className="shrink-0 text-amber-700">{m.have}/{m.target}</span></li>)}</ul>
                  ) : <p className="mt-1 text-[11px] text-slate-500">Kit complet.</p>}
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-400">Sources : {data.source}. Aucune certification fluides n&apos;est dans les données : elle n&apos;est pas inventée ici.</p>
          </main>
        )}
      </div>
    </div>
  );
}

function Kpi({ v, l }: { v: string; l: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-3"><div className="text-base font-semibold">{v}</div><div className="text-[11px] leading-tight text-slate-500">{l}</div></div>;
}
function Dark({ v, l, icon }: { v: string; l: string; icon: React.ReactNode }) {
  return <div className="rounded-lg bg-white/10 p-2"><div className="flex items-center gap-1 text-sm font-semibold">{icon} {v}</div><div className="text-[10px] leading-tight text-slate-300">{l}</div></div>;
}
