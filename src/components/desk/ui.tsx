"use client";
import type { ReactNode } from "react";
import { Archive, CheckCircle2, Clock, Lock, UserRound, CircleCheckBig } from "lucide-react";
import type { Card, Fact, State } from "@/lib/desk/types";
import type { Lang, T } from "./i18n";

export const STATE_ICON: Record<State, typeof Lock> = { ready: CheckCircle2, todo: UserRound, blocked: Lock, wait: Clock, closed: Archive, done: CircleCheckBig };
export const STATE_STYLE: Record<State, string> = {
  ready: "text-ok bg-white ring-ok", todo: "text-warn bg-white ring-warn", blocked: "text-signal bg-white ring-signal",
  wait: "text-mute bg-white ring-hair", closed: "text-mute bg-canvas ring-hair", done: "text-accent bg-white ring-accent",
};

export const fmtEur = (lang: Lang, n: number, digits = 0) => n.toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR", minimumFractionDigits: digits, maximumFractionDigits: digits });
export const fmtN = (lang: Lang, n: number) => n.toLocaleString(lang === "fr" ? "fr-FR" : "en-GB");

export function StateBadge({ state, t }: { state: State; t: T }) {
  const Icon = STATE_ICON[state];
  return <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ${STATE_STYLE[state]}`}><Icon size={16} aria-hidden /> {t(`state.${state}`)}</span>;
}

const REASON_EN: Record<string, string> = { "nouvelle panne": "new breakdown", "suivi d'intervention": "intervention follow-up", facture: "invoice", devis: "quote", question: "question", autre: "other", "non renseigné": "not filled in" };

export function factValue(f: Fact, t: T, lang: Lang): string {
  const n = Number(f.v);
  switch (f.k) {
    case "p_late": case "accept": return t("v.pct", { n: f.v });
    case "oldest": case "age": return t("v.days", { n: f.v });
    case "wait": return t("v.secs", { n: f.v });
    case "risk": case "expected": return fmtEur(lang, n);
    case "reason": return lang === "en" ? REASON_EN[f.v] ?? f.v : f.v;
    case "grade": return `${f.v} · ${t("grade.explain")}`;
    case "contract": return f.vk ? [t(f.vk), f.v].filter(Boolean).join(" · ") : f.v;
    case "kind": return t(f.vk ?? "") || f.v;
    case "next_visit": case "sent": return f.vk ? t(f.vk) : f.v;
    default: return f.v;
  }
}

export function Facts({ card, t, lang }: { card: Card; t: T; lang: Lang }) {
  return (
    <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
      {card.facts.filter((f) => !(f.k === "risk" && card.desk !== "collections")).map((f) => (
        <div key={f.k} className="min-w-0">
          <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mute">{t(`k.${f.k}`)}</dt>
          <dd className={`text-sm text-ink ${f.mono ? "font-mono text-sm" : ""} break-words`}>{factValue(f, t, lang) || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Rows({ card, t, lang }: { card: Card; t: T; lang: Lang }) {
  if (!card.rows.length || !card.rowKeys) return null;
  const billing = card.desk === "billing";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{billing ? t("lines") : t("invoices")}</caption>
        <thead><tr className="text-sm text-mute">{card.rowKeys.filter(Boolean).map((k) => <th key={k} scope="col" className={`py-2 pr-3 font-medium ${k?.endsWith("amount") ? "text-right" : ""}`}>{t(k!)}</th>)}</tr></thead>
        <tbody>
          {card.rows.map((r) => (
            <tr key={r.id} className={`border-t border-hair ${r.id === "total" ? "font-semibold text-ink" : "text-ink"}`}>
              {billing ? (
                <>
                  <th scope="row" className="py-2 pr-3 font-medium">{t(r.id)}</th>
                  <td className="py-2 pr-3 text-mute">{t(r.a ?? "")}{r.b ? ` · ${r.b} h` : ""}</td>
                </>
              ) : (
                <>
                  <th scope="row" className="py-2 pr-3 font-mono text-[14px] font-normal">{r.id}</th>
                  <td className="py-2 pr-3">{r.a ? new Date(r.a + "T12:00:00").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB") : "—"}<span className="block text-sm text-mute">{t("row.late", { n: r.n ?? 0 })}{Number(r.c) > 0 ? ` · ${t("row.reminders", { n: r.c ?? 0 })}` : ""}</span></td>
                </>
              )}
              <td className="py-2 text-right tabular-nums">{fmtEur(lang, r.x ?? 0, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Tag({ code, t }: { code: string; t: T }) {
  const key = `tag.${code}`;
  const label = t(key);
  if (label === key) return <span className=" bg-canvas px-2 py-0.5 text-sm text-ink">{code}</span>;
  const warn = ["never_reminded", "to_confirm", "approx_contract", "unknown_caller", "never_sent"].includes(code);
  return <span className={`px-2 py-0.5 text-[11px] font-medium ${warn ? "bg-canvas text-warn ring-1 ring-warn" : "bg-canvas text-ink"}`}>{label}</span>;
}

export function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="border-t border-hair pt-4">
      <h3 id={id} className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-mute">{title}</h3>
      {children}
    </section>
  );
}

export const DESK_CODE: Record<string, string> = { collections: "COL", billing: "BIL", quotes: "QUO", service: "SRV", warranties: "WAR" };
export const LEVEL_STYLE: Record<number, { rule: string; bar: string; label: string }> = {
  1: { rule: "shadow-[inset_3px_0_0_#5a4ee6]", bar: "bg-gradient-to-r from-[#7065f1] to-[#b06cf5]", label: "text-[#5a4ee6]" },
  2: { rule: "shadow-[inset_3px_0_0_#45a6f2]", bar: "bg-gradient-to-r from-[#45a6f2] to-[#7ec8ff]", label: "text-sky-700" },
  3: { rule: "shadow-[inset_3px_0_0_#9AA1AC]", bar: "bg-slate-300", label: "text-mute" },
};
/** Minutes of work shown as hours once it is more than an hour. */
export const fmtDur = (lang: Lang, min: number) => (min < 90 ? `${fmtN(lang, Math.round(min))} min` : `${(min / 60).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 1 })} h`);
