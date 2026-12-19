"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Database, Inbox, Keyboard, Loader2, ScrollText, Zap } from "lucide-react";
import { DESKS, type Card, type DeskKey, type DeskSummary, type State } from "@/lib/desk/types";
import { Detail, type Act } from "./Detail";
import { Buckets, ClientFinder, DirectionPanel } from "./Extras";
import { makeT, type Lang } from "./i18n";
import { StateBadge, STATE_ICON, STATE_STYLE, fmtEur, fmtN } from "./ui";

type Payload = {
  desk: DeskKey; state: State; total: number; cards: Card[]; summaries: DeskSummary[]; summary: DeskSummary;
  buckets: { id: string; from: number; to: number; count: number; eur: number; lifted: boolean; open: number }[];
  hours: { hours: number; declared_share: number; by_desk: Record<string, { cards: number; hours: number }> };
  standards: Record<string, { manual: number; tool: number; basis: "declared" | "estimate"; source: string }>;
  journal: { at: string; actor: string; action: string; object: string; id: string; detail?: string }[];
  standards_version: number; signed_eur: number; saved_eur: number; roles: { desk: string; all: Record<string, string>; direction: string[] }; second_signature_eur: number;
};
const STATES: State[] = ["ready", "todo", "blocked", "wait", "closed", "done"];
const PAGE = 40;
const BATCH_MAX = 25;

/** A value kept in localStorage and read without an effect (language, text size). Server render and first paint use the default. */
function useStored<T extends string>(key: string, init: T): [T, (v: T) => void] {
  const subscribe = (cb: () => void) => { window.addEventListener("storage", cb); window.addEventListener("desk-store", cb); return () => { window.removeEventListener("storage", cb); window.removeEventListener("desk-store", cb); }; };
  const get = () => { try { return localStorage.getItem(key) ?? init; } catch { return init; } };
  const v = useSyncExternalStore(subscribe, get, () => init) as T;
  return [v, (x: T) => { try { localStorage.setItem(key, x); } catch {} window.dispatchEvent(new Event("desk-store")); }];
}

