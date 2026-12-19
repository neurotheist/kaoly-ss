# 🤖 AGENT.md · How AI runs Brévane's day

**Live app:** https://kaoly-ss.vercel.app · **AI model in the app:** Claude Opus 5.5 · **Built with:** Claude Code

> **AI drafts. Code computes. A person signs. Everything is logged.**

---

## ❄️ 7:02 am. A cold room in Paris hits 9 °C.

The chef of a restaurant opens Brévane's app and speaks:
*"Ma chambre froide est à 9 degrés, j'ai toute ma viande dedans."* (My cold room is at 9 degrees and all my meat is in it.)

Here is what happens next, step by step.

**1. 🎙️ The call is answered at once.** No waiting line on a Monday morning.
- 🧹 **Redactor (code)** removes the chef's name and phone number before any AI hears a word.
- 🤖 **Reception agent (AI)** asks the two or three questions a good dispatcher would: which machine, what temperature, is food at risk.
- 🚫 It may **not** promise a price, a time slot or a contract.

**2. 📝 The request is written.**
- 🤖 **Intake agent (AI)** turns the call into a clean request: cold room, 9 °C, food at risk, **P1 emergency**.
- 🚫 It may **not** book anyone. It only writes the request.
- If the chef had asked *"where is my technician?"*, ⚙️ **Planning (code)** would answer from the real schedule, and no new job would be created.

**3. 🔎 Who is calling, and which machine?**
- 🤖 **Matcher agent (AI)** picks the right client and machine from candidates that code found, and gives a confidence score.
- 🚫 It may **not** invent a client. Below 60% confidence it says "not sure", and a person checks.

**4. ✅ The chef confirms.**
- The summary, the contract coverage and the proposed slot appear on the chef's phone.
- 👤 **Nobody moves until the chef taps Confirm.**

**5. 🚐 The right technician is sent.**
- ⚙️ **Dispatch engine (code)** checks who is skilled on this machine, at work today, free, and nearby. It picks the best one and shows the runners-up and why they lost.
- Same input, same answer, every time. No AI guesswork in who goes.

**6. 🔧 The repair, told by voice.**
- The technician fixes the compressor relay and speaks a 20-second note in the van.
- 🤖 **Field agent (AI)** turns it into a report: work done, parts used, time on site, outcome.
- 🚫 It may **not** write a single price.

**7. 🧾 The invoice is computed, not guessed.**
- ⚙️ **Billing engine (code)** builds the invoice line by line from the contract and the 2026 price list, and spots a part still under manufacturer warranty.
- ⚙️ **Stock (code)** finds the part for the return visit in the nearest van.

**8. ✍️ A person signs.**
- 👤 The back office reads the draft and signs it, or edits it, or refuses it with a reason.
- Above a threshold, a **second person** must sign too.
- 📒 One line goes into the journal. It can never be deleted.

**9. 📬 If the invoice is paid late.**
- 🤖 **Relance agent (AI)** only adapts the **tone** of the reminder. Code fills in every number, date and invoice reference.
- 🚫 It may **not** write a digit. 👤 A person signs the reminder before anything goes out.

And in the background, 🤖 **Forecast agent (AI)** watches the weather. Before a heatwave, it drafts offers for the clients whose machines are most at risk, so they are serviced before July, not during it.

---

## 🗺️ The whole flow on one page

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
🟣 AI (drafts only) · 🔵 Code (fixed rules) · 🟢 People (decide and sign)

---

## 🔐 Who may do what

Each actor may create **one kind of thing**, and nothing else. The gatekeeper checks every write, and logs refusals too.

| | Actor | Creates | ❌ Never allowed to |
|---|---|---|---|
| 🧹 | Redactor · code | a copy with names and phones hidden | be skipped |
| 🤖 | Reception agent · AI | the next question of the call | promise a price or a slot |
| 🤖 | Intake agent · AI | the request | book anyone |
| 🤖 | Matcher agent · AI | a client + machine match, with confidence | invent a client |
| ⚙️ | Planning · code | "your technician comes Tuesday, 8 to 10" | create a job for that question |
| ⚙️ | Dispatch engine · code | the assignment, with reasons and runners-up | send anyone before the client confirms |
| 🤖 | Field agent · AI | the visit report | write a price |
| ⚙️ | Billing engine · code | the invoice draft, one rule per line | sign it |
| ⚙️ | Stock · code | the part to bring next time | |
| 🤖 | Relance agent · AI | the tone of a reminder | write a number |
| 🤖 | Forecast agent · AI | the words of an offer | set its value |
| 👤 | Client | the confirmation | |
| 👤 | Technician | on the way · arrived · done | sign an invoice |
| 👤 | Back office · Management | the signature | sign beyond their role |

---

## 🛡️ Why we don't trust AI blindly

- **It drafts, it never decides.** Every invoice, reminder, quote and offer waits for a person.
- **Code computes every euro.** Prices come from the contract and the price list, never from the model.
- **Roles are checked by the server.** A technician cannot sign an invoice. A refused attempt is logged.
- **Two signatures above the threshold.**
- **Nothing is deleted.** The journal is append-only; a cancellation is archived.
- **Personal data is masked.** Names and phone numbers become tokens before any AI call. The reminder agent sees placeholders, not amounts or names.
- **Strict output.** Each agent must return its one object in a fixed format, or the call fails.
- **Demo safety.** The data is synthetic. Nothing is sent to a real client.

---

## 🛠️ How we built it with Claude Code (in one day)

1. **Read everything.** Claude Code read the data room (20 raw files, Paris and Lyon) and the 15 interviews with us.
2. **Cleaned and merged the data.** Python pipelines joined both branches into one record: 5,381 client rows became 5,290 clients.
3. **Proved the rules.** We replayed Brévane's billing rules on 28,347 past invoices: 97.8% agreement before we trusted them.
4. **Built the app.** Next.js, one screen per role, the agents and the gatekeeper. We decided what to build; Claude Code wrote and tested it.
5. **Checked it like a judge would.** Trap tests on the rules and the data, type-check, build, then live tests after every deploy.
6. **Shipped continuously.** Every push to GitHub was live on Vercel two minutes later.
7. **Audited ourselves.** We read the product against each interview ("if I have this, I sign") and built the gaps the same afternoon.

**Where to look:** `src/lib/agents/` (prompts and output formats) · `src/lib/gatekeeper.ts` (who creates what) · `src/lib/auth.ts` (roles) · `src/lib/orchestrator.ts` (the whole chain) · `src/lib/rules.ts` (billing and masking)
