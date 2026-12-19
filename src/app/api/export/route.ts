import { listDecisions } from "@/lib/store";
import { RULES } from "@/lib/rules";
import { guard } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Every validated action as an import file: Sage (Paris) and EBP (Lyon) both read semicolon CSV with French decimals. */
export async function GET(req: Request) {
  const denied = await guard(req, "export.accounting", "export");
  if (denied) return denied;
  const rows = (await listDecisions()).filter((d) => d.decision !== "refuse").sort((a, b) => a.at.localeCompare(b.at));
  const fr = (n: number) => n.toFixed(2).replace(".", ",");
  const lines = ["Date;Agence;Logiciel;Pièce source;Client;Nature;Montant HT;TVA;Montant TTC;Signé par;Motif"];
  for (const d of rows) {
    const ht = d.tab === "reminders" ? d.amount / (1 + RULES.vat) : d.amount;
    lines.push([d.at.slice(0, 10), d.branch ?? "", d.branch === "Lyon" ? "EBP" : "Sage", d.id, d.client ?? "", d.label ?? d.tab,
      fr(ht), fr(ht * RULES.vat), fr(ht * (1 + RULES.vat)), d.by, (d.reason ?? "").replace(/;/g, ",")].join(";"));
  }
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="brevane_export_${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
