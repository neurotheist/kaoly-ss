// The administration desks: one ordered work queue per job. Every card carries the same four things:
// why now, what is at stake (euros from the rule engine), the proof, and the time it takes.
export const DESKS = ["collections", "billing", "quotes", "service", "warranties"] as const;
export type DeskKey = (typeof DESKS)[number];

/** ready = prepared by the tool, low risk · todo = needs a person's judgement · blocked = only the Direction can unblock
 *  wait = not yet time to act · closed = no longer recoverable · done = signed */
export type State = "ready" | "todo" | "blocked" | "wait" | "closed" | "done";

/** Language-neutral text: a code and its parameters. The screen turns it into a sentence in the chosen language. */
export type Why = { code: string; p?: Record<string, string | number> };
export type Fact = { k: string; v: string; vk?: string; mono?: boolean };
export type Row = { id: string; a?: string; b?: string; c?: string; n?: number; x?: number };

export type Message = { channel: "email" | "sms"; subject: string; body: string; source: "template" | "ai" };
export type DecisionView = { decision: "validate" | "modify" | "refuse"; by: string; at: string; reason?: string; amount: number; pending_second?: boolean } | null;

export type Card = {
  id: string;
  desk: DeskKey;
  state: State;
  title: string;
  tags: string[]; // branch, grade, "approx"… (codes)
  eur: number; // what is at stake (rule engine, never AI)
  eurKey: string; // what the euros are (code)
  minutes: number; // time the person needs on this card, with the tool
  why: Why;
  facts: Fact[];
  rows: Row[]; // invoices of a client, parts of a claim…
  rowKeys?: [string, string?, string?]; // column titles (codes)
  members: string[]; // decision ids behind the card
  message?: Message;
  needsSecond: boolean; // above the double-signature threshold
  blockedBucket?: string;
  decision: DecisionView;
  link?: { href: string; label: string };
};

export type DeskSummary = {
  desk: DeskKey;
  counts: Record<State, number>;
  eur: Record<State, number>;
  minutes: { ready: number; todo: number };
  extra: Record<string, number | string>;
};
