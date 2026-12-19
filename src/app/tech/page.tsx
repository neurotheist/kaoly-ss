"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Clock, History, Loader2, MapPin, Package, Snowflake } from "lucide-react";
import { Voice } from "@/components/Voice";
import { post, usePoll } from "@/lib/useApi";
import type { Job } from "@/lib/store";
import { en } from "@/lib/en";
import { MachineIcon } from "@/components/MachineIcon";
import { NeedRole } from "@/components/Role";

type Sched = {
  id: string; date: string; slot: string; branch: string; client_id?: string; payment_first?: boolean; client_name: string; client_address: string | null; client_sources: string[];
  type: string; priority: string; tech_id: string; status: string; awaiting_part: string | null; note: string | null;
  machine: { type: string; location: string; brand: string; model: string; refrigerant: string | null; installed: string | null; breakdowns: number; returns: number } | null;
  history: string[];
  live?: { tracking: { state: string; at: string }[]; reasons: string[] };
};
type VanKit = { add: { ref: string; label: string; returns_caused: number; per_month: number }[]; kit_refs: number; remove_count: number };
type Meta = { techs: { id: string; name: string; branch: string; jobs: number }[]; schedule: (Sched & { awaiting_part_label?: string | null })[]; vanKit: VanKit };

const TYPE_FR: Record<string, string> = { breakdown: "Breakdown", return: "Return visit", preventive: "Preventive", leak_check: "Leak check" };
const EXAMPLES = [
  { text: "So, positive cold room in the kitchen: the evaporator fan was dead, I replaced it, I checked the pressures, it cools fine again, 1h20 on site.", send: "Bon alors chambre froide positive en cuisine, le ventilateur de l'évaporateur était HS, je l'ai remplacé, j'ai fait le contrôle des pressions, ça refroidit bien, 1h20 sur place." },
  { text: "Refrigerated display case at the counter: I changed the start capacitor, a thermostat must be ordered to finish, I spent 45 minutes.", send: "Vitrine réfrigérée au comptoir, j'ai changé le condensateur de démarrage, il faut commander un thermostat pour finir, j'ai passé 45 minutes." },
];

