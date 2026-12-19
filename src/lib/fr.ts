// Display-only French names. Stored records keep their original keys so the audit trail never changes.
export const ACTOR_FR: Record<string, string> = {
  "Redactor (code)": "Masquage (code)",
  "Intake agent (AI)": "Agent d'accueil (IA)",
  "Field agent (AI)": "Agent terrain (IA)",
  "Matcher agent (AI)": "Agent de rapprochement (IA)",
  "Billing engine (code)": "Moteur de facturation (code)",
  "Stock (code)": "Stock (code)",
  "Reception agent (AI)": "Agent d'appel (IA)",
  "Relance agent (AI)": "Agent de relance (IA)",
  "Forecast agent (AI)": "Agent de prévision (IA)",
  "Planning (code)": "Planning (code)",
  "Dispatch engine (code)": "Moteur de dispatch (code)",
  "Technicien (human)": "Technicien (humain)",
  "Dispatcher (human)": "Dispatcheur (humain)",
  "DG / Admin (human)": "Direction / administration (humain)",
  Client: "Client",
};
export const ACTION_FR: Record<string, string> = {
  create: "a créé", "REFUSED create": "REFUSÉ : création de", archive: "a archivé", validate: "a validé", modify: "a modifié puis validé",
  refuse: "a refusé", draft: "a rédigé", send: "a validé l'envoi de", decide: "a décidé", revoke: "est revenu sur", undo: "a annulé",
  cancel: "a annulé", assign: "a assigné", receive: "a reçu", confirm: "a confirmé", edit: "a modifié", en_route: "est en route pour",
  arrived: "est arrivé pour", done: "a terminé", simulate_heatwave: "a simulé une canicule", stop_simulation: "a arrêté la simulation",
  approve: "a approuvé", reject: "a rejeté",
};
export const OBJECT_FR: Record<string, string> = {
  Request: "la demande", VisitReport: "le rapport d'intervention", Match: "le rapprochement client / machine", InvoiceDraft: "le brouillon de facture",
  Offer: "l'offre", Confirmation: "la confirmation", Approval: "la signature", Redaction: "le masquage", VanPick: "la pièce de camionnette",
  ClientMessage: "le message client", CallTurn: "la réplique d'appel", Assignment: "l'assignation", StatusUpdate: "le statut d'intervention",
};
export const actorFr = (a: string) => ACTOR_FR[a] ?? a.replace("(AI)", "(IA)").replace("(human)", "(humain)");
export const actionFr = (a: string) => ACTION_FR[a] ?? a;
export const objectFr = (o: string) => OBJECT_FR[o] ?? o;
