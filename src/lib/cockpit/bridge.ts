import { actions, growth, losses } from "@/lib/data";
// The measured parameters behind the result cascade: for each lever, the yearly gross, the margin that reaches the result and the realization rate.
// Margins come from the data where it can measure them (full hour cost from the 2026 accounts, average contract margin on active Paris contracts);
// realization rates are assumptions until signed actions measure them. This is the CFO's starting table, not a fact.
type A = Record<string, Record<string, number> & { items?: unknown[] }>;
type Bar = Record<string, { eur: number }>;

export type BridgeLever = { key: "bill" | "warranty" | "reprice" | "contracts" | "leak" | "renewals"; label: string; revenue: number; margin: number; conv: number; fixed?: boolean; tab: string; note: string; lyon?: number };
export type Bridge = {
  hour_cost: number; kit_hours_year: number; leak_hours_year: number; levers: BridgeLever[];
  not_counted: { label: string; eur: number; why: string }[];
};

/** Share of the yearly invoicing leak the product stops, measured: Lyon on paper misses 20% of visits, Paris with the field app 3.6%.
 * Conservative: only Lyon moves to the Paris rate; Paris is assumed not to improve further. */
export function billConv() {
  const B = growth().billing;
  const lyonSaved = B.Lyon.eur * (1 - B.Paris.rate / B.Lyon.rate);
  return lyonSaved / (B.Lyon.eur + B.Paris.eur);
}

export function buildBridge(a: unknown, L: Record<string, any>, uninvoicedByBranch: Bar): Bridge { // eslint-disable-line @typescript-eslint/no-explicit-any
  const act = a as A;
  const months = 24; // the visit history covers 24 months (pipeline/backoffice.py)
  const kit = L.van_kit as { returns_avoidable: number; hours_per_return: number; months_of_data: number };
  const prof = act.profitability as unknown as Record<string, number> | undefined;
  const hourCost = Number(prof?.hour_cost ?? 76);
  const leakPrice = 145;
  return {
    hour_cost: hourCost,
    kit_hours_year: Math.round((kit.returns_avoidable * kit.hours_per_return) / ((kit.months_of_data || 24) / 12)),
    leak_hours_year: Math.round(Number(act.leak_checks.sales) * 1),
    levers: [
      { key: "bill", label: "Invoice every visit the same day", revenue: act.invoices.total_eur / (months / 12), margin: 1, conv: billConv(), fixed: true, tab: "invoices",
        note: "Work already done: every euro invoiced is margin. Realization measured: Lyon (paper) brought down to the Paris rate (field app); Paris assumed unchanged. Lyon part approximate (contract judged by client code).", lyon: Number(uninvoicedByBranch.Lyon.eur) / (months / 12) },
      { key: "warranty", label: "Claim manufacturer warranties", revenue: act.warranties.total_eur / (months / 12), margin: 1, conv: 0.9, tab: "warranties", note: "Refunded by the manufacturer: pure margin." },
      { key: "reprice", label: "Reprice loss-making contracts", revenue: Number(prof?.uplift_eur ?? 0), margin: 1, conv: 0.5, tab: "profitability",
        note: `${prof?.count ?? 0} contracts cost more than they bring in (full cost ${hourCost} €/h). Rise at renewal: pure margin if the client stays.` },
      { key: "contracts", label: "Win back lapsed contracts", revenue: act.contracts.lapsed_eur, margin: Number(prof?.avg_margin_rate ?? 0.12), conv: 0.3, tab: "contracts",
        note: "Margin measured on active Paris contracts, at full cost. Not all will come back." },
      { key: "leak", label: "Sell the leak checks due", revenue: act.leak_checks.total_eur, margin: Math.max(0, (leakPrice - hourCost) / leakPrice), conv: 0.3, tab: "leak_checks",
        note: "1 technician hour per check at full cost. The hours come from the new van kit, no hiring." },
      (() => { const R = growth().renewals; const fees = R.rows.reduce((s, r) => s + r.fee, 0);
        return { key: "renewals" as const, label: "Send every express renewal on time", revenue: fees * Math.max(0, R.lost_pct_express - R.lost_pct_tacit) / 100, margin: Number(prof?.avg_margin_rate ?? 0.12), conv: 0.5, tab: "growth",
          note: `${R.active_express} active express contracts (${Math.round(fees).toLocaleString("en-GB")} € / year). ${R.lost_pct_express}% of express contracts are lost against ${R.lost_pct_tacit}% of tacit ones: the gap is what a renewal sent on time can keep.` }; })(),
    ],
    not_counted: [
      { label: "Unpaid invoice reminders", eur: Number(act.reminders.never_reminded_eur), why: "Cash, not result: it is the January lever." },
      { label: "Quotes with no follow-up", eur: Number((act.quotes as unknown as Record<string, number> | undefined)?.recent_eur ?? 0), why: "Margin on installations not measured: not counted." },
    ],
  };
}

/** The unsigned starting table: measured margin and conversion per lever, straight from the data. */
export function defaultsFromData() {
  const L = losses() as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const detail = (L.bars as { key: string; detail?: unknown }[]).find((b) => b.key === "uninvoiced")!.detail as Bar;
  const b = buildBridge(actions(), L, detail);
  return Object.fromEntries(b.levers.map((l) => [l.key, { margin: l.margin, realization: l.conv }])) as Record<BridgeLever["key"], { margin: number; realization: number }>;
}
