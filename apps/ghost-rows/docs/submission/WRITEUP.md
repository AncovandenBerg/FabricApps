# Ghost Rows

A data detective game, built as a Microsoft Fabric App with Rayfin 2.0.

Fabric Apps GA Challenge, Builder Track. Solo entry by Anco van den Berg.

> The data never lies, but it does not volunteer either.

> TODO (before 14.12.2026): refreshed against the repository on 09.12.2026.
> The two other `TODO` lines, in the milestone table and the repository
> section, mark facts that only exist once the screenshots, the video and the
> post are done. Remove them before posting.

---

## What it does

Ghost Rows drops you into the procurement ledger of a small Irish
municipality. Somebody has manipulated the books. You have twelve questions
to find out who did it and how. Then you get one accusation.

You ask in plain language. "Does any supplier share a bank account with an
employee?" The game answers in plain language too. But under every answer
there is a panel called **How we know**. It shows the query template that
answered you, the parameters it ran with, and the rows it came back with. The
answer is never the evidence. The rows are.

That panel is the point of the game. Assistants that answer from data are
everywhere now, and most people take the answer and move on. Ghost Rows makes
checking the answer the way you win. A player who reads the rows notices that
two suppliers share a bank account with an employee, not one, and that one of
them has fourteen different approvers and the other has one. A player who
reads only the sentence accuses the wrong person.

The ledger holds four kinds of fraud, and all four are present in every case:

| Pattern | What it looks like |
| --- | --- |
| Split invoices | Groups of invoices on the same or consecutive days, each just under the approver's signature limit, always the same approver |
| Shared bank account | A supplier paid into the account of the employee who approves its invoices |
| Fabricated amounts | A supplier whose invoice amounts do not follow Benford's law, with too many round figures and leading 5s to 9s |
| Ghost vendor | A supplier created recently, with no purchase orders, paid only on one person's approval |

Each pattern is planted twice. One carrier is the fraud. The other has an
innocent explanation that is true in the data: a sole trader who is also on
the payroll, an emergency supplier whose purchase orders were raised after
the fact, a framework contract billed per phase. The query that finds the
pattern returns both. Only a second question tells them apart. That is what
makes twelve questions a budget and not a formality.

The first version of the generator did not do this. It planted all four
patterns identically and chose the crime afterwards, so the last step from four
suspects to one was a guess. Finding 30 in `AGENT_LOG.md` records the fix, made
on 08.12.2026: the real pattern keeps a guilty-shaped supplier, and the other
three get two innocent suppliers each. Say this plainly in "What we learned":
the first version did not implement its own brief, and a test now guards it.

Three red herrings are always present: a legitimately large supplier, a
December spending spike, and a director who approves a great deal because
that is the job.

The game runs through five rooms.

| Room | What happens there |
| --- | --- |
| Case File | The briefing, the suspects, and the two limits stated before anything is spent: twelve questions, one accusation. |
| Interrogation | Ask, read the answer, open "How we know", pin the answer as evidence. The budget is shown as twelve marks that go out one at a time. |
| Evidence Board | The pinned cards, and labelled connections between them. |
| Accusation | Who, and how. The choice is restated in prose before you confirm, because there is no second attempt. |
| Debrief | The verdict and the score. Then the four lines of enquiry, each marked "Investigated" or "Never asked", derived from the questions you actually put. |

The debrief does not show a leaderboard. Nobody else has played this case, so
there is no such data, and a fabricated statistic has no place in a game about
checking claims. What it shows instead is honest and costs nothing: which
lines of enquiry you opened, and which you never did.

Who is it for? Anyone who works with data and an assistant. Analysts learning
to interrogate a dataset. Teams rolling out Copilot over Fabric who want
people to form the habit of asking "how do you know". Auditors and
forensic accountants will recognise every pattern, because they are real
ones. And it is a game, so people will play it when they would not read a
guideline.

---

## How it works

### The Fabric items

