"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { ArrowLeft, Award, Clock, Grid3x3, LayoutGrid, Languages, List, Loader2, Package, Search, Users, Wrench } from "lucide-react";
import { MachineIcon } from "@/components/MachineIcon";
import { post, usePoll } from "@/lib/useApi";
import type { Profile } from "@/lib/dispatch";
import { en } from "@/lib/en";
import { NeedRole } from "@/components/Role";

type Week = { date: string; status: string; oncall: boolean; slots: { slot: string; busy: boolean; what: string | null; live: boolean }[] }[];
type T = Profile & { week: Week; languages: string[]; languages_by: string | null; live_jobs: { id: string; client: string; date: string; slot: string; state: string }[] };
type Data = { techs: T[]; source: string };

const pct = (x: number | null | undefined) => (x == null ? "—" : `${Math.round(x * 100)} %`);
const STATUS_FR: Record<string, string> = { travail: "at work", conge: "leave", maladie: "sick", formation: "training" };
const LANGS: [string, string][] = [["fr", "French"], ["en", "English"], ["es", "Spanish"], ["ar", "Arabic"], ["pt", "Portuguese"], ["it", "Italian"], ["de", "German"], ["zh", "Chinese"], ["tr", "Turkish"], ["ro", "Romanian"]];
const skillOf = (x: { n: number; fix: number }) => (x.n >= 20 && x.fix >= 0.7 ? ["Expert", "bg-emerald-100 text-emerald-800"] : x.n >= 10 && x.fix >= 0.6 ? ["Skilled", "bg-sky-100 text-sky-800"] : ["Developing", "bg-amber-100 text-amber-800"]);
const DAY = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });

