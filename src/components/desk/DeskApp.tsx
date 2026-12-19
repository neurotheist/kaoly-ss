"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ClipboardCheck, Database, Inbox, Loader2, ScrollText, ShieldCheck } from "lucide-react";
import { useRole } from "@/components/Role";
import { PageHeader } from "@/components/PageHeader";
import { DESKS, type Card, type DeskKey, type DeskSummary, type State } from "@/lib/desk/types";
import { Detail, type Act } from "./Detail";
import { Buckets, ClientFinder, DirectionPanel } from "./Extras";
import { makeT, type Lang } from "./i18n";
import { DESK_STYLE, LEVEL_STYLE, STATE_ICON, STATE_STYLE, fmtDur, fmtEur, fmtN } from "./ui";

type PCard = Card & { priority?: { score: number; level: 1 | 2 | 3; rank: number; days?: number } };
type Payload = {
  desk: DeskKey | "priority"; p_levels?: Record<string, number>; state: State; total: number; cards: PCard[]; summaries: DeskSummary[]; summary?: DeskSummary;
  buckets: { id: string; from: number; to: number; count: number; eur: number; lifted: boolean; open: number }[];
  hours: { hours: number; declared_share: number; by_desk: Record<string, { cards: number; hours: number }> };
  standards: Record<string, { manual: number; tool: number; basis: "declared" | "estimate"; source: string }>;
  journal: { at: string; actor: string; action: string; object: string; id: string; detail?: string }[];
  standards_version: number; signed_eur: number; saved_eur: number; roles: { desk: string; all: Record<string, string>; direction: string[] }; second_signature_eur: number;
};
const STATES: State[] = ["ready", "todo", "blocked", "wait", "closed", "done"];
const PAGE = 40;
type View = DeskKey | "priority";
const VIEWS: View[] = ["priority", ...DESKS];
const BATCH_MAX = 25;

/** A value kept in localStorage and read without an effect (language, text size). Server render and first paint use the default. */
function useStored<T extends string>(key: string, init: T): [T, (v: T) => void] {
  const subscribe = (cb: () => void) => { window.addEventListener("storage", cb); window.addEventListener("desk-store", cb); return () => { window.removeEventListener("storage", cb); window.removeEventListener("desk-store", cb); }; };
  const get = () => { try { return localStorage.getItem(key) ?? init; } catch { return init; } };
  const v = useSyncExternalStore(subscribe, get, () => init) as T;
  return [v, (x: T) => { try { localStorage.setItem(key, x); } catch {} window.dispatchEvent(new Event("desk-store")); }];
}

