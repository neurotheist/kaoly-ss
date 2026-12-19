import Link from "next/link";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { readFileSync } from "node:fs";
import path from "node:path";
import { BarChart3, ClipboardCheck, Phone, Users, Wrench, Zap } from "lucide-react";
import { actions } from "@/lib/data";

const ROLES: { role: string; sees: string; can: string; cannot: string }[] = [
  { role: "Client", sees: "Sa propre demande et son récapitulatif", can: "Confirmer ou modifier avant tout envoi de technicien", cannot: "Voir les autres clients, les prix internes" },
  { role: "Technicien", sees: "Son planning, la fiche machine, sa camionnette", can: "Dicter un rapport", cannot: "Fixer un prix, valider une facture" },
  { role: "Administration", sees: "La file d'actions, les factures, le journal", can: "Valider, modifier (motif au-delà de ±10 %), refuser (motif obligatoire), exporter vers Sage/EBP", cannot: "Effacer une ligne du journal" },
  { role: "Direction", sees: "Tout : pertes, goulots, confiance, journal", can: "Lever la règle des 6 semaines, régler les hypothèses", cannot: "Modifier un montant calculé sans signature" },
];

const eur = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M€` : `${Math.round(n / 1000).toLocaleString("fr-FR")} k€`);

export default function Home() {
  const a = actions() as Record<string, { count: number; total_eur: number; [k: string]: unknown }>;
  const inbox = JSON.parse(readFileSync(path.join(process.cwd(), "data", "inbox.json"), "utf8")).stats as { repair_threads: number };
  const heat = JSON.parse(readFileSync(path.join(process.cwd(), "data", "heat.json"), "utf8")).campaign as { hot_cold_machines: number };
  const STEPS = [
    { n: 1, verb: "Capter", what: "Voix, appel IA ou email. Le client confirme.", kpi: inbox.repair_threads.toLocaleString("fr-FR"), kpiL: "emails retapés à la main", icon: Phone,
      links: [["/client", "Client"], ["/boite", "Emails"]] },
    { n: 2, verb: "Dispatcher", what: "Le meilleur technicien libre. Suivi en direct.", kpi: "62", kpiL: "profils techniciens", icon: Users,
      links: [["/techniciens", "Profils"], ["/tech", "Planning"]] },
    { n: 3, verb: "Clôturer", what: "Rapport dicté, facture juste le jour même.", kpi: a.invoices.count.toLocaleString("fr-FR"), kpiL: "visites jamais facturées", icon: Wrench,
      links: [["/tech", "Technicien"], ["/console", "Grand écran"]] },
    { n: 4, verb: "Encaisser", what: "Relances, devis, contrats, garanties.", kpi: eur(Number(a.reminders.never_reminded_eur)), kpiL: "d'impayés jamais relancés", icon: ClipboardCheck,
      links: [["/admin", "Administration"]] },
    { n: 5, verb: "Développer", what: "Canicule, offres, contrats à revoir.", kpi: heat.hot_cold_machines.toLocaleString("fr-FR"), kpiL: "machines à risque avant l'été", icon: BarChart3,
      links: [["/direction", "Direction"]] },
  ] as const;
  return (
    <div className="min-h-dvh bg-[#0b1020] text-slate-200">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-14">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500"><Zap className="text-white" size={20} /></span>
          <span className="text-base font-medium text-slate-300">Brévane · Cockpit</span>
        </div>
        <h1 className="mt-6 max-w-3xl text-3xl font-semibold tracking-tight text-white sm:text-5xl">Du premier mot du client au paiement, rien ne se perd.</h1>
        <p className="mt-3 text-lg text-slate-400">Paris et Lyon réunis. L&apos;IA prépare, une personne signe.</p>

        <ol className="mt-10 grid gap-3 md:grid-cols-5">
          {STEPS.map(({ n, verb, what, kpi, kpiL, icon: Icon, links }) => (
            <li key={verb} className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <div className="flex items-center gap-2 text-sky-300"><span className="grid h-7 w-7 place-items-center rounded-full bg-sky-500/15 text-sm font-bold">{n}</span><Icon size={18} /></div>
              <h2 className="mt-3 text-xl font-semibold text-white">{verb}</h2>
              <p className="mt-1 text-[15px] leading-snug text-slate-300">{what}</p>
              <div className="mt-4 text-3xl font-semibold text-white">{kpi}</div>
              <div className="text-sm text-slate-400">{kpiL}</div>
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                {links.map(([h, l], i) => (
                  <Link key={h + l} href={h} className={`rounded-lg px-3 py-2 text-sm font-medium ${i === 0 ? "bg-sky-500 text-white hover:bg-sky-400" : "border border-white/15 text-slate-200 hover:bg-white/5"}`}>{l} →</Link>
                ))}
              </div>
            </li>
          ))}
        </ol>

        <details className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <summary className="cursor-pointer text-base font-semibold text-white">Qui voit quoi · les agents IA et leurs droits</summary>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {ROLES.map((r) => (
              <div key={r.role} className="rounded-xl border border-white/10 p-4 text-sm">
                <div className="font-semibold text-white">{r.role}</div>
                <div className="mt-2 text-slate-300">{r.sees}</div>
                <div className="mt-1 text-emerald-300">✓ {r.can}</div>
                <div className="mt-1 text-red-300">✗ {r.cannot}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-1.5">Acteur</th><th>Crée</th><th>Lit</th></tr></thead>
              <tbody>{Object.entries(PERMISSIONS).map(([k, p]) => (
                <tr key={k} className="border-t border-white/5"><td className="py-1.5 pr-3 text-slate-200">{p.ai ? "🤖 " : "⚙️ "}{k}</td><td className="pr-3 font-mono text-sky-300">{p.creates.join(", ")}</td><td className="text-slate-400">{p.reads}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">Démo sans connexion (règle du hackathon). En production, chaque rôle se connecte ; les droits sont déjà appliqués par le serveur.</p>
        </details>
        <p className="mt-8 text-xs text-slate-500">Données synthétiques Brévane · hackathon Kaoly, 19 décembre 2026.</p>
      </div>
    </div>
  );
}
