"use client";

import { useState } from "react";
import { Check, Loader2, Mic, Pencil, Phone, Snowflake } from "lucide-react";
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

          {job && !job.call && <Bubble me>{job.transcript}</Bubble>}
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
                <Row k="Créneau proposé" v={cov.proposed_slot} />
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
          {job?.status === "dispatched" && <Bubble>✅ Confirmé. Un technicien est assigné, vous recevrez son heure d&apos;arrivée.</Bubble>}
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
    ["Vous confirmez", "Aucun technicien n'est envoyé avant", job?.status === "dispatched"],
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
