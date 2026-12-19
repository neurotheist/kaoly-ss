import { clients, contracts, growth, machines, parts, receivables, schedule, staff, actions, history } from "@/lib/data";
import { PERMISSIONS } from "@/lib/gatekeeper";
import { RIGHTS } from "@/lib/auth";
import { listAssignments, listDecisions, listJobs, readJournal } from "@/lib/store";
import { readFileSync } from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

/** The live ontology: every object type with its real count, its properties and one example (no phone numbers), plus who may create what. */
export async function GET() {
  const C = clients(), M = machines(), K = contracts(), P = parts(), S = schedule();
  const T = (JSON.parse(readFileSync(path.join(process.cwd(), "data", "technicians.json"), "utf8")) as { techs: { id: string; name: string; branch: string; skill: string; level: string | null }[] }).techs;
  const inbox = JSON.parse(readFileSync(path.join(process.cwd(), "data", "inbox.json"), "utf8")) as { stats: { emails: number } };
  const A = actions() as unknown as Record<string, { count: number }>;
  const H = history();
  const [jobs, asg, dec, jr] = await Promise.all([listJobs(200), listAssignments(), listDecisions(), readJournal(1000)]);
  const c0 = C[0], m0 = M.find((m) => m.client_id === c0.id) ?? M[0], k0 = K.find((k) => k.client_id === c0.id) ?? K[0];
  const t0 = T[0], p0 = P[0], s0 = S[0];
  const live = (t: string) => jobs.filter((j) => j.objects[t]).length;
  const objects = [
    { key: "Client", count: C.length, props: ["name", "chain", "segment", "branches", "source ids (Sellsy, EBP)"], example: `${c0.name} · ${c0.branches.join(" + ")} · ${c0.source_ids.join(", ")}`, src: "Sellsy (Paris) + EBP (Lyon), merged" },
    { key: "Machine", count: M.length, props: ["type", "brand", "model", "refrigerant", "charge", "last leak check"], example: `${m0.type} · ${m0.brand} ${m0.model} · ${m0.refrigerant ?? "no refrigerant"}`, src: "Equipment register" },
    { key: "Contract", count: K.length, props: ["plan", "start", "renewal type", "yearly fee", "status"], example: `${k0.id} · ${k0.tier} · ${k0.renewal} · €${k0.annual_fee}`, src: "Maintenance contracts" },
    { key: "Technician", count: T.length, props: ["branch", "trade", "level", "skills by machine", "languages", "attendance"], example: `${t0.name} · ${t0.branch} · ${t0.level ?? "level unknown"}`, src: "HR roster + 2 years of visits" },
    { key: "Visit", count: Object.values(H).reduce((s, v) => s + v.length, 0), props: ["date", "type", "result", "technician", "parts fitted"], example: "Past visits, per machine", src: "Visits Paris (app) + Lyon (paper)" },
    { key: "Scheduled visit", count: S.length, props: ["date", "slot", "technician", "status", "part awaited"], example: s0 ? `${s0.id} · ${s0.date} ${s0.slot} · ${s0.type}` : "", src: "Planning" },
    { key: "Part", count: P.length, props: ["ref", "family", "brand", "price", "cost"], example: `${p0.ref} · ${p0.label}`, src: "Parts catalogue + van stock" },
    { key: "Request", count: live("Request"), props: ["summary", "machine", "priority", "intent", "language"], example: "Created from a client call or email", src: "Client call, email", liveObj: true },
    { key: "Visit report", count: live("VisitReport"), props: ["work done", "parts", "minutes on site", "outcome", "follow-up"], example: "Created from a technician voice note", src: "Technician voice note", liveObj: true },
    { key: "Assignment", count: asg.length, props: ["technician", "day", "slot", "reasons", "runners-up", "tracking"], example: "Who goes, when, and why", src: "Dispatch engine", liveObj: true },
    { key: "Invoice", count: A.invoices.count + receivables().open.count, props: ["lines", "rule per line", "total", "warranty claim", "blocked reasons"], example: `${receivables().open.count.toLocaleString("en-GB")} open invoices · ${A.invoices.count.toLocaleString("en-GB")} visits never invoiced`, src: "Sage (Paris) + EBP (Lyon)" },
    { key: "Quote", count: A.quotes.count, props: ["amount", "sent", "age", "accepted"], example: `${A.quotes.count.toLocaleString("en-GB")} open quotes`, src: "Quotes file" },
    { key: "Warranty claim", count: A.warranties.count, props: ["part", "brand", "deadline (60 days)", "amount"], example: `${A.warranties.count} claims found`, src: "Parts fitted + manufacturer terms" },
    { key: "Offer", count: growth().prospects.n + live("Offer"), props: ["risk score", "drivers", "type", "value"], example: "Proactive offers: prospects, heatwave visits, renewals", src: "Forecast agent + growth rules" },
    { key: "Approval", count: dec.length, props: ["who signed", "role", "when", "amount", "second signature"], example: "A person's signature on a draft", src: "People, by role", liveObj: true },
    { key: "Audit event", count: jr.length, props: ["when", "actor", "action", "object", "detail"], example: jr[0] ? `${jr[0].actor} → ${jr[0].action} ${jr[0].object}` : "Every write leaves one line", src: "Append-only journal", liveObj: true },
  ];
  return Response.json({
    objects,
    permissions: Object.entries(PERMISSIONS).map(([actor, p]) => ({ actor, ...p, kind: p.ai ? "AI" : /human|Client/.test(actor) ? "Human" : "Code" })),
    rights: RIGHTS,
    sources: { emails: inbox.stats.emails, staff: staff().length },
  }, { headers: { "Cache-Control": "no-store" } });
}