export default function TechPage() {
  const meta = usePoll<Meta>("/api/meta", 15000);
  const [techId, setTechId] = useState<string>("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [selDay, setSelDay] = useState<string | null>(null);
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const [van, setVan] = useState(false);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const liveJobs = usePoll<Job[]>(van ? "/api/jobs" : null, 3000);

  const techs = meta?.techs ?? [];
  const tech = techs.find((t) => t.id === techId) ?? techs[0];
  useEffect(() => {
    const saved = localStorage.getItem("tech");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore last technician
    if (saved) setTechId(saved);
    setDoneIds(JSON.parse(localStorage.getItem("doneJobs") ?? "[]"));
  }, []);

  const jobs = useMemo(() => (meta?.schedule ?? []).filter((j) => j.tech_id === tech?.id).sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot)), [meta, tech]);
  const job = jobs.find((j) => j.id === jobId);
  const live = usePoll<Job>(sent ? `/api/jobs/${sent}` : null, 1200);

  const [moving, setMoving] = useState(false);
  const [trk, setTrk] = useState<Record<string, string>>({});
  async function advance(id: string, state: string) {
    setMoving(true);
    try { const r = await post<{ error?: string }>(`/api/jobs/${id}`, { action: state }); if (r.error) alert(r.error); else setTrk((t) => ({ ...t, [id]: state })); } catch (e) { alert((e as Error).message); } finally { setMoving(false); }
  }

  async function send(text: string) {
    const r = await post<{ id: string }>("/api/voice", { kind: "tech_report", transcript: text, techId: tech?.id, scheduledId: job?.id });
    setSent(r.id);
    if (job) {
      const next = [...new Set([...doneIds, job.id])];
      setDoneIds(next);
      localStorage.setItem("doneJobs", JSON.stringify(next));
    }
  }

  if (!meta) return <Shell><Loader2 className="mx-auto mt-24 animate-spin text-sky-600" /></Shell>;

  let panel: React.ReactNode = null;
  // ---- after sending
  if (sent) {
    const done = live?.steps.filter((s) => s.status === "done").length ?? 0;
    const total = live?.steps.length ?? 7;
    panel = (
      <>
        <div className="mt-10 text-center">
          <div className={`mx-auto grid h-20 w-20 place-items-center rounded-full ${live?.status === "awaiting_approval" || live?.status === "approved" ? "bg-emerald-500" : "bg-sky-600"} text-white`}>
            {live?.status === "awaiting_approval" || live?.status === "approved" ? <Check size={40} /> : <Loader2 size={36} className="animate-spin" />}
          </div>
          <h2 className="mt-5 text-xl font-semibold">{live?.status === "awaiting_approval" || live?.status === "approved" ? "Report sent ✓" : "Processing…"}</h2>
          <p className="mt-1 text-sm text-slate-500">Job sheet and invoice prepared automatically. Nothing to type.</p>
          <div className="mx-auto mt-6 h-2 w-56 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-sky-600 transition-all" style={{ width: `${(done / total) * 100}%` }} />
          </div>
          {live?.objects?.VisitReport ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 text-left text-sm">
              <div className="mb-1 text-xs font-medium text-slate-400">Client report</div>
              {(live.objects.VisitReport as { report_fr: string }).report_fr}
            </div>
          ) : null}
          <button onClick={() => { setSent(null); setJobId(null); }} className="mt-8 rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white">
            Next job
          </button>
        </div>
      </>
    );
  }

  // ---- job detail + voice
  else if (job) {
    const m = job.machine;
    panel = (
      <>
        <button onClick={() => setJobId(null)} className="mb-3 flex items-center gap-1 text-sm text-slate-500"><ArrowLeft size={16} /> My schedule</button>
        <div className="rounded-2xl bg-slate-900 p-4 text-white">
          <div className="flex items-center gap-2 text-xs text-sky-300"><Clock size={13} /> {job.date} · {job.slot} · {TYPE_FR[job.type] ?? job.type} · {job.priority}</div>
          <h1 className="mt-1 text-lg font-semibold">{job.client_name}</h1>
          <div className="mt-1 flex items-start gap-1 text-xs text-slate-300"><MapPin size={13} className="mt-0.5 shrink-0" /> {job.client_address}</div>
          {job.payment_first && <div className="mt-2 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-100">Payment first: this client pays very late. Urgent breakdown: go. Non-urgent work or a quote: payment or deposit before the visit.</div>}
          {job.client_id && <a href={`/clients?id=${job.client_id}`} className="mt-2 inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-sky-200 hover:bg-white/20">Open client file: all machines and past jobs</a>}
        </div>
        <div className="mt-3 space-y-2 text-sm">
          {m && (
            <Info icon={<MachineIcon type={m.type} size={15} />} title={`${en(m.type)} · ${en(m.location)}`}>
              {m.brand} {m.model} · {m.refrigerant ?? "—"} · installed {m.installed?.slice(0, 4) ?? "?"} · {m.breakdowns} breakdowns / {m.returns} return visits in 2 years
            </Info>
          )}
          {job.live && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3">
              <div className="text-xs font-semibold text-sky-800">New client request, assigned automatically</div>
              <p className="mt-0.5 text-xs text-sky-700">{job.note}</p>
              <p className="mt-1 text-[11px] text-sky-600">Why you: {job.live.reasons.join(" · ")}</p>
              {(() => {
                const cur = trk[job.id] ?? job.live.tracking[job.live.tracking.length - 1]?.state;
                const next = cur === "assigned" ? ["en_route", "Leaving for the client"] : cur === "en_route" ? ["arrived", "I have arrived"] : cur === "arrived" ? ["done", "Job finished"] : null;
                return (
                  <div className="mt-2">
                    <div className="flex gap-1">{["assigned", "en_route", "arrived", "done"].map((st) => { const i = ["assigned", "en_route", "arrived", "done"].indexOf(cur ?? "assigned"); const k = ["assigned", "en_route", "arrived", "done"].indexOf(st); return <div key={st} className={`h-1.5 flex-1 rounded-full ${k <= i ? "bg-sky-600" : "bg-sky-200"}`} />; })}</div>
                    {next ? (
                      <button disabled={moving} onClick={() => advance(job.id, next[0])} className="mt-2 w-full rounded-xl bg-sky-600 py-3 text-sm font-semibold text-white disabled:opacity-50">{moving ? "…" : next[1]}</button>
                    ) : <p className="mt-2 text-center text-xs font-medium text-emerald-700">Done ✓ · the client has been told</p>}
                    <p className="mt-1 text-center text-[11px] text-sky-600">The client sees each step live on their phone.</p>
                  </div>
                );
              })()}
            </div>
          )}
          {job.awaiting_part && <Info icon={<Package size={15} />} title="Part to bring">{job.awaiting_part}</Info>}
          {job.history.length > 0 && (
            <Info icon={<History size={15} />} title="Latest jobs (Paris + Lyon)">
              {job.history.map((h) => <div key={h} className="truncate">{en(h)}</div>)}
            </Info>
          )}
        </div>
        <div className="mt-5">
          <div className="mb-2 text-center text-sm font-medium">Job done? Dictate your report</div>
          <Voice onSend={send} examples={EXAMPLES} label="Say what you did, the parts, and the time spent" />
        </div>
      </>
    );
  }

  // ---- my van: what to load (parts awaited by my jobs + parts I asked for by voice) + the new kit
  else if (van) {
    const awaited = jobs.filter((j) => j.awaiting_part);
    const asked = (liveJobs ?? []).filter((j) => j.techId === tech?.id && j.objects?.VanPick).map((j) => ({ id: j.id, p: j.objects.VanPick as { ref: string; label: string; reason: string }, client: j.clientName }));
    panel = (
      <>
        <button onClick={() => setVan(false)} className="mb-3 flex items-center gap-1 text-sm text-slate-500"><ArrowLeft size={16} /> My schedule</button>
        <h1 className="text-lg font-semibold">Ma camionnette</h1>
        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
          <div className="text-xs font-semibold text-slate-700">To load for my next visits</div>
          {awaited.length + asked.length === 0 && <p className="mt-1 text-xs text-slate-400">Nothing special.</p>}
          <ul className="mt-2 space-y-2">
            {asked.map((a) => <li key={a.id} className="flex items-start gap-2 text-sm"><Package size={15} className="mt-0.5 text-sky-600" /><span><b>{en(a.p.label)}</b> <span className="text-xs text-slate-400">({a.p.ref})</span><br /><span className="text-xs text-slate-500">Requested by voice · {a.client}</span></span></li>)}
            {awaited.map((j) => <li key={j.id} className="flex items-start gap-2 text-sm"><Package size={15} className="mt-0.5 text-amber-600" /><span><b>{en(j.awaiting_part_label ?? j.awaiting_part)}</b> <span className="text-xs text-slate-400">({j.awaiting_part})</span><br /><span className="text-xs text-slate-500">{new Date(j.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })} · {j.client_name}</span></span></li>)}
          </ul>
        </div>
        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
          <div className="text-xs font-semibold text-slate-700">Proposed new kit (current kit dates from 2019)</div>
          <p className="mt-1 text-xs text-slate-500">The parts that most often forced a return visit. To add:</p>
          <ul className="mt-2 space-y-1.5">
            {meta.vanKit.add.slice(0, 8).map((a) => <li key={a.ref} className="flex justify-between gap-2 text-xs"><span className="text-slate-800">{en(a.label)}</span><span className="shrink-0 text-slate-400">{a.returns_caused} return visits</span></li>)}
          </ul>
          <p className="mt-2 text-xs text-slate-500">And {meta.vanKit.remove_count} of the {meta.vanKit.kit_refs} parts in the current kit are used less than once a month: return them to the warehouse.</p>
        </div>
      </>
    );
  }

  if (panel && !wide) return <Shell>{panel}</Shell>;

  // ---- agenda (Google-Calendar-like day view)
  // the working week (Mon to Fri) around the scheduled jobs, empty days included
  const first = jobs.length ? new Date(jobs[0].date + "T12:00:00") : new Date();
  const monday = new Date(first); monday.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 5 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d.toISOString().slice(0, 10); });
  const firstWithJobs = days.find((d) => jobs.some((j) => j.date === d)) ?? days[0];
  const day = days.includes(selDay ?? "") ? selDay! : firstWithJobs;
  const todays = jobs.filter((j) => j.date === day);
  const H0 = 8, H1 = 18, PX = 60; // 08:00 to 18:00, 60 px per hour
  const toH = (t: string) => { const [h, m] = t.split(":").map(Number); return h + m / 60; };
  // place overlapping slots side by side
  const placed = todays.map((j) => { const [a, b] = j.slot.split("-"); return { j, a: toH(a), b: toH(b) }; });
  const cols = placed.map((x, i) => placed.slice(0, i).filter((y) => y.a < x.b && x.a < y.b).length);
  const widths = placed.map((x) => placed.filter((y) => y.a < x.b && x.a < y.b).length);
  // ---- desktop: the whole week as a calendar, the selected job in a side panel
  if (wide) {
    const layout = (list: Sched[]) => {
      const pl = list.map((j) => { const [a, b] = j.slot.split("-"); return { j, a: toH(a), b: toH(b) }; });
      return pl.map((x, i) => ({ ...x, col: pl.slice(0, i).filter((y) => y.a < x.b && x.a < y.b).length, w: pl.filter((y) => y.a < x.b && x.a < y.b).length }));
    };
    const dayLayouts = days.map((d) => layout(jobs.filter((j) => j.date === d)));
    const cols = `56px ${dayLayouts.map((l) => `minmax(0, ${Math.max(1, Math.max(0, ...l.map((x) => x.w)) * 0.9)}fr)`).join(" ")}`;
    return (
      <div className="min-h-dvh bg-white">
        <NeedRole role="technician" does="dictate reports and update job status" />
        <div className="mx-auto flex max-w-[1760px] gap-5 px-6 py-5">
          <main className="min-w-0 flex-1">
            <div className="mb-4 flex items-center gap-4">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-[#45a6f2] to-[#5a4ee6] text-sm font-semibold text-white shadow-lg shadow-sky-600/25">{tech?.name.split(" ").map((w) => w[0]).join("")}</span>
              <div>
                <div className="text-xs text-slate-500">Technician schedule</div>
                <select value={tech?.id} onChange={(e) => { setTechId(e.target.value); localStorage.setItem("tech", e.target.value); setJobId(null); }} className="-ml-1 bg-transparent text-xl font-semibold outline-none">
                  {techs.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.branch})</option>)}
                </select>
              </div>
              <span className="ml-4 text-sm text-slate-500">Week of {new Date(days[0] + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" })} · {jobs.length} jobs</span>
              <button onClick={() => { setVan(true); setJobId(null); setSent(null); }} className="ml-auto flex items-center gap-1.5 rounded-full bg-sky-600 px-4 py-2 text-sm font-medium text-white"><Package size={15} /> My van</button>
            </div>
            <div className="card-x !rounded-2xl overflow-hidden">
              <div className="grid border-b border-slate-200" style={{ gridTemplateColumns: cols }}>
                <div />
                {days.map((d) => {
                  const dt = new Date(d + "T12:00:00");
                  return (
                    <div key={d} className="border-l border-slate-100 py-2 text-center">
                      <div className="text-[11px] uppercase text-slate-500">{dt.toLocaleDateString("en-GB", { weekday: "short" }).replace(".", "")}</div>
                      <div className="text-xl font-semibold text-slate-800">{dt.getDate()}</div>
                    </div>
                  );
                })}
              </div>
              <div className="relative grid" style={{ height: (H1 - H0) * PX + 16, gridTemplateColumns: cols }}>
                <div className="relative">
                  {Array.from({ length: H1 - H0 + 1 }, (_, i) => <span key={i} className="absolute right-2 -mt-2 text-[11px] text-slate-400" style={{ top: 8 + i * PX }}>{String(H0 + i).padStart(2, "0")}:00</span>)}
                </div>
                {days.map((d, di) => (
                  <div key={d} className="relative border-l border-slate-100">
                    {Array.from({ length: H1 - H0 + 1 }, (_, i) => <span key={i} className="absolute left-0 right-0 border-t border-slate-100" style={{ top: 8 + i * PX }} />)}
                    {dayLayouts[di].map(({ j, a, b, col, w }) => {
                      const st = TASK[j.type] ?? TASK.breakdown;
                      const finished = doneIds.includes(j.id);
                      return (
                        <button key={j.id} onClick={() => { setJobId(j.id); setVan(false); setSent(null); }}
                          className={`dk-in absolute overflow-hidden rounded-lg border-l-4 p-1.5 text-left shadow-sm transition hover:z-10 hover:-translate-y-0.5 hover:shadow-lg ${finished ? "border-slate-300 bg-slate-50 opacity-60" : st.cls} ${jobId === j.id ? "ring-2 ring-sky-500" : ""}`}
                          style={{ top: 8 + (a - H0) * PX + 2, height: (b - a) * PX - 4, left: `calc(${(col / w) * 100}% + 3px)`, width: `calc(${100 / w}% - 6px)` }}>
                          <div className="flex items-center gap-1 text-[10px] font-medium opacity-80">{j.slot.replace("-", "–")}{j.live && <span className="rounded bg-sky-600 px-1 text-[9px] font-bold text-white">NEW</span>}{j.priority === "P1" && <span className="rounded bg-[#5a4ee6] px-1 text-[9px] font-bold text-white">URGENT</span>}{finished && <Check size={11} className="text-sky-600" />}</div>
                          <div className="flex items-start gap-1 text-[12px] font-semibold leading-tight"><MachineIcon type={j.machine?.type} size={13} className="mt-px shrink-0" />{st.verb(j)}</div>
                          <div className="truncate text-[11px] opacity-80">{j.client_name}</div>
                          {j.awaiting_part && <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-medium"><Package size={10} className="shrink-0" /> {j.awaiting_part}</div>}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
              {Object.entries(TASK).map(([k, v]) => <span key={k} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-sm ${v.dot}`} />{v.label}</span>)}
            </div>
          </main>
          <aside className={`sticky top-5 h-fit max-h-[calc(100dvh-40px)] shrink-0 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 ${panel ? "dk-slide w-[400px]" : "w-[250px]"}`}>
            {panel ?? (
              <div className="py-10 text-center text-sm text-slate-500">
                <Snowflake className="mx-auto mb-3 text-sky-500" />
                Click a job to see the machine record and dictate your report.
              </div>
            )}
          </aside>
        </div>
      </div>
    );
  }

  return (
    <Shell>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-500">Hello</div>
          <select value={tech?.id} onChange={(e) => { setTechId(e.target.value); localStorage.setItem("tech", e.target.value); }} className="-ml-1 bg-transparent text-lg font-semibold outline-none">
            {techs.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.branch})</option>)}
          </select>
        </div>
        <button onClick={() => setVan(true)} className="flex items-center gap-1 rounded-full bg-sky-600 px-3 py-1.5 text-xs font-medium text-white"><Package size={13} /> My van</button>
      </div>

      {/* day strip */}
      <div className="mb-3 flex gap-1.5 overflow-x-auto">
        {days.map((d) => {
          const dt = new Date(d + "T12:00:00");
          const n = jobs.filter((j) => j.date === d).length;
          return (
            <button key={d} onClick={() => setSelDay(d)} className={`flex min-w-14 flex-1 flex-col items-center rounded-2xl px-3 py-2 ${d === day ? "bg-sky-600 text-white" : "bg-white text-slate-600"}`}>
              <span className="text-[11px] uppercase">{dt.toLocaleDateString("en-GB", { weekday: "short" }).replace(".", "")}</span>
              <span className="text-lg font-semibold leading-tight">{dt.getDate()}</span>
              <span className={`mt-0.5 h-1.5 w-1.5 rounded-full ${n ? (d === day ? "bg-white" : "bg-sky-500") : "bg-transparent"}`} />
            </button>
          );
        })}
      </div>
      <div className="mb-2 text-sm font-semibold capitalize text-slate-700">{day ? new Date(day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : ""}</div>

      {/* time grid */}
      <div className="relative rounded-2xl border border-slate-200 bg-white" style={{ height: (H1 - H0) * PX + 16 }}>
        {Array.from({ length: H1 - H0 + 1 }, (_, i) => (
          <div key={i} className="absolute left-0 right-0 flex items-start" style={{ top: 8 + i * PX }}>
            <span className="-mt-2 w-12 pr-2 text-right text-[11px] text-slate-400">{String(H0 + i).padStart(2, "0")}:00</span>
            <span className="flex-1 border-t border-slate-100" />
          </div>
        ))}
        {placed.map(({ j, a, b }, i) => {
          const st = TASK[j.type] ?? TASK.breakdown;
          const finished = doneIds.includes(j.id);
          return (
            <button key={j.id} onClick={() => setJobId(j.id)}
              className={`absolute overflow-hidden rounded-xl border-l-4 p-2 text-left shadow-sm transition active:scale-[0.98] ${finished ? "border-slate-300 bg-slate-50 opacity-60" : st.cls}`}
              style={{ top: 8 + (a - H0) * PX + 2, height: (b - a) * PX - 4, left: `calc(3.25rem + (100% - 3.75rem) * ${cols[i] / widths[i]})`, width: `calc((100% - 3.75rem) / ${widths[i]} - 4px)` }}>
              <div className="flex items-center gap-1 text-[11px] font-medium opacity-80">
                {j.slot.replace("-", " – ")}
                {j.live && <span className="rounded bg-sky-600 px-1 text-[10px] font-bold text-white">NEW</span>}{j.priority === "P1" && <span className="rounded bg-[#5a4ee6] px-1 text-[10px] font-bold text-white">URGENT</span>}
                {finished && <Check size={12} className="text-sky-600" />}
              </div>
              <div className="mt-0.5 flex items-start gap-1 text-[13px] font-semibold leading-tight"><MachineIcon type={j.machine?.type} size={14} className="mt-px shrink-0" />{st.verb(j)}</div>
              <div className="mt-0.5 truncate text-[11px] opacity-80">{j.client_name}</div>
              {j.awaiting_part && <div className="mt-1 flex items-center gap-1 truncate text-[11px] font-medium"><Package size={11} className="shrink-0" /> {j.awaiting_part}</div>}
            </button>
          );
        })}
        {todays.length === 0 && <div className="absolute inset-0 grid place-items-center text-sm text-slate-400">No jobs this day</div>}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
        {Object.entries(TASK).map(([k, v]) => <span key={k} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-sm ${v.dot}`} />{v.label}</span>)}
      </div>
    </Shell>
  );
}

const TASK: Record<string, { label: string; cls: string; dot: string; verb: (j: Sched) => string }> = {
  breakdown: { label: "Breakdown", cls: "border-blue-600 bg-blue-50 text-blue-950", dot: "bg-blue-600", verb: (j) => `Repair: ${en(j.machine?.type).toLowerCase() || (j.live && j.note ? j.note.toLowerCase() : "equipment")}` },
  return: { label: "Return with part", cls: "border-violet-500 bg-violet-50 text-violet-950", dot: "bg-violet-500", verb: (j) => `Come back to finish: ${en(j.machine?.type).toLowerCase() || "equipment"}` },
  preventive: { label: "Preventive maintenance", cls: "border-sky-400 bg-sky-50 text-sky-900", dot: "bg-sky-400", verb: (j) => `Maintenance: ${en(j.machine?.type).toLowerCase() || "equipment"}` },
  leak_check: { label: "Leak check", cls: "border-indigo-500 bg-indigo-50 text-indigo-900", dot: "bg-indigo-500", verb: () => "Leak check" },
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-white">
      <NeedRole role="technician" does="dictate reports and update job status" />
      <div className="mx-auto max-w-md px-4 pt-4 pb-10">
        {children}
      </div>
    </div>
  );
}

function Info({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><span className="text-sky-600">{icon}</span>{title}</div>
      <div className="mt-1 text-xs text-slate-500">{children}</div>
    </div>
  );
}
