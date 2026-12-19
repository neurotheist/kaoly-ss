"use client";
// Créances: the CFO's request ("a receivables dashboard by customer and a collections follow-up plan"), as a view of the CEO cockpit.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Card, Kicker, Stat, eur, eur2, keur, num, pct0, dateFr } from "./ui";

export type Rec = {
  as_of: string; data_through: string;
  open: { count: number; eur: number; not_due_eur: number }; overdue: { count: number; eur: number }; never_reminded: { count: number; eur: number };
  over_180: { count: number; eur: number };
  aging: { key: string; label: string; count: number; eur: number; never_reminded: number; never_eur: number }[];
  dso: { computed_days: number; claimed_days: number; open_ttc: number; revenue_12m_ttc: number };
  payment: { median_terms_days: number; median_days_to_pay: number; paid_late_share: number; median_days_late_when_late: number; reminders_per_invoice: number };
  by_branch: Record<string, { overdue_count: number; overdue_eur: number; never_reminded: number; never_reminded_eur: number; median_days_to_pay: number; paid_late_share: number }>;
  top10_share: number; customers_total: number;
};
type Cust = { client_id: string; name: string; overdue_eur: number; overdue_n: number; oldest_days_late: number; reminders: number; never_n: number; never_eur: number; branches: string[]; grade: string | null };
type L = { id: string; branch: string; amount: number; due: string; days_late: number; reminders: number };
const GRADE = "A: paie à l'heure · B: parfois en retard · C: souvent en retard · D: presque toujours en retard";