| Item | Type | Role |
| --- | --- | --- |
| `ghost-rows` | Fabric App, Rayfin 2.0.1 | Sign in, Data API, three functions, static hosting, one connector |
| `ghost-rows` | SQL database, child of the app | Game state in `dbo`, the ledger copy and the answer in a separate `ledger` schema |
| `ghost_rows_ledger` | Lakehouse | Eight Delta tables written by the generator notebook |
| `ghost_rows_generate_ledger` | Notebook | The synthetic ledger generator, run as a job |
| `ghost_rows_ledger_model` | Semantic model, Direct Lake | Seven tables, fourteen measures, every column described. The analyst move reads it |

Workspace: FabricAppsPlayground, West Europe, on an F4 capacity. Deployed
with `npx rayfin up`. The app is at
https://green-glade-5db0594aa0-westeurope.webapp.fabricapps.net and requires
sign in; see "Why there is no public link" below.

### The ledger lives in two places on purpose

The generator is pure Python on numpy and pandas, with no Spark import, so
the whole thing and its 87 tests run on a laptop in a few seconds. The Fabric
notebook is generated from that package by a build script, and a test fails
if the two ever drift apart.

The notebook writes the ledger to the Lakehouse. The semantic model reads the
Lakehouse through Direct Lake. That path exists for the "consult
the analyst" move described below.

The same generator output is also loaded into the app's SQL database, into a
schema named `ledger` rather than `dbo`. Rayfin owns `dbo`. It compares the
live database with its own recorded schema on every deploy, and hand made
tables in `dbo` would at best be noise in a drift report. A separate schema
keeps the two apart, and a deploy after loading confirmed it: no drift, no
warnings.

Seed 42 produces this ledger. The same seed produces the same ledger every
time, and a test compares every cell to prove it.

| Table | Rows |
| --- | --- |
| Department | 8 |
| Employee | 120 |
| Vendor | 400 |
| PurchaseOrder | 14,256 |
| Invoice | 16,337 |
| Approval | 16,337, one per invoice |
| Payment | 15,741 |

One case ships: seed 42. The generator accepts any seed, and the tests run
the planted patterns across many seeds. But the Lakehouse and the semantic
model hold one ledger and are overwritten on every run, so the analyst move
can only be checked against seed 42. The brief asked for three cases. This
entry has one, and says so.

Nothing in it is real. Names come from word lists kept in the repository.
Every bank account looks like `IE00GHST0000000123`: eighteen characters where
a real Irish IBAN has twenty two, check digits `00` which no valid IBAN uses,
and a bank code that is not allocated to anyone. A test asserts all three.
Company numbers follow the same idea.

### One question, end to end

1. The player types a question. The browser invokes the `ask` function as the
   signed in user. The session is identified by the user's own subject claim,
   so nobody can ask on another player's budget.
2. `ask` charges the budget **first**, before any other work. It is one
   conditional `UPDATE` that subtracts one and succeeds only if the session is
   open and has a question left. Two questions sent at the same instant
   cannot both pass. A read followed by a write would let them.
3. A planner reads the question and picks one of eleven allow listed query
   templates, with parameters. The planner is treated as untrusted, exactly as
   a language model is. Its choice goes through `validateChoice`, which
   rejects unknown template ids, undeclared parameters, a smuggled case id,
   malformed identifiers, out of range numbers and bad dates. There are 66
   tests for that boundary, and one of them asserts the planner can never
   emit a choice that fails it.
4. The template is fixed T-SQL, written at author time, with every value
   passed as a parameter. No SQL is ever built from the question. Every
   template is scoped to the session's case by the server, never by the
   caller.
5. The query runs through `ctx.sql` against the `ledger` schema. The rows,
   the template id and the parameters are stored on the `Question` row.
6. A narrator turns the rows into two or three plain sentences. It is also
   told to say when the planner did not understand the question, rather than
   invent a reason.
7. The browser shows the answer, and under it "How we know": the template, the
   parameters, and the rows.

The planner and the narrator that shipped are deterministic. The planner is
a keyword router, because no model API key was ever set. A language model
can replace either function without changing the validation boundary, and
the player would still be shown which template answered them, so a model
would never become the evidence. The write-up does not claim a model is
choosing the templates, because none is.

The eleven templates: top vendors by spend, invoices by vendor, vendor
details, invoices near a limit, IBAN matches, approvals by approver,
approvers for a vendor, first digit distribution, vendors without a purchase
order, new vendors since a date, and spend by month. Each exists because a
test proved that a planted pattern can be found with it.