export default function Techniciens() {
  const data = usePoll<Data>("/api/technicians", 10000);
  const [branch, setBranch] = useState<"Paris" | "Lyon">("Paris");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState<"cards" | "skills" | "profile">("cards");
  const [f, setF] = useState({ skill: "", level: "", avail: "", machine: "", lang: "" });
  const tog = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: x[k] === v ? "" : v }));
  const open = (id: string) => { setSel(id); setView("profile"); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const [langEdit, setLangEdit] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  async function saveLangs(id: string, langs: string[]) {
    setSaving(true);
    await post("/api/technicians", { id, languages: langs });
    setSaving(false);
  }

  // deep link from the big screen: /techniciens?id=…&branch=…
  const linked = useRef(false);
  useEffect(() => {
    if (linked.current || !data) return;
    linked.current = true;
    const u = new URLSearchParams(window.location.search);
    const id = u.get("id");
    const tt = id ? data.techs.find((x) => x.id === id) : null;
    if (!tt) return;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time deep link */
    setBranch(tt.branch as "Paris" | "Lyon"); setSel(tt.id); setView("profile");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [data]);

  if (!data) return <div className="grid min-h-dvh place-items-center bg-slate-50"><Loader2 className="animate-spin text-sky-600" /></div>;
  const freeOn = (x: T, i: number) => { const d = x.week[i]; return d && d.status === "travail" ? d.slots.filter((z) => !z.busy).length : 0; };
  const freeWeek = (x: T) => x.week.reduce((n, _, i) => n + freeOn(x, i), 0);
  const good = (x: T, type: string) => x.types.some((y) => y.type === type && y.n >= 10 && y.fix >= 0.6);
  const inBranch = data.techs.filter((t) => t.branch === branch);
  const MACHINES = [...new Set(inBranch.flatMap((x) => x.types.filter((y) => y.n >= 10).map((y) => y.type)))]
    .map((type) => ({ type, n: inBranch.filter((x) => good(x, type)).length })).sort((a, b) => b.n - a.n).slice(0, 10);
  const LANG_USED = [...new Set(inBranch.flatMap((x) => x.languages))];
  const list = inBranch.filter((t) => (!q || `${t.name} ${t.types.map((x) => `${x.type} ${en(x.type)}`).join(" ")}`.toLowerCase().includes(q.toLowerCase()))
      && (!f.skill || t.skill === f.skill) && (!f.level || t.level === f.level)
      && (!f.avail || (f.avail === "today" ? freeOn(t, 0) > 0 : f.avail === "week" ? freeWeek(t) > 0 : t.week[0]?.status !== "travail"))
      && (!f.machine || good(t, f.machine)) && (!f.lang || t.languages.includes(f.lang)))
    .sort((a, b) => (f.machine ? (b.types.find((y) => y.type === f.machine)?.fix ?? 0) - (a.types.find((y) => y.type === f.machine)?.fix ?? 0) : (b.first_time_fix ?? 0) - (a.first_time_fix ?? 0)));
  const t = data.techs.find((x) => x.id === sel) ?? list[0];
  const byLevel = (lvl: string) => { const r = data.techs.filter((x) => x.level === lvl && x.first_time_fix != null); return r.reduce((s, x) => s + x.first_time_fix!, 0) / Math.max(1, r.length); };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-800">
      <PageHeader icon={Users} title="The team" sub="2 years of real jobs: skills, machines, availability">
        <div className="flex rounded-full bg-white p-1 text-sm shadow-sm ring-1 ring-slate-200">
          {(["Paris", "Lyon"] as const).map((b) => <button key={b} onClick={() => { setBranch(b); setSel(null); setF({ skill: "", level: "", avail: "", machine: "", lang: "" }); }} className={`rounded-full px-4 py-1 ${branch === b ? "bg-sky-600 text-white" : "text-slate-500"}`}>{b}</button>)}
        </div>
      </PageHeader>
      <NeedRole role={["planner", "management"]} does="edit a technician profile" />

      <div className="grid gap-3 px-4 py-4 sm:grid-cols-3 sm:px-6">
        <Kpi v={`${pct(byLevel("senior"))} / ${pct(byLevel("confirmé"))} / ${pct(byLevel("junior"))}`} l="first-time fix: senior / confirmed / junior" />
        <Kpi v={String(data.techs.filter((x) => x.branch === branch).length)} l={`technicians in ${branch} (refrigeration + pro kitchen)`} />
        <Kpi v="Free → best on this machine → senior if urgent" l="how dispatch chooses" />
      </div>

      {/* one-click filters */}
      <div className="space-y-2 px-4 pb-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 text-sm font-semibold text-slate-500">Trade</span>
          <Chip on={f.skill === "froid"} onClick={() => tog("skill", "froid")}>Refrigeration</Chip>
          <Chip on={f.skill === "cuisine"} onClick={() => tog("skill", "cuisine")}>Pro kitchen</Chip>
          <span className="ml-4 text-sm font-semibold text-slate-500">Level</span>
          {[["senior", "Senior"], ["confirmé", "Confirmed"], ["junior", "Junior"]].map(([k, l]) => <Chip key={k} on={f.level === k} onClick={() => tog("level", k)}>{l}</Chip>)}
          <span className="ml-4 text-sm font-semibold text-slate-500">Availability</span>
          <Chip on={f.avail === "today"} onClick={() => tog("avail", "today")}>Free today</Chip>
          <Chip on={f.avail === "week"} onClick={() => tog("avail", "week")}>Free this week</Chip>
          <Chip on={f.avail === "off"} onClick={() => tog("avail", "off")}>Away today</Chip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 text-sm font-semibold text-slate-500">Good at</span>
          {MACHINES.map((m) => <Chip key={m.type} on={f.machine === m.type} onClick={() => tog("machine", m.type)}><MachineIcon type={m.type} size={14} className="mr-1 inline" />{en(m.type)} <span className="opacity-60">{m.n}</span></Chip>)}
        </div>
        {LANG_USED.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-sm font-semibold text-slate-500">Speaks</span>
            {LANG_USED.map((c) => <Chip key={c} on={f.lang === c} onClick={() => tog("lang", c)}>{LANGS.find(([k]) => k === c)?.[1] ?? c}</Chip>)}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <span className="text-sm text-slate-600"><b className="text-slate-900">{list.length}</b> technician{list.length === 1 ? "" : "s"} match</span>
          <div className="ml-auto flex rounded-full bg-white p-1 text-sm ring-1 ring-slate-200" role="tablist">
            {([["cards", "Team", LayoutGrid], ["skills", "Skills map", Grid3x3], ["profile", "Profile", List]] as const).map(([k, l, I]) => (
              <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 ${view === k ? "bg-sky-600 text-white" : "text-slate-600"}`}><I size={15} />{l}</button>
            ))}
          </div>
        </div>
      </div>

      {view === "cards" && (
        <div className="grid gap-3 px-4 pb-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((x) => (
            <button key={x.id} onClick={() => open(x.id)} className="rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-sky-300 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-400">
              <div className="flex items-center gap-3">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-semibold ${x.skill === "froid" ? "bg-sky-100 text-sky-700" : "bg-amber-100 text-amber-700"}`}>{x.name.split(" ").map((w) => w[0]).join("")}</span>
                <span className="min-w-0">
                  <span className="block truncate text-base font-semibold text-slate-900">{x.name}</span>
                  <span className="block text-sm text-slate-500">{x.skill === "froid" ? "Refrigeration" : "Pro kitchen"} · {x.level === "confirmé" ? "confirmed" : x.level ?? "—"}</span>
                </span>
                <span className="ml-auto text-right"><span className="block text-lg font-semibold text-slate-900">{pct(x.first_time_fix)}</span><span className="text-[11px] text-slate-400">fixed first time</span></span>
              </div>
              <div className="mt-3 flex gap-1.5" aria-label="free slots this week">
                {x.week.map((d, i) => {
                  const n = freeOn(x, i);
                  return (
                    <span key={d.date} className="flex-1 text-center">
                      <span className={`block h-2.5 rounded-full ${d.status !== "travail" ? "bg-slate-300" : n === 0 ? "bg-rose-300" : n === 1 ? "bg-amber-300" : "bg-emerald-400"}`} title={d.status !== "travail" ? STATUS_FR[d.status] ?? d.status : `${n} free slot${n === 1 ? "" : "s"}`} />
                      <span className="text-[10px] text-slate-400">{DAY(d.date).slice(0, 2)}</span>
                    </span>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {x.types.filter((y) => y.n >= 10 && y.fix >= 0.6).slice(0, 4).map((y) => <span key={y.type} className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"><MachineIcon type={y.type} size={11} />{en(y.type)}</span>)}
                {x.languages.map((c) => <span key={c} className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] text-violet-700">{LANGS.find(([k]) => k === c)?.[1] ?? c}</span>)}
              </div>
            </button>
          ))}
          {!list.length && <p className="col-span-full py-8 text-center text-slate-500">Nobody matches these filters.</p>}
          <p className="col-span-full text-[11px] text-slate-400">Bars = this week, day by day: <span className="text-emerald-600">■</span> 2+ free slots · <span className="text-amber-500">■</span> 1 free slot · <span className="text-rose-400">■</span> full · <span className="text-slate-400">■</span> away (leave, sick, training).</p>
        </div>
      )}

      {view === "skills" && (
        <div className="px-4 pb-8 sm:px-6">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-semibold text-slate-600">Technician</th>
                  {MACHINES.map((m) => <th key={m.type} className="px-1 py-2 align-bottom"><span className="flex w-20 flex-col items-center gap-1 text-[11px] font-medium leading-tight text-slate-600"><MachineIcon type={m.type} size={16} />{en(m.type)}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id} className="border-t border-slate-100">
                    <td className="sticky left-0 bg-white px-3 py-1.5"><button onClick={() => open(x.id)} className="whitespace-nowrap font-medium text-slate-800 hover:text-sky-700">{x.name}</button></td>
                    {MACHINES.map((m) => {
                      const y = x.types.find((z) => z.type === m.type);
                      const cls = !y || y.n < 3 ? "bg-slate-50 text-slate-300" : y.n >= 20 && y.fix >= 0.7 ? "bg-emerald-500 text-white" : y.n >= 10 && y.fix >= 0.6 ? "bg-sky-500 text-white" : "bg-amber-100 text-amber-800";
                      return <td key={m.type} className="px-1 py-1"><button onClick={() => open(x.id)} title={y ? `${en(m.type)}: ${y.n} repairs, ${pct(y.fix)} fixed first time` : "no repairs"} className={`h-8 w-20 rounded-md text-[11px] font-medium ${cls}`}>{y && y.n >= 3 ? `${pct(y.fix)} · ${y.n}` : "—"}</button></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-slate-400"><span className="text-emerald-600">■</span> Expert: 20+ repairs and 70% fixed first time · <span className="text-sky-600">■</span> Skilled: 10+ repairs and 60% · <span className="text-amber-600">■</span> Developing · each cell: first-time fix rate · number of repairs (2 years). Click a name to open the profile.</p>
        </div>
      )}

      {view === "profile" && (
      <div className="grid gap-4 px-4 pb-8 sm:px-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2"><Search size={14} className="text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or machine (e.g. glaçons)" className="w-full bg-transparent text-sm outline-none" /></div>
          <div className="max-h-[68vh] overflow-y-auto">
            {list.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left ${t?.id === x.id ? "bg-sky-50" : "hover:bg-slate-50"}`}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${x.skill === "froid" ? "bg-sky-100 text-sky-700" : "bg-amber-100 text-amber-700"}`}>{x.name.split(" ").map((w) => w[0]).join("")}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{x.name}</span>
                  <span className="block text-[11px] text-slate-500">{x.skill === "froid" ? "Refrigeration" : "Pro kitchen"} · {x.level ?? "—"} · {x.week.filter((d) => d.status === "travail").reduce((n, d) => n + d.slots.filter((z) => !z.busy).length, 0)} free slots</span>
                </span>
                <span className="text-right text-xs"><span className="block font-semibold">{pct(x.first_time_fix)}</span><span className="text-[10px] text-slate-400">first time</span></span>
              </button>
            ))}
          </div>
        </aside>

        {t && (
          <main className="space-y-4">
            <div className="rounded-2xl bg-slate-900 p-4 text-white">
              <div className="text-xs text-sky-300">{en(t.role)} · {t.branch} · since {new Date(t.since).getFullYear()} ({Math.round(t.years)} yrs)</div>
              <h1 className="mt-1 text-xl font-semibold">{t.name}</h1>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Dark v={t.level ?? "—"} l="level (HR record)" icon={<Award size={13} />} />
                <Dark v={pct(t.first_time_fix)} l={`first-time fix (${t.breakdowns_2y} repairs)`} icon={<Wrench size={13} />} />
                <Dark v={t.avg_minutes ? `${t.avg_minutes} min` : "—"} l="average time on site" icon={<Clock size={13} />} />
                <Dark v={t.van.complete_pct != null ? `${t.van.complete_pct} %` : "—"} l="of the van kit complete" icon={<Package size={13} />} />
              </div>
              {t.jobs_2y === 0 && <p className="mt-2 text-[11px] text-amber-300">No usable history: in Lyon paper slips only carry initials, and theirs are shared with a colleague.</p>}
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold text-slate-700">Skills (derived from their real repairs)</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] text-white">{t.skill === "froid" ? "Commercial refrigeration" : "Professional kitchen"}</span>
                  {t.types.filter((x) => x.n >= 10).map((x) => { const [lbl, cls] = skillOf(x); return <span key={x.type} className={`rounded-full px-2 py-0.5 text-[11px] ${cls}`}>{en(x.type)} · {lbl}</span>; })}
                </div>
                <p className="mt-1 text-[10px] text-slate-400">Expert: 20+ repairs and 70% fixed first time. Skilled: 10+ and 60%.</p>
                <div className="mt-4 text-xs font-semibold text-slate-700">Machines they have worked on (repairs, 2 years)</div>
                <div className="mt-2 space-y-1.5">
                  {t.types.map((x) => (
                    <div key={x.type} className="flex items-center gap-2 text-xs">
                      <span className="w-40 shrink-0 truncate text-slate-600">{en(x.type)}</span>
                      <div className="h-2.5 flex-1 rounded-sm bg-slate-100"><div className={`h-full rounded-r ${x.fix >= 0.7 ? "bg-emerald-500" : x.fix >= 0.6 ? "bg-sky-500" : "bg-amber-500"}`} style={{ width: `${x.fix * 100}%` }} /></div>
                      <span className="w-20 shrink-0 text-right text-slate-700">{pct(x.fix)} <span className="text-slate-400">({x.n})</span></span>
                    </div>
                  ))}
                  {!t.types.length && <p className="text-xs text-slate-400">No data.</p>}
                </div>
                {t.brands.length > 0 && (
                  <>
                    <div className="mt-4 text-xs font-semibold text-slate-700">Most repaired brands</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">{t.brands.map((b) => <span key={b.brand} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{b.brand} · {b.n} · {pct(b.fix)}</span>)}</div>
                  </>
                )}
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-700">This week&apos;s availability (HR roster + planned jobs)</div>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {t.week.map((d) => (
                      <div key={d.date} className="text-center">
                        <div className="text-[11px] font-medium text-slate-600">{DAY(d.date)}</div>
                        {d.status !== "travail" ? (
                          <div className="mt-1 grid h-[132px] place-items-center rounded-lg bg-slate-100 text-[11px] font-medium text-slate-500">{STATUS_FR[d.status] ?? d.status}</div>
                        ) : (
                          <div className="mt-1 space-y-1">
                            {d.slots.map((z) => (
                              <div key={z.slot} title={z.what ?? "free"} className={`truncate rounded-md px-1 py-1.5 text-[10px] ${z.live ? "bg-sky-600 text-white" : z.busy ? "bg-slate-200 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>
                                {z.slot.slice(0, 5)} {z.busy ? "pris" : "libre"}
                              </div>
                            ))}
                          </div>
                        )}
                        {d.oncall && <div className="mt-1 text-[10px] text-violet-700">on call</div>}
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400"><span className="text-emerald-700">■</span> free · <span className="text-slate-500">■</span> busy · <span className="text-sky-600">■</span> placed by dispatch</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><Languages size={13} /> Languages spoken</div>
                  <p className="mt-0.5 text-[11px] text-slate-400">Not in the files: ticked by the planner. Dispatch uses it.</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {LANGS.map(([code, label]) => {
                      const cur = langEdit[t.id] ?? t.languages;
                      const on = cur.includes(code);
                      return <button key={code} onClick={() => setLangEdit((e) => ({ ...e, [t.id]: on ? cur.filter((c) => c !== code) : [...cur, code] }))} className={`rounded-full border px-2.5 py-1 text-[11px] ${on ? "border-sky-600 bg-sky-600 text-white" : "border-slate-200 text-slate-600"}`}>{label}</button>;
                    })}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button disabled={saving || !langEdit[t.id]} onClick={() => saveLangs(t.id, langEdit[t.id])} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs text-white disabled:opacity-40">{saving ? "…" : "Save"}</button>
                    {t.languages_by && <span className="text-[10px] text-slate-400">Entered by {t.languages_by}</span>}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-700">Van · {t.van.refs} parts</div>
                  {t.van.missing.length ? (
                    <ul className="mt-2 space-y-1">{t.van.missing.map((m) => <li key={m.ref} className="flex justify-between gap-2 text-[11px]"><span className="text-slate-600">{en(m.label)} <span className="text-slate-400">({m.ref})</span></span><span className="shrink-0 text-amber-700">{m.have}/{m.target}</span></li>)}</ul>
                  ) : <p className="mt-1 text-[11px] text-slate-500">Kit complete.</p>}
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-400">Sources: {data.source}. No refrigerant-handling certification is in the data, so none is invented here.</p>
          </main>
        )}
      </div>
      )}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-pressed={on} className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${on ? "bg-sky-600 text-white shadow-sm" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{children}</button>;
}

function Kpi({ v, l }: { v: string; l: string }) {
  return <div className="border-l-4 border-sky-400 pl-3"><div className="text-2xl font-semibold tabular-nums text-slate-900">{v}</div><div className="text-xs leading-tight text-slate-500">{l}</div></div>;
}
function Dark({ v, l, icon }: { v: string; l: string; icon: React.ReactNode }) {
  return <div className="rounded-lg bg-white/10 p-2"><div className="flex items-center gap-1 text-sm font-semibold">{icon} {v}</div><div className="text-[10px] leading-tight text-slate-300">{l}</div></div>;
}
