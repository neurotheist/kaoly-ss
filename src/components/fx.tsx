"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";

/** True once the element has scrolled into view (and again each time it comes back, if `again`). */
function useInView<T extends Element>(again = false) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setSeen(true);
      else if (again) setSeen(false);
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [again]);
  return [ref, seen] as const;
}

/** Fades and lifts its children into place when they scroll into view. */
export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  // visible until JS runs, so a slow load never shows an empty page; hidden-then-revealed only once mounted
  const [armed, setArmed] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setArmed(true)); return () => cancelAnimationFrame(id); }, []);
  return <div ref={ref} style={{ transitionDelay: `${delay}ms` }} className={`${armed ? `rv ${seen ? "on" : ""}` : ""} ${className}`}>{children}</div>;
}

/** The drifting ice-blue / violet silk band behind the hero. Pure CSS, no images. */
export function Silk() {
  return (
    <div aria-hidden className="silk">
      <div className="silk-band">
        <div className="silk-blob silk-b1" /><div className="silk-blob silk-b2" /><div className="silk-blob silk-b3" />
        <div className="silk-blob silk-b4" /><div className="silk-blob silk-b5" />
        <div className="silk-strands" />
      </div>
    </div>
  );
}

/** Counts up from 0 to `to` when visible. */
export function CountUp({ to, decimals = 0, suffix = "", prefix = "", ms = 1600, className = "" }: { to: number; decimals?: number; suffix?: string; prefix?: string; ms?: number; className?: string }) {
  const [ref, seen] = useInView<HTMLSpanElement>();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!seen) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seen, to, ms]);
  return <span ref={ref} className={`tabular-nums ${className}`}>{prefix}{v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</span>;
}

/** A figure that keeps ticking up slowly, like a live meter. `perSec` per second from `from`. */
export function LiveMeter({ from, perSec, decimals = 0, suffix = "" }: { from: number; perSec: number; decimals?: number; suffix?: string }) {
  const [v, setV] = useState(from);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setV(from + ((Date.now() - t0) / 1000) * perSec), 90);
    return () => clearInterval(id);
  }, [from, perSec]);
  return <span className="tabular-nums">{v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</span>;
}

/** Bar chart that grows from the floor when seen, replays on a button, and every `loop` ms. */
export function ReplayBars({ values, labels, highlight, loop = 9000, height = 180, caption }: { values: number[]; labels?: string[]; highlight?: boolean[]; loop?: number; height?: number; caption?: string }) {
  const [ref, seen] = useInView<HTMLDivElement>(true);
  const [run, setRun] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (!seen || !loop) return;
    const id = setInterval(() => setRun((r) => r + 1), loop);
    return () => clearInterval(id);
  }, [seen, loop]);
  const max = Math.max(...values);
  return (
    <div ref={ref}>
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{caption}{hover !== null && labels ? <> · <b className="text-slate-900">{labels[hover]}: {values[hover].toLocaleString("en-GB")}</b></> : null}</span>
        <button onClick={() => setRun((r) => r + 1)} className="flex items-center gap-1 rounded-full px-2 py-1 font-medium text-sky-700 transition hover:bg-sky-50"><RotateCcw size={12} /> Replay</button>
      </div>
      <div key={run} className="mt-3 flex items-end gap-[3px]" style={{ height }} onMouseLeave={() => setHover(null)}>
        {seen && values.map((v, i) => (
          <div key={i} onMouseEnter={() => setHover(i)} className="relative flex-1 cursor-default" style={{ height: "100%" }}>
            <div className={`bar-up absolute inset-x-0 bottom-0 rounded-t-[3px] ${highlight?.[i] ? "bg-gradient-to-t from-sky-600 to-[#c37cf5]" : "bg-gradient-to-t from-indigo-500/70 to-sky-400/80"} ${hover === i ? "opacity-100" : hover !== null ? "opacity-50" : ""}`}
              style={{ height: `${(v / max) * 100}%`, animationDelay: `${i * 35}ms` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A line that draws itself, replayed with the bars' rhythm. */
export function DrawLine({ values, height = 90, loop = 9000 }: { values: number[]; height?: number; loop?: number }) {
  const [ref, seen] = useInView<HTMLDivElement>(true);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!seen || !loop) return;
    const id = setInterval(() => setRun((r) => r + 1), loop);
    return () => clearInterval(id);
  }, [seen, loop]);
  const max = Math.max(...values), min = Math.min(...values);
  const W = 400;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, height - 6 - ((v - min) / (max - min || 1)) * (height - 12)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <div ref={ref}>
      {seen && (
        <svg key={run} viewBox={`0 0 ${W} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none">
          <defs>
            <linearGradient id="dl" x1="0" x2="1"><stop offset="0" stopColor="#45a6f2" /><stop offset=".6" stopColor="#7065f1" /><stop offset="1" stopColor="#c37cf5" /></linearGradient>
            <linearGradient id="dlf" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7065f1" stopOpacity=".18" /><stop offset="1" stopColor="#7065f1" stopOpacity="0" /></linearGradient>
          </defs>
          <path d={`${d} L${W},${height} L0,${height} Z`} fill="url(#dlf)" className="type-in" style={{ animationDelay: "1.2s" }} />
          <path d={d} fill="none" stroke="url(#dl)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="draw" style={{ ["--len" as string]: 1400 }} />
        </svg>
      )}
    </div>
  );
}

/** Lines that appear one after the other, then start again: a dictated report being understood. */
export function TypeLines({ lines, every = 900 }: { lines: { who?: string; text: string; tone?: string }[]; every?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((k) => (k >= lines.length + 3 ? 0 : k + 1)), every);
    return () => clearInterval(id);
  }, [lines.length, every]);
  return (
    <div className="space-y-2">
      {lines.slice(0, Math.min(n, lines.length)).map((l, i) => (
        <div key={i} className={`type-in rounded-lg px-3 py-2 text-[13px] leading-snug ${l.tone ?? "bg-slate-50 text-slate-700"}`}>
          {l.who && <span className="mr-1.5 font-semibold">{l.who}</span>}{l.text}
        </div>
      ))}
    </div>
  );
}

/** Animated voice waveform. */
export function Wave({ bars = 28, className = "" }: { bars?: number; className?: string }) {
  return (
    <div aria-hidden className={`flex h-10 items-center gap-[3px] ${className}`}>
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} className="wave w-[3px] rounded-full bg-gradient-to-b from-indigo-400 to-sky-600" style={{ height: `${30 + ((i * 37) % 70)}%`, animationDelay: `${(i * 73) % 900}ms` }} />
      ))}
    </div>
  );
}
