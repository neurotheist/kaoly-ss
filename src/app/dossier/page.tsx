"use client";

import Link from "next/link";
import { usePoll } from "@/lib/useApi";

type D = {
  losses: { as_of: string; total_eur: number; bars: { label: string; eur: number }[]; cash_stuck: { label: string; eur: number }; bottlenecks: { label: string; Paris: string; Lyon: string }[] };
  shadow: { invoices_replayed: number; agreement_rate: number };
  merge: { clients: Record<string, number>; totals: Record<string, number> };
  recovered_eur: number; signed_eur: number; saved_eur: number; validated: number;
};
const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export default function Dossier() {
  const d = usePoll<D>("/api/direction", 10000);
  if (!d) return <div className="p-10 text-slate-500">Chargement…</div>;
  return (
    <div className="min-h-dvh bg-white text-slate-800">
      <div className="mx-auto max-w-3xl px-6 py-10 text-sm leading-relaxed">
        <div className="flex items-center justify-between print:hidden">
          <Link href="/direction" className="text-slate-500">← Direction</Link>
          <button onClick={() => window.print()} className="rounded-lg bg-slate-900 px-3 py-2 text-white">Imprimer / PDF</button>
        </div>
        <h1 className="mt-6 text-2xl font-semibold">Brévane Froid & Cuisine · Point pour l&apos;administratrice judiciaire</h1>
        <p className="text-slate-500">Généré depuis le Cockpit Brévane le {new Date().toLocaleDateString("fr-FR")} · données au {d.losses.as_of}</p>

        <h2 className="mt-6 text-lg font-semibold">1. Pertes identifiées</h2>
        <ul className="mt-2 list-disc pl-5">{d.losses.bars.map((b) => <li key={b.label}>{b.label} : <b>{eur(b.eur)}</b></li>)}</ul>
        <p className="mt-1">Total : <b>{eur(d.losses.total_eur)}</b>. Trésorerie bloquée ({d.losses.cash_stuck.label.toLowerCase()}) : <b>{eur(d.losses.cash_stuck.eur)}</b> TTC.</p>

        <h2 className="mt-6 text-lg font-semibold">2. Actions engagées</h2>
        <p>{d.validated} actions signées par une personne dans la file d&apos;actions, pour <b>{eur(d.recovered_eur)}</b> HT. Chaque action figure dans le journal (qui, quand, montant, motif) et dans le fichier d&apos;export Sage / EBP.</p>

        <h2 className="mt-6 text-lg font-semibold">3. Fiabilité des montants</h2>
        <p>Les montants sont calculés par un moteur de règles (grille 2026, conditions des contrats 2026, catalogue), jamais par l&apos;IA. Rejoué sur {d.shadow.invoices_replayed.toLocaleString("fr-FR")} factures réelles de Paris, il concorde à {(d.shadow.agreement_rate * 100).toFixed(1)} % (tolérance ±10 %).</p>

        <h2 className="mt-6 text-lg font-semibold">4. Un seul fichier client Paris + Lyon</h2>
        <p>{d.merge.clients.source_rows?.toLocaleString("fr-FR")} fiches sources réunies en {d.merge.clients.golden_clients?.toLocaleString("fr-FR")} clients ; {d.merge.totals.machines?.toLocaleString("fr-FR")} machines et {d.merge.totals.visits?.toLocaleString("fr-FR")} interventions rattachées.</p>

        <h2 className="mt-6 text-lg font-semibold">5. Goulots mesurés</h2>
        <ul className="mt-2 list-disc pl-5">{d.losses.bottlenecks.map((b) => <li key={b.label}>{b.label} : Paris {b.Paris}, Lyon {b.Lyon}</li>)}</ul>

        <h2 className="mt-6 text-lg font-semibold">6. Conformité à la sauvegarde</h2>
        <p>Aucune embauche, aucun licenciement. Coût : 600 € HT par mois, plus 10 % des sommes encaissées grâce à l&apos;outil, soit un engagement fixe de 7 200 € par an, sous le seuil de 10 000 €. Données hébergées en UE, masquées avant tout traitement par IA.</p>
      </div>
    </div>
  );
}
