import { causes, lines, voucher } from "@/lib/cockpit/proof";
import { LEVER_KEYS, LEVER_NATURE, type LeverKey } from "@/lib/cockpit/result";

export const dynamic = "force-dynamic";

/** ?lever=bill → causes + source lines.  ?lever=bill&id=INT-… → the voucher with its calculation. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const key = u.searchParams.get("lever") as LeverKey;
  if (!LEVER_KEYS.includes(key)) return Response.json({ error: "Levier inconnu" }, { status: 404 });
  const id = u.searchParams.get("id");
  if (id) {
    const v = voucher(key, id);
    return v ? Response.json(v) : Response.json({ error: "Ligne inconnue" }, { status: 404 });
  }
  return Response.json({ lever: key, nature: LEVER_NATURE[key], ...causes(key), ...lines(key) }, { headers: { "Cache-Control": "no-store" } });
}
