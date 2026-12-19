import { actions, clientById, clients } from "@/lib/data";
import { renderInvoice, type InvoiceDoc } from "@/lib/invoicePdf";
import { RULES } from "@/lib/rules";
import { getJob, listDecisions } from "@/lib/store";
import type { InvoiceDraft, InvoiceLine } from "@/lib/ontology";

export const dynamic = "force-dynamic";

const today = () => new Date().toLocaleDateString("fr-FR");
const bySource = () => {
  const m = new Map<string, { id: string; name: string; address: string }>();
  for (const c of clients()) for (const s of c.source_ids) m.set(s, { id: c.id, name: c.name, address: c.address });
  return m;
};

/** GET /api/invoice/RPT-xxx (a dictated visit) or /api/invoice/INT-IDF-… / LY26-… (a backlog visit): returns a PDF. */
export async function GET(_req: Request, ctx: RouteContext<"/api/invoice/[id]">) {
  const { id } = await ctx.params;
  const decision = (await listDecisions()).find((d) => d.id === id && d.decision !== "refuse");
  let doc: InvoiceDoc | null = null;

  if (id.startsWith("RPT-")) {
    const job = await getJob(id);
    const inv = job?.objects["InvoiceDraft"] as InvoiceDraft | undefined;
    if (job && inv) {
      const c = job.clientId ? clientById(job.clientId) : undefined;
      const k = decision?.decision === "modify" ? decision.amount / (inv.total_ht || 1) : 1;
      const ht = +(inv.total_ht * k).toFixed(2);
      doc = {
        number: `BRV-${new Date().getFullYear()}-${id.slice(4)}`, date: today(), branch: (job.branch as "Paris" | "Lyon") ?? "Paris",
        status: decision ? "validated" : "draft", client: { name: c?.name ?? job.clientName ?? "Client", address: c?.address ?? "", id: c?.id ?? "" },
        ref: job.scheduledId ?? id, tier: inv.tier, lines: inv.lines, total_ht: ht, vat: +(ht * RULES.vat).toFixed(2), total_ttc: +(ht * (1 + RULES.vat)).toFixed(2),
        notes: [...(decision?.decision === "modify" ? [`Montant modifié par une personne : ${decision.reason ?? ""}`] : []), ...inv.notes.filter((n) => !/Saturday|Late-billing/.test(n))],
        signedBy: decision?.by, signedAt: decision ? new Date(decision.at).toLocaleString("fr-FR") : undefined,
      };
    }
  } else {
    const it = actions().invoices.items.find((x) => String(x.id) === id) as Record<string, unknown> | undefined;
    if (it) {
      const branch = it.branch as "Paris" | "Lyon";
      const r = RULES.branches[branch];
      const tier = String(it.tier);
      const cover = (RULES.contracts as Record<string, { travel: boolean; labour: boolean; parts: boolean }>)[tier];
      const ret = it.kind === "return", hours = Number(it.hours), parts = Number(it.parts_eur);
      const lines: InvoiceLine[] = [];
      if (it.kind === "leak_check") lines.push({ label: "Contrôle d'étanchéité réglementaire", qty: 1, unit: r.leak, total: r.leak, covered: false, rule: "Forfait grille 2026" });
      else {
        const tc = ret || !!cover?.travel;
        lines.push({ label: `Déplacement ${branch}`, qty: 1, unit: r.travel, total: tc ? 0 : r.travel, covered: tc, rule: ret ? "Revisite : déplacement jamais refacturé" : tc ? `Inclus dans ${tier}` : "Forfait grille 2026" });
        const lc = ret ? tier !== "Hors contrat" : !!cover?.labour;
        lines.push({ label: `Main-d'œuvre (${String(hours).replace(".", ",")} h)`, qty: hours, unit: r.hour, total: lc ? 0 : +(hours * r.hour).toFixed(2), covered: lc, rule: lc ? `Incluse (${tier})` : "Par demi-heure entamée, 1 h minimum" });
        if (parts > 0) lines.push({ label: "Pièces posées (catalogue)", qty: 1, unit: parts, total: cover?.parts ? 0 : parts, covered: !!cover?.parts, rule: cover?.parts ? "Incluses en Premium" : "Prix de vente catalogue" });
      }
      const ht = decision?.decision === "modify" ? decision.amount : +lines.reduce((a, l) => a + l.total, 0).toFixed(2);
      const c = bySource().get(String(it.client));
      doc = {
        number: `BRV-${new Date().getFullYear()}-${id.replace(/[^A-Z0-9]/gi, "")}`, date: today(), branch, status: decision ? "validated" : "draft",
        client: { name: c?.name ?? String(it.client), address: c?.address ?? "", id: c?.id ?? String(it.client) },
        ref: `${id} (${it.date})`, tier, lines, total_ht: ht, vat: +(ht * RULES.vat).toFixed(2), total_ttc: +(ht * (1 + RULES.vat)).toFixed(2),
        notes: [it.within_6w === false ? "Visite de plus de 6 semaines : facturée après levée de la règle de clôture." : "Facture émise dans le délai de 6 semaines."],
        signedBy: decision?.by, signedAt: decision ? new Date(decision.at).toLocaleString("fr-FR") : undefined,
      };
    }
  }
  if (!doc) return Response.json({ error: "unknown invoice" }, { status: 404 });
  const bytes = await renderInvoice(doc);
  return new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${doc.number}.pdf"`, "Cache-Control": "no-store" } });
}
