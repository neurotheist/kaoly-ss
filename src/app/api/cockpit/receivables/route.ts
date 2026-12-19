import { receivables } from "@/lib/data";

export const dynamic = "force-dynamic";

/** ?client=C-… → the overdue invoices behind a customer. Otherwise the summary and the 150 largest customers. */
export async function GET(req: Request) {
  const r = receivables();
  const client = new URL(req.url).searchParams.get("client");
  if (client) return Response.json({ client, lines: r.lines[client] ?? [] });
  const { lines: _lines, customers, ...rest } = r; // eslint-disable-line @typescript-eslint/no-unused-vars
  return Response.json({ ...rest, customers: customers.slice(0, 150) }, { headers: { "Cache-Control": "no-store" } });
}
