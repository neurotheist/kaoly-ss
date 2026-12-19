// Real PDF invoices, built by code from the rules engine output (pdf-lib, no AI involved).
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import type { InvoiceLine } from "./ontology";

export type InvoiceDoc = {
  number: string; date: string; branch: "Paris" | "Lyon"; status: "draft" | "validated";
  client: { name: string; address: string; id: string };
  ref: string; tier: string; lines: InvoiceLine[]; total_ht: number; vat: number; total_ttc: number;
  notes: string[]; signedBy?: string; signedAt?: string;
};

const money = (n: number) => {
  const [i, d] = Math.abs(n).toFixed(2).split(".");
  return `${n < 0 ? "-" : ""}${i.replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${d} €`;
};
// WinAnsi-safe text (Helvetica): replace characters the standard font cannot draw
const safe = (t: string) => t.replace(/[\u202f\u00a0]/g, " ").replace(/[–—]/g, "-").replace(/[’]/g, "'").replace(/[^\x20-\x7E\u00A0-\u00FF€œŒ]/g, "");

const AGENCY = {
  Paris: "Agence Ile-de-France - Gennevilliers",
  Lyon: "Agence Lyon - Vénissieux",
};

export async function renderInvoice(inv: InvoiceDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Facture ${inv.number}`);
  pdf.setAuthor("Brévane Froid & Cuisine");
  const page = pdf.addPage([595.28, 841.89]);
  const f = await pdf.embedFont(StandardFonts.Helvetica);
  const b = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.12, 0.18), grey = rgb(0.45, 0.48, 0.55), blue = rgb(0.02, 0.42, 0.72), line = rgb(0.86, 0.88, 0.91);
  const text = (t: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; right?: boolean } = {}) => {
    const font = o.bold ? b : f, size = o.size ?? 10, s = safe(t);
    page.drawText(s, { x: o.right ? x - font.widthOfTextAtSize(s, size) : x, y, size, font, color: o.color ?? ink });
  };

  if (inv.status === "draft")
    page.drawText("BROUILLON", { x: 120, y: 360, size: 96, font: b, color: rgb(0.93, 0.35, 0.35), opacity: 0.12, rotate: degrees(35) });

  // header
  page.drawRectangle({ x: 0, y: 781, width: 595.28, height: 61, color: rgb(0.04, 0.07, 0.13) });
  text("Brévane Froid & Cuisine", 40, 812, { size: 18, bold: true, color: rgb(1, 1, 1) });
  text(AGENCY[inv.branch], 40, 795, { size: 9, color: rgb(0.75, 0.8, 0.9) });
  text(inv.status === "draft" ? "FACTURE (brouillon)" : "FACTURE", 555, 812, { size: 16, bold: true, color: rgb(1, 1, 1), right: true });
  text(`N° ${inv.number}`, 555, 795, { size: 9, color: rgb(0.75, 0.8, 0.9), right: true });

  // parties
  text("Facturé à", 40, 745, { size: 8, color: grey });
  text(inv.client.name, 40, 730, { size: 12, bold: true });
  let y = 716;
  for (const part of inv.client.address.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3)) { text(part, 40, y, { size: 9 }); y -= 12; }
  text(`Client ${inv.client.id}`, 40, y, { size: 8, color: grey });

  const meta: [string, string][] = [["Date", inv.date], ["Intervention", inv.ref], ["Formule", inv.tier], ["Échéance", "45 jours fin de mois"]];
  meta.forEach(([k, v], i) => { text(k, 330, 745 - i * 15, { size: 8, color: grey }); text(v, 555, 745 - i * 15, { size: 9, right: true }); });

  // lines
  y = 640;
  page.drawRectangle({ x: 40, y: y - 6, width: 515, height: 22, color: rgb(0.95, 0.96, 0.98) });
  text("Désignation", 48, y, { size: 8, bold: true, color: grey });
  text("Qté", 340, y, { size: 8, bold: true, color: grey, right: true });
  text("PU HT", 420, y, { size: 8, bold: true, color: grey, right: true });
  text("Total HT", 547, y, { size: 8, bold: true, color: grey, right: true });
  y -= 26;
  for (const l of inv.lines) {
    text(l.label, 48, y, { size: 10 });
    text(l.covered ? `Inclus - ${l.rule}` : l.rule, 48, y - 12, { size: 7.5, color: l.covered ? rgb(0.1, 0.55, 0.35) : grey });
    text(String(l.qty).replace(".", ","), 340, y, { size: 10, right: true });
    text(money(l.unit), 420, y, { size: 10, right: true });
    text(l.covered ? "0,00 €" : money(l.total), 547, y, { size: 10, right: true });
    page.drawLine({ start: { x: 40, y: y - 20 }, end: { x: 555, y: y - 20 }, thickness: 0.5, color: line });
    y -= 34;
  }

  // totals
  y -= 6;
  const tot: [string, string, boolean][] = [["Total HT", money(inv.total_ht), false], ["TVA 20 %", money(inv.vat), false], ["Total TTC", money(inv.total_ttc), true]];
  for (const [k, v, strong] of tot) {
    if (strong) page.drawRectangle({ x: 360, y: y - 7, width: 195, height: 24, color: rgb(0.04, 0.07, 0.13) });
    text(k, 370, y, { size: strong ? 11 : 10, bold: strong, color: strong ? rgb(1, 1, 1) : ink });
    text(v, 547, y, { size: strong ? 11 : 10, bold: strong, color: strong ? rgb(1, 1, 1) : ink, right: true });
    y -= 26;
  }

  // notes + traceability
  y -= 10;
  for (const n of inv.notes.slice(0, 4)) { text(`• ${n}`, 40, y, { size: 8, color: grey }); y -= 12; }
  y -= 8;
  text("Traçabilité", 40, y, { size: 8, bold: true, color: blue }); y -= 12;
  text("Montants calculés par le moteur de règles (grille tarifaire 2026, conditions des contrats 2026, catalogue pièces). Aucun montant produit par l'IA.", 40, y, { size: 7.5, color: grey }); y -= 11;
  text(inv.status === "validated" ? `Validée par ${inv.signedBy ?? "l'administration"} le ${inv.signedAt ?? ""}.` : "Brouillon : en attente de validation par une personne dans la file d'actions.", 40, y, { size: 7.5, color: grey });

  // footer
  text("Pénalités de retard : 3 fois le taux d'intérêt légal ; indemnité forfaitaire pour frais de recouvrement : 40 €.", 40, 52, { size: 7, color: grey });
  text("Document de démonstration généré sur les données synthétiques du hackathon Kaoly. Cockpit Brévane.", 40, 40, { size: 7, color: grey });
  return pdf.save();
}
