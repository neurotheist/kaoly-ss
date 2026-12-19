"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, Database, FileText, HandCoins, Headphones, Inbox, Loader2, Receipt, ScrollText, ShieldCheck, ShieldPlus, Zap } from "lucide-react";
import { useRole } from "@/components/Role";
import { DESKS, type Card, type DeskKey, type DeskSummary, type State } from "@/lib/desk/types";
import { Silk, CountUp } from "@/components/fx";
import { Detail, type Act } from "./Detail";
import { Buckets, ClientFinder, DirectionPanel } from "./Extras";
import { makeT, type Lang, type T } from "./i18n";
import { DESK_CODE, LEVEL_STYLE, STATE_ICON, STATE_STYLE, fmtDur, fmtEur, fmtN } from "./ui";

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
/** A number that counts up to its value (text only, no state). Shown at once under reduced motion. */
function Num({ v, fmt }: { v: number; fmt: (n: number) => string }) {
  const el = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  useEffect(() => {
    const node = el.current; if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { node.textContent = fmt(v); from.current = v; return; }
    const a = from.current, t0 = performance.now(); let raf = 0;
    const tick = (now: number) => { const k = Math.min(1, (now - t0) / 700); const e = 1 - Math.pow(1 - k, 3); node.textContent = fmt(a + (v - a) * e); if (k < 1) raf = requestAnimationFrame(tick); else from.current = v; };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [v, fmt]);
  return <span ref={el}>{fmt(v)}</span>;
}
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

  useEffect(() => { if (isPrio) return; fetch("/api/desk?priority=1&limit=1", { cache: "no-store" }).then((r) => r.json()).then((j: Payload) => { if (j.p_levels) setLv(j.p_levels); }).catch(() => {}); }, [isPrio, rev]);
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

  const fE = useCallback((n: number) => fmtEur(lang, Math.round(n)), [lang]);
  const fE2 = useCallback((n: number) => fmtEur(lang, n, 2), [lang]);
  const fN = useCallback((n: number) => fmtN(lang, Math.round(n)), [lang]);
  const fH = useCallback((n: number) => n.toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 1 }) + " h", [lang]);
  const lab = "text-[10px] font-semibold uppercase tracking-[0.14em] text-mute";
  const ctl = (on: boolean) => `px-2 py-1 text-[11px] font-semibold uppercase tracking-wider border-b-2 ${on ? "border-ink text-ink" : "border-transparent text-mute hover:text-ink"}`;
  const vIdx = VIEWS.indexOf(desk);

  return (
    <div className="min-h-dvh bg-white text-ink">
      <a href="#queue" className="sr-only z-50 bg-white px-4 py-3 text-sm font-semibold text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3">{t("skip")}</a>

      <header className="page-hero relative border-b border-hair bg-white">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-end justify-between gap-x-10 gap-y-4 px-4 pb-4 pt-6 sm:px-8">
          <div>
            <p className={lab}>Brévane · {t("title")}</p>
            <h1 className="mt-1 text-[2.1rem] font-medium leading-tight tracking-[-0.03em] text-[#1c1b4b]">{t(`q.${desk}`)}</h1>
            <p className="mt-1 max-w-2xl text-[13px] text-mute" aria-live="polite">
              {isPrio ? t("prio_note") : summary ? (summary.counts.ready + summary.counts.todo + summary.counts.blocked === 0 ? t("day_empty") : t("day_line_h", { ready: fmtN(lang, summary.counts.ready), rh: fmtDur(lang, summary.minutes.ready), todo: fmtN(lang, summary.counts.todo), th: fmtDur(lang, summary.minutes.todo), blocked: fmtN(lang, summary.counts.blocked) })) : t("loading")}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <dl className="flex gap-8" aria-label={t("signed")}>
              <div><dt className={lab}>{t("signed")}</dt><dd className="text-[26px] font-medium tracking-tight leading-none tabular-nums text-sky-700"><Num v={data?.signed_eur ?? 0} fmt={fE2} /></dd></div>
              <div><dt className={lab}>{t("saved_of")}</dt><dd className="text-[26px] font-medium tracking-tight leading-none tabular-nums"><Num v={data?.saved_eur ?? 0} fmt={fE2} /></dd></div>
              <div><dt className={lab}>{t("hours_returned")}</dt><dd className="text-[26px] font-medium tracking-tight leading-none tabular-nums"><Num v={data?.hours.hours ?? 0} fmt={fH} /></dd></div>
            </dl>
            <div className="flex items-center gap-1" role="group" aria-label={t("size")}>
              {(["100", "115", "130"] as const).map((s, i) => <button key={s} type="button" aria-pressed={scale === s} aria-label={`${t("size")} ${s}%`} onClick={() => setScale(s)} className={ctl(scale === s)}><span style={{ fontSize: 10 + i * 2 }} aria-hidden>A</span></button>)}
              <span className="mx-1 h-4 w-px bg-hair" aria-hidden />
              {(["en", "fr"] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={ctl(lang === l)}>{l}</button>)}
              <span className="mx-1 h-4 w-px bg-hair" aria-hidden />
              <Link href="/admin/explore" className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-mute hover:text-ink"><Database size={12} aria-hidden /> {t("explore")}</Link>
            </div>
          </div>
        </div>

      </header>

      <main id="queue-panel" role="tabpanel" aria-labelledby={`tab-${desk}`} className="mx-auto max-w-[1500px] space-y-4 px-4 py-5 sm:px-8">
        <SignNext t={t} lang={lang} card={cards[0]} n={isPrio ? (lv ? lv[1] : 0) : (summary ? summary.counts.ready + summary.counts.todo : 0)} eur={isPrio ? (sums.reduce((a2, x) => a2 + x.eur.ready + x.eur.todo, 0)) : (summary ? summary.eur.ready + summary.eur.todo : 0)} minutes={isPrio ? sums.reduce((a2, x) => a2 + x.minutes.ready + x.minutes.todo, 0) : (summary ? summary.minutes.ready + summary.minutes.todo : 0)} fE={fE} fN={fN} onOpen={() => { if (cards[0]) { setSel(cards[0].id); setMobileDetail(true); } }} />
        {desk === "billing" && state === "blocked" && data && <Buckets t={t} lang={lang} buckets={data.buckets} active={bucket} onPick={(b) => { resetView(); setBucket(b); setPages(1); }} isDirection={mgmt} by={dir[0] ?? ""} onDone={refresh} />}

        <div className="grid gap-5 lg:grid-cols-[210px_minmax(0,1.05fr)_minmax(380px,0.95fr)]">
          <nav aria-label="Desks" className="card-x !transform-none !rounded-2xl p-2 lg:sticky lg:top-16 lg:self-start">
            <div className="px-3 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Desks</div>
            <div role="tablist" aria-label="Desks" className="flex gap-1 overflow-x-auto lg:flex-col">
              {VIEWS.map((d, i) => {
                const on = desk === d;
                const x = d === "priority" ? null : sum(d);
                const n = x ? x.counts.ready + x.counts.todo : 0;
                const eur = x ? x.eur.ready + x.eur.todo + x.eur.blocked : 0;
                const Icon = DESK_ICON[d];
                return (
                  <button key={d} id={`tab-${d}`} role="tab" aria-selected={on} aria-controls="queue-panel" tabIndex={on ? 0 : -1} onKeyDown={(e) => tabKey(e, i)} onClick={() => switchDesk(d)}
                    className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all ${on ? "bg-gradient-to-r from-[#2b86d4] to-[#5a4ee6] text-white shadow-md shadow-sky-600/25" : "text-slate-700 hover:bg-sky-50"}`}>
                    <Icon size={16} aria-hidden className="shrink-0" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{d === "priority" ? t("tab_priority") : t(`desk.${d}`)}</span>
                      <span className={`block truncate text-[11px] ${on ? "text-white/75" : "text-slate-400"}`}>{d === "priority" ? (lv ? `${fmtN(lang, lv[1])} ${t("p1").toLowerCase()}` : "–") : eur > 0 ? fE(eur) : `${fmtN(lang, n)} ${t("tile_todo", { n: "" }).trim()}`}</span></span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${on ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"}`}>{d === "priority" ? (lv ? lv[1] + lv[2] : "–") : fmtN(lang, n)}</span>
                  </button>
                );
              })}
            </div>
          </nav>
          <section id="queue" aria-label={isPrio ? t("tab_priority") : t(`state.${state}`)} tabIndex={-1} className={`min-w-0 ${mobileDetail && current ? "hidden lg:block" : ""}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          {isPrio ? (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[12px]">
              {([1, 2, 3] as const).map((l) => <span key={l} className="inline-flex items-center gap-2"><span className={`h-2.5 w-2.5 ${LEVEL_STYLE[l].bar} ${l === 1 ? "dk-pulse" : ""}`} aria-hidden /><span className="font-semibold">{t(`p${l}`)}</span><span className="tabular-nums text-mute">{lv ? fmtN(lang, lv[l]) : "–"}</span></span>)}
            </div>
          ) : (
            <div role="tablist" aria-label="States" className="flex flex-wrap gap-x-5 border-b border-hair">
              {STATES.map((s) => { const n = summary?.counts[s] ?? 0; if (n === 0 && s !== state && !["ready", "todo", "done"].includes(s)) return null; const Icon = STATE_ICON[s]; return (
                <button key={s} role="tab" aria-selected={state === s} onClick={() => { resetView(); setState(s); setPages(1); setBucket(null); }} className={`-mb-px inline-flex items-center gap-1.5 border-b-2 py-2 text-[12px] font-semibold uppercase tracking-wider transition-colors ${state === s ? "border-ink text-ink" : "border-transparent text-mute hover:text-ink"}`}>
                  <Icon size={13} aria-hidden /> {t(`state.${s}`)} <span className="tabular-nums font-normal">{fmtN(lang, n)}</span>{summary && s !== "done" && summary.eur[s] > 0 && <span className="hidden font-normal normal-case tracking-normal sm:inline">· {fmtEur(lang, summary.eur[s])}</span>}
                </button>); })}
            </div>
          )}
          <div className="flex items-center gap-3 text-[12px] text-mute">
            {!isPrio && <span>{t(`stated.${state}`)}</span>}
            {desk === "service" && <Link href="/boite" className="inline-flex items-center gap-1.5 border border-hair bg-white px-2.5 py-1 font-semibold uppercase tracking-wider text-ink"><Inbox size={12} aria-hidden /> {t("go_inbox")}</Link>}
          </div>
        </div>


            {BATCH_ELIGIBLE.length > 0 && (
              <div className="card-x mb-3 flex flex-wrap items-center gap-3 !rounded-xl px-3 py-2 !transform-none">
                <button type="button" onClick={() => setPicked(BATCH_ELIGIBLE.slice(0, BATCH_MAX).map((c) => c.id))} className="rounded-lg border border-sky-300 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-700 transition hover:bg-sky-600 hover:text-white">{t("select_batch")} · {Math.min(BATCH_MAX, BATCH_ELIGIBLE.length)}</button>
                <button type="button" disabled={!picked.length} onClick={batch} className="rounded-lg bg-gradient-to-r from-[#2b86d4] to-[#5a4ee6] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white shadow-md shadow-sky-600/25 transition hover:brightness-110 disabled:opacity-30">{t("batch_sign", { n: picked.length })}</button>
                <span className="text-[11px] text-mute">{t("batch_hint", { max: BATCH_MAX })}</span>
                <div role="alert" className={batchErr ? "w-full text-xs text-signal" : "sr-only"}>{batchErr}</div>
              </div>
            )}
            {!data && <p className="flex items-center gap-2 text-sm text-mute"><Loader2 className="animate-spin" size={14} aria-hidden /> {t("loading")}</p>}
            {data && cards.length === 0 && <p className="border border-hair bg-white p-4 text-sm text-mute">{t("empty")}</p>}
            <div className="mb-1 hidden grid-cols-[36px_1fr_132px] gap-3 px-3 sm:grid"><span className={lab}>#</span><span className={lab}>{t("col_client")} · {t("col_why")}</span><span className={`${lab} text-right`}>{t("col_at_stake")}</span></div>
            <ol ref={listRef} className="card-x !rounded-2xl overflow-hidden !transform-none">
              {cards.map((c, idx) => {
                const on = c.id === selId;
                const lvl = c.priority?.level;
                const score = c.priority?.score ?? c.eur;
                return (
                  <li key={`${desk}-${c.id}`} className="dk-in flex items-stretch border-b border-hair last:border-0" style={{ animationDelay: `${Math.min(idx, 20) * 28}ms` }}>
                    {eligibleForBatch(c) && (
                      <label className="grid w-9 shrink-0 cursor-pointer place-items-center"><span className="sr-only">{t("select_batch")}: {c.title}</span>
                        <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="h-3.5 w-3.5 accent-ink" /></label>
                    )}
                    <button type="button" aria-current={on ? "true" : undefined} onClick={() => { setSel(c.id); setMobileDetail(true); setTimeout(() => detailHead.current?.focus(), 50); }}
                      className={`grid min-h-[62px] w-full min-w-0 grid-cols-[36px_1fr_132px] items-center gap-3 px-3 py-2 text-left transition-[background,box-shadow] duration-150 ${lvl ? LEVEL_STYLE[lvl].rule : ""} ${on ? "bg-sky-50/70" : "hover:bg-slate-50"}`}>
                      <span className="font-mono text-[11px] tabular-nums text-mute" aria-label={lvl ? `${t(`p${lvl}`)} #${c.priority!.rank}` : `#${idx + 1}`}>{String(c.priority?.rank ?? idx + 1).padStart(2, "0")}</span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2"><span className="truncate text-[14px] font-semibold">{c.title}</span>{isPrio && <span className="shrink-0 border border-hair px-1 font-mono text-[9px] tracking-wider text-mute">{DESK_CODE[c.desk]}</span>}</span>
                        <span className="block truncate text-[12px] text-mute">{t(`why.${c.why.code}`, whyP(c.why.p as Record<string, string | number>))}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-[17px] font-medium tabular-nums leading-tight">{c.eur > 0 ? fmtEur(lang, c.eur) : "–"}</span>
                        <span className="mt-1 block h-[3px] bg-canvas" aria-hidden><span className={`dk-bar block h-full ${lvl ? LEVEL_STYLE[lvl].bar : "bg-mute"}`} style={{ width: `${Math.max(4, Math.round((score / maxScore) * 100))}%`, animationDelay: `${Math.min(idx, 20) * 28 + 150}ms`, marginLeft: "auto" }} /></span>
                        <span className="mt-0.5 block text-[10px] uppercase tracking-wider"><span className={c.state === "ready" ? "font-semibold text-ok" : "font-semibold text-warn"}>{t(`state.${c.state}`)}</span> <span className="text-mute">· {c.minutes} {t("min")}</span></span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {data && !isPrio && data.total > cards.length && (
              <div className="mt-3 flex flex-wrap items-center gap-3"><span className="text-[12px] text-mute">{t("showing", { a: 1, b: cards.length, n: fmtN(lang, data.total) })}</span>
                <button type="button" onClick={() => setPages((p) => p + 1)} className="rounded-lg border border-sky-300 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-700 transition hover:bg-sky-600 hover:text-white">{t("more")}</button></div>
            )}
            {data && isPrio && <p className="mt-2 text-[11px] text-mute">{t("ranked_of", { n: fmtN(lang, data.total), k: cards.length })} · {t("shortcuts")}</p>}
          </section>

          <section aria-label="Card" className={`min-w-0 lg:sticky lg:top-16 lg:self-start ${!mobileDetail && current ? "hidden lg:block" : ""}`}>
            {mobileDetail && <button type="button" onClick={() => setMobileDetail(false)} className="mb-2 inline-flex items-center gap-2 border border-hair bg-white px-3 py-2 text-[12px] font-semibold uppercase tracking-wider lg:hidden"><ArrowLeft size={14} aria-hidden /> {t("back")}</button>}
            <div className="card-x !rounded-2xl border-t-2 !border-t-[#7065f1] p-5 !transform-none lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto">
              {current ? <div key={current.id} className="dk-slide"><Detail key={`${current.id}|${current.message?.subject}|${current.message?.body}`} card={current} t={t} lang={lang} onAct={act} onRewrite={rewrite} signer={signer} secondSame={secondSame} lockedMsg={lockedMsg} headingRef={detailHead} /></div>
                : <p className="text-sm text-mute">{t("select_none")}</p>}
            </div>
          </section>
        </div>

        <ClientFinder t={t} lang={lang} />

        {mgmt && data && (
          <section aria-label={t("mgmt_only")} className="card-x !rounded-2xl !border-[#7065f1]/40 p-4 !transform-none">
            <h2 className={`${lab} mb-3 flex items-center gap-2 text-ink`}><ShieldCheck size={14} aria-hidden /> {t("mgmt_only")}</h2>
            <DirectionPanel key={data.standards_version} t={t} lang={lang} hours={data.hours} standards={data.standards} by={dir[0] ?? ""} isDirection directionNames={dir} onDone={refresh} />
          </section>
        )}

        <details className="card-x !rounded-2xl p-4 !transform-none">
          <summary className={`${lab} flex cursor-pointer items-center gap-2 text-ink`}><ScrollText size={14} aria-hidden /> {t("journal")}</summary>
          {(data?.journal.length ?? 0) === 0 ? <p className="mt-2 text-sm text-mute">{t("journal_empty")}</p> : (
            <ol className="mt-2 divide-y divide-hair text-[13px]">{data!.journal.map((e, i) => <li key={i} className="py-1.5"><span className="font-mono text-[11px] text-mute">{new Date(e.at).toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB")} · {e.object}</span><br /><span className="font-semibold">{e.actor}</span> {e.action} <span className="font-mono text-[11px]">{e.id}</span>{e.detail && <span className="block text-[12px] text-mute">{e.detail}</span>}</li>)}</ol>
          )}
        </details>
      </main>
      <div role="status" aria-live="polite" className="sr-only">{announce}</div>
      {announce && <div aria-hidden className="dk-in fixed bottom-4 left-1/2 z-40 -translate-x-1/2 bg-ink px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg">{announce}</div>}
    </div>
  );
}

const DESK_ICON: Record<string, typeof Zap> = { priority: Zap, collections: HandCoins, billing: Receipt, quotes: FileText, service: Headphones, warranties: ShieldPlus };

/** The first thing on the screen: what to sign next, how much it is worth, how long it takes. One button. */
function SignNext({ t, lang, card, n, eur, minutes, fE, fN, onOpen }: { t: T; lang: Lang; card?: PCard; n: number; eur: number; minutes: number; fE: (n: number) => string; fN: (n: number) => string; onOpen: () => void }) {
  return (
    <section aria-label="Sign next" className="relative overflow-hidden rounded-3xl border border-hair bg-white">
      <div aria-hidden className="pointer-events-none absolute inset-0"><Silk /></div>
      <div className="relative grid gap-6 p-6 md:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div>
          <p className="text-sm font-medium text-slate-900">Start here <span className="ml-1.5 text-slate-500">the AI prepared everything, you only check and sign</span></p>
          {card ? (
            <>
              <h2 className="mt-3 max-w-3xl text-[1.7rem] font-medium leading-tight tracking-[-0.03em] text-[#1c1b4b] md:text-[2.3rem]">{card.title}</h2>
              <p className="mt-2 max-w-2xl text-lg text-slate-500">{t(`why.${card.why.code}`, (card.why.p && "eur" in (card.why.p as object) ? { ...(card.why.p as Record<string, string | number>), eur: fmtEur(lang, Number((card.why.p as Record<string, number>).eur)) } : card.why.p) as Record<string, string | number>)}</p>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <button type="button" onClick={onOpen} className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2b86d4] to-[#5a4ee6] px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(90,78,230,.8)] transition hover:brightness-110 active:scale-[.98]">Review and sign <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" /></button>
                <span className="text-sm text-slate-500">{card.eur > 0 ? <b className="text-slate-900">{fE(card.eur)}</b> : null}{card.eur > 0 ? " at stake · " : ""}about {card.minutes} min</span>
              </div>
            </>
          ) : <h2 className="mt-3 text-2xl font-medium text-slate-500">Nothing waiting. Well done.</h2>}
        </div>
        <dl className="grid grid-cols-3 gap-3 rounded-2xl bg-white/85 p-4 text-center backdrop-blur lg:w-[420px]">
          <div><dd className="text-2xl font-medium tabular-nums tracking-tight text-slate-900"><CountUp to={n} /></dd><dt className="text-[11px] leading-tight text-slate-500">to do</dt></div>
          <div><dd className="text-2xl font-medium tabular-nums tracking-tight text-slate-900">{eur >= 1e6 ? `€${(eur / 1e6).toFixed(1)} M` : eur >= 1e3 ? `€${Math.round(eur / 1e3)} k` : fE(eur).replace(/\s?€/, "€")}</dd><dt className="text-[11px] leading-tight text-slate-500">can be secured</dt></div>
          <div><dd className="text-2xl font-medium tabular-nums tracking-tight text-slate-900"><CountUp to={Math.round(minutes / 60)} suffix=" h" /></dd><dt className="text-[11px] leading-tight text-slate-500">of work for you</dt></div>
        </dl>
      </div>
    </section>
  );
}
