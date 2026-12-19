"use client";

import Link from "next/link";
import { usePoll } from "@/lib/useApi";
import { FEE, roi } from "@/lib/offer";

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export default function Contrat() {
  const d = usePoll<{ signed_eur: number; saved_eur: number; validated: number; losses: { total_eur: number } }>("/api/direction", 3000);
  const rec = d?.saved_eur ?? 0;
  const signed = d?.signed_eur ?? 0;
  const yearFee = FEE.monthly * 12;
  const PRICE: [string, string, string][] = [
    ["Mise en place et mode ombre (30 jours)", "0 €", "Nous prenons le risque du démarrage ; la DAF voit le taux d'accord avant de payer."],
    ["Forfait mensuel", `${FEE.monthly} € HT / mois (${yearFee.toLocaleString("fr-FR")} € par an, sous le seuil de 10 000 €)`, "Couvre l'hébergement en Union européenne et les modèles d'IA."],
    ["Part au résultat", "10 % des euros encaissés grâce à une action validée, uniquement sur la base « sauvée » (factures de plus de 14 jours, garanties, factures jamais relancées), plafonnée pour que le total annuel reste sous 10 000 € ; au-delà, accord écrit de l'administratrice requis", "Brévane ne paie que sur l'argent encaissé qu'elle n'aurait pas eu, jamais sur du signé non payé."],
    ["Garantie", "Si, sur les 3 premiers mois, les euros sauvés encaissés sont inférieurs à ce que nous avons facturé, la différence est remboursée", "Le risque reste de notre côté."],
    ["Dossier pour l'administratrice", "Inclus", "Pièce exigée par le tribunal avant le 30 juin 2027."],
    ["Résiliation", "À tout moment, préavis de 30 jours ; données et règles rendues à Brévane", "Aucune dépendance."],
  ];
  const CLAUSES: [string, string][] = [
    ["Parties", "Notre équipe, agence IA (le prestataire), et Brévane Froid & Cuisine SAS, représentée par sa direction, avec information de l'administratrice judiciaire."],
    ["Objet", "Mise à disposition du Cockpit Brévane : voix client et technicien, file d'actions signées, tableau de direction."],
    ["Phases", "Janvier : mise en place et mode ombre. Février : production sur Paris. Mars : extension à Lyon. Avril à juin : bilan et dossier tribunal."],
    ["Prix", "Selon le tableau ci-dessus. Forfait annuel : 7 200 € HT. Forfait et part au résultat cumulés ne dépassent pas 9 900 € HT sur douze mois sans accord écrit de l'administratrice judiciaire, conformément à la sauvegarde."],
    ["Mesure du résultat", "Un « euro signé » est un montant hors taxes issu d'une action validée dans le journal. Seuls comptent pour la part au résultat les euros signés de la base sauvée (ce que Brévane n'aurait pas eu sans l'outil), et seulement une fois encaissés. La DAF peut auditer chaque ligne."],
    ["Données", "Hébergées en Union européenne, masquées avant l'IA (noms, téléphones, SIRET), accessibles par rôle ; réversibilité complète."],
    ["Ce que nous ne promettons pas", "Un montant de récupération garanti (les estimations sont des fourchettes), ni une conformité réglementaire certifiée."],
    ["Durée et sortie", "Douze mois, résiliable avec 30 jours de préavis."],
    ["Signatures", "Pour Brévane : ____________________     Pour le prestataire : ____________________"],
  ];
  return (
    <div className="min-h-dvh bg-[#f7f6f2] text-slate-800">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <div className="flex items-center justify-between print:hidden">
          <Link href="/direction" className="text-sm text-slate-500">← Direction</Link>
          <button onClick={() => window.print()} className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">Imprimer / PDF</button>
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Proposition de contrat · Cockpit Brévane</h1>
        <p className="mt-2 text-slate-600">Presque rien au départ, payé sur l&apos;argent réellement encaissé, avec un plafond de risque pour Brévane. Conforme à la sauvegarde : aucun investissement de plus de 10 000 € sans accord.</p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Box label="Euros signés à ce jour" value={eur(signed)} sub={`dont sauvés : ${eur(rec)}`} />
          <Box label="Nos frais correspondants" value={eur(FEE.monthly + FEE.share * rec)} sub={`${FEE.monthly} € de forfait + 10 % du sauvé, une fois encaissé`} />
          <Box label="Retour sur frais" value={rec ? `× ${roi(rec).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}` : "—"} sub="calculé sur les actions réellement signées" />
        </div>

        <h2 className="mt-10 text-xl font-semibold">Structure du prix</h2>
        <div className="overflow-x-auto">
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-slate-500"><tr><th className="py-2">Élément</th><th>Proposition</th><th>Pourquoi</th></tr></thead>
          <tbody>{PRICE.map(([a, b, c]) => <tr key={a} className="border-t border-slate-200 align-top"><td className="py-2 pr-3 font-medium">{a}</td><td className="py-2 pr-3">{b}</td><td className="py-2 text-slate-600">{c}</td></tr>)}</tbody>
        </table></div>

        <h2 className="mt-10 text-xl font-semibold">Le contrat en une page</h2>
        <ol className="mt-3 space-y-2 text-sm">{CLAUSES.map(([a, b], i) => <li key={a}><b>{i + 1}. {a} :</b> {b}</li>)}</ol>
        <p className="mt-8 text-xs text-slate-500">Projet de démonstration préparé pour le hackathon Kaoly, pas un conseil juridique. Montants de l&apos;offre : proposition de travail de l&apos;équipe, ils ne viennent pas des données.</p>
      </div>
    </div>
  );
}

function Box({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}
