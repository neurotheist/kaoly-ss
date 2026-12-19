import Link from "next/link";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { BarChart3, ClipboardCheck, Inbox, Monitor, Phone, Users, Wrench, Zap } from "lucide-react";

const ROLES: { role: string; sees: string; can: string; cannot: string }[] = [
  { role: "Client", sees: "Sa propre demande et son récapitulatif", can: "Confirmer ou modifier avant tout envoi de technicien", cannot: "Voir les autres clients, les prix internes" },
  { role: "Technicien", sees: "Son planning, la fiche machine, sa camionnette", can: "Dicter un rapport", cannot: "Fixer un prix, valider une facture" },
  { role: "Administration", sees: "La file d'actions, les factures, le journal", can: "Valider, modifier (motif au-delà de ±10 %), refuser (motif obligatoire), exporter vers Sage/EBP", cannot: "Effacer une ligne du journal" },
  { role: "Direction", sees: "Tout : pertes, goulots, confiance, journal", can: "Lever la règle des 6 semaines, régler les hypothèses", cannot: "Modifier un montant calculé sans signature" },
];

const CARDS = [
  { href: "/console", icon: Monitor, title: "Grand écran", text: "Chaque appel et chaque dictée s'allument étape par étape : compris, confirmé, rapport, contrat vérifié, facture préparée. Agents et droits visibles.", cta: "Ouvrir sur l'écran" },
  { href: "/direction", icon: BarChart3, title: "Direction", text: "Cascade des pertes cliquable jusqu'aux lignes sources, goulots Paris/Lyon, temps réalloué, machines à risque, panneau Confiance.", cta: "Ouvrir" },
  { href: "/admin", icon: ClipboardCheck, title: "Administration", text: "File d'actions : factures, relances, garanties, contrats, contrôles d'étanchéité. Valider, modifier, refuser. Journal et export Sage/EBP.", cta: "Ouvrir" },
  { href: "/tech", icon: Wrench, title: "Technicien", text: "Les interventions du jour avec la fiche machine. On clôt à la voix : rapport, contrat, garantie et facture se préparent seuls.", cta: "Ouvrir sur un téléphone" },
  { href: "/client", icon: Phone, title: "Client", text: "Le restaurant décrit sa panne à la voix, confirme, puis suit son technicien en direct : en route, arrivé, terminé.", cta: "Ouvrir sur un téléphone" },
  { href: "/techniciens", icon: Users, title: "Techniciens", text: "Le profil de chaque technicien tiré des vraies interventions : taux de réparation du premier coup par machine et par marque, planning, camionnette. Le dispatch s'en sert.", cta: "Ouvrir" },
  { href: "/boite", icon: Inbox, title: "Boîte mail SAV", text: "Les vrais emails clients passent par le même circuit que la voix : compris, client retrouvé, récapitulatif à confirmer. Plus de ressaisie.", cta: "Ouvrir" },
];

export default function Home() {
  return (
    <div className="min-h-dvh bg-[#0b1020] text-slate-200">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500"><Zap className="text-white" size={20} /></span>
          <span className="text-sm font-medium text-slate-400">Brévane Froid & Cuisine · Cockpit</span>
        </div>
        <h1 className="mt-6 max-w-3xl text-3xl font-semibold tracking-tight text-white sm:text-5xl">La camionnette parle, l&apos;entreprise tourne.</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-400">
          Le Cockpit Brévane : Paris et Lyon enfin réunis. Clients et techniciens parlent, des agents IA aux droits verrouillés préparent le travail, le code calcule chaque euro, une personne signe, tout est tracé. Choisissez votre rôle.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CARDS.map(({ href, icon: Icon, title, text, cta }) => (
            <Link key={href} href={href} className="group rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-sky-500/50 hover:bg-white/[0.07]">
              <Icon className="text-sky-400" size={22} />
              <h2 className="mt-4 font-semibold text-white">{title}</h2>
              <p className="mt-2 text-sm text-slate-400">{text}</p>
              <span className="mt-4 inline-block text-sm text-sky-400 group-hover:underline">{cta} →</span>
            </Link>
          ))}
        </div>
        <section className="mt-12">
          <h2 className="text-lg font-semibold text-white">Qui voit quoi, qui peut faire quoi</h2>
          <p className="mt-1 text-sm text-slate-400">Démo sans connexion, comme l&apos;exige le hackathon. En production, chaque rôle se connecte avec les comptes de l&apos;entreprise ; les droits ci-dessous sont déjà appliqués par le serveur.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {ROLES.map((r) => (
              <div key={r.role} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm">
                <div className="font-semibold text-white">{r.role}</div>
                <div className="mt-2 text-slate-400"><span className="text-slate-500">Voit : </span>{r.sees}</div>
                <div className="mt-1 text-emerald-300/90"><span className="text-slate-500">Peut : </span>{r.can}</div>
                <div className="mt-1 text-red-300/80"><span className="text-slate-500">Ne peut pas : </span>{r.cannot}</div>
              </div>
            ))}
          </div>
          <h3 className="mt-6 text-sm font-semibold text-white">Les agents IA : une tâche chacun, rien d&apos;autre</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="text-slate-500"><tr><th className="py-1.5">Acteur</th><th>Peut créer</th><th>Lit</th></tr></thead>
              <tbody>{Object.entries(PERMISSIONS).map(([a, p]) => (
                <tr key={a} className="border-t border-white/5"><td className="py-1.5 pr-3 text-slate-200">{p.ai ? "🤖 " : "⚙️ "}{a}</td><td className="pr-3 font-mono text-sky-300">{p.creates.join(", ")}</td><td className="text-slate-400">{p.reads}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
        <p className="mt-10 text-xs text-slate-500">Démo sur les données synthétiques Brévane (hackathon Kaoly, 19 décembre 2026). Sans connexion.</p>
      </div>
    </div>
  );
}