### The accusation

`judge` is the only code anywhere in the app that reads the answer. It
compares the accusation with `ledger.CaseSolution`, closes the session and
records the result in the same conditional update that authorises the
accusation. A second attempt affects zero rows. The server refuses it, not a
disabled button.

It returns a boolean and the name of the method. Never the culprit. A wrong
accusation cannot be turned into a right one by reading the response.

### Game state and what the browser may touch

Six entities carry the game. Every one is read only from the browser, except
the two the player genuinely owns.

| Entity | Browser may | Why |
| --- | --- | --- |
| Case | read | The briefing and the suspects. Cases are seeded on the server. |
| Session | read own | Holds `questions_left`. Only functions write it. |
| Question | read own | Holds the answer, the template, the parameters and the rows. |
| EvidenceCard | create, read, update, delete own | Pinning affects no budget and no verdict. |
| CardLink | create, read, update, delete own | The join entity, because Rayfin has no many to many. |
| Accusation | read own | `correct` is derived on the server. A browser that could write this could declare itself right. |

"Read own" is a row level policy that compares the caller's subject claim
with the row's owner. Functions write these tables through `ctx.sql`, which
runs as the app and bypasses entity policies. That is what turns "write only
through functions" from a convention into a property of the system.

**The answer is not an entity.** `CaseSolution` lives in the `ledger` schema
beside the ledger tables. It has no GraphQL type, no permission to configure
and no way to be reached from a client. A compile time check in the shared
contracts package fails the build if anyone ever adds it, or any ledger table,
to the entity schema. The first version of that check was tested by adding
`CaseSolution` deliberately, and it passed, because an empty array is
assignable to every array type. It was rewritten so that it fails, and tested
in both directions. A guard that cannot fail is worse than no guard.

### Consult the analyst

The second kind of question costs two of the twelve. The player names a
supplier or an approver and asks how it compares with its peers, as a
forensic accountant would be consulted. Three templates answer: a supplier
against its peers, an approver against their peers, and a supplier's spend by
month. The answer says where the person ranks, as a percentile, and never
accuses anyone.

The first design routed this through Fabric IQ over the semantic model. It
was cut. The platform's own error, found only in the browser's network tab
because the adapter's error type hides the response body, was
`FeatureNotSupported` from `rayfin_fabriciq_mcp_v1`: an entitlement gate that
nothing in the repository can open. The earlier guesses, consent and then the
adapter, were both wrong. The response body was the evidence.

What replaced it is a `fabric-semanticmodel` connector, called `ledger`, that
runs DAX against the same semantic model as the signed in user. The DAX is
one of three fixed templates, with identifiers validated against a strict
pattern. It is not a free text question to the model, and this write-up does
not call it one.

Two of the hard rules are weaker here, and that is a choice. The DAX runs in
the browser, because connectors run as the signed in user. The server charges
the two questions before it hands the browser the query, and a refund is
allowed only when the browser reports a failure, at most twice per session.
A tampered client could skip the query it was handed. It cannot get an
answer without paying first.

Every DAX template was checked against the live model, not only against unit
tests. `scripts/verify-analyst.mjs` runs each one through the Power BI query
API and compares every number with a pandas reference. It passes 10 of 10 on
seed 42, and it found real defects that no unit test could: a reserved
variable name, `COUNTROWS` over an empty set returning BLANK instead of 0,
`MEDIANX` counting blanks as zeros, and a percentile that came back blank
instead of 0.

### Why there is no public link

Rayfin 2.0.1 has an explicit anonymous opt in for the Data API, and it works
on this tenant: an unauthenticated read of `Case` succeeded. Functions have no
equivalent. An anonymous invoke returns HTTP 403, "You don't have access to
run this function". Every question in the game goes through a function, so
anonymous play is impossible, and judges outside the tenant cannot sign in.
The handover planned for this in its fallback table. This entry is
screenshots and a video.

---

## How we built it

