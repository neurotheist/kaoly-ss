"use client";
import { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import type { Lang, T } from "./i18n";
import { fmtEur } from "./ui";

type Client = {
  id: string; name: string; branches: string[]; address: string; phone: string | null;
  contract: { id: string; tier: string; status: string; end: string | null } | null; machines: number;
  next_visits: { date: string; slot: string; tech: string | null; type: string; note: string | null }[];
  overdue: { count: number; eur: number; never_reminded: number }; open_quotes: { count: number; eur: number }; unbilled: { count: number; eur: number; billable_now: number };
};

/** The client in one view: what takes a minute per call today (interview 04), and answers "when does the technician arrive?". */
export function ClientFinder({ t, lang }: { t: T; lang: Lang }) {
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<{ id: string; name: string; branches: string[]; address: string }[]>([]);
  const [card, setCard] = useState<Client | null>(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const h = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`/api/desk/client?q=${encodeURIComponent(q)}`, { cache: "no-store" });
        const d = await r.json();
        setMatches(d.matches ?? []); setCard(d.card ?? null); setAsked(true);
      } finally { setBusy(false); }
    }, 280);
    return () => clearTimeout(h);
  }, [q]);
  const pick = async (id: string) => { const r = await fetch(`/api/desk/client?id=${id}`); const d = await r.json(); if (d.card) setCard(d.card); };
  const dt = (s: string) => new Date(s + "T12:00:00").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { weekday: "short", day: "numeric", month: "short" });

  return (
    <details className="rounded-2xl border border-slate-200 bg-white">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 text-base font-semibold text-slate-900"><Search size={18} aria-hidden /> {t("find")}<span className="ml-2 hidden text-sm font-normal text-slate-600 sm:inline">{t("find_help")}</span></summary>
      <div className="space-y-3 border-t border-slate-200 p-4">
        <label htmlFor="find-q" className="sr-only">{t("find")}</label>
        <div className="flex items-center gap-2">
          <input id="find-q" type="search" value={q} onChange={(e) => { const v = e.target.value; setQ(v); if (v.trim().length < 2) { setMatches([]); setCard(null); setAsked(false); } }} placeholder={t("find_ph")} autoComplete="off" className="min-h-11 w-full rounded-lg border border-slate-300 bg-slate-100 px-3 text-base text-slate-900 placeholder:text-slate-500" />
          {busy && <Loader2 size={18} className="animate-spin text-slate-600" aria-label={t("loading")} />}
        </div>
        <div role="status" className="sr-only">{asked ? (matches.length ? `${matches.length}` : t("find_none")) : ""}</div>
        {asked && !matches.length && <p className="text-base text-slate-700">{t("find_none")}</p>}
        {matches.length > 1 && (
          <ul className="flex flex-wrap gap-2" aria-label={t("find")}>
            {matches.map((m) => (
              <li key={m.id}><button type="button" onClick={() => pick(m.id)} aria-pressed={card?.id === m.id} className={`min-h-11 rounded-lg px-3 text-base ring-1 ${card?.id === m.id ? "bg-sky-100 text-slate-900 ring-sky-600" : "bg-white text-slate-800 ring-slate-300"}`}>{m.name}</button></li>
            ))}
          </ul>
        )}
        {card && (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-xl font-semibold text-slate-900">{card.name}</h3>
              <p className="text-base text-slate-700">{card.branches.join(" + ")} · {card.address}</p>
              {card.phone && <p className="text-base text-slate-700">☎ {card.phone}</p>}
              <dl className="mt-3 space-y-2 text-base">
                <div><dt className="text-sm text-slate-600">{t("c_contract")}</dt><dd className="text-slate-900">{card.contract ? `${card.contract.tier} · ${card.contract.id} · ${t(`contract.${card.contract.status === "actif" ? "active" : card.contract.status === "résilié" ? "cancelled" : "lapsed"}`)}` : t("contract.none")}</dd></div>
                <div><dt className="text-sm text-slate-600">{t("c_machines")}</dt><dd className="text-slate-900">{card.machines}</dd></div>
              </dl>
            </div>
            <dl className="space-y-2 text-base">
              <div><dt className="text-sm text-slate-600">{t("c_next")}</dt><dd className="text-slate-900">{card.next_visits.length ? card.next_visits.map((v) => <span key={v.date + v.slot} className="block">{dt(v.date)} · {v.slot}{v.tech ? ` · ${v.tech}` : ""}</span>) : t("visit.none")}</dd></div>
              <div><dt className="text-sm text-slate-600">{t("c_owes")}</dt><dd className="text-slate-900">{card.overdue.count ? `${card.overdue.count} · ${fmtEur(lang, card.overdue.eur)} · ${t("never_rem", { n: card.overdue.never_reminded })}` : t("none")}</dd></div>
              <div><dt className="text-sm text-slate-600">{t("c_quotes")}</dt><dd className="text-slate-900">{card.open_quotes.count ? `${card.open_quotes.count} · ${fmtEur(lang, card.open_quotes.eur)}` : t("none")}</dd></div>
              <div><dt className="text-sm text-slate-600">{t("c_unbilled")}</dt><dd className="text-slate-900">{card.unbilled.count ? `${card.unbilled.count} · ${fmtEur(lang, card.unbilled.eur)} · ${t("billable_now", { n: card.unbilled.billable_now })}` : t("none")}</dd></div>
            </dl>
          </div>
        )}
      </div>
    </details>
  );
}

