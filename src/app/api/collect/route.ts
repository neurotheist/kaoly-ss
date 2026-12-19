import { guard, signer } from "@/lib/auth";
import { accounts, message, POLICY, type Grade } from "@/lib/collect/policy";
import { addCollectStep, collectLog, journal } from "@/lib/store";
import { receivables } from "@/lib/data";

export const dynamic = "force-dynamic";

/** The collections queue: one line per client with overdue invoices, its payer score, and the step the policy asks for now. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const log = await collectLog();
  const all = accounts(log);
  const grade = u.searchParams.get("grade") as Grade | null;
  const due = all.filter((a) => a.next);
  const rows = (grade ? due.filter((a) => a.grade === grade) : due).sort((a, b) => b.eur - a.eur);
  const signed = Object.values(log).flat();
  const byGrade = Object.fromEntries((["A", "B", "C", "D", "?"] as Grade[]).map((g) => {
    const x = all.filter((a) => a.grade === g);
    return [g, { clients: x.length, eur: Math.round(x.reduce((s, a) => s + a.eur, 0)), due_now: x.filter((a) => a.next).length }];
  }));
  const byKind = Object.fromEntries(["reminder", "firm", "call", "notice"].map((k) => [k, due.filter((a) => a.next!.step.kind === k).length]));
  const R = receivables();
  const id = u.searchParams.get("id");
  const one = id ? all.find((a) => a.client_id === id) ?? null : null;
  return Response.json({
    policy: POLICY, byGrade, byKind, total_due: due.length, matched: rows.length,
    rows: rows.slice(0, 60).map((a) => ({ ...a, invoices: a.invoices.slice(0, 8), n_invoices: a.invoices.length })),
    account: one ? { ...one, draft: one.next ? message(one, one.next.step, one.next.step.instalments ? (u.searchParams.get("split") === "2" ? 2 : 3) : null) : null } : null,
    tracking: {
      signed_steps: signed.length, chased_eur: Math.round(signed.reduce((s, d) => s + d.eur, 0)),
      calls: signed.filter((d) => d.kind === "call").length, notices: signed.filter((d) => d.kind === "notice").length,
      instalment_offers: signed.filter((d) => d.instalments).length,
      dso_days: Math.round(R.dso.computed_days), dso_claimed: R.dso.claimed_days, median_days_to_pay: R.payment.median_days_to_pay,
    },
    as_of: R.as_of,
  }, { headers: { "Cache-Control": "no-store" } });
}

type Body = { action: "sign"; clients: string[]; split?: 2 | 3 | null; note?: string };

/** A person signs the step the policy asks for. Batch only for plain reminders; a call or a formal notice is one at a time. */
export async function POST(req: Request) {
  const refused = await guard(req, "invoice.decide", "collect");
  if (refused) return refused;
  const body = (await req.json()) as Body;
  const ids = [...new Set(body.clients ?? [])];
  if (!ids.length) return Response.json({ error: "No client selected." }, { status: 422 });
  const all = accounts(await collectLog());
  const picked = ids.map((i) => all.find((a) => a.client_id === i));
  if (picked.some((a) => !a?.next)) return Response.json({ error: "One of these clients has no step due now." }, { status: 409 });
  if (ids.length > 1 && picked.some((a) => !a!.next!.step.batch)) return Response.json({ error: "Phone calls and formal notices are signed one at a time." }, { status: 422 });
  if (ids.length > 50) return Response.json({ error: "A batch is limited to 50 clients." }, { status: 422 });
  const by = signer(req), at = new Date().toISOString();
  for (const a of picked as NonNullable<(typeof picked)[number]>[]) {
    const s = a.next!.step;
    if (s.kind === "call" && !body.note?.trim()) return Response.json({ error: "Write what the client said on the phone." }, { status: 422 });
    const split = s.instalments ? body.split ?? null : null;
    await addCollectStep(a.client_id, { step: a.next!.index, kind: s.kind, at, by, eur: a.eur, invoices: a.invoices.length, note: body.note?.trim() || undefined, instalments: split ?? undefined });
    await journal({ at, actor: by, action: s.kind === "call" ? "validate" : "send", object: `Collections · ${s.kind === "notice" ? "formal notice" : s.kind === "call" ? "phone call" : "reminder"} (grade ${a.grade})`, id: a.client_id,
      detail: `${a.name} · ${a.invoices.length} invoice(s) · ${a.eur.toFixed(2)} € incl. VAT${split ? ` · offer in ${split} instalments` : ""}${body.note ? ` · ${body.note.trim()}` : ""} · demo: nothing is sent` });
  }
  return Response.json({ ok: true, signed: ids.length });
}
