# Cockpit Brévane · Paris + Lyon, enfin une seule entreprise

**Live app:** https://kaoly-ss.vercel.app (no login: pick a role)
**Demo:** _(video link added before submission)_
**How we used AI:** [AGENT.md](AGENT.md)
**Team:** Safaa & Sara · Kaoly hackathon, 19 Dec 2026

Brévane Froid & Cuisine (150 people, under court safeguard) runs two branches that were never integrated: Paris on Sellsy/Sage plus a mobile app, Lyon on EBP plus paper slips. Money leaks through visits that are never invoiced, warranties nobody claims, lapsed contracts and overdue leak checks. Cockpit Brévane merges both branches into one record. Clients and technicians **talk** to it. Specialised AI agents with locked permissions **draft**, code **computes every euro**, a person **signs**, and everything is **logged**.

| Role | Page | What it does |
|---|---|---|
| Client | `/client` | Voice note (French) → summary, coverage, slot → **nothing is dispatched until the client taps Confirmer** |
| Technician | `/tech` | Today's jobs + machine briefing → closes the visit by voice → report, contract check, warranty, invoice draft, part for next visit |
| Administration | `/admin` | Action queue: sign live invoices; work the backlog (invoices to issue, reminders, warranties, contracts, leak checks, duplicates). Valider / Modifier / Refuser (reason required), journal, **Sage/EBP export** |
| Direction | `/direction` | Loss waterfall clickable to source lines, Paris-vs-Lyon bottlenecks, reallocated-time sliders, risk ranking tested on history, **Confidence panel** |
| Big screen | `/console` | The live chain Appel → … → Pièce dans la camionnette, every AI step with its output, permissions matrix, audit |
| Offer | `/contrat`, `/dossier` | Results-based contract (under the €10k safeguard ceiling) and the one-page report for the court administrator |


## What it is worth to Brévane, per year

| Where the money leaks | Lost per year today | Profit brought back per year |
|---|---:|---:|
| Work done but never invoiced | €382k | +€192k |
| Contracts sold below cost | €230k | +€115k |
| Legal leak checks never sold | €478k | +€68k |
| Manufacturer warranties not claimed | €17k | +€15k |
| Lost maintenance contracts | €306k | +€11k |
| Express renewals nobody sent | €129k | +€8k |
| Return visits for a missing part (9-van pilot) | €14k | +€14k |
| **Total** | **€1.56M** | **+€424k** |

Net result: **−€660k (2026) → about −€236k** with the product, before any rollout of the van kit beyond the pilot. On top of that, one-off cash: €63k of visits still billable this week and €1.59M of unpaid invoices never chased. No hiring, and the only purchase is a €7,805 van kit pilot (under the €10k the court administrator allows). Every figure comes from Brévane's own data; acceptance rates and margins are conservative assumptions the CFO signs (shown on the Management page, "Before and after").

## How we built it with AI (and how the product works)