Solo entry, with Claude Code as the coding agent. The log records which
model wrote each session: Opus 5 for most of it, Sonnet 5.5 for the last
sessions. Nineteen days between the first commit on 25.11.2026 and the target
submission date. M0 to M4 were done by 26.11.2026. The rest went on
validation, a flaw in the generator, and the analyst move.

| Milestone | Target | Done | What it delivered |
| --- | --- | --- | --- |
| M0 Spike | 26.11.2026 | 25.11.2026 | App deployed, anonymous access settled, authenticated function invocation proven in the browser |
| M1 Data | 29.11.2026 | 26.11.2026 | Generator, notebook, Lakehouse, Direct Lake model, app database copy |
| M2 Entities | 01.12.2026 | 26.11.2026 | Six entities, row policies, the compile time guard |
| M3 Functions | 05.12.2026 | 26.11.2026 | `newCase`, `ask`, `judge`, the eleven templates, validation |
| M4 UI | 09.12.2026 | 26.11.2026 | The five rooms, both themes, mobile layout |
| M5 Polish | 12.12.2026 | | One case instead of three, the analyst move (08.12.2026), the generator fix (08.12.2026), screenshots, video, this write-up |

> TODO: fill in the M5 date once the screenshots and the video exist.

### The working method

Three files ran the project.

- `HANDOVER.md` is the brief: scope, rules, data model, milestones and
  fallbacks, written before any code. Its section 0 holds amendments, dated,
  each stating what it supersedes and why. The original text was never
  edited, so the plan and what we learned sit side by side.
- `CLAUDE.md` tells the agent to read the brief first, lists ten hard rules,
  and records the traps found in this repository.
- `AGENT_LOG.md` is one entry per session: what the agent built, where I
  corrected it and why, and every Rayfin 2.0 problem with its workaround.
  Thirty one numbered findings. It is in the repository, and its
  git history is the evidence of how the app was built.

The agent wrote the code, the tests, the TMDL, the notebook builder and the
log. I set the direction, approved every write to the Fabric workspace, ran
every browser validation, and pushed back.

### Where the agent was wrong, and how it was caught

The useful part of working this way was not the code. It was that every claim
the agent made was written down somewhere it could be challenged. Four times
that mattered. Twice the correction came from me. Twice it came from trying
to break something that had just passed.

1. **It dropped Fabric IQ with a circular argument.** The agent recommended
   cutting the Fabric IQ path because it "could not be tested until a
   semantic model existed". The only reason none existed was that the data
   milestone had not run. A sequencing fact was dressed as a risk. When I
   asked why, the agent re-examined its own reasoning and reversed the
   decision the same day. The reversal, and the flawed argument, are both in
   the log.
2. **It diagnosed the Fabric IQ 401 as missing permissions, with citations,
   and was wrong.** It sent me to a tenant admin for delegated Power BI
   scopes. I checked the sign in logs first and found no failed sign in at
   all. A clean log looks like no information. Here it eliminated the whole
   branch: no token was ever requested, so the failure was upstream of
   everything the agent had read about. The agent then traced the error
   string to its source in the connector package and found a cause. That was not the last word either: by 08.12.2026 the 401 had
   become a 400 `FeatureNotSupported`, an entitlement gate, and the agent's
   earlier diagnosis was a guess too. The response body in the browser's
   network tab settled it.
3. **Its first test suite passed on the first run, and that was the
   problem.** Fifty three generator tests were green while two of the query
   templates returned over a hundred innocent suppliers each. The tests
   measured recall and ignored precision. Checking what the templates
   actually returned, rather than whether they returned the planted vendor,
   turned a useless mechanic into a working one.
4. **Its rule one guard could not fail.** Described above. Found by trying to
   break it.

### Rayfin 2.0 findings worth passing on

The log has thirty one. These are the ones another builder will hit.

- **Functions refuse anonymous callers** with HTTP 403, while the Data API
  has an anonymous opt in that works. `FunctionsAuthType` governs the
  function's outbound identity, not who may call it. Decide your submission
  format before you design around public mode.
- **`ctx.sql` runs as the app and bypasses entity policies.** The data client
  in a function keeps the caller's identity. This is what makes "clients read,
  functions write" possible, and it is also why a table that must never reach
  a browser should not be an entity at all.
