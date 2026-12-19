import { clearDecisions, clearJobs, journal } from "@/lib/store";

/** Starts a fresh demo board. Nothing is deleted: jobs, decisions and drafts are archived, and the reset itself is logged. */
export async function POST() {
  const n = await clearJobs();
  const tag = await clearDecisions();
  await journal({ at: new Date().toISOString(), actor: "Démo", action: "archive", object: "Tableau", id: tag, detail: `${n} dossiers archivés (rien n'est supprimé)` });
  return Response.json({ ok: true, archived: n, tag });
}
