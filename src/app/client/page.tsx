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
        setErr(r.status === 404 ? "Cette demande n'existe plus (démo réinitialisée). Renvoyez votre message." : e.error === "not awaiting client" ? "Un instant, le récapitulatif se finalise… réessayez." : "Impossible d'envoyer. Réessayez.");
        if (r.status === 404) setId(null);
      } else if (action === "modify") { setId(null); setMode("choose"); }
    } catch {
      setErr("Pas de réseau. Réessayez.");
    }
    setActing(false);
  }

  const req = job?.objects?.Request as Req | undefined;
  const cov = job?.objects?.Coverage as Coverage | undefined;

  return (
    <div className="min-h-dvh bg-[#ece5dd] lg:bg-slate-100 lg:py-8">
      <div className="mx-auto max-w-md lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6 lg:px-6">
      <div className="lg:overflow-hidden lg:rounded-2xl lg:bg-[#ece5dd] lg:shadow-xl">
        <div className="flex items-center gap-3 bg-[#075e54] px-4 py-3 text-white">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15"><Snowflake size={18} /></span>
          <div>
            <div className="text-sm font-semibold">Brévane Froid & Cuisine</div>
            <div className="text-xs text-white/70">Assistance 24/7 · message vocal</div>
          </div>
        </div>

        {!id && mode === "call" ? (
          <Call onDone={(jid) => { setId(jid); setMode("choose"); }} onHangUp={() => setMode("choose")} />
        ) : (
        <div className="space-y-3 px-4 py-5">
          <Bubble>Bonjour 👋 Décrivez votre problème par message vocal. Nous vous envoyons un récapitulatif à confirmer avant d&apos;envoyer un technicien.</Bubble>

          {job && !job.call && <Bubble me><span className="whitespace-pre-line">{job.transcript}</span></Bubble>}
          {job?.call?.map((t, i) => <Bubble key={i} me={t.who === "client"}>{t.who === "ai" ? "🤖 " : ""}{t.text}</Bubble>)}

          {job && !cov && job.status !== "failed" && (
            <Bubble><span className="flex items-center gap-2 text-slate-500"><Loader2 size={14} className="animate-spin" /> Analyse de votre demande…</span></Bubble>
          )}
          {job?.status === "failed" && <Bubble>Désolé, une erreur est survenue. Un conseiller vous rappelle.</Bubble>}

          {req && cov && (
            <Bubble>
              <div className="font-semibold">Récapitulatif de votre demande</div>
              <div className="mt-2 space-y-1 text-[13px]">
                <Row k="Client" v={job?.clientName ?? "à confirmer"} />
                <Row k="Équipement" v={req.machine_hint} />
                <Row k="Problème" v={req.symptom} />
                <Row k="Urgence" v={req.priority === "P1" ? "🔴 Urgent (P1)" : req.priority === "P2" ? "🟠 P2" : "🟢 P3"} />
                <Row k="Contrat" v={cov.tier ? `${cov.tier}: ${cov.coverage}` : cov.coverage} />
                <Row k="Délai garanti" v={cov.response_promise} />
                {(() => { const a = job?.objects?.Assignment as Asg | undefined; return <Row k={a ? "Créneau" : "Créneau proposé"} v={a ? `${new Date(a.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" })}, ${a.slot.replace("-", "–")}` : cov.proposed_slot} />; })()}
              </div>
              {(job?.status === "awaiting_client" || job?.status === "processing") && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" disabled={acting} onClick={() => act("modify")} className="flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-lg border border-slate-300 py-2.5 text-sm"><Pencil size={14} /> Modifier</button>
                  <button type="button" disabled={acting} onClick={() => act("confirm")} className="flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-lg bg-[#25d366] py-2.5 text-sm font-semibold text-white disabled:opacity-60">{acting ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Confirmer</button>
                </div>
              )}
              {err && <div className="mt-2 text-xs text-red-600">{err}</div>}
            </Bubble>
          )}
          {job?.status === "confirmed" && <Bubble>✅ Confirmé. Un conseiller vous attribue un technicien et vous rappelle.</Bubble>}
          {job?.status === "dispatched" && <Tracker job={job} />}
          {job?.status === "dispatched" && (
            <div className="text-center"><button type="button" onClick={() => { setId(null); setMode("choose"); window.history.replaceState(null, "", "/client"); }} className="text-xs text-slate-500 underline">Nouvelle demande</button></div>
          )}
        </div>
        )}

        {!id && mode === "choose" && (
          <div className="grid gap-3 px-4 pb-10">
            <button type="button" onClick={() => setMode("call")} className="flex items-center gap-3 rounded-2xl bg-[#075e54] p-4 text-left text-white shadow">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-white/15"><Phone size={20} /></span>
              <span><span className="block font-semibold">Appeler l&apos;assistance</span><span className="block text-xs text-white/75">Un assistant vous pose quelques questions, à la voix</span></span>
            </button>
            <button type="button" onClick={() => setMode("note")} className="flex items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-600"><Mic size={20} /></span>
              <span><span className="block font-semibold text-slate-800">Laisser un message vocal</span><span className="block text-xs text-slate-500">Décrivez la panne en une fois</span></span>
            </button>
          </div>
        )}
        {!id && mode === "note" && (
          <div className="px-4 pb-10">
            <Voice onSend={send} examples={EXAMPLES} label="Décrivez le problème : quel appareil, que se passe-t-il" />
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
    ["Vous décrivez la panne", "À la voix, par appel ou par message", !!job],
    ["Vos données sont protégées", "Noms et téléphones masqués avant toute IA", st("redact") === "done"],
    ["Votre demande est comprise", "Équipement, symptôme, urgence", st("understand") === "done"],
    ["Votre contrat est vérifié", "Couverture, délai garanti, créneau", st("contract") === "done"],
    ["Vous confirmez", "Aucun technicien n'est envoyé avant", job?.status === "dispatched" || job?.status === "confirmed"],
    ["Le bon technicien est choisi", "Compétence, agence, présence, planning", !!job?.objects?.Assignment],
    ["Vous le suivez en direct", "En route, arrivé, terminé : plus besoin d'appeler", ((job?.objects?.Assignment as Asg | undefined)?.tracking.length ?? 0) > 1],
  ];
  return (
    <aside className="hidden lg:block">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="text-sm font-semibold text-slate-800">Votre demande, étape par étape</div>
        <ol className="mt-4 space-y-3">
          {steps.map(([t, d, ok], i) => (
            <li key={t} className="flex gap-3">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${ok ? "bg-[#25d366] text-white" : "bg-slate-100 text-slate-500"}`}>{ok ? <Check size={14} /> : i + 1}</span>
              <span><span className={`block text-sm ${ok ? "font-medium text-slate-800" : "text-slate-600"}`}>{t}</span><span className="block text-xs text-slate-400">{d}</span></span>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-4 rounded-2xl bg-white p-5 text-xs text-slate-500 shadow-sm">
        <div className="mb-1 text-sm font-semibold text-slate-800">Urgence froid ?</div>
        Si la marchandise est en danger, dites-le : la demande passe en priorité P1. Les clients Premium ont un délai garanti de 4 h.
      </div>
    </aside>
  );
}

type Asg = { tech_name: string; date: string; slot: string; tracking: { state: string; at: string }[] };
const STAGES: [string, string, React.ReactNode][] = [
  ["assigned", "Technicien assigné", <Check key="a" size={14} />],
  ["en_route", "En route vers vous", <Truck key="b" size={14} />],
  ["arrived", "Arrivé sur place", <MapPin key="c" size={14} />],
  ["done", "Intervention terminée", <Wrench key="d" size={14} />],
];
/** "Où est mon technicien ?" — 19k calls a year asked this. The page updates itself as the technician taps their phone. */
function Tracker({ job }: { job: Job }) {
  const a = job.objects?.Assignment as Asg | undefined;
  if (!a) return <Bubble><span className="flex items-center gap-2 text-slate-500"><Loader2 size={14} className="animate-spin" /> Recherche du technicien disponible…</span></Bubble>;
  const [first, last] = a.tech_name.split(" ");
  const at = (st: string) => a.tracking.find((t) => t.state === st)?.at;
  const cur = STAGES.findIndex(([k]) => k === a.tracking[a.tracking.length - 1].state);
  const day = new Date(a.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return (
    <Bubble>
      <div className="font-semibold">Suivi de votre intervention</div>
      <div className="mt-1 text-[13px] text-slate-600"><b>{first} {last?.[0]}.</b> · {day} · {a.slot.replace("-", "–")}</div>
      <ol className="mt-3 space-y-2.5">
        {STAGES.map(([k, label, icon], i) => (
          <li key={k} className="flex items-center gap-2.5">
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${i <= cur ? "bg-[#25d366] text-white" : "bg-slate-100 text-slate-400"} ${i === cur + 1 ? "ring-2 ring-[#25d366]/30" : ""}`}>{icon}</span>
            <span className={`text-[13px] ${i <= cur ? "font-medium text-slate-800" : "text-slate-400"}`}>{label}</span>
            {at(k) && <span className="ml-auto text-[11px] text-slate-400">{new Date(at(k)!).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</span>}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] text-slate-400">Pas besoin d&apos;appeler : cette page se met à jour toute seule. Gardez ce lien pour suivre votre demande.</p>
    </Bubble>
  );
}

function Bubble({ children, me = false }: { children: React.ReactNode; me?: boolean }) {
  return (
    <div className={`flex ${me ? "justify-end" : ""}`}>
      <div className={`max-w-[88%] rounded-xl px-3 py-2 lg:max-w-[75%] text-sm shadow-sm ${me ? "rounded-tr-none bg-[#dcf8c6]" : "rounded-tl-none bg-white"}`}>{children}</div>
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex gap-2"><span className="w-28 shrink-0 text-slate-500">{k}</span><span className="text-slate-800">{v}</span></div>
);