```mermaid
flowchart LR
  subgraph BUILD["How we built it (19 Dec, 10:00 to 17:00)"]
    direction TB
    H1["Safaa and Sara<br/>case brief, interviews,<br/>product sheet (Fiche produit)"] --> CC["Claude Code (Claude Opus 5.5)<br/>pair-programmer in a cloud sandbox"]
    DR[("Kaoly data room<br/>20 raw CSV + docs")] --> CC
    CC -->|"pandas pipeline"| P1["pipeline/merge.py<br/>clean · SIRET/phone merge · roster for initials<br/>Lyon free-text machine linking"]
    CC -->|"pandas pipeline"| P2["pipeline/backoffice.py<br/>rules replay (shadow mode) · action queue<br/>loss waterfall · risk backtest"]
    CC -->|"Next.js + TS"| APP["App: 5 role screens<br/>agents · gatekeeper · rules engine"]
    P1 & P2 --> T["Verification loops<br/>18 rule trap tests ×3 runs + 8 data traps · shadow mode 97.8 %<br/>lint · type-check · build · live smoke tests"]
    APP --> T
    T -->|"git push"| GH["GitHub (public)"] -->|"auto deploy"| V["Vercel + Upstash Redis"]
  end

  subgraph RUN["How it works live"]
    direction TB
    VC["Client voice note"] & VT["Technician voice note"] --> STT["Browser speech-to-text (fr-FR)"]
    STT --> RED["Redactor (code)<br/>names, phones → tokens"]
    RED --> IA["Intake agent (AI)<br/>creates Request only"]
    RED --> FA["Field agent (AI)<br/>creates VisitReport only"]
    IA & FA --> MA["Matcher agent (AI)<br/>picks among candidates found by code"]
    MA --> CF{"Client confirms?"}
    MA --> BE["Billing engine (code)<br/>2026 rate card · contracts · warranty · ±10 % / doubt stop"]
    BE --> FO["Forecast agent (AI)<br/>offer text only · weather + risk"]
    BE --> ST["Stock (code)<br/>part for next visit → van list"]
    CF -->|yes| DISP["Dispatch"]
    FO & ST --> HU["Human signature<br/>Valider / Modifier / Refuser"]
    HU --> J[("Journal + Sage/EBP export")]
    GK["Gatekeeper: each actor may create ONE object type;<br/>every write, allowed or refused, is logged"] -.-> IA & FA & MA & BE & FO & ST & HU
  end
  V --> RUN
```

### The five promises, and where to check them

| Promise | Mechanism | Where to verify |
|---|---|---|
| No invented number | Every amount is computed by `src/lib/rules.ts` from `rules/rates_2026.json`. AI output is schema-checked structured fields only | `/admin`, click any invoice line: each line names its rule |
| No write without a signature | Agents can only create their own object type (`src/lib/gatekeeper.ts`); only a human creates an Approval | `/console` → Agents & permissions; the journal in `/admin` |
| No surprise | Shadow mode replays the engine on **28,347 real Paris invoices: 97.8 % agree (±10 %)**; each disagreement is listed | `/direction` → Confidence panel; `pipeline/backoffice.py` |
| Human roles enforced by the server | No passwords in the demo (hackathon rule: no login wall). The role picked in the header is stored in a signed, httpOnly cookie (`src/lib/auth.ts`); every write route checks it against one rights table (`RIGHTS`) and answers 403 otherwise, with a "REFUSED" line in the journal. Clients confirm through the private link of their own request | `curl -X POST /api/actions` without a role → 403; `/api/role` lists the table |
| No action on a doubt | Machine not found, match < 60 %, part not in catalogue, amount > ±10 % from the grid → blocked, a person must write what they checked | `src/lib/selftest.ts`, re-run live 3× at `/api/confidence` |

What we admit: roles are chosen without a password in the demo (anyone can pick one, but the server still refuses every action outside that role); production adds sign-in on top of the same check. Double signature is built on the Administration desks (from EUR 5,000 a second, different signer must confirm; signing as the Direction needs the Management role). Cancelling an issued invoice by credit note is not built, so it is not claimed. Speech-to-text can be wrong, so every dictation is shown before signature. In Lyon, contract coverage is judged by client code (approximate).

## Clients page (`/clients`): the client file

All 5,290 merged clients (Paris Sellsy + Lyon EBP), searchable by name or code, filtered by contract plan, branch, payer score and loss-making contract. Each file shows the contract (plan, price, next renewal), every machine, the last jobs, overdue invoices, jobs not invoiced and quotes with no follow-up.
- **Payer score** (A to D, `pipeline/backoffice.py`): from every invoice due in Sage and EBP. Late = paid more than 15 days after the due date. D = 60%+ late or 45+ days late on average. Fewer than 3 invoices = no grade.
- **Contract margin**: Paris contracts with visit records. Price + extra jobs minus (travel + time on site at full hourly cost + parts at purchase price), per year.
- **Rights, on the server**: any chosen role can open a file (`clients.view`); the payer score, margins and invoices are sent only to Back office and Management. Technicians get machines and history, no money. Phone numbers are masked.

