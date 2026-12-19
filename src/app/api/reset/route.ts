import { clearDecisions, clearJobs, journal } from "@/lib/store";

/** Starts a fresh demo board. Nothing is deleted: jobs, decisions and drafts are archived, and the reset itself is logged. */
export async function POST() {
  const n = await clearJobs();
  const tag = await clearDecisions();
  await journal({ at: new Date().toISOString(), actor: "Demo", action: "archive", object: "Board", id: tag, detail: `New demo: ${n} jobs, decisions and old journal archived under ${tag} (nothing deleted)` });
  return Response.json({ ok: true, archived: n, tag });
}
