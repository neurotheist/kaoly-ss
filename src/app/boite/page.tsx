"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { ArrowLeft, Check, Inbox, Loader2, Mail, Send, Sparkles } from "lucide-react";
import { post, usePoll } from "@/lib/useApi";
import type { Job } from "@/lib/store";
import { actorFr } from "@/lib/fr";
import { en } from "@/lib/en";
import { NeedRole } from "@/components/Role";
import EN from "../../../data/inbox_en.json";

// Display-only English for the (French) customer emails; the stored data stays untouched.
const TR = EN as Record<string, { subject: string; body: string }>;
const subj = (m: { id: string; subject: string }) => TR[m.id]?.subject ?? m.subject;
const bod = (m: { id: string; body: string }) => TR[m.id]?.body ?? m.body;

type Mail = { id: string; date: string; mailbox: string; from_domain: string; subject: string; body: string; client_id: string; client: string; branch: string };
type Data = { inbox: Mail[]; stats: { emails: number; from_clients: number; by_topic: Record<string, number>; repair_threads: number; client_found_by_domain: number }; links: Record<string, string> };
type Req = { summary: string; machine_hint: string; symptom: string; priority: string };
type Coverage = { tier: string | null; response_promise: string; coverage: string; proposed_slot: string };

const when = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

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

  if (!data) return <div className="grid min-h-dvh place-items-center bg-white"><Loader2 className="animate-spin text-sky-600" /></div>;
  const s = data.stats;
  const req = job?.objects?.Request as Req | undefined;
  const cov = job?.objects?.Coverage as Coverage | undefined;
  const link = jobId && typeof window !== "undefined" ? `${window.location.origin}/client?suivi=${jobId}` : "";

  return (
    <div className="min-h-dvh bg-white text-slate-800">
      <PageHeader icon={Inbox} title="Service emails" sub="Same flow as voice, zero retyping"></PageHeader>
      <NeedRole role={["backoffice", "planner", "management"]} does="turn an email into a request" />

      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <Stat v={s.emails.toLocaleString("en-GB")} l="emails in the inbox" />
        <Stat v={s.repair_threads.toLocaleString("en-GB")} l="repair requests retyped by hand" />
        <Stat v={`${Math.round((s.client_found_by_domain / s.repair_threads) * 100)} %`} l="clients found automatically" />
        <Stat v={(s.by_topic.chaser ?? 0).toLocaleString("en-GB")} l="“where is the technician?”" />
      </div>

      <div className="grid gap-4 px-4 pb-8 sm:px-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="card-x max-h-[70vh] overflow-y-auto !transform-none">
          {data.inbox.slice(0, 30).map((m) => {
            const done = data.links[m.id];
            return (
              <button key={m.id} onClick={() => setSel(m.id)} className={`block w-full border-b border-slate-100 px-3 py-2.5 text-left ${mail?.id === m.id ? "bg-sky-50" : "hover:bg-slate-50"}`}>
                <div className="flex items-center gap-2 text-xs"><span className="truncate font-semibold">{m.client}</span><span className="ml-auto shrink-0 text-slate-400">{when(m.date)}</span></div>
                <div className="truncate text-xs text-slate-600">{subj(m)}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400"><span>{m.branch}</span>{done && <span className="rounded bg-sky-100 px-1 font-medium text-sky-700">processed</span>}</div>
              </button>
            );
          })}
        </aside>

        {mail && (
          <main className="space-y-4">
            <div className="card-x p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><Mail size={13} /> From: contact@{mail.from_domain} · To: {mail.mailbox} · {when(mail.date)} · ref. {mail.id}</div>
              <div className="mt-2 text-lg font-medium text-slate-900">{subj(mail)}</div>
              <p className="mt-2 whitespace-pre-line text-[15px] text-slate-700">{bod(mail)}</p>
              <details className="mt-2 text-xs text-slate-400"><summary className="cursor-pointer">Original email (French)</summary><p className="mt-1 whitespace-pre-line">{`${mail.subject}\n\n${mail.body}`}</p></details>
              <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Client: <b>{mail.client}</b> ({mail.branch}) · found from the sender domain, the AI never sees the address</div>
              {!jobId && (
                <button onClick={process} disabled={busy} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2b86d4] to-[#5a4ee6] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-600/25 transition hover:brightness-110 disabled:opacity-50">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} Process as a request
                </button>
              )}
            </div>

            {job && (
              <div className="grid gap-4 xl:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-700">The same flow as voice</div>
                  <ol className="mt-2 space-y-1.5">
                    {job.steps.filter((x) => x.status !== "skipped").map((x) => (
                      <li key={x.key} className="flex items-center gap-2 text-xs">
                        <span className={`grid h-5 w-5 place-items-center rounded-full ${x.status === "done" ? "bg-gradient-to-br from-[#45a6f2] to-[#5a4ee6] text-white" : x.status === "running" ? "bg-sky-100 text-sky-600" : x.status === "blocked" ? "bg-red-100 text-red-600" : "bg-slate-100 text-slate-400"}`}>
                          {x.status === "done" ? <Check size={11} /> : x.status === "running" ? <Loader2 size={11} className="animate-spin" /> : null}
                        </span>
                        <span className="text-slate-700">{en(x.label)}</span><span className="ml-auto text-[10px] text-slate-400">{actorFr(x.actor)}</span>
                      </li>
                    ))}
                  </ol>
                  <Link href="/console" className="mt-3 inline-block text-xs text-sky-700 underline">See it on the big screen</Link>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><Send size={13} /> Automatic reply to the client (demo: nothing is sent)</div>
                  {req && cov ? (
                    <div className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                      {`Hello,\n\nWe have received your request. Here is what we understood:\n• Equipment: ${req.machine_hint}\n• Problem: ${req.symptom}\n• Urgency: ${req.priority}\n• Contract: ${cov.tier ?? "none"} (${cov.coverage})\n• Guaranteed response: ${cov.response_promise}\n\nPlease confirm in one click so that we can send a technician:\n`}
                      <a href={link} target="_blank" rel="noreferrer" className="break-all text-sky-700 underline">{link}</a>
                      {`\n\nBrévane customer service`}
                    </div>
                  ) : <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Loader2 size={13} className="animate-spin" /> The AI is reading the email…</p>}
                  {job.status === "dispatched" && <p className="mt-2 text-xs font-medium text-emerald-700">The client confirmed: technician assigned.</p>}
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
  return <div className="card-x p-4"><div className="text-2xl font-semibold tabular-nums text-slate-900">{v}</div><div className="text-xs leading-tight text-slate-500">{l}</div></div>;
}