## Collections by payer score (`/collect`)

Each client with overdue invoices gets the steps its payer score calls for (`src/lib/collect/policy.ts`):
- **A and B** (pay on time or nearly): one polite reminder at the due date.
- **C** (often late): a note 3 days before the due date, then day 15 and day 30, with a payment link.
- **D** (very late): a note 5 days before, a firm reminder at day 10 with an offer to pay in 2 or 3 instalments, a phone call task at day 30 (the caller must write what the client said), a formal notice at day 45 signed one by one.
- **Next visit for D clients**: urgent breakdowns are still served; non-urgent visits and quotes need payment or a deposit. The technician's job card and the client file show "Payment first".
- Code picks the step and writes every amount, date and invoice number. The AI may only adapt the tone (it sees placeholders and may not write digits). Formal notices and call scripts are code only. A person with the Back office or Management role signs; reminders can be signed in batches of 50, calls and notices one at a time. Demo: signing writes to the journal, nothing is sent.

## Contracts and growth (`/growth`), from the product audit of 19 December

The audit found three leaks that none of the five desks owned. They have one screen with four tabs (`pipeline/growth.py` → `data/growth.json`, API `src/app/api/growth/route.ts`):
- **Renewals due.** An express contract ends unless the client signs again: 43.9% of express contracts were lost, against 11.1% of tacit ones. Of the 285 active express contracts, 13 come due before 19 January (€18,500 a year) and 30 more before 19 March (€41,520); 121 have no renewal date in the data and are flagged for the contracts manager.
- **Win back.** The 223 lapsed express contracts (€306,260 a year), largest first.
- **Prospects.** 1,509 Île-de-France clients with at least 3 breakdowns since 1 December 2025 and no active contract (1,053 with 4 or more), each with the 2026 Confort catalogue price (890 € + 110 € per machine). The audit counted 1,521 with a slightly different rule.
- **Van kit pilot.** The 10 parts missing from the 2019 kit that caused the most return visits, for 9 vans: €7,805, under the €10,000 the court administrator lets management spend alone (a compressor at €502 is left out to stay under the cap). Signed by the Management role only; the saving per avoided return (130 €) is an assumption the CFO signs.
- Proposals and offers are signed by Back office or Management, 25 at a time, and written to the journal. Demo: nothing is sent.
- The management cascade has a 6th lever, "Send every express renewal on time": the yearly fees of active express contracts × the extra loss rate of express over tacit (about €129k of sales, margin and realization signed by the CFO).

**What we say and don't say.** Of the €764,989 of visits never invoiced, only €62,673 (309 visits under 6 weeks) can still be invoiced; the rest is a finding, and the yearly "invoice every visit" lever is the leak to stop from now on. Freed technician hours are estimates until measured after the pilot. The product absorbs roughly one full-time job spread across customer service and sales admin (the "where is my technician" calls are about 19% of answered calls, 0.25 to 0.5 FTE), not two people.

**Not covered** (said plainly): 13-week cash forecast, P&L by site, the replacement-quote builder, the "part arrived" alert to planners, installation and design office, late-payment penalties (legal advice needed), field rollout in Lyon.

## Data pipeline (run once, outputs committed in `data/`)

```bash
python3 -I pipeline/merge.py      <kaoly-data-room>/data   # one record: 5,381 client rows → 5,290 clients (38 cross-branch)
python3 -I pipeline/backoffice.py <kaoly-data-room>/data   # shadow mode, action queue, losses, bottlenecks, risk backtest
python3 -I pipeline/forecast.py   <kaoly-data-room>/data   # revenue opportunities
python3 -I pipeline/receivables.py <kaoly-data-room>/data  # receivables: aging, DSO, by customer (data/receivables.json)
python3 -I pipeline/growth.py   <kaoly-data-room>/data   # renewals, win-back, prospects, van kit pilot (data/growth.json)
python3 -I pipeline/test_traps.py <kaoly-data-room>/data 3 # data trap bench, 3 runs
```

