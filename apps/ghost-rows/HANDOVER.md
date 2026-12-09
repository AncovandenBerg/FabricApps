# HANDOVER: Ghost Rows (Fabric Apps GA Challenge, Builder Track)

Owner: Anco van den Berg
Created: 24.11.2026
Deadline: entries close 15.12.2026. Target submission: 14.12.2026.

Read this file completely before you write code. Follow the rules in section 9 at all times.

---

## 0. Amendments

Decisions taken after this document was written. **They win where they conflict
with the sections below.** The original text is left intact on purpose: the
contest write-up wants what we planned next to what we learned. Evidence for
every item here is in `AGENT_LOG.md`.

### 25.11.2026 - Anonymous play is off the table

Rayfin 2.0.1 refuses function invocation to anonymous callers with HTTP 403.
There is no anonymous opt in for functions, only for the data API. Proven by
`scripts/verify-function.mjs`.

Decided: **submit as screenshots plus a video, not a public link.** Section 2
allows this. Section 12's "anonymous access not allowed" fallback is now the
plan, not a contingency.

Consequences:

- **Every player is signed in.** Section 3's two mode split loses its reason to
  exist, because it existed only to serve judges outside the tenant.
- **Section 5.2's open point is closed.** Anonymous users have no `claims.sub`,
  which is why `newCase` was going to mint a random session token. That is no
  longer needed. Use `claims.sub` as the session owner and delete the hand
  rolled token design.
- **`Case` is `@authenticated('read')`, not `@anonymous('read')`.** Section 5.2
  says "read for all"; with sign in required, all means all signed in users.
  Anonymous data read was proven to work on this tenant, and was dropped anyway
  because nothing needs it.

### 25.11.2026 - Two question paths, with different jobs

This reverses an earlier decision taken the same day. Both are left on the
record because the reversal is part of the build story.

**First decided, then reversed:** drop tenant mode and the Fabric IQ connector,
and build only the `ask` function path. The argument was that Fabric IQ was
unproven and untestable until a semantic model existed. That argument was
circular: the only reason no semantic model existed was that M1 had not run yet.
A sequencing fact was presented as a risk about the technology.

**Final:** keep both paths, and give each a distinct job.

| Path | Job |
| --- | --- |
| `ask` function, LLM picks an allow listed template | The ordinary question. Costs 1 of the 12. The UI shows the evidence rows and the exact query, which is the learning goal in section 1. |
| Fabric IQ, "consult the analyst" | An open language question against the semantic model, in the player's own words. **Costs 2 of the 12.** A forensic accountant's time is expensive. |

Why this shape and not a second mode answering the same questions:

- The budget stays enforced on the server, because the function charges the cost
  before calling Fabric IQ. Rule 2 holds.
- The allow list keeps control of "how we know" for ordinary questions, so the
  verification loop the game teaches stays intact.
- Fabric IQ becomes a game mechanic with a real cost rather than an alternative
  UI, and it appears during play rather than as an epilogue.

Consequences for the rest of this document:

- **Section 6's notebook and Lakehouse are back in**, and so is the semantic
  model. A semantic model needs the Lakehouse, and the allow listed templates
  need the app database copy. Section 3 had this right: the ledger legitimately
  lives in both places.
- `askTenant` in section 7 changes meaning. It is no longer "tenant mode"; it is
  the consult move. It must charge 2 questions on the server before the Fabric
  IQ call.
- Section 3's two mode table is superseded. There are no longer two audiences,
  only two kinds of question, and every player is signed in.

### 26.11.2026 - The ledger is set in an English speaking municipality

Section 6 specifies Faker with the `nl_NL` locale. That is now gone twice over.
The first deviation was dropping Faker itself (reproducibility, and no `%pip
install` inside a Fabric notebook job; see `notebooks/ghost_rows/names.py`).
This is the second: the locale.

The contest is judged internationally. Dutch names, towns, departments and a
KvK number ask a judge to decode the setting before they can read the evidence,
and the evidence is the whole point. A player should spend their attention on
whether 40 invoices without a purchase order is suspicious, not on what
"Ruimtelijke Ordening" means.

Decided: **every string a player sees is English, and the setting is
Ireland.** Changing one list and not the others would leave a visible seam in
every screenshot, so the whole setting moved together. Ireland rather than
Britain because the ledger has always been denominated in euro
(`amount_eur`, `budget_eur`, `approval_limit_eur`), and English names beside
sterling IBANs would have been a new seam in place of the old one:

| Was | Is |
| --- | --- |
| Dutch given names and surnames | English given names and surnames |
| Dutch cities | Irish towns |
| `Ruimtelijke Ordening`, `Sociale Zaken`, ... | `Planning`, `Social Care`, ... |
| `B.V.`, `Groep`, `& Zn` | `Ltd`, `Group`, `& Sons` |
| `NL00GHST0000000123` | `IE00GHST0000000123` |
| `Vendor.kvk_number` | `Vendor.company_number` |

Consequences:

- **Section 5.1's `Vendor` row is superseded**: the column is `company_number`.
  It is a schema change, so `app-db/load_ledger.py`, `templates.ts`,
  `narrate.ts` and the semantic model all moved with it.
- **Section 6's "Rules for fake identifiers" still holds, with a new example.**
  `IE00GHST0000000123` is 18 characters; a real IE IBAN is 22, the check digits
  are `00`, which no valid IBAN uses, and `GHST` is not an allocated bank code.
  So the string is invalid three ways over, and
  `test_identifiers_cannot_be_real` asserts all of it.
- **The case regenerates.** The name lists changed, so the order of RNG draws
  changed, so seed 42 is a different ledger with a different culprit. Both
  `docs/playthrough-*.md` were rewritten against the new case.

What did **not** change: the amounts, the dates, the four patterns, the two
carriers per pattern, and every rule in section 9. This is a presentation
change with a schema rename attached, not a design change.

---

## 1. What we build

**Ghost Rows** is a detective game in a Microsoft Fabric App. The player interrogates a synthetic municipal procurement ledger in plain language. The player has 12 questions to find who manipulated the ledger and how.

Pitch: "The data never lies, but it does not volunteer either."

Learning goal for the player: ask good questions of data, and verify each AI answer against the evidence query.

## 2. Contest constraints (hard requirements)

- Build with **Rayfin 2.0 or later**. Deploy with `npx rayfin up`.
- Use **synthetic data only**. No customer, employee or confidential data anywhere.
- Solo entry. Coding agents are allowed, but we must document how we used them (see section 10).
- Submission: a public app link **or** 3+ screenshots, plus a write-up (what it does, how it works, how we built it).
- Judging: Idea & usefulness 25, Craft 20, Use of Fabric Apps 20, Data story 20, Presentation 15.

## 3. Architecture: two modes

Judges are outside our tenant. The Fabric IQ connector runs only as the signed-in user. Thus we need two modes.

| Mode | Who | How a question is answered |
| --- | --- | --- |
| **Public mode** | Anonymous users and judges | Function `ask` sends the question to an LLM API. The LLM selects an **allow-listed query template** and its parameters. The function runs the parameterized query against the ledger copy in the app database. |
| **Tenant mode** | Signed-in users in our tenant | The question goes through the **Fabric IQ connector** against the semantic model. The "show evidence" query uses the semantic model connector (DAX). |

Both modes use the same game engine, the same question budget and the same scoring.

### Components

| Component | Fabric Apps service | Fabric item |
| --- | --- | --- |
| Case File screen | Data API + static hosting | App SQL database |
| Interrogation Room | Function `ask` (public) / Fabric IQ connector (tenant) | App SQL database / semantic model |
| Evidence Board | Data API (`EvidenceCard`, `CardLink` join entity) | App SQL database |
| Accusation | Function `judge` | App SQL database (server-only solution table) |
| Debrief | Data API aggregation | App SQL database |
| Data generation | (outside the app) | Fabric notebook, Lakehouse, semantic model |

## 4. Rayfin 2.0 facts and gotchas