export default function DeskApp({ initialDesk = "collections", initialState }: { initialDesk?: DeskKey; initialState?: State }) {
  const [lang, setLang] = useStored<Lang>("desk.lang", "en");
  const [scale, setScale] = useStored<"100" | "115" | "130">("desk.scale", "100");
  const t = useMemo(() => makeT(lang), [lang]);
  const [desk, setDesk] = useState<DeskKey>(initialDesk);
  const [state, setState] = useState<State>(initialState ?? (initialDesk === "service" ? "todo" : "ready"));
  const [bucket, setBucket] = useState<string | null>(null);
  const [pages, setPages] = useState(1);
  const [by, setBy] = useState<string | null>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [rev, setRev] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [announce, setAnnounce] = useState("");
  const [mobileDetail, setMobileDetail] = useState(false);
  const [batchErr, setBatchErr] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const detailHead = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => { document.documentElement.style.fontSize = `${scale}%`; document.documentElement.lang = lang; return () => { document.documentElement.style.fontSize = ""; document.documentElement.lang = "en"; }; }, [scale, lang]);

  const url = `/api/desk?desk=${desk}&state=${state}&limit=${PAGE * pages}${bucket ? `&bucket=${bucket}` : ""}`;
  useEffect(() => {
    let alive = true;
    const load = async () => { try { const r = await fetch(url, { cache: "no-store" }); if (r.ok && alive) setData((await r.json()) as Payload); } catch {} };
    load();
    const h = setInterval(load, 8000);
    return () => { alive = false; clearInterval(h); };
  }, [url, rev]);

  useEffect(() => { if (!announce) return; const h = setTimeout(() => setAnnounce(""), 4500); return () => clearTimeout(h); }, [announce]);
  const refresh = useCallback(() => setRev((r) => r + 1), []);
  const signer = by ?? data?.roles.desk ?? "";
  const dir = data?.roles.direction ?? [];
  const isDirection = dir.includes(signer);
  const cards = useMemo(() => data?.cards ?? [], [data]);
  const selId = cards.some((c) => c.id === sel) ? sel : cards[0]?.id ?? null;
  const current = cards.find((c) => c.id === selId) ?? null;
  const summary = data?.summary;

  const post = async (body: unknown): Promise<{ ok?: boolean; error?: string; pending?: boolean; signed?: number }> => {
    try { const r = await fetch("/api/desk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return await r.json(); } catch { return { error: t("err_generic") }; }
  };

  const nextAfter = (id: string) => { const i = cards.findIndex((c) => c.id === id); return cards[i + 1]?.id ?? cards[i - 1]?.id ?? null; };
  const act: Act = async (a) => {
    if (!current) return t("err_generic");
    const next = nextAfter(current.id);
    const r = await post({ action: "decide", desk, card: current.id, by: signer, ...a });
    if (r.error) return r.error;
    setAnnounce(r.pending ? t("pending_saved") : `${t("saved")} ${current.title}`);
    refresh();
    if (!r.pending) { setSel(next); setTimeout(() => detailHead.current?.focus(), 150); }
    return null;
  };
  const rewrite = async () => {
    if (!current) return null;
    const r = await fetch("/api/desk/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ desk, card: current.id }) });
    const d = await r.json();
    if (!r.ok) return d.error ?? t("err_generic");
    refresh(); return null;
  };
  const batch = async () => {
    setBatchErr(null);
    const r = await post({ action: "batch", desk, cards: picked, by: signer });
    if (r.error) { setBatchErr(r.error); return; }
    setAnnounce(t("batch_done", { n: r.signed ?? picked.length })); setPicked([]); refresh();
  };

  // keyboard: J/K or arrows move, V validates; ignored while typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
      const i = cards.findIndex((c) => c.id === selId);
      if (e.key === "j" || e.key === "ArrowDown") { if (cards[i + 1]) { e.preventDefault(); setSel(cards[i + 1].id); } }
      else if (e.key === "k" || e.key === "ArrowUp") { if (cards[i - 1]) { e.preventDefault(); setSel(cards[i - 1].id); } }
      else if (e.key === "Enter" && el.closest("#queue")) { detailHead.current?.focus(); setMobileDetail(true); }
      else if (e.key === "Escape") { setMobileDetail(false); (listRef.current?.querySelector('[aria-current="true"]') as HTMLElement | null)?.focus(); }
      else if (e.key === "v" && current && (current.state === "ready" || current.state === "todo") && !current.decision?.pending_second && !(current.why.code === "bil.lifted")) { e.preventDefault(); void act({ decision: "validate" }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const tabKey = (e: React.KeyboardEvent, i: number) => {
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? DESKS.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault(); const d = DESKS[(n + DESKS.length) % DESKS.length]; switchDesk(d);
    setTimeout(() => document.getElementById(`tab-${d}`)?.focus(), 0);
  };
  const resetView = () => { setPicked([]); setBatchErr(null); setMobileDetail(false); };
  const switchDesk = (d: DeskKey) => { resetView(); setDesk(d); setState(d === "service" ? "todo" : "ready"); setBucket(null); setPages(1); setSel(null); setBy(null); setMobileDetail(false); history.replaceState(null, "", `?desk=${d}`); };
  const sum = (d: DeskKey) => data?.summaries.find((s) => s.desk === d);

  const eligibleForBatch = (c: Card) => state === "ready" && c.state === "ready" && !c.needsSecond && !c.tags.includes("to_confirm") && !(desk === "billing" && c.tags.includes("approx_contract"));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= BATCH_MAX ? p : [...p, id]));
  const secondSame = !!current?.decision?.pending_second && current.decision.by === signer;

  return (
    <div className="min-h-dvh bg-[#0b1020] text-slate-100">
      <a href="#queue" className="sr-only z-50 rounded bg-white px-4 py-3 text-base font-semibold text-slate-950 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">{t("skip")}</a>
      <header className="border-b border-white/15 px-3 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Brévane home">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-500" aria-hidden><Zap size={20} className="text-white" /></span>
            <span><span className="block text-lg font-semibold text-white">{t("title")}</span><span className="block text-sm text-slate-300">{t("subtitle")}</span></span>
          </Link>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <div className="text-right" aria-label={`${t("signed")} ${fmtEur(lang, data?.signed_eur ?? 0, 2)}`}>
              <div className="text-sm text-slate-300">{t("signed")}</div>
              <div className="text-2xl font-semibold tabular-nums text-emerald-300">{fmtEur(lang, data?.signed_eur ?? 0, 2)}</div>
              <div className="text-sm text-slate-300">{t("saved_of")}: {fmtEur(lang, data?.saved_eur ?? 0, 2)}</div>
            </div>
            <div className="text-right"><div className="text-sm text-slate-300">{t("hours_returned")}</div><div className="text-2xl font-semibold tabular-nums text-sky-200">{t("total_h", { h: (data?.hours.hours ?? 0).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB") })}</div></div>
            <div className="flex items-center gap-1.5" role="group" aria-label={t("size")}>
              {(["100", "115", "130"] as const).map((s, i) => <button key={s} type="button" aria-pressed={scale === s} aria-label={`${t("size")} ${s}%`} onClick={() => setScale(s)} className={`grid min-h-11 min-w-11 place-items-center rounded-lg ring-1 ${scale === s ? "bg-white text-slate-950 ring-white" : "text-white ring-white/40"}`}><span style={{ fontSize: 13 + i * 3 }} aria-hidden>A</span></button>)}
            </div>
            <div className="flex items-center gap-1.5" role="group" aria-label="Language">
              {(["en", "fr"] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`min-h-11 min-w-11 rounded-lg px-3 text-base font-semibold ring-1 ${lang === l ? "bg-white text-slate-950 ring-white" : "text-white ring-white/40"}`}>{l.toUpperCase()}</button>)}
            </div>
            <button type="button" onClick={() => setHelp((h) => !h)} aria-expanded={help} aria-controls="kb-help" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-base text-white ring-1 ring-white/40"><Keyboard size={18} aria-hidden /> {t("help")}</button>
            <Link href="/admin/explore" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-base text-white ring-1 ring-white/40"><Database size={18} aria-hidden /> {t("explore")}</Link>
          </div>
        </div>
        {help && <div id="kb-help" className="mt-3 rounded-xl bg-white/[0.06] p-3 text-base"><p className="font-semibold text-white">{t("kb_title")}</p><ul className="mt-1 space-y-0.5 text-slate-100"><li>{t("kb_move")}</li><li>{t("kb_open")}</li><li>{t("kb_validate")}</li><li>{t("kb_esc")}</li></ul></div>}
      </header>

      <nav aria-label="Desks" className="border-b border-white/15 px-3 sm:px-6">
        <div role="tablist" aria-label="Desks" className="flex gap-1 overflow-x-auto py-2">
          {DESKS.map((d, i) => { const s = sum(d); const n = (s?.counts.ready ?? 0) + (s?.counts.todo ?? 0); return (
            <button key={d} id={`tab-${d}`} role="tab" aria-selected={desk === d} aria-controls="queue-panel" tabIndex={desk === d ? 0 : -1} onKeyDown={(e) => tabKey(e, i)} onClick={() => switchDesk(d)}
              className={`flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-4 text-lg font-semibold ${desk === d ? "bg-white text-slate-950" : "text-white ring-1 ring-white/25 hover:bg-white/10"}`}>
              {t(`desk.${d}`)} <span className={`rounded-full px-2 text-base tabular-nums ${desk === d ? "bg-slate-900/15" : "bg-white/15"}`}>{fmtN(lang, n)}</span>
            </button>); })}
        </div>
      </nav>

      <main id="queue-panel" role="tabpanel" aria-labelledby={`tab-${desk}`} className="mx-auto max-w-[1500px] space-y-4 px-3 py-4 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold text-white sm:text-3xl">{t(`q.${desk}`)}</h1>
          <p className="mt-1 text-lg text-slate-100" aria-live="polite">
            <strong className="text-white">{t("day")} : </strong>
            {summary ? (summary.counts.ready + summary.counts.todo + summary.counts.blocked === 0 ? t("day_empty") : t("day_line", { ready: fmtN(lang, summary.counts.ready), rm: fmtN(lang, summary.minutes.ready), todo: fmtN(lang, summary.counts.todo), tm: fmtN(lang, summary.minutes.todo), blocked: fmtN(lang, summary.counts.blocked) })) : t("loading")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-base text-slate-100">{t("signing_as")}</span>
          <label className="sr-only" htmlFor="signer">{t("signing_as")}</label>
          <select id="signer" value={signer} onChange={(e) => setBy(e.target.value)} className="min-h-11 rounded-lg border border-white/30 bg-[#121830] px-3 text-base text-white">
            {data && [data.roles.desk, ...dir].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          {desk === "service" && <Link href="/boite" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-base text-white ring-1 ring-white/40"><Inbox size={18} aria-hidden /> {t("go_inbox")}</Link>}
        </div>

        <ClientFinder t={t} lang={lang} />

        <div role="tablist" aria-label="States" className="flex flex-wrap gap-2">
          {STATES.map((s) => { const n = summary?.counts[s] ?? 0; if (n === 0 && s !== state && !["ready", "todo", "done"].includes(s)) return null; const Icon = STATE_ICON[s]; return (
            <button key={s} role="tab" aria-selected={state === s} onClick={() => { resetView(); setState(s); setPages(1); setBucket(null); }} className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-base font-semibold ring-1 ${state === s ? STATE_STYLE[s] + " ring-2" : "text-slate-100 ring-white/25 hover:bg-white/10"}`}>
              <Icon size={18} aria-hidden /> {t(`state.${s}`)} <span className="tabular-nums">{fmtN(lang, n)}</span>{summary && s !== "done" && summary.eur[s] > 0 && <span className="hidden text-sm font-normal text-slate-200 sm:inline">· {fmtEur(lang, summary.eur[s])}</span>}
            </button>); })}
        </div>
        <p className="text-base text-slate-200">{t(`stated.${state}`)}</p>

        {desk === "billing" && state === "blocked" && data && <Buckets t={t} lang={lang} buckets={data.buckets} active={bucket} onPick={(b) => { resetView(); setBucket(b); setPages(1); }} isDirection={isDirection} by={signer} onDone={refresh} />}

        <div className="grid gap-4 lg:grid-cols-[minmax(320px,430px)_1fr]">
          <section id="queue" aria-label={t(`state.${state}`)} tabIndex={-1} className={`min-w-0 ${mobileDetail && current ? "hidden lg:block" : ""}`}>
            {state === "ready" && cards.some(eligibleForBatch) && (
              <div className="mb-3 rounded-xl border border-white/15 bg-white/[0.04] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setPicked(cards.filter(eligibleForBatch).slice(0, BATCH_MAX).map((c) => c.id))} className="min-h-11 rounded-lg px-3 text-base text-white ring-1 ring-white/40">{t("select_batch")} ({Math.min(BATCH_MAX, cards.filter(eligibleForBatch).length)})</button>
                  <button type="button" disabled={!picked.length} onClick={batch} className="min-h-11 rounded-lg bg-emerald-500 px-4 text-base font-semibold text-slate-950 disabled:opacity-40">{t("batch_sign", { n: picked.length })}</button>
                </div>
                <p className="mt-2 text-sm text-slate-200">{t("batch_hint", { max: BATCH_MAX })}</p>
                <div role="alert" className={batchErr ? "mt-1 text-base text-red-200" : "sr-only"}>{batchErr}</div>
              </div>
            )}
            {!data && <p className="flex items-center gap-2 text-lg text-slate-100"><Loader2 className="animate-spin" size={20} aria-hidden /> {t("loading")}</p>}
            {data && cards.length === 0 && <p className="rounded-xl bg-white/[0.04] p-4 text-lg text-slate-100">{t("empty")}</p>}
            <ol ref={listRef} className="space-y-2">
              {cards.map((c) => {
                const on = c.id === selId;
                return (
                  <li key={c.id} className="flex items-stretch gap-2">
                    {state === "ready" && eligibleForBatch(c) && (
                      <label className="grid min-h-12 min-w-12 cursor-pointer place-items-center rounded-lg ring-1 ring-white/25"><span className="sr-only">{t("select_batch")}: {c.title}</span>
                        <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="h-6 w-6 accent-emerald-400" /></label>
                    )}
                    <button type="button" aria-current={on ? "true" : undefined} onClick={() => { setSel(c.id); setMobileDetail(true); setTimeout(() => detailHead.current?.focus(), 50); }}
                      className={`min-h-14 w-full min-w-0 rounded-xl p-3 text-left ring-1 ${on ? "bg-sky-500/20 ring-2 ring-sky-300" : "bg-white/[0.04] ring-white/20 hover:bg-white/[0.08]"}`}>
                      <span className="flex items-baseline justify-between gap-3"><span className="truncate text-lg font-semibold text-white">{c.title}</span>{c.eur > 0 && <span className="shrink-0 text-lg font-semibold tabular-nums text-white">{fmtEur(lang, c.eur)}</span>}</span>
                      <span className="mt-0.5 block text-base text-slate-200">{t(`why.${c.why.code}`, c.why.p as Record<string, string | number>)}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-300"><StateBadge state={c.state} t={t} /><span>{c.minutes} {t("min")}</span>{c.members.length > 1 && <span>· {c.members.length} {t("invoices").toLowerCase()}</span>}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {data && data.total > cards.length && (
              <div className="mt-3 flex flex-wrap items-center gap-3"><span className="text-base text-slate-200">{t("showing", { a: 1, b: cards.length, n: fmtN(lang, data.total) })}</span>
                <button type="button" onClick={() => setPages((p) => p + 1)} className="min-h-11 rounded-lg px-4 text-base text-white ring-1 ring-white/40">{t("more")}</button></div>
            )}
          </section>

          <section aria-label="Card" className={`min-w-0 ${!mobileDetail && current ? "hidden lg:block" : ""}`}>
            {mobileDetail && <button type="button" onClick={() => setMobileDetail(false)} className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-base text-white ring-1 ring-white/40 lg:hidden"><ArrowLeft size={18} aria-hidden /> {t("back")}</button>}
            {current ? <Detail key={`${current.id}|${current.message?.subject}|${current.message?.body}`} card={current} t={t} lang={lang} onAct={act} onRewrite={rewrite} signer={signer} secondSame={secondSame} headingRef={detailHead} />
              : <p className="rounded-xl bg-white/[0.04] p-6 text-lg text-slate-100">{t("select_none")}</p>}
          </section>
        </div>

        {data && <DirectionPanel key={data.standards_version} t={t} lang={lang} hours={data.hours} standards={data.standards} by={signer} isDirection={isDirection} directionNames={dir} onDone={refresh} />}

        <section aria-labelledby="journal-h" className="rounded-2xl border border-white/15 bg-white/[0.03] p-4">
          <h2 id="journal-h" className="flex items-center gap-2 text-base font-semibold text-white"><ScrollText size={18} aria-hidden /> {t("journal")}</h2>
          {(data?.journal.length ?? 0) === 0 ? <p className="mt-2 text-base text-slate-200">{t("journal_empty")}</p> : (
            <ol className="mt-3 space-y-2 text-base">{data!.journal.map((e, i) => <li key={i} className="rounded-lg bg-black/25 p-2.5"><span className="text-slate-300">{new Date(e.at).toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB")} · {e.object}</span><br /><span className="text-white">{e.actor}</span> {e.action} <span className="font-mono text-sm">{e.id}</span>{e.detail && <span className="block text-slate-200">{e.detail}</span>}</li>)}</ol>
          )}
        </section>
      </main>
      <div role="status" aria-live="polite" className="sr-only">{announce}</div>
      {announce && <div aria-hidden className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-emerald-400 px-5 py-3 text-base font-semibold text-slate-950 shadow-lg">{announce}</div>}
    </div>
  );
}
