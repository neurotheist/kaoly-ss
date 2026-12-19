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

/** Silk ribbon: hundreds of fine strands folded into a curtain that slowly ripples, ice blue with a little violet,
 *  plus a few discreet snowflakes. Drawn by us on a canvas: no image, no third-party code. */
export function Silk() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, raf = 0;
    const resize = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(cv);
    // colour across the curtain, left edge to right edge: glacier blue dominant, violet only at the far edge
    const STOPS: [number, [number, number, number]][] = [
      [0, [214, 238, 255]], [0.18, [150, 205, 255]], [0.42, [96, 160, 255]], [0.66, [120, 130, 250]], [0.85, [150, 110, 245]], [1, [196, 150, 250]],
    ];
    const col = (t: number, light: number) => {
      let i = 0;
      while (i < STOPS.length - 2 && t > STOPS[i + 1][0]) i++;
      const [t0, c0] = STOPS[i], [t1, c1] = STOPS[i + 1];
      const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
      return c0.map((v, j) => Math.round(v + (c1[j] - v) * k + light * (255 - (v + (c1[j] - v) * k)))) as [number, number, number];
    };
    const N = 240;
    const flakes = Array.from({ length: 34 }, (_, i) => ({ x: ((i * 0.618) % 1), y: ((i * 0.37) % 1), r: 3 + (i % 5) * 1.5, v: 0.05 + (i % 6) * 0.018, ph: i * 1.7 }));
    const draw = (ms: number) => {
      const t = ms / 1000;
      ctx.clearRect(0, 0, W, H);
      const wide = W > 760;
      // curtain geometry (fractions of the canvas): enters at the top, sweeps down to the right
      const topL = wide ? 0.34 : 0.25, topR = wide ? 0.80 : 0.9, botL = wide ? 0.80 : 0.7, botR = wide ? 1.12 : 1.2;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1);
          const wob = Math.sin(t * 0.55 + u * 5.2) * 0.022 + Math.sin(t * 0.33 + u * 11) * 0.01;
          const x0 = (topL + (topR - topL) * Math.pow(u, 0.9) + wob) * W;
          const x1 = (botL + (botR - botL) * u + wob * 0.6) * W;
          const fold = Math.sin(u * 7 + t * 0.4) * 0.05 + Math.sin(u * 19 + t * 0.7) * 0.012;
          const cx1 = x0 + (0.04 + fold) * W, cy1 = H * 0.12;
          const cx2 = x1 - (0.34 - fold) * W, cy2 = H * 0.50;
          // light and shade like folds of silk
          const light = Math.max(0, Math.sin(u * 9.5 - t * 0.5)) * 0.45 + Math.max(0, Math.sin(u * 23 + t * 0.9)) * 0.12;
          const [r, g, b] = col(u, light);
          const edge = Math.min(1, u / 0.05) * Math.min(1, (1 - u) / 0.02 + 0.5);
          ctx.beginPath();
          ctx.moveTo(x0, -10);
          ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, H + 10);
          if (pass === 0) { ctx.lineWidth = W / 90; ctx.strokeStyle = `rgba(${r},${g},${b},${0.17 * edge})`; }
          else { ctx.lineWidth = 0.9 + (i % 3) * 0.5; ctx.strokeStyle = `rgba(${r},${g},${b},${(0.34 + (i % 4) * 0.08) * edge})`; }
          ctx.stroke();
        }
      }
      // soft white veil on the left so the text stays crisp
      const veil = ctx.createLinearGradient(W * 0.3, 0, W * 0.62, 0);
      veil.addColorStop(0, "rgba(255,255,255,1)"); veil.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = veil; ctx.fillRect(0, 0, W * 0.62, H);
      // discreet snowflakes
      ctx.lineCap = "round";
      for (const f of flakes) {
        const y = ((f.y + t * f.v) % 1.1) * H - 20;
        const x = (f.x + Math.sin(t * 0.5 + f.ph) * 0.015) * W;
        const al = 0.45 + 0.15 * Math.sin(t * 0.8 + f.ph);
        ctx.strokeStyle = `rgba(80,140,235,${al})`; ctx.lineWidth = 1.1;
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.25 + f.ph);
        for (let k = 0; k < 3; k++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath(); ctx.moveTo(-f.r, 0); ctx.lineTo(f.r, 0);
          ctx.moveTo(f.r * 0.45, 0); ctx.lineTo(f.r * 0.7, f.r * 0.3); ctx.moveTo(f.r * 0.45, 0); ctx.lineTo(f.r * 0.7, -f.r * 0.3);
          ctx.moveTo(-f.r * 0.45, 0); ctx.lineTo(-f.r * 0.7, f.r * 0.3); ctx.moveTo(-f.r * 0.45, 0); ctx.lineTo(-f.r * 0.7, -f.r * 0.3);
          ctx.stroke();
        }
        ctx.restore();
      }
    };
    if (still) draw(4000);
    else {
      const loop = (ms: number) => { draw(ms); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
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
export function ReplayBars({ values, labels, highlight, loop = 9000, height = 180, caption, showLabels = false }: { values: number[]; labels?: string[]; highlight?: boolean[]; loop?: number; height?: number; caption?: string; showLabels?: boolean }) {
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
      <div key={run} className={`mt-3 flex items-end ${values.length < 14 ? "mx-auto max-w-3xl gap-5" : "gap-[3px]"}`} style={{ height }} onMouseLeave={() => setHover(null)}>
        {seen && values.map((v, i) => (
          <div key={i} onMouseEnter={() => setHover(i)} className="relative flex-1 cursor-default" style={{ height: "100%" }}>
            <div className={`bar-up absolute inset-x-0 bottom-0 rounded-t-[3px] ${highlight?.[i] ? "bg-gradient-to-t from-sky-600 to-[#c37cf5]" : "bg-gradient-to-t from-indigo-500/70 to-sky-400/80"} ${hover === i ? "opacity-100" : hover !== null ? "opacity-50" : ""}`}
              style={{ height: `${(v / max) * 100}%`, animationDelay: `${i * 35}ms` }} />
          </div>
        ))}
      </div>
      {showLabels && labels && <div className={`mt-2 flex ${values.length < 14 ? "mx-auto max-w-3xl gap-5" : "gap-[3px]"}`}>{labels.map((l) => <span key={l} className="flex-1 text-center text-[11px] leading-tight text-slate-500">{l}</span>)}</div>}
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

/** Donut that draws itself when seen. */
export function Donut({ parts, size = 190, thickness = 22, center, sub }: { parts: { v: number; color: string; label: string }[]; size?: number; thickness?: number; center: ReactNode; sub?: string }) {
  const [ref, seen] = useInView<HTMLDivElement>(true);
  const [hover, setHover] = useState<number | null>(null);
  const total = parts.reduce((a, p) => a + p.v, 0) || 1;
  const r = (size - thickness) / 2, C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div ref={ref} className="relative inline-block" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef2f8" strokeWidth={thickness} />
        {parts.map((p, i) => {
          const len = (p.v / total) * C; const off = acc; acc += len;
          return <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={hover === i ? thickness + 4 : thickness} strokeLinecap="butt"
            strokeDasharray={`${seen ? Math.max(0, len - 2) : 0} ${C}`} strokeDashoffset={-off} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
            style={{ transition: `stroke-dasharray 1.2s cubic-bezier(.2,.7,.2,1) ${i * 180}ms, stroke-width .2s` }}><title>{p.label}</title></circle>;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center"><div><div className="text-2xl font-medium tracking-tight text-slate-900">{hover !== null ? `${Math.round((parts[hover].v / total) * 100)} %` : center}</div><div className="max-w-[110px] text-[11px] leading-tight text-slate-500">{hover !== null ? parts[hover].label : sub}</div></div></div>
    </div>
  );
}
