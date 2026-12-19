"use client";
import { useRef, useState } from "react";
import { Check, Loader2, Pencil, Sparkles, X } from "lucide-react";
import type { Card } from "@/lib/desk/types";
import type { Lang, T } from "./i18n";
import { Facts, Rows, Section, StateBadge, Tag, fmtEur } from "./ui";

export type Act = (a: { decision: "validate" | "modify" | "refuse"; amount?: number; reason?: string; message?: { subject: string; body: string } }) => Promise<string | null>;

/** Everything about one card on one screen: why now, the proof, the message, the buttons. No click needed to see the facts. */
export function Detail({ card, t, lang, onAct, onRewrite, signer, secondSame, headingRef }: {
  card: Card; t: T; lang: Lang; onAct: Act; onRewrite: () => Promise<string | null>; signer: string; secondSame: boolean; headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const [mode, setMode] = useState<"idle" | "edit" | "refuse">("idle");
  const [reason, setReason] = useState("");
  const [subject, setSubject] = useState(card.message?.subject ?? "");
  const [body, setBody] = useState(card.message?.body ?? "");
  const [amount, setAmount] = useState(String(card.eur));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState(false);
  const live = useRef<HTMLDivElement>(null);

  const needReason = card.why.code === "bil.lifted" || card.state === "wait";
  const actionable = card.state === "ready" || card.state === "todo" || card.state === "wait";
  const pending = card.decision?.pending_second;
  const msgChanged = !!card.message && (subject !== card.message.subject || body !== card.message.body);
  const label = pending ? t("second") : card.desk === "service" ? t("called_back") : card.message ? t("validate_send") : t("validate");

  const run = async (a: Parameters<Act>[0]) => {
    setBusy(true); setErr(null);
    const e = await onAct(a);
    setBusy(false);
    if (e) setErr(e); else { setMode("idle"); setReason(""); }
  };
  const validate = () => run(msgChanged ? { decision: "modify", reason: reason || undefined, message: { subject, body } } : { decision: "validate", reason: reason || undefined });
  const rewrite = async () => { setAi(true); setErr(null); const e = await onRewrite(); setAi(false); if (e) setErr(e); };

  return (
    <article aria-labelledby="card-title" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="card-title" ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-sky-300">{card.title}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">{card.tags.map((x) => <Tag key={x} code={x} t={t} />)}</div>
        </div>
        <div className="text-right">
          <StateBadge state={card.state} t={t} />
          {card.eur > 0 && <p className="mt-2 text-3xl font-semibold tabular-nums text-white">{fmtEur(lang, card.eur, card.desk === "billing" || card.desk === "warranties" ? 2 : 0)}</p>}
          {card.eur > 0 && <p className="text-sm text-slate-300">{t(`eur.${card.eurKey}`)}</p>}
        </div>
      </div>

      <p className="rounded-xl bg-sky-500/10 p-3 text-lg leading-snug text-white ring-1 ring-sky-400/30">{t(`why.${card.why.code}`, card.why.p as Record<string, string | number>)}</p>

      {card.decision && (
        <p role="status" className={`rounded-xl p-3 text-base ring-1 ${card.decision.pending_second ? "bg-amber-500/10 text-amber-100 ring-amber-400/40" : card.decision.decision === "refuse" ? "bg-red-500/10 text-red-100 ring-red-400/40" : "bg-emerald-500/10 text-emerald-100 ring-emerald-400/40"}`}>
          {card.decision.pending_second ? t("second_wait", { by: card.decision.by }) : `${card.decision.decision === "refuse" ? t("refused") : card.decision.decision === "modify" ? t("edited") : t("approved")} · ${card.decision.by} · ${new Date(card.decision.at).toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit" })}${card.decision.reason ? ` · ${card.decision.reason}` : ""}`}
        </p>
      )}

      {card.state === "blocked" && card.desk === "billing" && <p className="text-base text-slate-100">{t("blocked_how")}</p>}
      <Section title={t("facts")} id="facts-h"><Facts card={card} t={t} lang={lang} /></Section>
      {card.rows.length > 0 && <Section title={card.desk === "billing" ? t("lines") : `${t("invoices")} (${card.rows.length})`} id="rows-h"><Rows card={card} t={t} lang={lang} /></Section>}

      {card.message && (
        <Section title={card.desk === "service" ? t("sms_fallback") : `${t("message")} · ${card.message.channel === "sms" ? t("message_sms") : t("message_email")}`} id="msg-h">
          {card.message.channel === "email" && (
            <>
              <label htmlFor="msg-subject" className="text-sm text-slate-300">{t("subject")}</label>
              <input id="msg-subject" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!actionable} className="mb-3 mt-1 min-h-11 w-full rounded-lg border border-white/25 bg-black/30 px-3 text-base text-white" />
            </>
          )}
          <label htmlFor="msg-body" className="sr-only">{t("message")}</label>
          <textarea id="msg-body" value={body} onChange={(e) => setBody(e.target.value)} disabled={!actionable} rows={card.message.channel === "sms" ? 4 : 11} className="w-full rounded-lg border border-white/25 bg-black/30 p-3 text-base leading-relaxed text-white" />
          <p className="mt-2 text-sm text-slate-300">{card.message.source === "ai" ? t("src_ai") : t("src_template")} · {t("message_note")}</p>
          <p className="text-sm text-slate-300">{t("demo_note")}</p>
          {actionable && card.desk !== "service" && (
            <button type="button" onClick={rewrite} disabled={ai} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/30 px-4 text-base text-white hover:bg-white/10">
              {ai ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Sparkles size={18} aria-hidden />} {ai ? t("rewriting") : t("rewrite")}
            </button>
          )}
        </Section>
      )}

      {card.needsSecond && actionable && <p className="rounded-xl bg-amber-500/10 p-3 text-base text-amber-100 ring-1 ring-amber-400/40">{t("second_needed", { eur: fmtEur(lang, 5000) })}{secondSame ? ` ${t("second_same")}` : ""}</p>}

      {actionable && (
        <div className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.04] p-4">
          {(needReason || mode === "refuse") && (
            <div>
              <label htmlFor="reason" className="text-base font-medium text-white">{mode === "refuse" ? t("refuse_reason") : t("reason_needed")}</label>
              <textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-white/25 bg-black/30 p-3 text-base text-white" />
            </div>
          )}
          {mode === "edit" && card.desk === "billing" && (
            <div>
              <label htmlFor="amount" className="text-base font-medium text-white">{t("bil.amount")}</label>
              <input id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="ml-3 min-h-11 w-40 rounded-lg border border-white/25 bg-black/30 px-3 text-base text-white" />
              <p className="mt-1 text-sm text-slate-300">±10 % {t("reason_needed")}</p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {mode !== "refuse" && (
              <button type="button" disabled={busy || (needReason && !reason.trim())} onClick={() => (mode === "edit" && card.desk === "billing" ? run({ decision: "modify", amount: Number(amount.replace(",", ".")), reason: reason || undefined }) : validate())}
                aria-keyshortcuts="V" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-500 px-6 text-lg font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
                {busy ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <Check size={20} aria-hidden />} {msgChanged ? t("edit_validate") : label}
              </button>
            )}
            {mode === "idle" && card.desk === "billing" && (
              <button type="button" onClick={() => setMode("edit")} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/30 px-5 text-base text-white hover:bg-white/10"><Pencil size={18} aria-hidden /> {t("edit_validate")}</button>
            )}
            {mode !== "refuse" ? (
              <button type="button" onClick={() => setMode("refuse")} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-red-300/50 px-5 text-base text-red-100 hover:bg-red-500/10"><X size={18} aria-hidden /> {t("refuse")}</button>
            ) : (
              <>
                <button type="button" disabled={busy || !reason.trim()} onClick={() => run({ decision: "refuse", reason })} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-red-400 px-5 text-base font-semibold text-slate-950 disabled:opacity-50">{t("confirm_refuse")}</button>
                <button type="button" onClick={() => { setMode("idle"); setReason(""); }} className="min-h-12 rounded-xl border border-white/30 px-5 text-base text-white">{t("cancel")}</button>
              </>
            )}
            <span className="text-sm text-slate-300">{t("signing_as")} <strong className="text-white">{signer}</strong></span>
          </div>
          <div ref={live} role="alert" aria-live="assertive" className={err ? "text-base text-red-200" : "sr-only"}>{err}</div>
        </div>
      )}
    </article>
  );
}