- **Put your own tables outside `dbo`.** Rayfin checks `dbo` for drift on
  every deploy and ignores other schemas.
- **A Direct Lake model on a Lakehouse without schemas must omit
  `schemaName`.** Deployment succeeds either way. Only the first refresh
  tells the truth.
- **TMDL `///` descriptions are rejected on relationships and expressions**,
  with a parse error that fails the whole model. Tables, columns and measures
  accept them. The skill's own guidelines show one on a relationship.
- **The template `.gitignore` has a typo.** It ignores
  `deploymentdata.json`; the build writes `deploymetadata.json`.
- **`fabriciqmcp` is in neither connector category** the CLI guide documents,
  though `connector add` accepts it. Authoring support is not adapter
  support.
- **Do not run `npx rayfin functions init` in the universal template.** It
  scaffolds a second functions project on the legacy path. So does
  `rayfin init --services functions`, which the skill does not mention.

### What was cut, and why

- **Anonymous play.** Not possible. Explained above.
- **The leaderboard in the debrief.** No data existed to fill it, and a game
  about checking claims cannot open with an invented statistic. Replaced by
  the player's own "Investigated" and "Never asked" list.
- **A draggable evidence canvas.** A lot of code that works badly on a phone.
  The handover names the board links as the first thing to cut under time
  pressure. The board is a list of labelled connections, which is the honest
  small version.
- **Faker and the Dutch locale.** Faker's generators change between releases,
  so "same seed, same data" held for one pinned version only, and a Fabric
  notebook job has no `%pip install`. Names now come from lists in the
  repository. The setting moved from the Netherlands to Ireland so that an
  international jury reads the evidence rather than decodes it, and so that
  the euro amounts stop contradicting the bank accounts.

### Tests

| Suite | Count | What it proves |
| --- | --- | --- |
| Generator, pytest, many seeds, every method forced | 236 | Same seed gives the same data. Every pattern is findable by one template. No template names one vendor. Structural templates surface nothing innocent. Identifiers cannot be real. The notebook has not drifted from the package. |
| Functions, node test, no network | 107 | Every bad planner output is rejected. No template interpolates a value. Every template is scoped to the session case. The planner always produces something runnable and says when it did not understand. |
| Frontend, vitest | 88 | The auth gate fails closed. The synthetic data statement is on screen. The rooms render and the flow holds. |

The test that guards finding 30 is
`test_only_the_real_pattern_has_a_carrier_that_fails_corroboration`. Counts are
from 08.12.2026. Rerun the three suites before submission and update them if
they moved.

---

## What we planned, next to what we learned

| We planned | We learned |
| --- | --- |
| Two modes: anonymous public mode through a function and an LLM, tenant mode through Fabric IQ | Functions refuse anonymous callers. Every player signs in. The two modes became two kinds of question with different costs. |
| Fabric IQ answers one test question in the spike | The connector deploys and then fails with `FeatureNotSupported`, an entitlement gate this tenant does not pass. Fabric IQ was cut. A semantic model connector running fixed DAX templates replaced it. |
| Faker with the Dutch locale | Word lists in the repository, set in Ireland. Reproducible across releases, and readable by a jury that does not speak Dutch. |
| "One pattern is the real fraud, the others are red herrings" | The first generator planted four frauds and scored one. The playthroughs said so in the open before the fix. |
| The debrief shows what the best players asked | There are no other players. It shows what you never asked instead. |
| `count` works only on numeric columns | `count()` is not available on the fluent client at all. Select minimal fields and use the array length. |
| A session token minted by the server for anonymous players | The user's own subject claim. The token design was deleted with the mode that needed it. |

---

## Synthetic data

Every name, company, bank account, company number, amount and date in Ghost
Rows is generated. No real person or organisation appears. The app says so in
its footer on every screen. Bank accounts and company numbers are constructed
to be invalid, and a test proves it.

## Repository

The repository holds the app, the generator, the semantic model definition,
the loader, the tests, the brief, and the agent log.

The repository is local, on one branch, with no remote. It is private, and
`AGENT_LOG.md` is attached to the submission.

> TODO: if a public remote is created before posting, replace the paragraph
> above with the link.
