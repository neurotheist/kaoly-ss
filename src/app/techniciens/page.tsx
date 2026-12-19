"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Award, Clock, Languages, Loader2, Package, Search, Users, Wrench } from "lucide-react";
import { post, usePoll } from "@/lib/useApi";
import type { Profile } from "@/lib/dispatch";

type Week = { date: string; status: string; oncall: boolean; slots: { slot: string; busy: boolean; what: string | null; live: boolean }[] }[];
type T = Profile & { week: Week; languages: string[]; languages_by: string | null; live_jobs: { id: string; client: string; date: string; slot: string; state: string }[] };
type Data = { techs: T[]; source: string };

const pct = (x: number | null | undefined) => (x == null ? "—" : `${Math.round(x * 100)} %`);
const STATUS_FR: Record<string, string> = { travail: "présent", conge: "congé", maladie: "arrêt", formation: "formation" };
const LANGS: [string, string][] = [["fr", "Français"], ["en", "Anglais"], ["es", "Espagnol"], ["ar", "Arabe"], ["pt", "Portugais"], ["it", "Italien"], ["de", "Allemand"], ["zh", "Chinois"], ["tr", "Turc"], ["ro", "Roumain"]];
const skillOf = (x: { n: number; fix: number }) => (x.n >= 20 && x.fix >= 0.7 ? ["Expert", "bg-emerald-100 text-emerald-800"] : x.n >= 10 && x.fix >= 0.6 ? ["Confirmé", "bg-sky-100 text-sky-800"] : ["En progression", "bg-amber-100 text-amber-800"]);
const DAY = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" });

export default function Techniciens() {
  const data = usePoll<Data>("/api/technicians", 10000);
  const [branch, setBranch] = useState<"Paris" | "Lyon">("Paris");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [langEdit, setLangEdit] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  async function saveLangs(id: string, langs: string[]) {
    setSaving(true);
    await post("/api/technicians", { id, languages: langs });
    setSaving(false);
  }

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
                  <span className="block text-[11px] text-slate-500">{x.skill === "froid" ? "Frigoriste" : "Cuisine pro"} · {x.level ?? "—"} · {x.week.filter((d) => d.status === "travail").reduce((n, d) => n + d.slots.filter((z) => !z.busy).length, 0)} créneaux libres</span>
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
                <div className="text-xs font-semibold text-slate-700">Compétences (déduites de ses dépannages réels)</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] text-white">{t.skill === "froid" ? "Froid commercial" : "Cuisine professionnelle"}</span>
                  {t.types.filter((x) => x.n >= 10).map((x) => { const [lbl, cls] = skillOf(x); return <span key={x.type} className={`rounded-full px-2 py-0.5 text-[11px] ${cls}`}>{x.type} · {lbl}</span>; })}
                </div>
                <p className="mt-1 text-[10px] text-slate-400">Expert : 20 dépannages ou plus et 70 % réparés du premier coup. Confirmé : 10 ou plus et 60 %.</p>
                <div className="mt-4 text-xs font-semibold text-slate-700">Machines sur lesquelles il a travaillé (dépannages, 2 ans)</div>
                <div className="mt-2 space-y-1.5">
                  {t.types.map((x) => (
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
                    <div className="mt-2 flex flex-wrap gap-1.5">{t.brands.map((b) => <span key={b.brand} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{b.brand} · {b.n} · {pct(b.fix)}</span>)}</div>
                  </>
                )}
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-700">Disponibilités de la semaine (planning RH + interventions planifiées)</div>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {t.week.map((d) => (
                      <div key={d.date} className="text-center">
                        <div className="text-[11px] font-medium text-slate-600">{DAY(d.date)}</div>
                        {d.status !== "travail" ? (
                          <div className="mt-1 grid h-[132px] place-items-center rounded-lg bg-slate-100 text-[11px] font-medium text-slate-500">{STATUS_FR[d.status] ?? d.status}</div>
                        ) : (
                          <div className="mt-1 space-y-1">
                            {d.slots.map((z) => (
                              <div key={z.slot} title={z.what ?? "libre"} className={`truncate rounded-md px-1 py-1.5 text-[10px] ${z.live ? "bg-sky-600 text-white" : z.busy ? "bg-slate-200 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>
                                {z.slot.slice(0, 5)} {z.busy ? "pris" : "libre"}
                              </div>
                            ))}
                          </div>
                        )}
                        {d.oncall && <div className="mt-1 text-[10px] text-violet-700">astreinte</div>}
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[10px] text-slate-400">Vert : libre, le dispatch peut y placer une demande. Bleu : demande placée par le dispatch. Survolez un créneau pour voir le client.</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><Languages size={13} /> Langues parlées</div>
                  <p className="mt-0.5 text-[10px] text-slate-400">Absentes des fichiers Brévane : à renseigner par le responsable planning (journalisé). Le dispatch privilégie un technicien qui parle la langue du client.</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {LANGS.map(([code, label]) => {
                      const cur = langEdit[t.id] ?? t.languages;
                      const on = cur.includes(code);
                      return <button key={code} onClick={() => setLangEdit((e) => ({ ...e, [t.id]: on ? cur.filter((c) => c !== code) : [...cur, code] }))} className={`rounded-full border px-2.5 py-1 text-[11px] ${on ? "border-sky-600 bg-sky-600 text-white" : "border-slate-200 text-slate-600"}`}>{label}</button>;
                    })}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button disabled={saving || !langEdit[t.id]} onClick={() => saveLangs(t.id, langEdit[t.id])} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs text-white disabled:opacity-40">{saving ? "…" : "Enregistrer"}</button>
                    {t.languages_by && <span className="text-[10px] text-slate-400">Renseigné par {t.languages_by}</span>}
                  </div>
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
