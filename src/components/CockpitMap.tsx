"use client";

import { useEffect, useMemo, useState } from "react";
import { Maximize2, Minimize2, Pause, Play } from "lucide-react";
import { usePoll } from "@/lib/useApi";
import { RIVERS } from "@/lib/cockpit/geo";

export type MapPlace = {
  key: string; branch: "Paris" | "Lyon"; lat: number; lon: number; clients: number; machines: number; breakdowns: number; returns: number; visits: number;
  lapsed: number; lapsed_eur: number; by_day: Record<string, { done: number; returns: number; planned: number; p1: number }>;
};
type MapData = { places: MapPlace[]; days: { done: string[]; planned: string[] }; live: { id: string; kind: string; status: string; client?: string; place: string; at: string }[] };
export type Pain = { label: string; value: string; tone?: "red" | "amber" };

export type Layer = "activity" | "returns" | "breakdowns" | "lapsed";
export const LAYERS: { key: Layer; label: string; hint: string }[] = [
  { key: "activity", label: "Activité", hint: "interventions du jour" },
  { key: "returns", label: "Revisites", hint: "part des visites qui sont un retour" },
  { key: "breakdowns", label: "Pannes", hint: "pannes par machine, sur 24 mois" },
  { key: "lapsed", label: "Contrats échus", hint: "contrats non renouvelés par oubli" },
];

const BOUNDS = {
  Paris: { region: [48.6, 49.06, 2.02, 2.56], core: [48.812, 48.908, 2.24, 2.43] },
  Lyon: { region: [45.57, 45.85, 4.7, 5.0], core: [45.715, 45.805, 4.785, 4.905] },
} as const;
const W = 640;

const dayLabel = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" });
const num = (n: number) => n.toLocaleString("fr-FR");

/** Which dots to draw and how big/what colour, for the chosen layer and day. */
function metric(p: MapPlace, layer: Layer, days: string[]) {
  const sum = (f: (x: MapPlace["by_day"][string]) => number) => days.reduce((s, d) => s + (p.by_day[d] ? f(p.by_day[d]) : 0), 0);
  if (layer === "activity") {
    const done = sum((x) => x.done), planned = sum((x) => x.planned);
    return { v: done || planned, tone: planned && !done ? "plan" : "done", text: done ? `${done} intervention${done > 1 ? "s" : ""} réalisée${done > 1 ? "s" : ""}` : planned ? `${planned} planifiée${planned > 1 ? "s" : ""}${sum((x) => x.p1) ? ` · dont ${sum((x) => x.p1)} urgente${sum((x) => x.p1) > 1 ? "s" : ""}` : ""}` : "aucune" };
  }
  if (layer === "returns") {
    const r = p.visits ? p.returns / p.visits : 0;
    return { v: p.machines, tone: r > 0.24 ? "bad" : r > 0.2 ? "warn" : "ok", text: `${Math.round(r * 100)} % de revisites`, ratio: r };
  }
  if (layer === "breakdowns") {
    const r = p.machines ? p.breakdowns / p.machines : 0;
    return { v: p.machines, tone: r > 1.2 ? "bad" : r > 0.95 ? "warn" : "ok", text: `${r.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} pannes par machine`, ratio: r };
  }
  return { v: p.lapsed, tone: p.lapsed ? "warn" : "ok", text: p.lapsed ? `${p.lapsed} contrat${p.lapsed > 1 ? "s" : ""} échu${p.lapsed > 1 ? "s" : ""} · ${num(Math.round(p.lapsed_eur))} € / an` : "aucun" };
}
const FILL: Record<string, string> = { done: "#38bdf8", plan: "#a78bfa", ok: "#34d399", warn: "#fbbf24", bad: "#f87171" };

