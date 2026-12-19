// Display-only names for the journal. Stored records keep their original keys so the audit trail never changes.
// (File name kept for import stability; the platform UI is in English.)
export const ACTOR_FR: Record<string, string> = {
  "Technicien (human)": "Technician (human)",
  "Direction générale": "Managing director",
  Démo: "Demo",
  Administration: "Back office",
};
export const ACTION_FR: Record<string, string> = {
  create: "created", "REFUSED create": "REFUSED: create", archive: "archived", validate: "approved", modify: "edited and approved",
  refuse: "refused", draft: "drafted", send: "approved sending", decide: "decided", revoke: "reverted", undo: "undid",
  cancel: "cancelled", assign: "assigned", receive: "received", confirm: "confirmed", edit: "edited", en_route: "is on the way for",
  arrived: "arrived for", done: "finished", simulate_heatwave: "simulated a heatwave", stop_simulation: "stopped the simulation",
  approve: "approved", reject: "rejected",
};
export const OBJECT_FR: Record<string, string> = {
  Request: "request", VisitReport: "visit report", Match: "client / machine match", InvoiceDraft: "invoice draft",
  Offer: "offer", Confirmation: "confirmation", Approval: "signature", Redaction: "redaction", VanPick: "van part",
  ClientMessage: "client message", CallTurn: "call turn", Assignment: "assignment", StatusUpdate: "job status",
  Tableau: "board", "Relances (lot)": "Reminders (batch)",
};
export const actorFr = (a: string) => ACTOR_FR[a] ?? a.replace("(IA)", "(AI)").replace("(humain)", "(human)");
export const actionFr = (a: string) => ACTION_FR[a] ?? a;
export const objectFr = (o: string) => OBJECT_FR[o] ?? o;