export default function DeskApp({ initialDesk = "priority", initialState }: { initialDesk?: View; initialState?: State }) {
  const [lang, setLang] = useStored<Lang>("desk.lang", "en");
  const [scale, setScale] = useStored<"100" | "115" | "130">("desk.scale", "100");
  const t = useMemo(() => makeT(lang), [lang]);
  const { role, choose } = useRole();
  const [desk, setDesk] = useState<View>(initialDesk);
  const [state, setState] = useState<State>(initialState ?? (initialDesk === "service" ? "todo" : "ready"));
  const [bucket, setBucket] = useState<string | null>(null);
  const [pages, setPages] = useState(1);
  const [data, setData] = useState<Payload | null>(null);
  const [rev, setRev] = useState(0);
  const [lv, setLv] = useState<Record<string, number> | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [announce, setAnnounce] = useState("");
  const [mobileDetail, setMobileDetail] = useState(false);
  const [batchErr, setBatchErr] = useState<string | null>(null);
  const detailHead = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const isPrio = desk === "priority";
  const mgmt = role === "management";

  // an admin screen works as Back office: pick it once if this device has no role yet (the server checks it on every write)
  useEffect(() => { if (role === null) void choose("backoffice"); }, [role, choose]);
  useEffect(() => { document.documentElement.style.fontSize = `${scale}%`; document.documentElement.lang = lang; return () => { document.documentElement.style.fontSize = ""; document.documentElement.lang = "en"; }; }, [scale, lang]);

  const url = isPrio ? "/api/desk?priority=1&limit=16" : `/api/desk?desk=${desk}&state=${state}&limit=${PAGE * pages}${bucket ? `&bucket=${bucket}` : ""}`;
  useEffect(() => {
    let alive = true;
    const load = async () => { try { const r = await fetch(url, { cache: "no-store" }); if (r.ok && alive) { const j = (await r.json()) as Payload; setData(j); if (j.p_levels) setLv(j.p_levels); } } catch {} };
    load();
    const h = setInterval(load, 8000);
    return () => { alive = false; clearInterval(h); };
  }, [url, rev]);

  useEffect(() => { if (!announce) return; const h = setTimeout(() => setAnnounce(""), 4500); return () => clearTimeout(h); }, [announce]);
  const refresh = useCallback(() => setRev((r) => r + 1), []);
  const dir = data?.roles.direction ?? [];
  const cards = useMemo(() => data?.cards ?? [], [data]);
  const selId = cards.some((c) => c.id === sel) ? sel : cards[0]?.id ?? null;
  const current = cards.find((c) => c.id === selId) ?? null;
  const summary = data?.summary;
  const sums = data?.summaries ?? [];
  const sum = (d: DeskKey) => sums.find((s) => s.desk === d);
  const cardDesk = (c: Card) => c.desk;
  // who signs: the desk's own role, except a countersignature, which only Management gives
  const signerFor = (c: Card | null) => (!c ? "" : c.decision?.pending_second ? (mgmt ? dir[0] ?? "" : "") : data?.roles.all[c.desk] ?? "");
  const signer = signerFor(current);
  const lockedMsg = current?.decision?.pending_second && !mgmt ? t("locked_mgr") : null;
  const secondSame = !!current?.decision?.pending_second && current.decision.by === signer;

  const post = async (body: unknown): Promise<{ ok?: boolean; error?: string; pending?: boolean; signed?: number }> => {
    try { const r = await fetch("/api/desk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return await r.json(); } catch { return { error: t("err_generic") }; }
  };

  const nextAfter = (id: string) => { const i = cards.findIndex((c) => c.id === id); return cards[i + 1]?.id ?? cards[i - 1]?.id ?? null; };
  const act: Act = async (a) => {
    if (!current) return t("err_generic");
    const next = nextAfter(current.id);
    const r = await post({ action: "decide", desk: cardDesk(current), card: current.id, by: signer, ...a });
    if (r.error) return r.error;
    setAnnounce(r.pending ? t("pending_saved") : `${t("saved")} ${current.title}`);
    refresh();
    if (!r.pending) { setSel(next); setTimeout(() => detailHead.current?.focus(), 150); }
    return null;
  };
  const rewrite = async () => {
    if (!current) return null;
    const r = await fetch("/api/desk/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ desk: cardDesk(current), card: current.id }) });
    const d = await r.json();
    if (!r.ok) return d.error ?? t("err_generic");
    refresh(); return null;
  };
  const eligibleForBatch = (c: Card) => !isPrio && state === "ready" && c.state === "ready" && !c.needsSecond && !c.tags.includes("to_confirm") && !(desk === "billing" && c.tags.includes("approx_contract"));
  const BATCH_ELIGIBLE = cards.filter(eligibleForBatch);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= BATCH_MAX ? p : [...p, id]));
  const batch = async () => {
    setBatchErr(null);
    const r = await post({ action: "batch", desk, cards: picked, by: data?.roles.desk });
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
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? VIEWS.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault(); const d = VIEWS[(n + VIEWS.length) % VIEWS.length]; switchDesk(d);
    setTimeout(() => document.getElementById(`tab-${d}`)?.focus(), 0);
  };
  const resetView = () => { setPicked([]); setBatchErr(null); setMobileDetail(false); };
  const switchDesk = (d: View) => { resetView(); setDesk(d); setState(d === "service" ? "todo" : "ready"); setBucket(null); setPages(1); setSel(null); setMobileDetail(false); history.replaceState(null, "", d === "priority" ? "?" : `?desk=${d}`); };
  const whyP = (p?: Record<string, string | number>) => (p && "eur" in p ? { ...p, eur: fmtEur(lang, Number(p.eur)) } : p) as Record<string, string | number>;
  const maxScore = Math.max(1, ...cards.map((c) => c.priority?.score ?? c.eur));

  const seg = (on: boolean) => `grid min-h-8 min-w-8 place-items-center rounded-md px-2 text-xs font-semibold ring-1 ${on ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"}`;

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-800">
      <a href="#queue" className="sr-only z-50 rounded bg-white px-4 py-3 text-sm font-semibold text-slate-950 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">{t("skip")}</a>
      <PageHeader icon={ClipboardCheck} title={t("title")} sub={t("subtitle")}>
        <div className="flex items-stretch divide-x divide-slate-200 rounded-xl bg-white ring-1 ring-slate-200">
          <div className="px-4 py-1.5 text-right" aria-label={`${t("signed")} ${fmtEur(lang, data?.signed_eur ?? 0, 2)}`}><div className="text-[11px] uppercase tracking-wide text-slate-500">{t("signed")}</div><div className="text-lg font-semibold tabular-nums text-emerald-700">{fmtEur(lang, data?.signed_eur ?? 0, 2)}</div></div>
          <div className="px-4 py-1.5 text-right"><div className="text-[11px] uppercase tracking-wide text-slate-500">{t("saved_of")}</div><div className="text-lg font-semibold tabular-nums text-slate-900">{fmtEur(lang, data?.saved_eur ?? 0, 2)}</div></div>
          <div className="px-4 py-1.5 text-right"><div className="text-[11px] uppercase tracking-wide text-slate-500">{t("hours_returned")}</div><div className="text-lg font-semibold tabular-nums text-sky-800">{t("total_h", { h: (data?.hours.hours ?? 0).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 1 }) })}</div></div>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label={t("size")}>
          {(["100", "115", "130"] as const).map((s, i) => <button key={s} type="button" aria-pressed={scale === s} aria-label={`${t("size")} ${s}%`} onClick={() => setScale(s)} className={seg(scale === s)}><span style={{ fontSize: 11 + i * 2 }} aria-hidden>A</span></button>)}
          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden />
          {(["en", "fr"] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={seg(lang === l)}>{l.toUpperCase()}</button>)}
          <Link href="/admin/explore" className="ml-1 inline-flex min-h-8 items-center gap-1.5 rounded-md bg-white px-2.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"><Database size={14} aria-hidden /> {t("explore")}</Link>
        </div>
      </PageHeader>

      <nav aria-label="Desks" className="mx-auto max-w-[1500px] px-3 pt-1 sm:px-6">
        <div role="tablist" aria-label="Desks" className="grid grid-cols-2 gap-2 md:grid-cols-6">
          {VIEWS.map((d, i) => {
            const on = desk === d;
            const s = d === "priority" ? null : sum(d);
            const n = s ? s.counts.ready + s.counts.todo : 0; const bl = s?.counts.blocked ?? 0;
            const eur = s ? s.eur.ready + s.eur.todo + s.eur.blocked : 0;
            const p = lv;
            return (
              <button key={d} id={`tab-${d}`} role="tab" aria-selected={on} aria-controls="queue-panel" tabIndex={on ? 0 : -1} onKeyDown={(e) => tabKey(e, i)} onClick={() => switchDesk(d)}
                className={`flex min-h-[84px] flex-col justify-between rounded-xl p-3 text-left ring-1 transition ${on ? (d === "priority" ? "bg-red-600 text-white ring-red-600" : "bg-slate-900 text-white ring-slate-900") : "bg-white text-slate-900 ring-slate-200 hover:ring-slate-400"} ${d === "priority" ? "md:col-span-1" : ""}`}>
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide"><span className={`h-2 w-2 rounded-full ${d === "priority" ? (on ? "bg-white" : "bg-red-600") : d === "collections" ? "bg-sky-500" : d === "billing" ? "bg-emerald-500" : d === "quotes" ? "bg-indigo-500" : d === "service" ? "bg-amber-500" : "bg-rose-500"}`} aria-hidden />{d === "priority" ? t("tab_priority") : t(`desk.${d}`)}</span>
                <span className="text-xl font-semibold tabular-nums leading-tight">{d === "priority" ? (p ? fmtN(lang, p[1]) : "–") : eur > 0 ? fmtEur(lang, eur) : fmtN(lang, n + bl)}</span>
                <span className={`text-xs ${on ? "text-white/90" : "text-slate-600"}`}>{d === "priority" ? t("p1") : <>{t("tile_todo", { n: fmtN(lang, n) })}{bl > 0 ? ` · ${t("tile_blocked", { n: fmtN(lang, bl) })}` : ""}</>}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main id="queue-panel" role="tabpanel" aria-labelledby={`tab-${desk}`} className="mx-auto max-w-[1500px] space-y-3 px-3 py-3 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">{t(`q.${desk}`)}</h1>
            <p className="text-sm text-slate-600" aria-live="polite">
              {isPrio ? t("prio_note") : summary ? (summary.counts.ready + summary.counts.todo + summary.counts.blocked === 0 ? t("day_empty") : t("day_line_h", { ready: fmtN(lang, summary.counts.ready), rh: fmtDur(lang, summary.minutes.ready), todo: fmtN(lang, summary.counts.todo), th: fmtDur(lang, summary.minutes.todo), blocked: fmtN(lang, summary.counts.blocked) })) : t("loading")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isPrio && data?.p_levels && ([1, 2, 3] as const).map((l) => <span key={l} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${LEVEL_STYLE[l].chip}`}><span className={`grid h-4 w-4 place-items-center rounded-full text-[10px] ${LEVEL_STYLE[l].dot}`}>{l}</span>{t(`p${l}`)} · {fmtN(lang, data.p_levels![l])}</span>)}
            {desk === "service" && <Link href="/boite" className="inline-flex min-h-8 items-center gap-1.5 rounded-md bg-white px-2.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300"><Inbox size={14} aria-hidden /> {t("go_inbox")}</Link>}
          </div>
        </div>

        {!isPrio && (
          <div role="tablist" aria-label="States" className="flex flex-wrap gap-1.5">
            {STATES.map((s) => { const n = summary?.counts[s] ?? 0; if (n === 0 && s !== state && !["ready", "todo", "done"].includes(s)) return null; const Icon = STATE_ICON[s]; return (
              <button key={s} role="tab" aria-selected={state === s} onClick={() => { resetView(); setState(s); setPages(1); setBucket(null); }} className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold ring-1 ${state === s ? STATE_STYLE[s] + " ring-2" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"}`}>
                <Icon size={14} aria-hidden /> {t(`state.${s}`)} <span className="tabular-nums">{fmtN(lang, n)}</span>{summary && s !== "done" && summary.eur[s] > 0 && <span className="hidden font-normal text-slate-600 sm:inline">· {fmtEur(lang, summary.eur[s])}</span>}
              </button>); })}
            <span className="ml-1 self-center text-xs text-slate-500">{t(`stated.${state}`)}</span>
          </div>
        )}

        {desk === "billing" && state === "blocked" && data && <Buckets t={t} lang={lang} buckets={data.buckets} active={bucket} onPick={(b) => { resetView(); setBucket(b); setPages(1); }} isDirection={mgmt} by={dir[0] ?? ""} onDone={refresh} />}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)]">
          <section id="queue" aria-label={isPrio ? t("tab_priority") : t(`state.${state}`)} tabIndex={-1} className={`min-w-0 ${mobileDetail && current ? "hidden lg:block" : ""}`}>
            {BATCH_ELIGIBLE.length > 0 && (
              <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-slate-200">
                <button type="button" onClick={() => setPicked(BATCH_ELIGIBLE.slice(0, BATCH_MAX).map((c) => c.id))} className="min-h-8 rounded-md px-3 text-xs font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50">{t("select_batch")} ({Math.min(BATCH_MAX, BATCH_ELIGIBLE.length)})</button>
                <button type="button" disabled={!picked.length} onClick={batch} className="min-h-8 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-40">{t("batch_sign", { n: picked.length })}</button>
                <span className="text-xs text-slate-500">{t("batch_hint", { max: BATCH_MAX })}</span>
                <div role="alert" className={batchErr ? "w-full text-xs text-red-800" : "sr-only"}>{batchErr}</div>
              </div>
            )}
            {!data && <p className="flex items-center gap-2 text-sm text-slate-700"><Loader2 className="animate-spin" size={16} aria-hidden /> {t("loading")}</p>}
            {data && cards.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-700 ring-1 ring-slate-200">{t("empty")}</p>}
            <ol ref={listRef} className="overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
              {cards.map((c, idx) => {
                const on = c.id === selId;
                const lv = c.priority?.level;
                const score = c.priority?.score ?? c.eur;
                return (
                  <li key={c.id} className={`flex items-stretch border-b border-slate-100 last:border-0 ${on ? "bg-sky-50" : ""}`}>
                    {eligibleForBatch(c) && (
                      <label className="grid w-10 shrink-0 cursor-pointer place-items-center"><span className="sr-only">{t("select_batch")}: {c.title}</span>
                        <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="h-4 w-4 accent-emerald-600" /></label>
                    )}
                    <button type="button" aria-current={on ? "true" : undefined} onClick={() => { setSel(c.id); setMobileDetail(true); setTimeout(() => detailHead.current?.focus(), 50); }}
                      className={`grid min-h-[60px] w-full min-w-0 grid-cols-[28px_1fr_auto] items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 ${on ? "shadow-[inset_3px_0_0_#0284c7]" : ""}`}>
                      <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ${lv ? LEVEL_STYLE[lv].dot : "bg-slate-200 text-slate-700"}`} aria-label={lv ? `${t(`p${lv}`)} #${c.priority!.rank}` : `#${idx + 1}`}>{c.priority?.rank ?? idx + 1}</span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2"><span className="truncate text-[15px] font-semibold text-slate-900">{c.title}</span>{isPrio && <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${DESK_STYLE[c.desk]}`}>{t(`desk.${c.desk}`)}</span>}</span>
                        <span className="block truncate text-xs text-slate-600">{t(`why.${c.why.code}`, whyP(c.why.p as Record<string, string | number>))}</span>
                      </span>
                      <span className="w-28 text-right">
                        <span className="block text-[15px] font-semibold tabular-nums text-slate-900">{c.eur > 0 ? fmtEur(lang, c.eur) : "–"}</span>
                        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden><span className={`block h-full rounded-full ${lv ? LEVEL_STYLE[lv].bar : "bg-slate-400"}`} style={{ width: `${Math.max(4, Math.round((score / maxScore) * 100))}%` }} /></span>
                        <span className="mt-0.5 block text-[11px] text-slate-500"><span className={c.state === "ready" ? "font-semibold text-emerald-700" : "font-semibold text-amber-700"}>{t(`state.${c.state}`)}</span> · {c.minutes} {t("min")}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {data && !isPrio && data.total > cards.length && (
              <div className="mt-2 flex flex-wrap items-center gap-3"><span className="text-xs text-slate-600">{t("showing", { a: 1, b: cards.length, n: fmtN(lang, data.total) })}</span>
                <button type="button" onClick={() => setPages((p) => p + 1)} className="min-h-8 rounded-md bg-white px-3 text-xs font-medium text-slate-800 ring-1 ring-slate-300">{t("more")}</button></div>
            )}
            {data && isPrio && <p className="mt-2 text-xs text-slate-500">{t("ranked_of", { n: fmtN(lang, data.total), k: cards.length })} · {t("shortcuts")}</p>}
          </section>

          <section aria-label="Card" className={`min-w-0 lg:sticky lg:top-16 lg:self-start ${!mobileDetail && current ? "hidden lg:block" : ""}`}>
            {mobileDetail && <button type="button" onClick={() => setMobileDetail(false)} className="mb-2 inline-flex min-h-9 items-center gap-2 rounded-md bg-white px-3 text-sm text-slate-900 ring-1 ring-slate-300 lg:hidden"><ArrowLeft size={16} aria-hidden /> {t("back")}</button>}
            <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto">
              {current ? <Detail key={`${current.id}|${current.message?.subject}|${current.message?.body}`} card={current} t={t} lang={lang} onAct={act} onRewrite={rewrite} signer={signer} secondSame={secondSame} lockedMsg={lockedMsg} headingRef={detailHead} />
                : <p className="text-sm text-slate-700">{t("select_none")}</p>}
            </div>
          </section>
        </div>

        <ClientFinder t={t} lang={lang} />

        {mgmt && data && (
          <section aria-label={t("mgmt_only")} className="rounded-xl bg-violet-50 p-3 ring-1 ring-violet-200">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-violet-900"><ShieldCheck size={16} aria-hidden /> {t("mgmt_only")}</h2>
            <DirectionPanel key={data.standards_version} t={t} lang={lang} hours={data.hours} standards={data.standards} by={dir[0] ?? ""} isDirection directionNames={dir} onDone={refresh} />
          </section>
        )}

        <details className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-900"><ScrollText size={16} aria-hidden /> {t("journal")}</summary>
          {(data?.journal.length ?? 0) === 0 ? <p className="mt-2 text-sm text-slate-600">{t("journal_empty")}</p> : (
            <ol className="mt-2 space-y-1.5 text-sm">{data!.journal.map((e, i) => <li key={i} className="rounded-md bg-slate-50 p-2"><span className="text-xs text-slate-500">{new Date(e.at).toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB")} · {e.object}</span><br /><span className="text-slate-900">{e.actor}</span> {e.action} <span className="font-mono text-xs">{e.id}</span>{e.detail && <span className="block text-xs text-slate-600">{e.detail}</span>}</li>)}</ol>
          )}
        </details>
      </main>
      <div role="status" aria-live="polite" className="sr-only">{announce}</div>
      {announce && <div aria-hidden className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-lg">{announce}</div>}
    </div>
  );
}
