"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, Loader2, MapPin, Mic, Pencil, Phone, Snowflake, Truck, Wrench } from "lucide-react";
import { Silk, Wave } from "@/components/fx";
import { Logo } from "@/components/Logo";
import { Call } from "@/components/Call";
import { Voice } from "@/components/Voice";
import { post, usePoll } from "@/lib/useApi";
import type { Job } from "@/lib/store";

const EXAMPLES = [
  { text: "Hello, this is Comptoir de Jeanne in Lyon. The kitchen cold room has stopped cooling since this morning, it is 9 degrees inside, and we have all the meat for tonight.", send: "Bonjour, ici le Comptoir de Jeanne à Lyon, notre chambre froide en cuisine ne refroidit plus depuis ce matin, il fait 9 degrés dedans, on a toute la viande pour ce soir." },
  { text: "Hello, this is Pizzeria Fratelli, Paris 15th. The ice machine is making a strange noise and producing less ice, not urgent.", send: "Bonjour c'est Pizzeria Fratelli Paris 15e, la machine à glaçons fait un bruit bizarre et produit moins de glace, pas urgent." },
];

type Coverage = { tier: string | null; response_promise: string; coverage: string; proposed_slot: string };
type Req = { summary: string; machine_hint: string; symptom: string; priority: string };

