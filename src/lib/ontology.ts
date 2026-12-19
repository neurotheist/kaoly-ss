// The Brévane 2.0 ontology: one shared model of the business for Paris AND Lyon.
// Every agent reads and writes only these object types, through the gatekeeper.

export type Branch = "Paris" | "Lyon";

export type Client = {
  id: string; name: string; group: string | null; segment: string | null; address: string;
  branches: Branch[]; source_ids: string[]; sources: string[]; match: string;
  contact: string | null; phone: string | null;
};

export type Machine = {
  id: string; client_id: string; branch: Branch; type: string; brand: string; model: string;
  installed: string | null; refrigerant: string | null; charge_kg: number | null; contract_id: string | null;
  last_leak_check: string | null; location: string; visits: number; breakdowns: number; returns: number;
  last_visit: string | null;
};

export type Contract = {
  id: string; client_id: string; tier: "Essentiel" | "Confort" | "Premium"; start: string; end: string | null;
  renewal: string; annual_fee: number; status: string;
};

export type Staff = { id: string; first: string; last: string; initials: string; role: string; site: string; branch: Branch; active: boolean };
export type Part = { ref: string; label: string; family: string; brand: string; price: number; cost?: number };
export type ScheduledJob = {
  id: string; date: string; slot: string; branch: Branch; client_id: string; client_name: string; machine_id: string;
  type: string; priority: string; tech_id: string; status: string; awaiting_part: string | null; note: string | null;
};

// ---------- objects produced by the pipeline ----------

export type Request = {
  summary: string; machine_hint: string; symptom: string; priority: "P1" | "P2" | "P3";
  client_hint: string; urgency_reason: string; language?: string;
  /** what the caller wants: a new breakdown, or news of a visit already booked ("où est mon technicien ?") */
  intent?: "new_breakdown" | "where_is_technician" | "other";
};

export type VisitReport = {
  client_hint: string; machine_hint: string; work_done: string; parts: { ref_or_label: string; qty: number }[];
  minutes_on_site: number; outcome: "resolu" | "piece_a_commander" | "non_resolu" | "devis_a_faire"; follow_up: string;
  report_fr: string;
};

export type Match = { client_id: string | null; machine_id: string | null; confidence: number; reasoning: string };

export type InvoiceLine = { label: string; qty: number; unit: number; total: number; covered: boolean; rule: string };
export type WarrantyClaim = { part: string; label: string; brand: string; months: number; claim_eur: number; deadline: string; rule: string };
export type InvoiceDraft = {
  tier: string; lines: InvoiceLine[]; total_ht: number; vat: number; total_ttc: number; notes: string[];
  warranty: WarrantyClaim[]; blocked: string[]; rates_version: string;
};

export type Offer = { risk_score: number; drivers: string[]; offer_type: string; title: string; message_fr: string; est_value_eur: number };

export type ObjectType = "Request" | "VisitReport" | "Match" | "InvoiceDraft" | "Offer" | "Confirmation" | "Approval" | "Redaction" | "VanPick" | "ClientMessage" | "CallTurn" | "Assignment" | "StatusUpdate" | "VisitStatus";
export type VanPick = { ref: string; label: string; price: number; tech: string | null; reason: string };
