"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Clock, History, Loader2, MapPin, Package, Snowflake, Wrench } from "lucide-react";
import { Voice } from "@/components/Voice";
import { post, usePoll } from "@/lib/useApi";
import type { Job } from "@/lib/store";

type Sched = {
  id: string; date: string; slot: string; branch: string; client_name: string; client_address: string | null; client_sources: string[];
  type: string; priority: string; tech_id: string; status: string; awaiting_part: string | null; note: string | null;
  machine: { type: string; location: string; brand: string; model: string; refrigerant: string | null; installed: string | null; breakdowns: number; returns: number } | null;
  history: string[];
};
type Meta = { techs: { id: string; name: string; branch: string; jobs: number }[]; schedule: Sched[] };

const TYPE_FR: Record<string, string> = { breakdown: "Dépannage", return: "Retour", preventive: "Préventive", leak_check: "Contrôle étanchéité" };
const EXAMPLES = [
  "Bon alors chambre froide positive en cuisine, le ventilateur de l'évaporateur était HS, je l'ai remplacé, j'ai fait le contrôle des pressions, ça refroidit bien, 1h20 sur place.",
  "Vitrine réfrigérée au comptoir, j'ai changé le condensateur de démarrage, il faut commander un thermostat pour finir, j'ai passé 45 minutes.",
];

export default function TechPage() {
  const meta = usePoll<Meta>("/api/meta", 600000);
  const [techId, setTechId] = useState<string>("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const techs = meta?.techs ?? [];
  const tech = techs.find((t) => t.id === techId) ?? techs[0];
  useEffect(() => {
    const saved = localStorage.getItem("tech");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore last technician
    if (saved) setTechId(saved);
  }, []);

  const jobs = useMemo(() => (meta?.schedule ?? []).filter((j) => j.tech_id === tech?.id).sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot)), [meta, tech]);
  const job = jobs.find((j) => j.id === jobId);
  const live = usePoll<Job>(sent ? `/api/jobs/${sent}` : null, 1200);

  async function send(text: string) {
    const r = await post<{ id: string }>("/api/voice", { kind: "tech_report", transcript: text, techId: tech?.id, scheduledId: job?.id });
    setSent(r.id);
  }

  if (!meta) return <Shell><Loader2 className="mx-auto mt-24 animate-spin text-sky-600" /></Shell>;

  // ---- after sending
  if (sent) {
    const done = live?.steps.filter((s) => s.status === "done").length ?? 0;
    const total = live?.steps.length ?? 7;
    return (
      <Shell>
        <div className="mt-10 text-center">
          <div className={`mx-auto grid h-20 w-20 place-items-center rounded-full ${live?.status === "awaiting_approval" || live?.status === "approved" ? "bg-emerald-500" : "bg-sky-600"} text-white`}>
            {live?.status === "awaiting_approval" || live?.status === "approved" ? <Check size={40} /> : <Loader2 size={36} className="animate-spin" />}
          </div>
          <h2 className="mt-5 text-xl font-semibold">{live?.status === "awaiting_approval" || live?.status === "approved" ? "Rapport envoyé ✓" : "Traitement en cours…"}</h2>
          <p className="mt-1 text-sm text-slate-500">Bon d&apos;intervention et facture préparés automatiquement. Rien à saisir.</p>
          <div className="mx-auto mt-6 h-2 w-56 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-sky-600 transition-all" style={{ width: `${(done / total) * 100}%` }} />
          </div>
          {live?.objects?.VisitReport ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 text-left text-sm">
              <div className="mb-1 text-xs font-medium text-slate-400">Compte-rendu client</div>
              {(live.objects.VisitReport as { report_fr: string }).report_fr}
            </div>
          ) : null}
          <button onClick={() => { setSent(null); setJobId(null); }} className="mt-8 rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white">
            Intervention suivante
          </button>
        </div>
      </Shell>
    );
  }

  // ---- job detail + voice
  if (job) {
    const m = job.machine;
    return (
      <Shell>
        <button onClick={() => setJobId(null)} className="mb-3 flex items-center gap-1 text-sm text-slate-500"><ArrowLeft size={16} /> Mes interventions</button>
        <div className="rounded-2xl bg-slate-900 p-4 text-white">
          <div className="flex items-center gap-2 text-xs text-sky-300"><Clock size={13} /> {job.date} · {job.slot} · {TYPE_FR[job.type] ?? job.type} · {job.priority}</div>
          <h1 className="mt-1 text-lg font-semibold">{job.client_name}</h1>
          <div className="mt-1 flex items-start gap-1 text-xs text-slate-300"><MapPin size={13} className="mt-0.5 shrink-0" /> {job.client_address}</div>
        </div>
        <div className="mt-3 space-y-2 text-sm">
          {m && (
            <Info icon={<Snowflake size={15} />} title={`${m.type} · ${m.location}`}>
              {m.brand} {m.model} · {m.refrigerant ?? "—"} · installée {m.installed?.slice(0, 4) ?? "?"} · {m.breakdowns} pannes / {m.returns} retours en 2 ans
            </Info>
          )}
          {job.awaiting_part && <Info icon={<Package size={15} />} title="Pièce à prendre">{job.awaiting_part}</Info>}
          {job.history.length > 0 && (
            <Info icon={<History size={15} />} title="Dernières interventions (Paris + Lyon)">
              {job.history.map((h) => <div key={h} className="truncate">{h}</div>)}
            </Info>
          )}
        </div>
        <div className="mt-5">
          <div className="mb-2 text-center text-sm font-medium">Fin d&apos;intervention ? Dictez votre compte-rendu</div>
          <Voice onSend={send} examples={EXAMPLES} label="Dites ce que vous avez fait, les pièces, et le temps passé" />
        </div>
      </Shell>
    );
  }

  // ---- job list
  return (
    <Shell>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-500">Bonjour</div>
          <select value={tech?.id} onChange={(e) => { setTechId(e.target.value); localStorage.setItem("tech", e.target.value); }} className="-ml-1 bg-transparent text-lg font-semibold outline-none">
            {techs.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.branch})</option>)}
          </select>
        </div>
        <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-medium text-sky-700">{jobs.length} interventions</span>
      </div>
      <div className="space-y-2">
        {jobs.map((j) => (
          <button key={j.id} onClick={() => setJobId(j.id)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm active:scale-[0.99]">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${j.priority === "P1" ? "bg-red-50 text-red-600" : "bg-sky-50 text-sky-700"}`}><Wrench size={18} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{j.client_name}</span>
              <span className="block truncate text-xs text-slate-500">{j.date.slice(5)} · {j.slot} · {TYPE_FR[j.type] ?? j.type} · {j.machine?.type}</span>
            </span>
            <ChevronRight size={18} className="text-slate-300" />
          </button>
        ))}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-slate-100">
      <div className="mx-auto max-w-md px-4 pt-4 pb-10">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-sky-600 text-white"><Snowflake size={15} /></span>
          Brévane · Technicien
        </div>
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
