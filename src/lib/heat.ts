// "Avant la canicule": real weather (Open-Meteo, free, no key) joined with Brévane's own breakdown history.
// Nothing here is simulated: the forecast is live, the effect of heat is measured on 2 years of real requests.
import { readFileSync } from "node:fs";
import path from "node:path";

type Camp = { targets: Record<string, unknown>[]; free_slots_week: Record<string, number>; hot_cold_machines: number; by_branch: Record<string, { clients: number; machines: number; value: number }> };
type HeatFile = { daily: Record<string, Record<string, number>>; monthly: Record<string, number | string | null>[]; evidence: Record<string, number | string>; campaign: Camp };
let file: HeatFile | null = null;
export const heatFile = () => (file ??= JSON.parse(readFileSync(path.join(process.cwd(), "data", "heat.json"), "utf8")) as HeatFile);

const COORDS = { Paris: [48.86, 2.35], Lyon: [45.76, 4.84] } as const;
export const HOT = 30; // °C: the "canicule" trigger used by the campaign
const BANDS = [[-50, 20, "< 20 °C"], [20, 25, "20–25 °C"], [25, 30, "25–30 °C"], [30, 60, "≥ 30 °C"]] as const;

const memo = new Map<string, { at: number; v: unknown }>();
async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const m = memo.get(key);
  if (m && Date.now() - m.at < ttl) return m.v as T;
  const v = await fn();
  memo.set(key, { at: Date.now(), v });
  return v;
}
async function getJson(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  return r.json();
}

export type BranchHeat = {
  forecast: { date: string; tmax: number }[] | null;
  bands: { band: string; days: number; per_day: number }[] | null;
  factor_hot: number | null; // breakdowns per day at >= 30 °C vs below 25 °C, measured
  hot_days_ahead: number; extra_breakdowns: number | null; error?: string;
  replay?: { from: string; to: string; actual_requests: number; normal_requests: number } | null;
};

export async function branchHeat(branch: "Paris" | "Lyon", replay = false): Promise<BranchHeat> {
  const [lat, lon] = COORDS[branch];
  const daily = heatFile().daily[branch];
  const days = Object.keys(daily).sort();
  let replayInfo: BranchHeat["replay"] = null;
  let forecast: BranchHeat["forecast"] = null, bands: BranchHeat["bands"] = null, factor: number | null = null, error: string | undefined;
  try {
    const f = await cached(`f:${branch}`, 3 * 3600e3, () => getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max&forecast_days=16&timezone=Europe%2FParis`));
    forecast = f.daily.time.map((d: string, i: number) => ({ date: d, tmax: f.daily.temperature_2m_max[i] }));
  } catch (e) { error = `prévision indisponible (${(e as Error).message})`; }
  try {
    const a = await cached(`a:${branch}`, 24 * 3600e3, () => getJson(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${days[0]}&end_date=${days[days.length - 1]}&daily=temperature_2m_max&timezone=Europe%2FParis`));
    const temp = new Map<string, number>(a.daily.time.map((d: string, i: number) => [d, a.daily.temperature_2m_max[i]]));
    if (replay) {
      // demo: replay the hottest real 16 days of the last two summers in place of the live forecast (labelled as such)
      const all: string[] = a.daily.time;
      let best = 0, bestSum = -1e9;
      for (let i = 0; i + 16 <= all.length; i++) {
        const sum = all.slice(i, i + 16).reduce((s2, d) => s2 + (temp.get(d) ?? 0), 0);
        if (sum > bestSum) { bestSum = sum; best = i; }
      }
      const win = all.slice(best, best + 16);
      forecast = win.map((d) => ({ date: d, tmax: temp.get(d)! }));
      const wk = win.filter((d) => { const w = new Date(d + "T12:00:00").getDay(); return w > 0 && w < 6; });
      replayInfo = { from: win[0], to: win[15], actual_requests: wk.reduce((s2, d) => s2 + (daily[d] ?? 0), 0), normal_requests: wk.length };
    }
    // only weekdays: requests drop on weekends whatever the weather
    const rows = days.filter((d) => { const w = new Date(d + "T12:00:00").getDay(); return w > 0 && w < 6 && temp.get(d) != null; }).map((d) => ({ t: temp.get(d)!, n: daily[d] }));
    bands = BANDS.map(([lo, hi, label]) => { const r = rows.filter((x) => x.t >= lo && x.t < hi); return { band: label, days: r.length, per_day: r.length ? +(r.reduce((s, x) => s + x.n, 0) / r.length).toFixed(1) : 0 }; });
    const cool = rows.filter((x) => x.t < 25), hot = rows.filter((x) => x.t >= HOT);
    if (cool.length && hot.length) factor = +((hot.reduce((s, x) => s + x.n, 0) / hot.length) / (cool.reduce((s, x) => s + x.n, 0) / cool.length)).toFixed(2);
  } catch (e) { error = (error ? error + " · " : "") + `historique météo indisponible (${(e as Error).message})`; }
  const hotAhead = forecast?.filter((d) => d.tmax >= HOT).length ?? 0;
  const base = bands ? (bands[0].per_day + bands[1].per_day) / 2 : null;
  const extra = bands && base != null ? Math.round(hotAhead * (bands[3].per_day - base)) : null;
  // normal = the same weekdays at the average of cool days (< 25 °C)
  if (replayInfo && base != null) replayInfo.normal_requests = Math.round(base * replayInfo.normal_requests);
  return { forecast, bands, factor_hot: factor, hot_days_ahead: hotAhead, extra_breakdowns: extra, error, replay: replayInfo };
}
