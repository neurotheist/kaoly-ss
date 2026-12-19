"use client";
import { useRef, useState } from "react";
import { Check, Loader2, Pencil, Sparkles, X } from "lucide-react";
import type { Card } from "@/lib/desk/types";
import type { Lang, T } from "./i18n";
import { Facts, Rows, Section, StateBadge, Tag, fmtEur } from "./ui";

export type Act = (a: { decision: "validate" | "modify" | "refuse"; amount?: number; reason?: string; message?: { subject: string; body: string } }) => Promise<string | null>;

/** Everything about one card on one screen: why now, the proof, the message, the buttons. No click needed to see the facts. */
export function Detail({ card, t, lang, onAct, onRewrite, signer, secondSame, lockedMsg, headingRef }: {
  card: Card; t: T; lang: Lang; onAct: Act; onRewrite: () => Promise<string | null>; signer: string; secondSame: boolean; lockedMsg?: string | null; headingRef: React.RefObject<HTMLHeadingElement | null>;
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
  const actionable = (card.state === "ready" || card.state === "todo" || card.state === "wait") && !lockedMsg;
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
          <h2 id="card-title" ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent">{card.title}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">{card.tags.map((x) => <Tag key={x} code={x} t={t} />)}</div>
        </div>
        <div className="text-right">
          <StateBadge state={card.state} t={t} />
          {card.eur > 0 && <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">{fmtEur(lang, card.eur, card.desk === "billing" || card.desk === "warranties" ? 2 : 0)}</p>}
          {card.eur > 0 && <p className="text-sm text-mute">{t(`eur.${card.eurKey}`)}</p>}
        </div>
      </div>

      <p className=" bg-canvas p-3 text-[15px] leading-snug text-ink ring-1 ring-accent">{t(`why.${card.why.code}`, (card.why.p && "eur" in card.why.p ? { ...card.why.p, eur: fmtEur(lang, Number(card.why.p.eur)) } : card.why.p) as Record<string, string | number>)}</p>

      {card.decision && (
        <p role="status" className={` p-3 text-sm ring-1 ${card.decision.pending_second ? "bg-canvas text-warn ring-warn" : card.decision.decision === "refuse" ? "bg-canvas text-signal ring-signal" : "bg-canvas text-ok ring-ok"}`}>
          {card.decision.pending_second ? t("second_wait", { by: card.decision.by }) : `${card.decision.decision === "refuse" ? t("refused") : card.decision.decision === "modify" ? t("edited") : t("approved")} · ${card.decision.by} · ${new Date(card.decision.at).toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit" })}${card.decision.reason ? ` · ${card.decision.reason}` : ""}`}
        </p>
      )}

      {card.state === "blocked" && card.desk === "billing" && <p className="text-sm text-ink">{t("blocked_how")}</p>}
      <Section title={t("facts")} id="facts-h"><Facts card={card} t={t} lang={lang} /></Section>
      {card.rows.length > 0 && <Section title={card.desk === "billing" ? t("lines") : `${t("invoices")} (${card.rows.length})`} id="rows-h"><Rows card={card} t={t} lang={lang} /></Section>}

      {card.message && (
        <Section title={card.desk === "service" ? t("sms_fallback") : `${t("message")} · ${card.message.channel === "sms" ? t("message_sms") : t("message_email")}`} id="msg-h">
          {card.message.channel === "email" && (
            <>
              <label htmlFor="msg-subject" className="text-sm text-mute">{t("subject")}</label>
              <input id="msg-subject" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!actionable} className="mb-3 mt-1 min-h-9 w-full  border border-hair bg-canvas px-3 text-sm text-ink" />
            </>
          )}
          <label htmlFor="msg-body" className="sr-only">{t("message")}</label>
          <textarea id="msg-body" value={body} onChange={(e) => setBody(e.target.value)} disabled={!actionable} rows={card.message.channel === "sms" ? 4 : 11} className="w-full  border border-hair bg-canvas p-3 text-sm leading-relaxed text-ink" />
          <p className="mt-2 text-sm text-mute">{card.message.source === "ai" ? t("src_ai") : t("src_template")} · {t("message_note")}</p>
          <p className="text-sm text-mute">{t("demo_note")}</p>
          {actionable && card.desk !== "service" && (
            <button type="button" onClick={rewrite} disabled={ai} className="mt-2 inline-flex min-h-9 items-center gap-2  border border-hair px-4 text-sm text-ink hover:bg-canvas">
              {ai ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Sparkles size={18} aria-hidden />} {ai ? t("rewriting") : t("rewrite")}
            </button>
          )}
        </Section>
      )}

      {lockedMsg && <p className=" bg-canvas p-3 text-sm text-warn ring-1 ring-warn">{lockedMsg}</p>}
      {card.needsSecond && actionable && <p className=" bg-canvas p-3 text-sm text-warn ring-1 ring-warn">{t("second_needed", { eur: fmtEur(lang, 5000) })}{secondSame ? ` ${t("second_same")}` : ""}</p>}

      {actionable && (
        <div className="space-y-3  border border-hair bg-white p-4">
          {(needReason || mode === "refuse") && (
            <div>
              <label htmlFor="reason" className="text-sm font-medium text-ink">{mode === "refuse" ? t("refuse_reason") : t("reason_needed")}</label>
              <textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="mt-1 w-full  border border-hair bg-canvas p-3 text-sm text-ink" />
            </div>
          )}
          {mode === "edit" && card.desk === "billing" && (
            <div>
              <label htmlFor="amount" className="text-sm font-medium text-ink">{t("bil.amount")}</label>
              <input id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="ml-3 min-h-9 w-40  border border-hair bg-canvas px-3 text-sm text-ink" />
              <p className="mt-1 text-sm text-mute">±10 % {t("reason_needed")}</p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {mode !== "refuse" && (
              <button type="button" disabled={busy || (needReason && !reason.trim())} onClick={() => (mode === "edit" && card.desk === "billing" ? run({ decision: "modify", amount: Number(amount.replace(",", ".")), reason: reason || undefined }) : validate())}
                aria-keyshortcuts="V" className="inline-flex min-h-10 items-center gap-2  bg-ink px-6 text-[15px] font-semibold text-white hover:bg-accent disabled:opacity-50">
                {busy ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <Check size={20} aria-hidden />} {msgChanged ? t("edit_validate") : label}
              </button>
            )}
            {mode === "idle" && card.desk === "billing" && (
              <button type="button" onClick={() => setMode("edit")} className="inline-flex min-h-10 items-center gap-2  border border-hair px-5 text-sm text-ink hover:bg-canvas"><Pencil size={18} aria-hidden /> {t("edit_validate")}</button>
            )}
            {mode !== "refuse" ? (
              <button type="button" onClick={() => setMode("refuse")} className="inline-flex min-h-10 items-center gap-2  border border-signal px-5 text-sm text-signal hover:bg-canvas"><X size={18} aria-hidden /> {t("refuse")}</button>
            ) : (
              <>
                <button type="button" disabled={busy || !reason.trim()} onClick={() => run({ decision: "refuse", reason })} className="inline-flex min-h-10 items-center gap-2  bg-signal px-5 text-sm font-semibold text-white disabled:opacity-50">{t("confirm_refuse")}</button>
                <button type="button" onClick={() => { setMode("idle"); setReason(""); }} className="min-h-10  border border-hair px-5 text-sm text-ink">{t("cancel")}</button>
              </>
            )}
            <span className="text-sm text-mute">{t("signing_as")} <strong className="text-ink">{signer}</strong></span>
          </div>
          <div ref={live} role="alert" aria-live="assertive" className={err ? "text-sm text-signal" : "sr-only"}>{err}</div>
        </div>
      )}
    </article>
  );
}