export function ReceivablesView({ rec, why }: { rec: Rec; why: (id: string) => void }) {
  const [custs, setCusts] = useState<Cust[] | null>(null);
  const [q, setQ] = useState("");
  const [onlyNever, setOnlyNever] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lines, setLines] = useState<Record<string, L[]>>({});
  useEffect(() => { fetch("/api/cockpit/receivables").then((r) => r.json()).then((j) => setCusts(j.customers)); }, []);
  const maxAging = Math.max(...rec.aging.map((a) => a.eur));
  const a = Object.fromEntries(rec.aging.map((x) => [x.key, x]));
  const old = a["91-180"].never_eur + a[">180"].never_eur;
  const oldN = a["91-180"].never_reminded + a[">180"].never_reminded;
  const young = a["0-30"].never_eur + a["31-60"].never_eur + a["61-90"].never_eur;
  const youngN = a["0-30"].never_reminded + a["31-60"].never_reminded + a["61-90"].never_reminded;
  const asked = ["61-90", "91-180", ">180"].reduce((s, k) => s + (a[k].eur - a[k].never_eur), 0);
  const askedN = ["61-90", "91-180", ">180"].reduce((s, k) => s + (a[k].count - a[k].never_reminded), 0);
  const rows = (custs ?? []).filter((c) => (!onlyNever || c.never_n > 0) && (!q || c.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 60);
  const toggle = async (id: string) => {
    setOpenId(openId === id ? null : id);
    if (!lines[id]) { const j = await fetch(`/api/cockpit/receivables?client=${id}`).then((r) => r.json()); setLines((m) => ({ ...m, [id]: j.lines })); }
  };
  return (
    <>
      <p className="text-[17px] text-slate-400">De l&apos;argent déjà gagné qui n&apos;est pas encore encaissé. C&apos;est de la <b>trésorerie</b>, pas du résultat : ces chiffres ne comptent pas dans la cascade. Factures arrêtées au {dateFr(rec.data_through)}.</p>
      <Card>
        <Kicker>Les cinq chiffres de trésorerie</Kicker>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Créances ouvertes TTC" value={keur(rec.open.eur)} sub={`${num(rec.open.count)} factures`} />
          <Stat label="Dont échues" value={keur(rec.overdue.eur)} sub={`${num(rec.overdue.count)} factures`} tone="text-amber-300" />
          <Stat label="Jamais relancées" value={keur(rec.never_reminded.eur)} sub={`${num(rec.never_reminded.count)} factures`} tone="text-red-300" />
          <Stat label="De plus de 180 jours" value={keur(rec.over_180.eur)} sub={`${num(rec.over_180.count)} factures`} tone="text-red-300" />
          <Stat label="DSO calculé" value={`${Math.round(rec.dso.computed_days)} j`} sub={`${rec.dso.claimed_days} j annoncés`} />
        </div>
        <button onClick={() => why("dso")} className="mt-3 text-sm font-medium text-sky-300">Pourquoi {Math.round(rec.dso.computed_days)} jours et non {rec.dso.claimed_days} ? Comment c&apos;est calculé</button>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <Kicker>Ancienneté des factures échues (jours après l&apos;échéance)</Kicker>
          <div className="mt-3 space-y-2.5">
            {rec.aging.map((x) => (
              <div key={x.key}>
                <div className="flex justify-between text-[15px]"><span>{x.label}</span><span className="tabular-nums"><b>{keur(x.eur)}</b> · {num(x.count)} factures</span></div>
                <div className="mt-1 h-2.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-400" style={{ width: `${(x.eur / maxAging) * 100}%` }} /></div>
                <div className="text-sm text-slate-400">dont {num(x.never_reminded)} jamais relancées ({keur(x.never_eur)})</div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <Kicker>Le plan de relance, plus ancien d&apos;abord</Kicker>
          <ol className="mt-3 space-y-3 text-[15px]">
            <li className="rounded-xl bg-white/[0.05] p-3"><b>1 · Jamais relancées, plus de 90 jours</b><div className="tabular-nums">{keur(old)} · {num(oldN)} factures</div><div className="text-sm text-slate-400">Plus on attend, moins on récupère. Une relance par facture, rédigée par l&apos;agent, signée par une personne.</div></li>
            <li className="rounded-xl bg-white/[0.05] p-3"><b>2 · Jamais relancées, de 0 à 90 jours</b><div className="tabular-nums">{keur(young)} · {num(youngN)} factures</div><div className="text-sm text-slate-400">La masse : aucune relance aujourd&apos;hui, même pour les petits montants.</div></li>
            <li className="rounded-xl bg-white/[0.05] p-3"><b>3 · Déjà relancées, impayées de plus de 60 jours</b><div className="tabular-nums">{keur(asked)} · {num(askedN)} factures</div><div className="text-sm text-slate-400">Appel de la DAF, puis mise en demeure.</div></li>
          </ol>
          <Link href="/admin?desk=collections" className="mt-3 inline-flex items-center gap-1 text-[15px] font-medium text-sky-300">Préparer les relances dans la file d&apos;actions <ArrowRight size={16} /></Link>
        </Card>
      </div>

      <Card>
        <Kicker>Ce qui ressort des données</Kicker>
        <ul className="mt-2 space-y-1.5 text-[15px] text-slate-200">
          <li>Les 10 plus gros débiteurs ne pèsent que <b>{pct0(rec.top10_share)}</b> des factures échues, réparties sur {num(rec.customers_total)} clients : le problème est dans la masse, pas dans quelques comptes.</li>
          <li><b>{pct0(rec.payment.paid_late_share)}</b> des factures payées l&apos;ont été après l&apos;échéance (retard médian de {rec.payment.median_days_late_when_late} jours). Délai de paiement médian : {rec.payment.median_days_to_pay} jours, pour une échéance contractuelle médiane de {rec.payment.median_terms_days} jours.</li>
          <li>Une facture reçoit en moyenne {rec.payment.reminders_per_invoice.toLocaleString("fr-FR")} relance.</li>
        </ul>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <Kicker>Par client (Paris et Lyon réunis)</Kicker>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un client" className="ml-auto min-w-44 rounded-lg border border-white/15 bg-transparent px-3 py-1.5 text-[15px]" />
          <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" checked={onlyNever} onChange={(e) => setOnlyNever(e.target.checked)} /> Jamais relancé</label>
        </div>
        {!custs ? <div className="mt-3 text-slate-400">Chargement…</div> : (
          <div className="mt-3 divide-y divide-white/5">
            {rows.map((c) => (
              <div key={c.client_id}>
                <button onClick={() => toggle(c.client_id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 py-2.5 text-left hover:bg-white/[0.04] md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                  <div className="min-w-0"><div className="truncate font-medium">{c.name}</div><div className="text-sm text-slate-400">{c.branches.join(" + ")}{c.grade ? ` · payeur ${c.grade}` : ""}</div></div>
                  <div className="text-right font-semibold tabular-nums">{eur(c.overdue_eur)}</div>
                  <div className="hidden text-right text-slate-400 md:block">{c.overdue_n} fact. · {c.oldest_days_late} j</div>
                  <div className="hidden text-right text-slate-400 md:block">{c.never_n ? `${c.never_n} jamais relancée${c.never_n > 1 ? "s" : ""}` : "relancé"}</div>
                  <ChevronDown size={16} className={`hidden text-slate-400 md:block ${openId === c.client_id ? "rotate-180" : ""}`} />
                </button>
                {openId === c.client_id && (
                  <div className="mb-3 rounded-xl bg-white/[0.04] p-3 text-[15px]">
                    {(lines[c.client_id] ?? []).map((l) => <div key={l.id} className="flex justify-between gap-3 py-1"><span>{l.id} · {l.branch} · échue le {l.due} ({l.days_late} j)</span><span className="tabular-nums">{eur2(l.amount)} · {l.reminders} relance{l.reminders > 1 ? "s" : ""}</span></div>)}
                    {!lines[c.client_id] && <span className="text-slate-400">Chargement…</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 text-sm text-slate-400">Les 60 premiers sur {num(rec.customers_total)} clients, par montant échu. {GRADE}.</div>
      </Card>
    </>
  );
}