export function CockpitMaps({ pains, onSelectDay }: { pains: Record<"Paris" | "Lyon", Pain[]>; onSelectDay?: (d: string | null) => void }) {
  const data = usePoll<MapData>("/api/cockpit/map", 5000);
  const [layer, setLayer] = useState<Layer>("activity");
  const [week, setWeek] = useState<"done" | "planned">("done");
  const [day, setDay] = useState<string | null>(null);
  const [play, setPlay] = useState(false);
  const [zoom, setZoom] = useState<Record<"Paris" | "Lyon", boolean>>({ Paris: false, Lyon: false });
  const [sel, setSel] = useState<string | null>(null);

  const days = useMemo(() => data?.days[week] ?? [], [data, week]);
  useEffect(() => {
    if (!play || !days.length) return;
    const t = setInterval(() => setDay((cur) => days[(days.indexOf(cur ?? "") + 1) % days.length]), 1400);
    return () => clearInterval(t);
  }, [play, days]);
  const active = day && days.includes(day) ? [day] : days;
  void onSelectDay;

  if (!data) return <div className="grid h-96 place-items-center rounded-2xl bg-white/[0.04] text-slate-400">Chargement de la carte…</div>;
  const selected = data.places.find((p) => p.key === sel);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-white/[0.06] p-1">
          {LAYERS.map((l) => (
            <button key={l.key} onClick={() => setLayer(l.key)} title={l.hint}
              className={`rounded-lg px-3 py-1.5 text-[15px] ${layer === l.key ? "bg-white font-medium text-slate-900" : "text-slate-300"}`}>{l.label}</button>
          ))}
        </div>
        {layer === "activity" && (
          <>
            <div className="flex rounded-xl bg-white/[0.06] p-1">
              <button onClick={() => { setWeek("done"); setDay(null); }} className={`rounded-lg px-3 py-1.5 text-[15px] ${week === "done" ? "bg-sky-400 font-medium text-slate-900" : "text-slate-300"}`}>Réalisé · sem. du 23 nov.</button>
              <button onClick={() => { setWeek("planned"); setDay(null); }} className={`rounded-lg px-3 py-1.5 text-[15px] ${week === "planned" ? "bg-violet-400 font-medium text-slate-900" : "text-slate-300"}`}>Planifié · sem. du 1er déc.</button>
            </div>
            <div className="flex flex-wrap gap-1">
              <button onClick={() => setDay(null)} className={`rounded-lg px-2.5 py-1.5 text-[15px] ${!day ? "bg-white/20 font-medium" : "text-slate-400"}`}>Semaine</button>
              {days.map((d) => <button key={d} onClick={() => { setDay(d); setPlay(false); }} className={`rounded-lg px-2.5 py-1.5 text-[15px] ${day === d ? "bg-white/20 font-medium" : "text-slate-400"}`}>{dayLabel(d)}</button>)}
            </div>
            <button onClick={() => setPlay((p) => !p)} className="flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 text-[15px]">{play ? <Pause size={16} /> : <Play size={16} />}{play ? "Pause" : "Rejouer la semaine"}</button>
          </>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {(["Paris", "Lyon"] as const).map((b) => (
          <SiteMap key={b} branch={b} data={data} layer={layer} days={active} zoomed={zoom[b]} onZoom={() => setZoom((z) => ({ ...z, [b]: !z[b] }))} sel={sel} onSel={setSel} pains={pains[b]} />
        ))}
      </div>

      <div className="rounded-2xl bg-white/[0.04] px-5 py-3 text-[15px]">
        {selected ? (
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <b className="text-lg">{selected.key}</b><span className="text-slate-400">{selected.branch}</span>
            <span>{num(selected.clients)} clients · {num(selected.machines)} machines</span>
            <span>{(selected.breakdowns / Math.max(selected.machines, 1)).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} pannes par machine</span>
            <span>{Math.round((selected.returns / Math.max(selected.visits, 1)) * 100)} % de revisites</span>
            <span className={selected.lapsed ? "text-amber-300" : ""}>{selected.lapsed} contrats échus ({num(Math.round(selected.lapsed_eur))} € / an)</span>
            <span className="text-sky-300">{metric(selected, "activity", active).text}</span>
          </div>
        ) : <span className="text-slate-400">Cliquez une commune pour voir son détail. Taille = volume ; couleur = niveau de tension.</span>}
      </div>
      {data.live.length > 0 && <div className="text-[15px] text-slate-300"><span className="mr-2 inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />En direct : {data.live.slice(0, 3).map((l) => `${l.client ?? l.id} (${l.place})`).join(" · ")}</div>}
    </section>
  );
}

function SiteMap({ branch, data, layer, days, zoomed, onZoom, sel, onSel, pains }: {
  branch: "Paris" | "Lyon"; data: MapData; layer: Layer; days: string[]; zoomed: boolean; onZoom: () => void; sel: string | null; onSel: (k: string | null) => void; pains: Pain[];
}) {
  const [lat0, lat1, lon0, lon1] = BOUNDS[branch][zoomed ? "core" : "region"];
  const k = Math.cos(((lat0 + lat1) / 2) * Math.PI / 180);
  const H = Math.round((W * (lat1 - lat0)) / ((lon1 - lon0) * k));
  const x = (lon: number) => ((lon - lon0) / (lon1 - lon0)) * W;
  const y = (lat: number) => ((lat1 - lat) / (lat1 - lat0)) * H;
  const places = useMemo(() => data.places.filter((p) => p.branch === branch && p.lat > lat0 && p.lat < lat1 && p.lon > lon0 && p.lon < lon1), [data.places, branch, lat0, lat1, lon0, lon1]);
  const ms = places.map((p) => ({ p, m: metric(p, layer, days) }));
  const max = Math.max(1, ...ms.map((q) => q.m.v));
  const rMax = zoomed ? 30 : 24;
  const live = data.live.filter((l) => places.some((p) => p.key === l.place));
  const top = [...ms].sort((a, b) => b.m.v - a.m.v).slice(0, zoomed ? 8 : 6).map((q) => q.p.key);
  return (
    <div className="overflow-hidden rounded-2xl bg-white/[0.04]">
      <div className="flex items-center px-5 pt-4">
        <div className="text-xl font-semibold tracking-tight">{branch === "Paris" ? "Paris et Île-de-France" : "Lyon et agglomération"}</div>
        <button onClick={onZoom} className="ml-auto flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 py-1.5 text-[15px]">{zoomed ? <Minimize2 size={15} /> : <Maximize2 size={15} />}{zoomed ? "Vue large" : branch === "Paris" ? "Zoom Paris" : "Zoom Lyon"}</button>
      </div>
      <div className="flex flex-wrap gap-2 px-5 pt-2">
        {pains.map((p) => <span key={p.label} className={`rounded-full px-3 py-1 text-[15px] ${p.tone === "red" ? "bg-red-500/15 text-red-300" : p.tone === "amber" ? "bg-amber-500/15 text-amber-300" : "bg-white/10 text-slate-200"}`}><span className="text-slate-400">{p.label} · </span><b>{p.value}</b></span>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" style={{ background: "radial-gradient(circle at 50% 45%, #131b30, #0a0e1a)" }} onClick={() => onSel(null)}>
        {RIVERS[branch].map((r, i) => <polyline key={i} fill="none" stroke="#1e3a5f" strokeWidth={zoomed ? 9 : 5} strokeLinecap="round" strokeLinejoin="round" opacity={0.75} points={r.map(([la, lo]) => `${x(lo)},${y(la)}`).join(" ")} />)}
        {ms.map(({ p, m }) => {
          const r = Math.max(zoomed ? 5 : 3.5, Math.sqrt(m.v / max) * rMax);
          const col = FILL[m.tone];
          return (
            <g key={p.key} onClick={(e) => { e.stopPropagation(); onSel(p.key); }} className="cursor-pointer">
              <circle cx={x(p.lon)} cy={y(p.lat)} r={r} fill={col} fillOpacity={m.v ? 0.28 : 0.05} stroke={col} strokeWidth={sel === p.key ? 2.5 : 1} strokeOpacity={m.v ? 0.9 : 0.25} style={{ transition: "r 0.5s, fill-opacity 0.5s" }} />
              {sel === p.key && <circle cx={x(p.lon)} cy={y(p.lat)} r={r + 5} fill="none" stroke="#fff" strokeWidth={1} />}
              {(top.includes(p.key) || sel === p.key) && <text x={x(p.lon)} y={y(p.lat) - r - 4} textAnchor="middle" fontSize={zoomed ? 12 : 10.5} fill="#cbd5e1" style={{ paintOrder: "stroke", stroke: "#0a0e1a", strokeWidth: 3 }}>{p.key.replace("Saint-", "St-").replace("-sur-Seine", "").replace("Boulogne-Billancourt", "Boulogne")}</text>}
            </g>
          );
        })}
        {live.map((l) => { const p = places.find((q) => q.key === l.place)!; return <circle key={l.id} cx={x(p.lon)} cy={y(p.lat)} r={7} fill="#34d399" className="animate-ping" opacity={0.7} />; })}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-5 pb-4 pt-1 text-sm text-slate-400">
        {layer === "activity" ? <><Dot c={FILL.done} t="réalisé" /><Dot c={FILL.plan} t="planifié" /></> : <><Dot c={FILL.ok} t="normal" /><Dot c={FILL.warn} t="à surveiller" /><Dot c={FILL.bad} t="tendu" /></>}
        <span>· taille = volume</span>
      </div>
    </div>
  );
}
const Dot = ({ c, t }: { c: string; t: string }) => <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{t}</span>;
