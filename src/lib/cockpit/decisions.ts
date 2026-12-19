// The decisions only the CEO can take. Every number comes from data/*.json (computed by pipeline/*.py), never typed by hand.
import { actions, losses } from "@/lib/data";

export type DgOption = { key: string; label: string; effect: string };
export type DgDecision = {
  id: string; title: string; why: string; impact: string; deadline: string;
  recommends: string; decides: string; executes: string; recommended: string; options: DgOption[]; source: string;
};

type VanKit = { returns_avoidable: number; hours_per_return: number; stock_cost_all_vans: number; freed_stock_value: number; safeguard_limit: number; return_visits_total: number; months_of_data: number };
const n = (x: number) => Math.round(x).toLocaleString("en-GB");
const k = (x: number) => `${Math.round(x / 1000).toLocaleString("en-GB")} k€`;

export function dgDecisions(): DgDecision[] {
  const a = actions() as unknown as Record<string, Record<string, number>>;
  const L = losses() as unknown as { van_kit: VanKit; time_bank: { parts_cause_share: number } };
  const v = L.van_kit;
  const net = v.stock_cost_all_vans - v.freed_stock_value;
  return [
    {
      id: "dg-6-semaines",
      title: "Lift the 6-week rule?",
      why: `A report not invoiced after 6 weeks is never invoiced. ${n(a.invoices.count - a.invoices.still_billable_count)} visits are blocked by this rule.`,
      impact: `${k(a.invoices.total_eur - a.invoices.still_billable_eur)} excl. VAT of visits blocked over 24 months; ${k(a.invoices.still_billable_eur)} still billable without lifting the rule.`,
      deadline: "Before 31 December",
      recommends: "Billing engine (code) + CFO", decides: "Marion Kone, CEO", executes: "Back office Paris and Lyon",
      recommended: "case",
      options: [
        { key: "keep", label: "Keep the rule", effect: "Only visits under 6 weeks old are invoiced." },
        { key: "case", label: "Lift case by case", effect: "Each old visit goes into the queue, with a signature and a reason." },
        { key: "lift", label: "Lift for all", effect: "All blocked visits enter the queue (risk of client disputes)." },
      ],
      source: "data/actions.json › invoices (still_billable_*), rule late_billing_weeks in rules/rates_2026.json",
    },
    {
      id: "dg-kit-camionnette",
      title: "Revise the 2019 van kit?",
      why: `${n(v.return_visits_total)} return visits in ${Math.round(v.months_of_data)} months, ${Math.round(L.time_bank.parts_cause_share * 100)}% for lack of a part in the van.`,
      impact: `${n(v.returns_avoidable)} avoidable return visits, ≈ ${n(v.returns_avoidable * v.hours_per_return)} technician hours. Net cost of the stock swap: ${k(net)}.`,
      deadline: "Before the January round",
      recommends: "Stock (code) + buyer", decides: "Marion Kone, CEO", executes: "Warehouse, 62 vans",
      recommended: net < v.safeguard_limit ? "go" : "court",
      options: [
        { key: "no", label: "Change nothing", effect: "The 2019 kit stays as it is." },
        { key: "go", label: "Revise the kit", effect: net < v.safeguard_limit ? "Under the €10,000 threshold: internal decision." : "Over €10,000: needs the court administrator's approval." },
        { key: "court", label: "Submit to the administrator", effect: "The spend goes into the court file before it is made." },
      ],
      source: "data/losses.json › van_kit (pipeline/backoffice.py)",
    },
    {
      id: "dg-relances",
      title: "Remind the invoices never reminded?",
      why: `${n(a.reminders.never_reminded)} overdue invoices never got a reminder, ${n(a.reminders.small_never_reminded)} of them small (under €500).`,
      impact: `${k(a.reminders.never_reminded_eur)} incl. VAT of cash stuck.`,
      deadline: "This week",
      recommends: "Reminder agent (AI, draft) + collections officer", decides: "Marion Kone, CEO", executes: "Collections, one signature per reminder",
      recommended: "all",
      options: [
        { key: "big", label: "Large amounts only", effect: "Current practice: small invoices are never reminded." },
        { key: "all", label: "All, small ones included", effect: "The agent drafts, code inserts amounts, a person signs every send." },
      ],
      source: "data/actions.json › reminders",
    },
    {
      id: "dg-reconquete",
      title: "Start winning back lapsed contracts?",
      why: `Since 2023, a contract no longer renews by itself. ${n(a.contracts.lapsed)} contracts expired by oversight.`,
      impact: `${k(a.contracts.lapsed_eur)} excl. VAT of revenue per year at current prices.`,
      deadline: "January",
      recommends: "Reminder agent (AI) + sales director", decides: "Marion Kone, CEO", executes: "Field sales",
      recommended: "go",
      options: [
        { key: "wait", label: "Wait", effect: "Contracts stay lapsed." },
        { key: "go", label: "Start the campaign", effect: "One offer per client, signed by a salesperson before sending." },
      ],
      source: "data/actions.json › contracts",
    },
  ];
}
