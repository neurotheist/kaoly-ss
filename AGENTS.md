# How we used AI · Cockpit Brévane

**For the CEO, in one minute.** Brévane loses about **€1.56M a year** in work never invoiced, warranties never claimed, contracts lost or sold below cost and legal checks never sold. Cockpit Brévane finds these losses in Brévane's own data and brings back an estimated **€424k of profit a year** (conservative assumptions, signed by the CFO). It needs **no hiring**, and the only purchase is a €7,805 van kit pilot.

AI does the reading, listening and drafting. **Code computes every euro. A person signs every decision. Everything is logged and nothing is deleted.** Names and phone numbers are removed before any AI sees a message.

---

## 1. What AI we used to build it

| Tool | What it did |
|---|---|
| **Claude Code** (Claude Opus 5.5) | Our pair-programmer for the whole day. It read the data room and the 15 interviews, wrote the data pipeline and the app, tested it and deployed it. The team decided what to build and checked every result. |
| **Claude Opus 5.5** (inside the app, `claude-opus-5-5`) | Runs the in-app agents below. Each call has a strict output format, so an agent cannot return anything other than its own object. |
| Browser speech-to-text (fr-FR) and speech synthesis | Turns the client's or technician's voice into text and reads the assistant's answers aloud. No audio leaves the browser. |

## 2. How we built it (19 December, about 10:00 to 17:00)

1. **Data:** 20 raw CSV files and the documents from the Kaoly data room (Paris on Sellsy, Sage and a field app; Lyon on EBP and paper slips).
2. **Analysis:** Python pipelines (`pipeline/*.py`) merge both branches into one record (5,381 client rows become 5,290 clients), replay the billing rules on 28,347 past invoices (97.8% agreement), and measure each leak: unbilled visits, warranties, lapsed contracts, express renewals, prospects, van kit.
3. **Code:** a Next.js app with one screen per role (client, technician, back office, planner, management), the agents and a gatekeeper.
4. **Checks:** rule trap tests, data trap tests, lint, type-check, build, live tests on the deployed site.
5. **Deploy:** every push to GitHub deploys automatically to Vercel (https://kaoly-ss.vercel.app), with Upstash Redis for the live journal.

The product was audited against the 15 interviews on the day ("if I have this, I sign"). The gaps it found (renewals, prospects, van kit) were built the same afternoon.

## 3. The agents inside the app: one job each

Each actor may create **one kind of object** and nothing else. The gatekeeper (`src/lib/gatekeeper.ts`) checks every write and logs refusals too.

| Agent | Kind | Reads | May create | Never |
|---|---|---|---|---|
| Redactor | Code | the raw transcript | a redacted copy (names, phones → tokens) | is skipped: it runs before every AI call |
| Reception agent | AI | the redacted phone conversation so far | the next question (call turn) | promises a price, a slot or a contract |
| Intake agent | AI | the redacted client voice note or email | a Request (machine, symptom, priority, intent) | books anything |
| Matcher agent | AI | candidate clients and machines found by code, no personal data | a Match with a confidence score | invents a client: below 60% it says "not sure" |
| Field agent | AI | the redacted technician voice note + parts catalogue | a Visit report (work, parts, minutes, outcome) | writes a price |
| Billing engine | Code | visit report, contract, 2026 price list, warranty terms | an Invoice draft, line by line with its rule | signs it |
| Stock | Code | visit report, parts catalogue, van stock | the part to pick for the return visit | |
| Dispatch engine | Code | confirmed request, technicians' skills, branch, attendance, planning | an Assignment with its reasons and runners-up | moves before the client confirms |
| Planning | Code | the booked visits | the answer to "where is my technician?" | creates a new job for that question |
| Relance agent | AI | the situation and placeholders only (no amounts, no names) | the tone of a reminder; code fills in every number | writes a digit |
| Forecast agent | AI | machine history + weather forecast | the text of a proactive offer | sets the value |
| Client | Human | their own request | the confirmation | |
| Technician | Human | their own planning | on the way / arrived / done | |
| Back office, Management | Human | their own queues | the signature (Approval) | |

The live map of these objects and lanes is on the **How it fits** page (`/ontology`).

## 4. Humans stay in charge

- **AI only drafts.** Every invoice, reminder, quote, renewal and offer waits for a person's signature: Validate, Edit or Refuse (with a reason).
- **Roles are checked by the server** (signed cookie): a technician cannot sign an invoice, only Management can sign the van kit purchase. A refused attempt is itself written to the journal.
- **Double signature** above the amount threshold: a second, different person must sign.
- **The client confirms** before any technician is sent.
- **Nothing is deleted**: a cancellation is archived; the journal is append-only.
- **Within the court's limits**: no hiring, no spend over €10,000 without the court administrator.
- **Demo safety**: the data is synthetic; nothing is ever sent to a real client.

## 5. Privacy

- Names and phone numbers are replaced by tokens **before** any text reaches the AI (the Redactor, `redact()` in `src/lib/rules.ts`).
- The Matcher sees candidate records without personal data; the Relance agent sees placeholders, not amounts or contact names.
- Phone numbers are masked in the client file; money fields are shown only to Back office and Management.
- The model runs with low effort and a strict schema: short, predictable outputs, no free text where a number belongs.

## 6. Where to look in the code

| Topic | File |
|---|---|
| Agent prompts and schemas | `src/lib/agents/index.ts`, `src/lib/agents/llm.ts` |
| Who may create what | `src/lib/gatekeeper.ts` |
| Roles and rights | `src/lib/auth.ts` |
| The whole chain, step by step | `src/lib/orchestrator.ts` |
| Billing rules and redaction | `src/lib/rules.ts` |
| Data pipeline | `pipeline/merge.py`, `pipeline/backoffice.py`, `pipeline/growth.py` |
| Before and after money table | `src/lib/cockpit/beforeafter.ts` |

---

## Note for AI coding assistants working on this repo

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
