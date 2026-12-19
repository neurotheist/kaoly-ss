"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, MapPin, Mic, Pencil, Phone, Snowflake, Truck, Wrench } from "lucide-react";
import { Call } from "@/components/Call";
import { Voice } from "@/components/Voice";
import { post, usePoll } from "@/lib/useApi";
import type { Job } from "@/lib/store";

const EXAMPLES = [
  "Bonjour, ici le Comptoir de Jeanne à Lyon, notre chambre froide en cuisine ne refroidit plus depuis ce matin, il fait 9 degrés dedans, on a toute la viande pour ce soir.",
  "Bonjour c'est Pizzeria Fratelli Paris 15e, la machine à glaçons fait un bruit bizarre et produit moins de glace, pas urgent.",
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

  return (
    <div className="min-h-dvh bg-[#e8eff5] lg:bg-slate-100 lg:py-8">
      <div className="mx-auto max-w-md lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6 lg:px-6">
      <div className="lg:overflow-hidden lg:rounded-2xl lg:bg-[#e8eff5] lg:shadow-xl">
        <div className="flex items-center gap-3 bg-[#0f2a40] px-4 py-3 text-white">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15"><Snowflake size={18} /></span>
          <div>
            <div className="text-sm font-semibold">Brévane Froid & Cuisine</div>
            <div className="text-xs text-white/70">24/7 assistance · voice message</div>
          </div>
        </div>

        {!id && mode === "call" ? (
          <Call onDone={(jid) => { setId(jid); setMode("choose"); }} onHangUp={() => setMode("choose")} />
        ) : (
        <div className="space-y-3 px-4 py-5">
          <Bubble>Hello 👋 Describe your problem in a voice message. We send you a summary to confirm before any technician is sent.</Bubble>

          {job && !job.call && <Bubble me><span className="whitespace-pre-line">{job.transcript}</span></Bubble>}
          {job?.call?.map((t, i) => <Bubble key={i} me={t.who === "client"}>{t.who === "ai" ? "🤖 " : ""}{t.text}</Bubble>)}

          {visit && (
            <Bubble>
              <div className="font-semibold">Your visit</div>
              <div className="mt-1 text-[13px] text-slate-800">{visit.answer}</div>
              {visit.found && <div className="mt-2 text-[11px] text-slate-400">Read from the planning, not written by the AI.</div>}
              {visit.follow_link && <a href={visit.follow_link} className="mt-2 block text-xs text-[#1b9fb8] underline">Follow it live</a>}
            </Bubble>
          )}
          {job && !cov && !visit && job.status !== "failed" && (
            <Bubble><span className="flex items-center gap-2 text-slate-500"><Loader2 size={14} className="animate-spin" /> Analysing your request…</span></Bubble>
          )}
          {job?.status === "failed" && <Bubble>Sorry, something went wrong. An advisor will call you back.</Bubble>}

          {req && cov && (
            <Bubble>
              <div className="font-semibold">Summary of your request</div>
              <div className="mt-2 space-y-1 text-[13px]">
                <Row k="Client" v={job?.clientName ?? "to be confirmed"} />
                <Row k="Equipment" v={req.machine_hint} />
                <Row k="Problem" v={req.symptom} />
                <Row k="Urgency" v={req.priority === "P1" ? "🔴 Urgent (P1)" : req.priority === "P2" ? "🟠 P2" : "🟢 P3"} />
                <Row k="Contract" v={cov.tier ? `${cov.tier}: ${cov.coverage}` : cov.coverage} />
                <Row k="Guaranteed response" v={cov.response_promise} />
                {(() => { const a = job?.objects?.Assignment as Asg | undefined; return <Row k={a ? "Slot" : "Proposed slot"} v={a ? `${new Date(a.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric" })}, ${a.slot.replace("-", "–")}` : cov.proposed_slot} />; })()}
              </div>
              {(job?.status === "awaiting_client" || job?.status === "processing") && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" disabled={acting} onClick={() => act("modify")} className="flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-lg border border-slate-300 py-2.5 text-sm"><Pencil size={14} /> Change</button>
                  <button type="button" disabled={acting} onClick={() => act("confirm")} className="flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-lg bg-[#1b9fb8] py-2.5 text-sm font-semibold text-white disabled:opacity-60">{acting ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Confirm</button>
                </div>
              )}
              {err && <div className="mt-2 text-xs text-red-600">{err}</div>}
            </Bubble>
          )}
          {job?.status === "confirmed" && <Bubble>✅ Confirmed. An advisor will assign a technician and call you back.</Bubble>}
          {job?.status === "dispatched" && <Tracker job={job} />}
          {job?.status === "dispatched" && (
            <div className="text-center"><button type="button" onClick={() => { setId(null); setMode("choose"); window.history.replaceState(null, "", "/client"); }} className="text-xs text-slate-500 underline">New request</button></div>
          )}
        </div>
        )}

        {!id && mode === "choose" && (
          <div className="grid gap-3 px-4 pb-10">
            <button type="button" onClick={() => setMode("call")} className="flex items-center gap-3 rounded-2xl bg-[#0f2a40] p-4 text-left text-white shadow">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-white/15"><Phone size={20} /></span>
              <span><span className="block font-semibold">Call assistance</span><span className="block text-xs text-white/75">An assistant asks you a few questions, by voice</span></span>
            </button>
            <button type="button" onClick={() => setMode("note")} className="flex items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-600"><Mic size={20} /></span>
              <span><span className="block font-semibold text-slate-800">Leave a voice message</span><span className="block text-xs text-slate-500">Describe the breakdown in one go</span></span>
            </button>
          </div>
        )}
        {!id && mode === "note" && (
          <div className="px-4 pb-10">
            <Voice onSend={send} examples={EXAMPLES} label="Describe the problem: which appliance, what is happening" />
          </div>
        )}
      </div>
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
  return (
    <aside className="hidden lg:block">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="text-sm font-semibold text-slate-800">Your request, step by step</div>
        <ol className="mt-4 space-y-3">
          {steps.map(([t, d, ok], i) => (
            <li key={t} className="flex gap-3">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${ok ? "bg-[#1b9fb8] text-white" : "bg-slate-100 text-slate-500"}`}>{ok ? <Check size={14} /> : i + 1}</span>
              <span><span className={`block text-sm ${ok ? "font-medium text-slate-800" : "text-slate-600"}`}>{t}</span><span className="block text-xs text-slate-400">{d}</span></span>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-4 rounded-2xl bg-white p-5 text-xs text-slate-500 shadow-sm">
        <div className="mb-1 text-sm font-semibold text-slate-800">Cold emergency?</div>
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
    <Bubble>
      <div className="font-semibold">Tracking your job</div>
      <div className="mt-1 text-[13px] text-slate-600"><b>{first} {last?.[0]}.</b> · {day} · {a.slot.replace("-", "–")}</div>
      <ol className="mt-3 space-y-2.5">
        {STAGES.map(([k, label, icon], i) => (
          <li key={k} className="flex items-center gap-2.5">
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${i <= cur ? "bg-[#1b9fb8] text-white" : "bg-slate-100 text-slate-400"} ${i === cur + 1 ? "ring-2 ring-[#1b9fb8]/30" : ""}`}>{icon}</span>
            <span className={`text-[13px] ${i <= cur ? "font-medium text-slate-800" : "text-slate-400"}`}>{label}</span>
            {at(k) && <span className="ml-auto text-[11px] text-slate-400">{new Date(at(k)!).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</span>}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] text-slate-400">No need to call: this page updates itself. Keep this link to follow your request.</p>
    </Bubble>
  );
}

function Bubble({ children, me = false }: { children: React.ReactNode; me?: boolean }) {
  return (
    <div className={`flex ${me ? "justify-end" : ""}`}>
      <div className={`max-w-[88%] rounded-xl px-3 py-2 lg:max-w-[75%] text-sm shadow-sm ${me ? "rounded-tr-none bg-[#d3f3f8]" : "rounded-tl-none bg-white"}`}>{children}</div>
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex gap-2"><span className="w-28 shrink-0 text-slate-500">{k}</span><span className="text-slate-800">{v}</span></div>
);