## Run locally

```bash
npm install
cp .env.example .env.local   # ANTHROPIC_API_KEY, optional KV_REST_API_URL / KV_REST_API_TOKEN (Upstash)
npm run dev
```

Stack: Next.js 16 (App Router) · TypeScript · Tailwind · Anthropic SDK (`claude-opus-5-5`, structured outputs) · Upstash Redis · Open-Meteo · Python/pandas. All data is the synthetic Kaoly data room. No real person is contacted.

## Direction screen (tranche 2): from sales to result, with proof

The court's target is **+1 M€ of net result per year**; the levers found in the data are euros of sales. The CEO screen never compares the two directly.

| What | Where |
|---|---|
| Cascade: 2026 result (−660 k€) → each lever converted to **effect on the result** → what is still missing | `src/lib/cockpit/result.ts`, `src/components/direction/Cascade.tsx` |
| Margin and realization rate per lever = **assumptions signed by the CFO**, versioned, journaled, never overwritten (unsigned defaults are labelled as such) | `/api/cockpit/assumptions`, `src/lib/store.ts` |
| Proof path: bar → causes → source lines → the voucher with its line-by-line calculation, recomputed from the 2026 rate card | `src/lib/cockpit/proof.ts`, `/api/cockpit/proof` |
| Receivables by customer (Paris + Lyon merged), aging, DSO computed with open invoices, collections plan | `pipeline/receivables.py`, `src/components/direction/Receivables.tsx` |
| Paris vs Lyon side by side, **no profit per branch** (no cost accounting), claims vs data | `src/components/direction/Branches.tsx` |

The five levers and their measured margins (`src/lib/cockpit/bridge.ts`: hour cost 76,32 €/h from the 2026 accounts, 12,5 % average contract margin, contracts below cost re-priced) feed the cascade; the CFO signs the table. Cash (receivables) is never added to the result. 15 checks of this screen run live in the Confidence panel (`src/lib/selftest.ts`).

## Administration desks (tranche 3): one ordered queue per job

`/admin` replaces the tables with five desks, one per job: **Collections, Billing, Quotes, Customer service, Warranties**. Each desk answers one question ("Who do I write to or call today?") and shows the day's work, ordered, with the proof on every card. The old tables are still at `/admin/explore`.

- **States:** Ready to sign (prepared by code, only a signature missing) · Needs you (a person must decide) · Blocked (a rule stops it, only the Direction unlocks) · Not yet (waiting period) · Closed · Done.
- **Order:** collections by expected loss (amount x measured probability of paying late); billing by age of the visit; quotes: never sent first, then by amount and age.
- **Rules in code, not in the model:** 6-week closing rule for billing (blocked beyond it, Direction unlocks by age bucket with a written reason), double signature from EUR 5,000 (a second, different signer), ±10% edit limit on billed amounts, billing amounts recomputed from the 2026 rate card. Messages are templates written by code; the optional AI rewrite sees placeholders only and may not write digits.
- **Accessibility (autonomous work station):** skip link, landmarks, tablist with arrow keys, J/K/Enter/V/Esc shortcuts, aria-live announcements, 44 px targets, AA contrast, three text sizes, EN/FR toggle, queue + full detail side by side.
- **Governance:** every decision goes through `checkDecision`, is journaled and append-only; batch signing (max 25) only on cards with no doubt flag; each card is journaled separately.
- **Hours returned:** time standards (declared in the interviews or estimated) are editable by the Direction only, versioned and journaled; they are not measured.
- **Honest limits:** demo = synthetic data, nothing is actually sent; the signer is a role chosen in the UI (server-side identity is a separate patch); "never invoiced" counts still need 30 cases checked by a Brévane person.

## Note for developers (Next.js 16)

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