Verify each item against the current docs (https://rayfin.ai/docs and https://learn.microsoft.com/fabric/apps/overview) before you rely on it.

- Scaffold: `npm create @microsoft/rayfin@latest`. Local dev: `npx rayfin dev`. Deploy: `npx rayfin up`. Schema: `npx rayfin up db apply`.
- Connectors: `rayfin connector add | search | invoke | inspect`. Secrets: `rayfin secret set`.
- Use the **Rayfin agent plugin** for Claude Code. Install it before you start.
- 2.0 client: `RayfinClient.create(...)`, not `new RayfinClient(...)`.
- Entities use TypeScript decorators (`@entity`, `@text`, `@role`, `@authenticated`). **Always** set `@text({ max: N })`. Without `max`, GraphQL schema generation can fail at runtime.
- Collection queries return 100 records per page. There is no total row count. `count` works only on numeric columns.
- Many-to-many relationships need an explicit join entity.
- **Connectors do not run under `rayfin dev`.** Deploy to test them. Deploy early and often.
- Functions are not available in all regions or tenants. Functions call external resources as the app identity.
- Anonymous data access needs the tenant setting "Enable anonymous data access for Fabric Apps (Preview)". Without it, schema apply fails with HTTP 403.
- The Eventhouse connector is not available in 2.0. Do not use it.
- Use an F SKU or a trial capacity. Power BI Pro has no functions, no storage and no anonymous access.
- Pin all `@microsoft/rayfin-*` packages to `2.0.x`.

## 5. Data model

### 5.1 Ledger tables (synthetic, generated by the notebook)

| Table | Key columns |
| --- | --- |
| `Department` | department_id, name, budget_eur |
| `Employee` | employee_id, name, department_id, role, approval_limit_eur, iban |
| `Vendor` | vendor_id, name, city, kvk_number, iban, created_date |
| `PurchaseOrder` | po_id, department_id, vendor_id, requester_id, po_date, amount_eur |
| `Invoice` | invoice_id, po_id (nullable), vendor_id, invoice_date, amount_eur, description |
| `Approval` | approval_id, invoice_id, approver_id, approved_at |
| `Payment` | payment_id, invoice_id, paid_date, amount_eur, to_iban |

Target size per case: approximately 15,000 to 25,000 invoices. Keep the app database copy small.

### 5.2 Game entities (app SQL database)

| Entity | Fields | Access |
| --- | --- | --- |
| `Case` | id, seed, title, story, suspect_list, status | read for all |
| `CaseSolution` | case_id, culprit_id, method_code | **server-only**, no API exposure |
| `Session` | id, case_id, owner (user sub or anonymous token), questions_left, status, score, started_at | write only through functions |
| `Question` | id, session_id, mode, text, answer, template_id, params_json, evidence_rows_json, asked_at | write only through functions |
| `EvidenceCard` | id, session_id, question_id, title, note | owner only |
| `CardLink` | id, from_card_id, to_card_id, label | owner only |
| `Accusation` | id, session_id, suspect_id, method_code, correct, submitted_at | write only through `judge` |

Open point: anonymous users have no `claims.sub`. Function `newCase` returns a random session token. The client sends this token with each function call. Verify how Rayfin 2.0 handles anonymous identity, and change this design if a better method exists.

## 6. Synthetic data generator (Fabric notebook)

Input: a seed. Output: Lakehouse tables plus a `CaseSolution` record.

Use Python with `numpy` and `Faker` (Dutch locale `nl_NL`). The same seed must give the same data.

### Baseline (normal behaviour)

- 8 departments, 120 employees, 400 vendors.
- Invoice amounts follow a log-normal distribution. First digits must follow Benford's law for normal vendors.
- Seasonality: a spike in December (year-end budget spend).

### Planted patterns (one is the real fraud per case, the others are red herrings)

| Code | Pattern | How to plant |
| --- | --- | --- |
| `SPLIT` | Split invoices | One vendor sends groups of 2 to 4 invoices on the same or consecutive days, each 92% to 99.9% of the approver's limit. Same approver each time. |
| `SHARED_IBAN` | Shared bank account | One vendor's IBAN equals the IBAN of an employee who approves that vendor's invoices. |
| `BENFORD` | Fabricated amounts | One vendor's amounts have a first-digit distribution far from Benford (too many 5s to 9s, round numbers). |
| `GHOST_VENDOR` | Ghost vendor | A vendor created recently, with no purchase orders, paid only by one approver. |

Red herrings (always present): one legitimate high-volume vendor, the December spike, and one approver with many approvals because of their role.

### Rules for fake identifiers

- **Never generate valid real IBANs or KvK numbers.** Use a clearly fake pattern, for example `NL00GHST0000000123`.
- All names are Faker output. Show "synthetic data" in the app footer.

### Data validation

Write tests that prove each planted pattern can be found with at least one allow-listed query template. Write tests that prove the culprit cannot be found from one single question.

## 7. Functions

| Function | Purpose | Rules |
| --- | --- | --- |
| `newCase` | Start a session for a case. Return the session token. | Set `questions_left = 12`. |
| `ask` | Answer one question (public mode). | Decrease the budget **on the server** before you call the LLM. Refuse when the budget is 0. Store the template, parameters and evidence rows. |
| `askTenant` | Log a tenant-mode question and decrease the budget. | The Fabric IQ call itself can run in the client as the signed-in user. Verify the best pattern in the spike. |
| `judge` | Compare the accusation with `CaseSolution`. | One accusation per session. Return only correct or incorrect plus the debrief. |

### LLM in public mode

- Store the API key with `rayfin secret set`. Never put the key in the client.
- The LLM **never writes raw SQL**. It returns JSON: `{ "template_id": "...", "params": { ... }, "explanation": "..." }`.
- Validate `template_id` against the allow-list and validate each parameter type and range. Reject everything else.
- Starter allow-list (extend as needed): `top_vendors_by_spend`, `invoices_by_vendor`, `invoices_near_limit`, `approvals_by_approver`, `vendor_details`, `iban_matches`, `first_digit_distribution`, `vendors_without_po`, `spend_by_month`, `new_vendors_since`.
- Return the answer **and** the evidence rows. The UI shows the template and parameters as "how we know".

## 8. Screens

1. **Case File:** story, suspects, rules, "Start case".
2. **Interrogation Room:** chat input, question counter (12), each answer with an expandable evidence table and the query used. A "Pin as evidence" button.
3. **Evidence Board:** pinned cards; draw links between cards with a label.
4. **Accusation:** select a suspect and a method code, then confirm. One attempt.
5. **Debrief:** result, the planted pattern, the questions that the best players asked, and where an answer was correct but incomplete.

Design: dark "detective file" look, good for screenshots. Must work on mobile width.

## 9. Rules for Claude Code

1. Never send `CaseSolution` data to the browser. Never expose it through the Data API.
2. Count and enforce the question budget only on the server.
3. Use parameterized queries only. No string concatenation for SQL.
4. No real personal data, no real IBANs, no real company names.
5. Never use em dashes in code comments, UI text or docs.
6. Show dates in the UI as DD.MM.YYYY.
7. Write UI text in plain English with short sentences.
8. Deploy after each milestone. Connectors only work after deploy.
9. When a Rayfin API detail is not certain, check the docs or ask. Do not guess.
10. Update `AGENT_LOG.md` after each work session (see section 10).

## 10. Agent log (for the contest write-up)

Keep `AGENT_LOG.md` in the repo root. For each session, add:

- Date (DD.MM.YYYY) and the milestone.
- What the agent built.
- Where Anco corrected the agent, and why.
- Problems found in Rayfin 2.0 and the workaround.

## 11. Milestones

| ID | Target date | Deliverable | Done when |
| --- | --- | --- | --- |
| M0 Spike | 26.11.2026 | Empty Rayfin 2.0 app deployed | Functions run in our region; Fabric IQ connector answers one test question; anonymous access setting confirmed (or fallback decided) |
| M1 Data | 29.11.2026 | Generator notebook, Lakehouse tables, semantic model, app DB copy | Same seed gives same data; all pattern tests pass |
| M2 Entities | 01.12.2026 | Entity model applied | Schema apply succeeds; `CaseSolution` not reachable from the client |
| M3 Functions | 05.12.2026 | `newCase`, `ask`, `askTenant`, `judge` | Budget enforced on server; invalid LLM output rejected; full game playable without UI polish |
| M4 UI | 09.12.2026 | 5 screens | Full flow works on desktop and mobile, in public and tenant mode |
| M5 Polish | 12.12.2026 | 3 seeded cases, screenshots, video, write-up | Public link works without sign-in, or screenshots and video are ready |
| Submit | 14.12.2026 | Post in #contest-submissions | Tags "Fabric Apps GA" and "GA Builder Track" present |

## 12. Fallbacks

| Risk | Fallback |
| --- | --- |
| Functions not available in our region | Use another region or capacity. If not possible, move to the Concept Track. |
| Anonymous access not allowed in tenant | Submit screenshots plus a short video. Keep public mode for the video. |
| Fabric IQ connector does not work | Drop tenant mode. Public mode is the full game. Mention the planned tenant mode in the write-up. |
| Time short | Cut the Evidence Board links first, then the Debrief statistics. Never cut server-side security. |

## 13. Suggested repo structure

```
ghost-rows/
  HANDOVER.md          (this file)
  CLAUDE.md            (contains: @HANDOVER.md)
  AGENT_LOG.md
  rayfin.yml
  app/                 (frontend)
  entities/            (Rayfin entity definitions)
  functions/           (newCase, ask, askTenant, judge)
  queries/             (allow-listed query templates + tests)
  notebooks/           (synthetic data generator)
  docs/                (screenshots, write-up draft)
```

## 14. First task for Claude Code

Start with **M0 Spike**:

1. Install the Rayfin agent plugin.
2. Scaffold a Rayfin 2.0 app.
3. Add one test function that returns "hello".
4. Add the Fabric IQ connector.
5. Deploy with `npx rayfin up`.
6. Report the result of each step in `AGENT_LOG.md`.
