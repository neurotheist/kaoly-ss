import Link from "next/link";
import { BarChart3, ClipboardCheck, Monitor, Phone, Wrench, Zap } from "lucide-react";

const CARDS = [
  { href: "/console", icon: Monitor, title: "Grand écran", text: "Chaque appel et chaque dictée s'allument étape par étape : compris, confirmé, rapport, contrat vérifié, facture préparée. Agents et droits visibles.", cta: "Ouvrir sur l'écran" },
  { href: "/direction", icon: BarChart3, title: "Direction", text: "Cascade des pertes cliquable jusqu'aux lignes sources, goulots Paris/Lyon, temps réalloué, machines à risque, panneau Confiance.", cta: "Ouvrir" },
  { href: "/admin", icon: ClipboardCheck, title: "Administration", text: "File d'actions : factures, relances, garanties, contrats, contrôles d'étanchéité. Valider, modifier, refuser. Journal et export Sage/EBP.", cta: "Ouvrir" },
  { href: "/tech", icon: Wrench, title: "Technicien", text: "Les interventions du jour avec la fiche machine. On clôt à la voix : rapport, contrat, garantie et facture se préparent seuls.", cta: "Ouvrir sur un téléphone" },
  { href: "/client", icon: Phone, title: "Client", text: "Le restaurant décrit sa panne à la voix, relit le résumé et la couverture, et confirme avant qu'on envoie qui que ce soit.", cta: "Ouvrir sur un téléphone" },
];

export default function Home() {
  return (
    <div className="min-h-dvh bg-[#0b1020] text-slate-200">
      <div className="mx-auto max-w-7xl px-6 py-16">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500"><Zap className="text-white" size={20} /></span>
          <span className="text-sm font-medium text-slate-400">Brévane Froid & Cuisine · Cockpit</span>
        </div>
        <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-white sm:text-5xl">La camionnette parle, l&apos;entreprise tourne.</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-400">
          Le Cockpit Brévane : Paris et Lyon enfin réunis. Clients et techniciens parlent, des agents IA aux droits verrouillés préparent le travail, le code calcule chaque euro, une personne signe, tout est tracé. Choisissez votre rôle.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-3 lg:grid-cols-5">
          {CARDS.map(({ href, icon: Icon, title, text, cta }) => (
            <Link key={href} href={href} className="group rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-sky-500/50 hover:bg-white/[0.07]">
              <Icon className="text-sky-400" size={22} />
              <h2 className="mt-4 font-semibold text-white">{title}</h2>
              <p className="mt-2 text-sm text-slate-400">{text}</p>
              <span className="mt-4 inline-block text-sm text-sky-400 group-hover:underline">{cta} →</span>
            </Link>
          ))}
        </div>
        <p className="mt-10 text-xs text-slate-500">Démo sur les données synthétiques Brévane (hackathon Kaoly, 19 décembre 2026). Sans connexion.</p>
      </div>
    </div>
  );
}