type Std = Record<string, { manual: number; tool: number; basis: "declared" | "estimate"; source: string }>;

/** Hours returned and the minutes behind them. Only the Direction signs a change. */
export function DirectionPanel({ t, lang, hours, standards, by, isDirection, directionNames, onDone }: {
  t: T; lang: Lang; hours: { hours: number; declared_share: number; by_desk: Record<string, { cards: number; hours: number }> }; standards: Std; by: string; isDirection: boolean; directionNames: readonly string[]; onDone: () => void;
}) {
  const [vals, setVals] = useState<Record<string, { manual: number; tool: number }>>(() => Object.fromEntries(Object.entries(standards).map(([k, v]) => [k, { manual: v.manual, tool: v.tool }])));
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/desk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "standards", by, minutes: vals, reason }) });
    const d = await r.json(); setBusy(false);
    if (d.ok) { setMsg({ ok: true, text: t("std_ok") }); setReason(""); onDone(); } else setMsg({ ok: false, text: d.error ?? t("err_generic") });
  };
  return (
    <details className="rounded-2xl border border-slate-200 bg-white">
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 text-base font-semibold text-slate-900">
        <span>{t("hours_returned")} · {t("total_h", { h: hours.hours.toLocaleString(lang === "fr" ? "fr-FR" : "en-GB") })}</span><span className="text-sm font-normal text-slate-600">{t("direction")}</span>
      </summary>
      <div className="space-y-4 border-t border-slate-200 p-4">
        <p className="text-base text-slate-800">{t("hours_note", { declared: hours.declared_share })}</p>
        {Object.keys(hours.by_desk).length > 0 && <ul className="flex flex-wrap gap-2" aria-label={t("hours_by")}>{Object.entries(hours.by_desk).map(([k, v]) => <li key={k} className="rounded-lg bg-white px-3 py-1.5 text-base text-slate-900 ring-1 ring-slate-200">{t(`desk.${k}`)} · {v.cards} {t("cards")} · {t("total_h", { h: v.hours })}</li>)}</ul>}
        <h3 className="text-base font-semibold text-slate-900">{t("standards")}</h3>
        <p className="text-sm text-slate-600">{t("standards_help")}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-base">
            <caption className="sr-only">{t("standards")}</caption>
            <thead><tr className="text-sm text-slate-600"><th scope="col" className="py-2 pr-3 font-medium">{t("standards")}</th><th scope="col" className="py-2 pr-3 font-medium">{t("manual")} ({t("min")})</th><th scope="col" className="py-2 pr-3 font-medium">{t("tool")} ({t("min")})</th><th scope="col" className="py-2 font-medium">{t("basis")}</th></tr></thead>
            <tbody>
              {Object.entries(standards).map(([k, s]) => (
                <tr key={k} className="border-t border-slate-200 align-top">
                  <th scope="row" className="py-2 pr-3 font-medium text-slate-900">{t(`std.${k}`)}<span className="block text-sm font-normal text-slate-600">{s.source}</span></th>
                  {(["manual", "tool"] as const).map((f) => (
                    <td key={f} className="py-2 pr-3"><label className="sr-only" htmlFor={`${k}-${f}`}>{t(`std.${k}`)} {t(f)}</label>
                      <input id={`${k}-${f}`} inputMode="decimal" disabled={!isDirection} value={vals[k]?.[f] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [k]: { ...v[k], [f]: Number(e.target.value.replace(",", ".")) || 0 } }))} className="min-h-11 w-24 rounded-lg border border-slate-300 bg-slate-100 px-3 text-base text-slate-900 disabled:opacity-60" /></td>
                  ))}
                  <td className="py-2 text-base text-slate-800">{t(`basis.${s.basis}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {isDirection ? (
          <div className="space-y-2">
            <label htmlFor="std-reason" className="text-base font-medium text-slate-900">{t("reason")}</label>
            <textarea id="std-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="w-full rounded-lg border border-slate-300 bg-slate-100 p-3 text-base text-slate-900" />
            <button type="button" disabled={busy || !reason.trim()} onClick={save} className="min-h-12 rounded-xl bg-sky-400 px-5 text-base font-semibold text-slate-950 disabled:opacity-50">{t("save_standards")}</button>
          </div>
        ) : <p className="text-base text-amber-900">{t("lift_only")} ({directionNames.join(" / ")})</p>}
        <div role="status" className={msg ? (msg.ok ? "text-base text-emerald-900" : "text-base text-red-800") : "sr-only"}>{msg?.text}</div>
      </div>
    </details>
  );
}

type Bucket = { id: string; from: number; to: number; count: number; eur: number; lifted: boolean; open: number };
/** Blocked visits grouped by age, with the Direction's unlock. */
export function Buckets({ t, lang, buckets, active, onPick, isDirection, by, onDone }: {
  t: T; lang: Lang; buckets: Bucket[]; active: string | null; onPick: (id: string | null) => void; isDirection: boolean; by: string; onDone: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lift = async (bucket: string) => {
    setBusy(true); setErr(null);
    const r = await fetch("/api/desk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "lift", bucket, by, reason }) });
    const d = await r.json(); setBusy(false);
    if (d.ok) { setOpen(null); setReason(""); onDone(); } else setErr(d.error ?? t("err_generic"));
  };
  return (
    <section aria-labelledby="buckets-h" className="rounded-2xl border border-red-300 bg-red-50 p-4">
      <h3 id="buckets-h" className="text-base font-semibold text-slate-900">{t("buckets")}</h3>
      <p className="mb-3 text-sm text-slate-700">{t("lift_help")}</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {buckets.map((b) => (
          <li key={b.id} className="rounded-xl bg-slate-100 p-3 ring-1 ring-slate-200">
            <p className="text-lg font-semibold text-slate-900">{b.to > 9999 ? t("bucket_last", { a: b.from - 1 }) : t("bucket", { a: b.from, b: b.to })}</p>
            <p className="text-base text-slate-800">{b.count.toLocaleString(lang === "fr" ? "fr-FR" : "en-GB")} · {fmtEur(lang, b.eur)}</p>
            {b.lifted && <p className="text-sm text-emerald-900">{t("lifted")} · {t("bucket_open", { n: b.open })}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => onPick(active === b.id ? null : b.id)} aria-pressed={active === b.id} className={`min-h-11 rounded-lg px-3 text-base ring-1 ${active === b.id ? "bg-sky-100 text-slate-900 ring-sky-600" : "text-slate-800 ring-slate-300"}`}>{t("view_blocked")}</button>
              {!b.lifted && <button type="button" onClick={() => { setOpen(open === b.id ? null : b.id); setErr(null); }} aria-expanded={open === b.id} className="min-h-11 rounded-lg px-3 text-base text-red-900 ring-1 ring-red-600">{t("lift")}</button>}
            </div>
            {open === b.id && (
              <div className="mt-3 space-y-2">
                {!isDirection ? <p className="text-base text-amber-900">{t("lift_only")}</p> : (
                  <>
                    <label htmlFor={`lift-${b.id}`} className="text-base font-medium text-slate-900">{t("lift_why")}</label>
                    <textarea id={`lift-${b.id}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="w-full rounded-lg border border-slate-300 bg-slate-100 p-3 text-base text-slate-900" />
                    <button type="button" disabled={busy || !reason.trim()} onClick={() => lift(b.id)} className="min-h-11 rounded-lg bg-red-300 px-4 text-base font-semibold text-slate-950 disabled:opacity-50">{t("lift")}</button>
                  </>
                )}
                <div role="alert" className={err ? "text-base text-red-800" : "sr-only"}>{err}</div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
