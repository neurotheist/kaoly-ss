"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Inbox, Loader2, Mail, Send, Sparkles } from "lucide-react";
import { post, usePoll } from "@/lib/useApi";
import type { Job } from "@/lib/store";

type Mail = { id: string; date: string; mailbox: string; from_domain: string; subject: string; body: string; client_id: string; client: string; branch: string };
type Data = { inbox: Mail[]; stats: { emails: number; from_clients: number; by_topic: Record<string, number>; repair_threads: number; client_found_by_domain: number }; links: Record<string, string> };
type Req = { summary: string; machine_hint: string; symptom: string; priority: string };
type Coverage = { tier: string | null; response_promise: string; coverage: string; proposed_slot: string };

const when = (d: string) => new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function Boite() {
  const data = usePoll<Data>("/api/email", 5000);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mail = data?.inbox.find((m) => m.id === sel) ?? data?.inbox[0];
  const jobId = mail ? data?.links[mail.id] : undefined;
  const job = usePoll<Job>(jobId ? `/api/jobs/${jobId}` : null, 1200);

  async function process() {
    if (!mail) return;
    setBusy(true);
    await post("/api/email", { id: mail.id });
    setBusy(false);
  }

  if (!data) return <div className="grid min-h-dvh place-items-center bg-slate-50"><Loader2 className="animate-spin text-sky-600" /></div>;
  const s = data.stats;
  const req = job?.objects?.Request as Req | undefined;
  const cov = job?.objects?.Coverage as Coverage | undefined;
  const link = jobId && typeof window !== "undefined" ? `${window.location.origin}/client?suivi=${jobId}` : "";

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-800">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <Link href="/" className="text-slate-400"><ArrowLeft size={18} /></Link>
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-600 text-white"><Inbox size={16} /></span>
        <div>
          <div className="text-sm font-semibold">Boîte mail SAV · les emails clients entrent dans le même circuit que la voix</div>
          <div className="text-[11px] text-slate-500">Vrais emails de la boîte Brévane (sav@ et sav-lyon@) · plus personne ne les retape à la main</div>
        </div>
      </header>

      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <Stat v={s.emails.toLocaleString("fr-FR")} l={`emails dans la boîte, dont ${s.from_clients.toLocaleString("fr-FR")} écrits par des clients`} />
        <Stat v={s.repair_threads.toLocaleString("fr-FR")} l="demandes de dépannage par email, retapées à la main aujourd'hui" />
        <Stat v={`${Math.round((s.client_found_by_domain / s.repair_threads) * 100)} %`} l="client retrouvé automatiquement par le domaine de l'expéditeur" />
        <Stat v={(s.by_topic.chaser ?? 0).toLocaleString("fr-FR")} l="relances « où est le technicien ? » (le suivi en direct les évite)" />
      </div>

      <div className="grid gap-4 px-4 pb-8 sm:px-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white">
          {data.inbox.slice(0, 30).map((m) => {
            const done = data.links[m.id];
            return (
              <button key={m.id} onClick={() => setSel(m.id)} className={`block w-full border-b border-slate-100 px-3 py-2.5 text-left ${mail?.id === m.id ? "bg-sky-50" : "hover:bg-slate-50"}`}>
                <div className="flex items-center gap-2 text-xs"><span className="truncate font-semibold">{m.client}</span><span className="ml-auto shrink-0 text-slate-400">{when(m.date)}</span></div>
                <div className="truncate text-xs text-slate-600">{m.subject}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400"><span>{m.branch}</span>{done && <span className="rounded bg-emerald-100 px-1 font-medium text-emerald-700">traité</span>}</div>
              </button>
            );
          })}
        </aside>

        {mail && (
          <main className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><Mail size={13} /> De : contact@{mail.from_domain} · À : {mail.mailbox} · {when(mail.date)} · réf. {mail.id}</div>
              <div className="mt-2 font-semibold">{mail.subject}</div>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{mail.body}</p>
              <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Client trouvé par le code (domaine <b>{mail.from_domain}</b>) : <b>{mail.client}</b>, {mail.branch}. L&apos;adresse email n&apos;est jamais montrée à l&apos;IA.</div>
              {!jobId && (
                <button onClick={process} disabled={busy} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} Traiter comme une demande
                </button>
              )}
            </div>

            {job && (
              <div className="grid gap-4 xl:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-700">Le même circuit que la voix</div>
                  <ol className="mt-2 space-y-1.5">
                    {job.steps.filter((x) => x.status !== "skipped").map((x) => (
                      <li key={x.key} className="flex items-center gap-2 text-xs">
                        <span className={`grid h-5 w-5 place-items-center rounded-full ${x.status === "done" ? "bg-emerald-500 text-white" : x.status === "running" ? "bg-sky-100 text-sky-600" : x.status === "blocked" ? "bg-red-100 text-red-600" : "bg-slate-100 text-slate-400"}`}>
                          {x.status === "done" ? <Check size={11} /> : x.status === "running" ? <Loader2 size={11} className="animate-spin" /> : null}
                        </span>
                        <span className="text-slate-700">{x.label}</span><span className="ml-auto text-[10px] text-slate-400">{x.actor}</span>
                      </li>
                    ))}
                  </ol>
                  <Link href="/console" className="mt-3 inline-block text-xs text-sky-700 underline">Voir sur l&apos;écran de pilotage</Link>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><Send size={13} /> Réponse automatique au client (démo : rien n&apos;est envoyé)</div>
                  {req && cov ? (
                    <div className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                      {`Bonjour,\n\nNous avons bien reçu votre demande. Voici ce que nous avons compris :\n• Équipement : ${req.machine_hint}\n• Problème : ${req.symptom}\n• Urgence : ${req.priority}\n• Contrat : ${cov.tier ?? "aucun"} (${cov.coverage})\n• Délai garanti : ${cov.response_promise}\n\nMerci de confirmer en un clic pour que nous envoyions un technicien :\n`}
                      <a href={link} target="_blank" rel="noreferrer" className="break-all text-sky-700 underline">{link}</a>
                      {`\n\nLe service client Brévane`}
                    </div>
                  ) : <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Loader2 size={13} className="animate-spin" /> L&apos;IA lit l&apos;email…</p>}
                  {job.status === "dispatched" && <p className="mt-2 text-xs font-medium text-emerald-700">Le client a confirmé : technicien assigné.</p>}
                </div>
              </div>
            )}
          </main>
        )}
      </div>
    </div>
  );
}

function Stat({ v, l }: { v: string; l: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-3"><div className="text-lg font-semibold">{v}</div><div className="text-[11px] leading-tight text-slate-500">{l}</div></div>;
}
