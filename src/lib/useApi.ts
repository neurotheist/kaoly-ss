"use client";
import { useEffect, useState } from "react";

export function usePoll<T>(url: string | null, ms = 1000) {
  // data is tagged with the URL it came from, so switching URL (e.g. another email) never shows the previous item's result
  const [state, setState] = useState<{ url: string; data: T } | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(url, { cache: "no-store" });
        if (r.ok && alive) { const data = (await r.json()) as T; setState({ url, data }); }
      } catch {}
    };
    tick();
    const t = setInterval(tick, ms);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [url, ms]);
  return state && state.url === url ? state.data : null;
}

export async function post<T = unknown>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
}
