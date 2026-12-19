# AGENT.md · How AI works in Cockpit Brévane

**Live app:** https://kaoly-ss.vercel.app · **Model in the app:** Claude Opus 5.5 (`claude-opus-5-5`) · **Built with:** Claude Code (Claude Opus 5.5)

## The pitch in three numbers

1. **€1.56M lost every year today**, measured in Brévane's own invoices, contracts and visits.
2. **+€424k of profit a year brought back**, with conservative assumptions the CFO signs. The 2026 result moves from −€660k to about −€236k.
3. **About 7× return in year one.** Cost = our offer (€600/month + 10% of what is recovered) plus the €7,805 van kit pilot, about €57k in total. No hiring, no spend over €10,000.

**The rule:** AI listens, reads and drafts. Code computes every euro. A person signs. Everything is logged, nothing is deleted.

## The AI workflow

```mermaid
flowchart LR
  subgraph IN["1 · Clients reach us"]
    V["Voice note / live call"]:::h
    E["Email"]:::h
  end
  V & E --> R["Redactor · code<br/>names and phones → tokens"]:::c
  R --> RA["Reception agent · AI<br/>asks the questions"]:::a
  RA --> IA["Intake agent · AI<br/>drafts the Request"]:::a
  IA -->|"where is my technician?"| PL["Planning · code<br/>answers from the schedule"]:::c
  IA -->|"new breakdown"| MA["Matcher agent · AI<br/>proposes client + machine"]:::a
  MA --> CF{"Client confirms<br/>on the phone"}:::h
  CF -->|yes| DI["Dispatch engine · code<br/>best technician + runners-up"]:::c
  DI --> TV["Technician voice report"]:::h
  TV --> FA["Field agent · AI<br/>drafts the Visit report"]:::a
  FA --> BE["Billing engine · code<br/>invoice line by line, warranty"]:::c
  FA --> ST["Stock · code<br/>part for the return visit"]:::c
  BE --> HS{"A person signs<br/>(second signature above threshold)"}:::h
  HS --> J[("Journal · append-only")]
  BE --> RL["Relance agent · AI<br/>tone of reminders only"]:::a
  RL --> HS
  BE --> GR["Growth rules · code<br/>renewals, win-back, prospects, van kit"]:::c
  FO["Forecast agent · AI<br/>offer text from weather + risk"]:::a --> HS
  GR --> HS
  classDef a fill:#ede9fe,stroke:#7c3aed,color:#1e1b4b
  classDef c fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
  classDef h fill:#dcfce7,stroke:#059669,color:#064e3b
```

Purple = AI (drafts only) · Blue = code (fixed rules) · Green = people (decide and sign).

## Who may do what

Each actor may create **one kind of object** and nothing else. The gatekeeper checks every write and logs refusals too (`src/lib/gatekeeper.ts`).

| Actor | Kind | May create | Never |
|---|---|---|---|
| Redactor | Code | redacted text | is skipped: it runs before every AI call |
| Reception agent | AI | the next question of the call | promises a price, slot or contract |
| Intake agent | AI | Request (machine, symptom, priority, intent) | books anything |
| Matcher agent | AI | Match with a confidence score | invents a client: below 60% it says "not sure" |
| Planning | Code | answer to "where is my technician?" | creates a job for that question |
| Dispatch engine | Code | Assignment with reasons and runners-up | moves before the client confirms |
| Field agent | AI | Visit report (work, parts, outcome) | writes a price |
| Billing engine | Code | Invoice draft, one rule per line | signs it |
| Stock | Code | part to pick for the return visit | |
| Relance agent | AI | the tone of a reminder (code writes every number) | writes a digit |
| Forecast agent | AI | the text of a proactive offer | sets its value |
| Growth rules | Code | renewal, win-back and prospect proposals | sends them |
| Client | Person | the confirmation | |
| Technician | Person | on the way / arrived / done | |
| Back office, Management | People | the signature, checked by role on the server | |

## Personal data

- Names and phone numbers are replaced by tokens **before** any text reaches the AI.
- The Matcher sees candidate records without personal data. The Relance agent sees placeholders, not amounts or names.
- Phone numbers are masked in client files. Money is shown only to Back office and Management.
- The data is synthetic. Nothing is ever sent to a real client.

## What people see

- **Client app:** talks to the assistant (natural French voice), confirms before anyone moves, follows the technician.
- **Technician:** calendar of jobs, dictates the report by voice.
- **Back office:** opens on 6 cards (unpaid invoices €2.4M, visits to invoice €62,673, quotes, warranties, calls, contracts). Click one to sign, in batches.
- **Growth:** 5 cards (renewals €18,500, win-back €306k/yr, prospects, high-demand season +57% in summer, van kit pilot €7,805).
- **Management:** the before-and-after money table, then the result cascade with every assumption signed by the CFO.
- **How it fits:** the live map of objects, links, agents and rules.

## How we built it with AI (19 December, one day)

1. **Data:** 20 raw CSV files and the documents of the data room (Paris on Sellsy, Sage and an app; Lyon on EBP and paper).
2. **Analysis:** Claude Code wrote the Python pipelines (`pipeline/*.py`). They merge both branches (5,381 rows → 5,290 clients), replay the billing rules on 28,347 past invoices (97.8% agreement) and measure every leak.
3. **Code:** Claude Code wrote the Next.js app, the agents and the gatekeeper. The team decided what to build and checked each result.
4. **Checks:** trap tests on rules and data, lint, type-check, build, live tests after each deploy.
5. **Deploy:** every push to GitHub goes live on Vercel within about 2 minutes.
6. **Audit:** we checked the product against the 15 interviews ("if I have this, I sign") and built the gaps the same afternoon.

## Where to look in the code

`src/lib/agents/` (prompts, strict output schemas) · `src/lib/gatekeeper.ts` (who creates what) · `src/lib/auth.ts` (roles) · `src/lib/orchestrator.ts` (the chain) · `src/lib/rules.ts` (billing and redaction) · `src/lib/cockpit/beforeafter.ts` (the money table) · `pipeline/` (data)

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