export default function ClientPage() {
  const [id, setId] = useState<string | null>(null);
  const [mode, setMode] = useState<"choose" | "call" | "note">("choose");
  const job = usePoll<Job>(id ? `/api/jobs/${id}` : null, 1000);
  const [acting, setActing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // a confirmed request can be followed later from the same link (?suivi=REQ-...)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("suivi");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a followed request from the link
    if (q) setId(q);
  }, []);
  useEffect(() => {
    if (job?.status === "dispatched" && id) window.history.replaceState(null, "", `?suivi=${id}`);
  }, [job?.status, id]);

  async function send(text: string) {
    const r = await post<{ id: string }>("/api/voice", { kind: "client_request", transcript: text });
    setId(r.id);
  }
  async function act(action: "confirm" | "modify") {
    if (!id) return;
    setActing(true);
    setErr(null);
    try {
      const r = await fetch(`/api/jobs/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      if (!r.ok) {
        const e = (await r.json().catch(() => ({}))) as { error?: string };
        setErr(r.status === 404 ? "This request no longer exists (demo reset). Send your message again." : e.error === "not awaiting client" ? "One moment, the summary is being finalised… try again." : "Could not send. Try again.");
        if (r.status === 404) setId(null);
      } else if (action === "modify") { setId(null); setMode("choose"); }
    } catch {
      setErr("No network. Try again.");
    }
    setActing(false);
  }

  const req = job?.objects?.Request as Req | undefined;
  const cov = job?.objects?.Coverage as Coverage | undefined;
  const visit = job?.objects?.VisitStatus as { found: boolean; answer: string; follow_link?: string } | undefined;

  const started = !!id || mode !== "choose";
  return (
    <div className="relative min-h-dvh overflow-hidden bg-white">
      <div aria-hidden className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${started ? "opacity-40" : "opacity-100"}`}><Silk /></div>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[3.5%] hidden w-px bg-hair lg:block" />
      <div className="relative mx-auto grid min-h-dvh max-w-[1560px] gap-8 px-5 py-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-14 lg:px-[6%] lg:py-10">
        <main className="flex min-w-0 flex-col">
          <header className="dk-in flex items-center justify-between">
            <Logo size="sm" dark={false} />
            <span className="hidden items-center gap-2 rounded-full border border-hair bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 backdrop-blur sm:flex"><span className="ping-soft h-2 w-2 rounded-full bg-emerald-500" /> 24/7 assistance · voice message</span>
          </header>

          {!id && mode === "choose" && (
            <div className="flex flex-1 flex-col justify-center py-8 lg:py-10">
              <div className="dk-in" style={{ animationDelay: "80ms" }}>
                <p className="text-sm font-medium text-slate-900">Brévane Froid &amp; Cuisine <span className="ml-1.5 text-slate-500">Paris · Lyon</span></p>
                <h1 className="mt-5 max-w-3xl text-[2.2rem] font-medium leading-[1.08] tracking-[-0.035em] text-[#1c1b4b] sm:text-5xl lg:text-[3.3rem]">
                  Something stopped cooling? <span className="tone-soft">Tell us in your own words. We send the right technician and you follow them live.</span>
                </h1>
              </div>
              <div className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
                <button type="button" onClick={() => setMode("call")} className="dk-in group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#2b86d4] via-[#5a4ee6] to-[#8f5cf0] p-6 text-left text-white shadow-[0_24px_50px_-20px_rgba(90,78,230,.75)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-20px_rgba(90,78,230,.85)] active:scale-[.98]" style={{ animationDelay: "200ms" }}>
                  <span className="relative grid h-14 w-14 place-items-center rounded-2xl bg-white/20 backdrop-blur"><Phone size={26} /><span className="ping-soft absolute inset-0 rounded-2xl" /></span>
                  <span className="mt-6 block text-2xl font-medium tracking-tight">Call assistance</span>
                  <span className="mt-1 block text-[15px] text-white/80">An assistant asks you a few questions, by voice</span>
                  <Wave className="mt-5 opacity-80 [&_span]:from-white [&_span]:to-white/60" bars={22} />
                  <ArrowRight size={20} className="absolute right-5 top-6 transition-transform group-hover:translate-x-1" />
                </button>
                <button type="button" onClick={() => setMode("note")} className="dk-in group relative overflow-hidden rounded-2xl border border-hair bg-white/90 p-6 text-left backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-sky-300 hover:shadow-[0_24px_50px_-24px_rgba(60,51,163,.4)] active:scale-[.98]" style={{ animationDelay: "300ms" }}>
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-400/20 text-sky-700"><Mic size={26} /></span>
                  <span className="mt-6 block text-2xl font-medium tracking-tight text-slate-900">Leave a voice message</span>
                  <span className="mt-1 block text-[15px] text-slate-500">Describe the breakdown in one go</span>
                  <span className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-sky-700">Start <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" /></span>
                </button>
              </div>
              <div className="dk-in mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm text-slate-500" style={{ animationDelay: "420ms" }}>
                {["Your data is masked before any AI", "No technician is sent before you confirm", "Premium clients: 4-hour response"].map((t) => <span key={t} className="flex items-center gap-2"><Check size={14} className="text-sky-600" />{t}</span>)}
              </div>
            </div>
          )}

          {!id && mode === "call" && (
            <div className="dk-in mt-4 flex-1 overflow-hidden rounded-3xl shadow-[0_30px_80px_-30px_rgba(60,51,163,.6)]">
              <Call onDone={(jid) => { setId(jid); setMode("choose"); }} onHangUp={() => setMode("choose")} />
            </div>
          )}

          {!id && mode === "note" && (
            <div className="dk-in mx-auto mt-6 flex w-full max-w-3xl flex-1 flex-col justify-center py-6">
              <h2 className="text-4xl font-medium tracking-[-0.03em] text-[#1c1b4b] sm:text-5xl">What is happening? <span className="tone-soft">Which appliance, since when.</span></h2>
              <div className="mt-8 rounded-3xl border border-hair bg-white/90 p-5 shadow-[0_30px_70px_-34px_rgba(60,51,163,.45)] backdrop-blur sm:p-8">
                <Voice onSend={send} examples={EXAMPLES} label="Describe the problem: which appliance, what is happening" />
              </div>
              <button type="button" onClick={() => setMode("choose")} className="mt-5 self-start text-sm font-medium text-slate-500 hover:text-sky-700">← Back</button>
            </div>
          )}

          {id && (
            <div className="mx-auto mt-6 w-full max-w-3xl flex-1 space-y-4 py-4">
              <Bubble>Hello 👋 Describe your problem in a voice message. We send you a summary to confirm before any technician is sent.</Bubble>

              {job && !job.call && <Bubble me><span className="whitespace-pre-line">{job.transcript}</span></Bubble>}
              {job?.call?.map((t, i) => <Bubble key={i} me={t.who === "client"}>{t.who === "ai" ? "🤖 " : ""}{t.text}</Bubble>)}

              {visit && (
                <Bubble>
                  <div className="font-semibold">Your visit</div>
                  <div className="mt-1 text-[15px] text-slate-800">{visit.answer}</div>
                  {visit.found && <div className="mt-2 text-[11px] text-slate-400">Read from the planning, not written by the AI.</div>}
                  {visit.follow_link && <a href={visit.follow_link} className="mt-2 block text-xs text-sky-700 underline">Follow it live</a>}
                </Bubble>
              )}
              {job && !cov && !visit && job.status !== "failed" && (
                <Bubble><span className="flex items-center gap-3 text-slate-500"><Wave bars={14} className="!h-6" /> Analysing your request…</span></Bubble>
              )}
              {job?.status === "failed" && <Bubble>Sorry, something went wrong. An advisor will call you back.</Bubble>}

              {req && cov && (
                <Bubble wide>
                  <div className="flex items-center justify-between"><span className="text-lg font-semibold text-slate-900">Summary of your request</span><span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700">Please check</span></div>
                  <div className="mt-4 divide-y divide-slate-100 text-[15px]">
                    <Row k="Client" v={job?.clientName ?? "to be confirmed"} />
                    <Row k="Equipment" v={req.machine_hint} />
                    <Row k="Problem" v={req.symptom} />
                    <Row k="Urgency" v={req.priority === "P1" ? "🔴 Urgent (P1)" : req.priority === "P2" ? "🟠 P2" : "🟢 P3"} />
                    <Row k="Contract" v={cov.tier ? `${cov.tier}: ${cov.coverage}` : cov.coverage} />
                    <Row k="Guaranteed response" v={cov.response_promise} />
                    {(() => { const a = job?.objects?.Assignment as Asg | undefined; return <Row k={a ? "Slot" : "Proposed slot"} v={a ? `${new Date(a.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric" })}, ${a.slot.replace("-", "–")}` : cov.proposed_slot} />; })()}
                  </div>
                  {(job?.status === "awaiting_client" || job?.status === "processing") && (
                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <button type="button" disabled={acting} onClick={() => act("modify")} className="flex min-h-12 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-3 text-[15px] font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[.98]"><Pencil size={15} /> Change</button>
                      <button type="button" disabled={acting} onClick={() => act("confirm")} className="flex min-h-12 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2b86d4] to-[#5a4ee6] py-3 text-[15px] font-semibold text-white shadow-[0_12px_28px_-12px_rgba(90,78,230,.8)] transition hover:brightness-110 active:scale-[.98] disabled:opacity-60">{acting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Confirm</button>
                    </div>
                  )}
                  {err && <div className="mt-2 text-xs text-red-600">{err}</div>}
                </Bubble>
              )}
              {job?.status === "confirmed" && <Bubble>✅ Confirmed. An advisor will assign a technician and call you back.</Bubble>}
              {job?.status === "dispatched" && <Tracker job={job} />}
              {job?.status === "dispatched" && (
                <div className="text-center"><button type="button" onClick={() => { setId(null); setMode("choose"); window.history.replaceState(null, "", "/client"); }} className="text-sm font-medium text-sky-700 hover:underline">New request</button></div>
              )}
            </div>
          )}
        </main>
        <Side job={job} />
      </div>
    </div>
  );
}

/** Desktop only: what happens to the request, step by step, live. */
function Side({ job }: { job: Job | null }) {
  const st = (k: string) => job?.steps.find((s) => s.key === k)?.status;
  const steps: [string, string, boolean][] = [
    ["You describe the breakdown", "By voice, call or message", !!job],
    ["Your data is protected", "Names and phones masked before any AI", st("redact") === "done"],
    ["Your request is understood", "Equipment, symptom, urgency", st("understand") === "done"],
    ["Your contract is checked", "Coverage, guaranteed response, slot", st("contract") === "done"],
    ["You confirm", "No technician is sent before that", job?.status === "dispatched" || job?.status === "confirmed"],
    ["The right technician is chosen", "Skill, branch, attendance, schedule", !!job?.objects?.Assignment],
    ["You track them live", "On the way, arrived, done: no need to call", ((job?.objects?.Assignment as Asg | undefined)?.tracking.length ?? 0) > 1],
  ];
  const doneN = steps.filter((x) => x[2]).length;
  return (
    <aside className="hidden lg:flex lg:flex-col lg:justify-center">
      <div className="dk-slide rounded-2xl border border-hair bg-white/85 p-6 shadow-[0_30px_70px_-36px_rgba(60,51,163,.5)] backdrop-blur-md">
        <div className="flex items-center justify-between"><span className="text-base font-semibold text-slate-900">Your request, step by step</span><span className="text-xs font-medium tabular-nums text-sky-700">{doneN}/{steps.length}</span></div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="grad-bar h-full rounded-full transition-all duration-700" style={{ width: `${(doneN / steps.length) * 100}%` }} /></div>
        <ol className="relative mt-5 space-y-4">
          <span aria-hidden className="absolute bottom-3 left-[13px] top-3 w-px bg-slate-200" />
          {steps.map(([t, d, ok], i) => (
            <li key={t} className="relative flex gap-3.5">
              <span className={`relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-all duration-500 ${ok ? "pop bg-gradient-to-br from-[#45a6f2] to-[#5a4ee6] text-white shadow-md shadow-sky-600/30" : "border border-slate-200 bg-white text-slate-400"}`}>{ok ? <Check size={14} /> : i + 1}</span>
              <span><span className={`block text-[15px] transition-colors ${ok ? "font-medium text-slate-900" : "text-slate-600"}`}>{t}</span><span className="block text-xs text-slate-400">{d}</span></span>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-4 rounded-2xl border border-hair bg-white/85 p-5 text-sm text-slate-500 backdrop-blur-md">
        <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-900"><Snowflake size={15} className="text-sky-600" /> Cold emergency?</div>
        If stock is at risk, say so: the request goes to P1 priority. Premium clients have a guaranteed 4-hour response.
      </div>
    </aside>
  );
}

type Asg = { tech_name: string; date: string; slot: string; tracking: { state: string; at: string }[] };
const STAGES: [string, string, React.ReactNode][] = [
  ["assigned", "Technician assigned", <Check key="a" size={14} />],
  ["en_route", "On the way to you", <Truck key="b" size={14} />],
  ["arrived", "Arrived on site", <MapPin key="c" size={14} />],
  ["done", "Job finished", <Wrench key="d" size={14} />],
];
/** "Où est mon technicien ?" — 19k calls a year asked this. The page updates itself as the technician taps their phone. */
function Tracker({ job }: { job: Job }) {
  const a = job.objects?.Assignment as Asg | undefined;
  if (!a) return <Bubble><span className="flex items-center gap-2 text-slate-500"><Loader2 size={14} className="animate-spin" /> Finding an available technician…</span></Bubble>;
  const [first, last] = a.tech_name.split(" ");
  const at = (st: string) => a.tracking.find((t) => t.state === st)?.at;
  const cur = STAGES.findIndex(([k]) => k === a.tracking[a.tracking.length - 1].state);
  const day = new Date(a.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <Bubble wide>
      <div className="text-lg font-semibold text-slate-900">Tracking your job</div>
      <div className="mt-1 text-[13px] text-slate-600"><b>{first} {last?.[0]}.</b> · {day} · {a.slot.replace("-", "–")}</div>
      <ol className="mt-3 space-y-2.5">
        {STAGES.map(([k, label, icon], i) => (
          <li key={k} className="flex items-center gap-2.5">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-all duration-500 ${i <= cur ? "pop bg-gradient-to-br from-[#45a6f2] to-[#5a4ee6] text-white shadow-md shadow-sky-600/30" : "bg-slate-100 text-slate-400"} ${i === cur + 1 ? "ping-soft" : ""}`}>{icon}</span>
            <span className={`text-[15px] ${i <= cur ? "font-medium text-slate-900" : "text-slate-400"}`}>{label}</span>
            {at(k) && <span className="ml-auto text-[11px] text-slate-400">{new Date(at(k)!).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</span>}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] text-slate-400">No need to call: this page updates itself. Keep this link to follow your request.</p>
    </Bubble>
  );
}

function Bubble({ children, me = false, wide = false }: { children: React.ReactNode; me?: boolean; wide?: boolean }) {
  return (
    <div className={`type-in flex ${me ? "justify-end" : ""}`}>
      <div className={`${wide ? "w-full" : "max-w-[88%]"} rounded-2xl px-5 py-3.5 text-base leading-relaxed ${me ? "rounded-tr-md bg-gradient-to-br from-[#2b86d4] to-[#5a4ee6] text-white shadow-[0_14px_30px_-16px_rgba(90,78,230,.8)]" : "rounded-tl-md border border-hair bg-white/95 text-slate-800 shadow-[0_10px_30px_-22px_rgba(60,51,163,.4)]"}`}>{children}</div>
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex gap-3 py-2.5"><span className="w-40 shrink-0 text-slate-500">{k}</span><span className="font-medium text-slate-900">{v}</span></div>
);
