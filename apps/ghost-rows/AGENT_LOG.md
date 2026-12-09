# AGENT_LOG

Record of how coding agents were used to build Ghost Rows. Required for the
contest write-up. One entry per work session, newest last.

Format per entry: date (DD.MM.YYYY) and milestone, what the agent built, where
Anco corrected the agent and why, problems found in Rayfin 2.0 and the workaround.

---

## 25.11.2026 - Project init (pre-M0)

**Agent:** Claude Code (Opus 5)

**What the agent built**

- Read `HANDOVER.md` in full.
- Created `CLAUDE.md` per section 13 of the handover. It imports `@HANDOVER.md`
  as the single source of truth and adds only what the handover does not state
  in command form: the hard rules restated as a checklist, the Rayfin command
  table, the target repo layout, and the current state of the repo.
- Created this file per section 10.

**Where Anco corrected the agent**

- Nothing yet.

**Problems found in Rayfin 2.0**

- None yet. No Rayfin code has run.

**State at end of session**

Repo holds `HANDOVER.md`, `CLAUDE.md` and `AGENT_LOG.md`. No scaffold, no deploy,
no capacity confirmed. Next: M0 Spike, due 26.11.2026, steps in section 14.

---

## 25.11.2026 - M0 Spike

**Agent:** Claude Code (Opus 5)

**What the agent built**

- Enabled the Rayfin agent plugin at project scope in `.claude/settings.json`.
  It was installed but switched off globally on 23.10.2026 during a context
  budget cleanup. Project scope keeps it available here without reloading it
  into every unrelated session.
- Scaffolded Rayfin 2.0.1 in place with `rayfin init . --project-name ghost-rows
  --template blankapp --services auth,data,functions --auth-methods fabric
  --dialect mssql --workspace-id f4fb8f64...`.
- Applied the functions pack with `npm run pack:add -- functions`, which seeds a
  `helloWorld` function in `packages/functions/src/function_app.ts`. That covers
  step 3 of section 14, so no test function had to be written by hand.
- Passed all local gates: `validate:functions` (1 authored, 1 generated, 0 unsafe
  casts), `typecheck`, `build`.
- Previewed with `rayfin up -n`, got Anco's confirmation of the target workspace,
  then deployed with `rayfin up --json`.

**Deployment result**

| Field | Value |
| --- | --- |
| Workspace | FabricAppsPlayground, `f4fb8f64-1315-4a9d-ab37-9b4f1f2dc533` |
| Region | West Europe |
| Item | `ghost-rows` (AppBackend), `763b6bea-9274-4291-9783-f4116c802504` |
| SQL database | `ghost-rows`, `43f84b9d-e6d2-4067-98c3-48428b8b0624` |
| Static app | https://green-glade-5db0594aa0-westeurope.webapp.fabricapps.net |
| Components | runtime, data, staticHosting, functions all `success` |

**M0 gate status**

| Gate | Result |
| --- | --- |
| Functions run in our region | Partly met. Functions deployed successfully in West Europe. Execution from a client is not yet proven, because Rayfin has no CLI invoke for functions and they are called through the typed client. Needs browser validation. |
| Fabric IQ connector answers one test question | Blocked, not failed. `fabriciqmcp` is a supported connector type in 2.0.1, so the capability exists. But `connector search` returns zero Fabric IQ items and zero semantic models across all workspaces this identity can see, so there is nothing to connect to until M1 builds the semantic model. |
| Anonymous access confirmed, or fallback decided | Open. Not yet tested. Settling it means either a tenant admin checking "Enable anonymous data access for Fabric Apps (Preview)", or deploying a probe entity with `@anonymous()` and seeing whether apply returns HTTP 403 `ANONYMOUS_DATA_ACCESS_BLOCKED_BY_TENANT_ADMIN`. |

**Where Anco corrected the agent**

- Anco stopped the agent reading the Obsidian vault handover and redirected it to
  the project `HANDOVER.md` in this folder. The vault handover is a separate
  system and does not describe this project.
- Anco confirmed FabricAppsPlayground as the deploy target before the remote write.

**Problems found, and the workarounds**

1. **`@microsoft/rayfin` does not exist on npm.** Section 4 lists
   `npm create @microsoft/rayfin@latest`. That form works only because npm maps
   `create X` to `create-X`. The real packages are `@microsoft/create-rayfin` and
   `@microsoft/rayfin-cli`, both at 2.0.1. A direct `npm view @microsoft/rayfin`
   returns 404.
2. **A stray `cd` moved the working directory into the plugin cache**, and the
   first scaffold attempt targeted it. `rayfin init` refused because the target
   was not empty and `--overwrite` defaults to false. That default prevented a
   scaffold over the plugin cache. Later runs pass the target explicitly.
3. **Scaffolding in place needs `--overwrite`** when the folder already holds
   files. The three markdown files were backed up and verified by SHA256 before
   and after. All three were untouched.
4. **`npx rayfin functions init` must not be used in this template.** The
   functions-capability skill states it writes to the legacy `rayfin/functions`
   path instead of the configured `packages/functions`, creating a second
   functions project with stale types. Use `npm run pack:add -- functions`.
5. **`rayfin connector search` requires `--type` and a workspace scope.** A bare
   call fails with a usage error. `rayfin connector types` lists the five
   supported types.
6. **Section 4 overstates `count`.** It says count works only on numeric columns.
   The installed `known-limitations.md` says `count()` is not available on the
   fluent GraphQL client at all; select minimal fields and use `results.length`.
7. **Section 13's repo structure does not match what Rayfin scaffolds.** Real
   layout is `rayfin/rayfin.yml` plus `packages/data`, `packages/frontend` and
   `packages/functions`, not `app/`, `entities/` and `functions/` at the root.
8. **Version pin conflict, unresolved.** Section 4 says pin all
   `@microsoft/rayfin-*` to `2.0.x`. The template writes `^2.0.1`, which allows
   2.1 and 2.2. `AGENTS.md` separately forbids changing a version pinned by the
   template or a pack. Left as the template wrote it and raised with Anco. The
   lockfile pins exact versions, so the risk is limited to a fresh install.
9. **The standing `rayfin up status` SQL database bug could not be tested.** The
   vault records that 1.x showed the oldest database in the workspace rather than
   the item's own. Here `up status` named the right database, but the workspace
   now holds only one, so this is not a reproduction. The note stays untested.

**State at end of session**

M0 is deployed and healthy, with two gate items still open. Next: prove function
execution through the client, and settle the anonymous access question, which
decides whether public mode works at all for judges.

---

## 25.11.2026 - M0 Spike, anonymous data access settled

**Agent:** Claude Code (Opus 5)

**The question**

Does this tenant allow anonymous data access? Public mode, and therefore the
judge-facing half of the whole architecture, depends on it.

**How it was answered**

Rather than a throwaway probe entity, the test used `Case`, which section 5.2 of
the handover already specifies as "read for all". That way the test is work we
needed anyway, and a 403 would have created no table to clean up.

1. Applied the data-modeling pack, which is the documented way to wire entity
   registration.
2. Wrote `packages/data/src/Case.ts` carrying `@anonymous('read')` and
   `@authenticated('read')`. No client writes at all: cases are seeded server
   side later, per rules 1 and 2.
3. Replaced the pack's starter `Item` entity rather than leaving it. `Item` had
   never been applied, because the first deploy ran with an empty schema, so
   removing it dropped no table and needed no `--force`.
4. Typechecked, then deployed with `rayfin up --json`.
5. Confirmed the generated DAB config really carried the role, not just our
   source: `rayfin/.temp/dab-config.json` shows `Case` with
   `role: anonymous, actions: ['read']`.
6. Ran `scripts/verify-anonymous.mjs`, which builds a client that never signs in
   and queries `Case`.

**Result: anonymous data access is ALLOWED on this tenant.**

The schema applied with no 403, and an unauthenticated POST to
`.../BaaSService/graphql` returned HTTP success with an empty array. Not 401,
not 403. The tenant setting "Enable anonymous data access for Fabric Apps
(Preview)" is therefore on for this app owner, and public mode is viable.

**What this does not prove.** The table holds no rows yet, so the test proves the
request was authorized, not that rows are visible to an anonymous caller. Row
visibility needs a seeded `Case`, and nothing can write one until the function
write path exists in M3. Treat the architecture as unblocked but confirm row
visibility once the first case is seeded.

**Where Anco corrected the agent**

- Anco settled the version pin conflict from the previous entry: the template
  wrote `^2.0.1` and that is accepted. Item 8 of the previous entry is closed,
  and section 4's "pin to 2.0.x" is superseded for this repo.

**Problems found, and the workarounds**

10. **`rayfin init --services functions` scaffolds the legacy functions path.**
    The functions-capability skill warns that `npx rayfin functions init` creates
    a second functions project at `rayfin/functions`. Passing `--services
    functions` to `rayfin init` does the same thing, which the skill does not
    mention. `DEFAULT_FUNCTIONS_PATH` in `@microsoft/rayfin-tools-common` is
    `rayfin/functions`, and the functions pack later repoints
    `services.functions.path` to `packages/functions`.
    Result: `rayfin/functions/` exists with its own `function_app.ts` and a stale
    `types.ts`, orphaned. Nothing references it. `rayfin.yml`, the root
    `tsconfig.json` and the build all use `packages/functions`, which is what
    deployed. It is a trap for a future session, not a live fault. Left in place
    for now because this repo has no git and a delete would have no undo.
11. **The Git Bash tool fails intermittently** with
    `fatal error - add_item ... errno 1` on this machine, roughly one call in
    three. PowerShell and the dedicated file tools are unaffected. A `cd` that
    fails this way leaves the working directory where it was, which is how the
    plugin cache incident in the previous entry started. Prefer absolute paths.

**State at end of session**

Deployed and healthy. `Case` is live with anonymous read proven. One M0 gate item
remains: function execution from a client is still unproven.

Repo still has no git. That is now the largest process risk: the agent log is a
contest deliverable and there is no history behind it.

---

## 25.11.2026 - Version control, and a blocker in the public mode design

**Agent:** Claude Code (Opus 5)

**What the agent built**

- `git init` on branch `main`, local only, no remote. Two commits: the M0
  baseline (194 files, no secrets staged), then the removal of the orphaned
  `rayfin/functions` project from finding 10. Typecheck and the functions
  contract validator both pass without it.
- Checked the template `.gitignore` before the first commit. It already excludes
  `rayfin/.env*`, `rayfin/.deployments.json`, `.env.local`, `*.local`,
  `rayfin/.temp/` and `packages/functions/local.settings.json`. Nothing
  sensitive was staged.
- `scripts/verify-function.mjs` and `scripts/verify-function-authed.mjs`, to
  settle the last M0 gate.

**Blocker found: anonymous callers cannot invoke functions.**

This is the important result of the session and it contradicts the architecture
in section 3 of the handover.

| Caller | Result |
| --- | --- |
| Anonymous, publishable key only | HTTP 403, "You don't have access to run this function. Ask the app owner for access." |
| Delegated Entra token via `suppliedToken`, Power BI audience | HTTP 401 |
| Delegated Entra token via `suppliedToken`, Fabric API audience | HTTP 401 |

What this means. Rayfin 2.0.1 gives the **data API** an explicit anonymous opt in
through `@anonymous()` plus the tenant setting, and that works here. **Functions
have no equivalent.** `FunctionsAuthType` in
`@microsoft/rayfin-tools-common` is the single value `'application'`, and that
governs the function's outbound identity to external resources, not who may call
it. There is no documented anonymous invoke path, and `rayfin docs search`
returns nothing on one.

Section 3 defines public mode as: anonymous judge asks a question, function `ask`
calls the LLM, the function runs the parameterized query. The middle step is
refused for anonymous callers, so public mode does not work as written.

The 403 and 401 differ in a useful way. 403 means the request was understood and
the caller was recognised as having no access. 401 means the token itself was
rejected. So the anonymous path is not merely unauthenticated, it is
unauthorised, which points at item level Fabric permissions on the app.

**What is still unproven.** Whether a properly signed in Fabric user can invoke
the function. The two `suppliedToken` attempts do not settle it, because
`services.auth.fabric.externalEntraExchange` requires a raw Entra token to be
*exchanged* for a Rayfin session through the brokered endpoints, which is what
`ensureSignedInWithFabric` does in a browser. A raw bearer token is not a Rayfin
token. Settling this needs browser validation, which this session had no tooling
for. Do not record the M0 function gate as met until that runs.

**Where Anco corrected the agent**

- Anco confirmed there is no remote repository, so git stays local for now.

**Problems found, and the workarounds**

12. **`suppliedToken` does not accept a raw delegated Entra token.** It expects a
    Rayfin token. Minting one with `az account get-access-token` returns 401 for
    both the Power BI and the Fabric API audience. Use the browser Fabric SSO
    exchange, or treat server side invocation as unsupported from a plain Node
    script.

**State at end of session**

Two commits on `main`. Deployed app healthy, `Case` live, anonymous data read
proven, anonymous function invocation proven impossible.

The open decision is Anco's and it is not a small one: public mode as designed in
section 3 cannot work, so either judges sign in, or the entry falls back to
section 12's screenshots and video, or the question path is redesigned so it does
not need a function. Do not start M1 data work before this is settled, because
the answer changes what the data has to support.

---

## 25.11.2026 - Scope settled: video submission, one question path

**Agent:** Claude Code (Opus 5)

**Anco's decisions**

1. **Submit as screenshots plus a video, not a public link.** Section 2 allows
   it. Section 12's fallback becomes the plan.
2. **Collapse to the `ask` function path.** Tenant mode, `askTenant` and the
   Fabric IQ connector drop out of scope, kept only as a stretch goal.

Reasoning recorded for the write up: Fabric IQ could not be tested at all,
because no semantic model exists until M1, and the allow list is what lets the UI
show the exact query behind each answer. The cheaper option is also the better
data story, so there was no trade to make.

**What the agent changed**

- Added section 0, Amendments, to `HANDOVER.md`. The original text is untouched
  on purpose: the write up wants the plan next to what we learned. The amendment
  block states what it supersedes and wins on conflict.
- Narrowed `Case` from `@anonymous('read')` plus `@authenticated('read')` to
  `@authenticated('read')` alone. Anonymous data read works on this tenant and
  was dropped anyway, because nothing needs it and access nobody uses is still
  access. Deployed and confirmed: `verify-anonymous.mjs` now reports
  "The current user is not authorized to access this resource."
- Recorded in `CLAUDE.md` that session identity is now `claims.sub`, which
  closes the open point in section 5.2. The hand rolled random session token was
  only ever needed for anonymous players.

**A methodological note worth keeping**

The permission narrowing retroactively validated the earlier anonymous test. On
25.11.2026 an anonymous read returned an empty array, which could have meant
either "authorized, no rows" or a silent denial. After narrowing, the same call
returns a visible authorization error instead. The two outcomes look different,
so the earlier empty array really was an authorized read.

**Problems found, and the workarounds**

13. **DAB reports authorization failures inside the GraphQL body, with HTTP
    200.** The transport log line still reads `succeeded`. Any error handling
    around the data client has to inspect the GraphQL `errors` payload rather
    than trusting the HTTP status, or a refused read will look like an empty
    result.
14. **The template `.gitignore` has a typo, so a generated artifact gets
    committed.** It lists `packages/functions/deploymentdata.json`, but the
    build writes `packages/functions/deploymetadata.json`. The file holds no
    secrets, only the function signature and its source, but it is rewritten on
    every build. Added the correct pattern beside the template's.

**A detail worth keeping for the write up**

`deploymetadata.json` shows the generated Azure Functions httpTrigger carries
`"authLevel": "anonymous"`. So the 403 an anonymous caller gets does not come
from the Functions host, which would happily accept the call. It comes from the
Rayfin and Fabric gateway in front of it. That matches the wording of the error,
"ask the app owner for access", and points at item level Fabric permissions as
the thing being enforced.

**State at end of session**

Deployed and healthy. Scope is settled and materially smaller than the original
plan. `Case` is authenticated read only.

**The critical unknown has moved, and it is now the whole game.** Nobody has
proven that a signed in user can invoke a function here. That was a minor gap
while two modes were planned. Now every question in the game goes through `ask`,
so if authenticated invocation also fails there is no game. Settle it with
browser validation before M1 builds data for it.

---

## 25.11.2026 - M0 complete

**Agent:** Claude Code (Opus 5)

**What the agent built**

- `packages/frontend/src/SpikeChecks.tsx`, two diagnostics behind the existing
  auth gate, replacing the starter welcome view. Deliberately plain and labelled
  as a spike, because the visual direction is M4 work and should not be invented
  as a side effect of a diagnostic. Uses the project's design tokens rather than
  hardcoded styles so it will not fight the real theme later.
- Updated the five template tests that asserted the welcome heading. The `Root`
  auth gate assertions were preserved exactly as written, because they cover
  protected content staying hidden until authenticated and failing closed on bad
  configuration. Only the heading name changed. `App.spec` now supplies an auth
  context, since the view reads the session.

**Result: both checks pass.** Anco ran them against the deployed app.

| Check | Result |
| --- | --- |
| Function invocation, signed in | Pass |
| Authenticated read of `Case` | Pass |

This settles the last open gate. A signed in user can invoke a Rayfin function
on this tenant, so the `ask` path is viable and the game has a question path.
Combined with the earlier anonymous 403, the picture is complete: **function
invocation here requires an authenticated caller, and works for one.**

**M0 gate status, final**

| Gate | Result |
| --- | --- |
| Functions run in our region | **Met.** Deployed in West Europe and proven to execute from a signed in browser session. |
| Fabric IQ connector answers one test question | **Out of scope.** Dropped with tenant mode on 25.11.2026. `fabriciqmcp` exists in 2.0.1 and was never the blocker; having no semantic model was. |
| Anonymous access confirmed, or fallback decided | **Met.** Anonymous data read works, anonymous function invocation does not, and the fallback is decided: screenshots plus video. |

M0 is complete, four days ahead of its 26.11.2026 target.

**State at end of session**

Deployed, healthy, and every M0 question answered. Seven commits on `main`.
`Case` is the only entity. The app shows spike checks, which M4 replaces.

Next is M1, but its shape changed when tenant mode was dropped. The semantic
model was only ever needed for Fabric IQ, so it leaves M1 with it. See the open
question at the end of this entry before starting.

**Open question for M1**

Section 6 generates the ledger in a Fabric notebook into Lakehouse tables, and
section 3 then queries "the ledger copy in the app database". With Fabric IQ
gone, nothing consumes the Lakehouse, so the notebook and the Lakehouse may be a
hop with no destination. The ledger has to reach the app SQL database either
way, because that is what `ask` queries. Settle the loading route before
writing the generator.

**Resolved the same day: the question was moot.** Fabric IQ came back, so the
Lakehouse has a consumer again and section 6 stands as written. See the next
entry.

---

## 25.11.2026 - Fabric IQ reinstated, and a reversal worth recording

**Agent:** Claude Code (Opus 5)

**What happened**

Anco asked why Fabric IQ had been dropped. On re-examination the agent's own
argument did not hold up, and the decision was reversed.

**The flawed argument.** The agent had recommended dropping Fabric IQ partly
because it was "unproven here and cannot be tested until a semantic model
exists". That is circular. The only reason no semantic model existed was that M1
had not run. A sequencing fact was presented as a risk about the technology, and
it made the recommendation look better supported than it was.

**The point the agent missed entirely.** The two modes in section 3 were never
about capability, they were about audience. Public mode existed solely because
judges were outside the tenant and the Fabric IQ connector runs as the signed in
user. Once anonymous play was dropped, the justification for public mode
disappeared, and tenant mode was arguably the natural survivor. The agent
recommended keeping the other one without noticing.

**What was decided instead**

Both paths, with distinct jobs, rather than two modes answering the same
questions:

| Path | Cost | Job |
| --- | --- | --- |
| `ask`, LLM picks an allow listed template | 1 question | The ordinary question. UI shows evidence rows and the exact query. |
| Fabric IQ, "consult the analyst" | 2 questions | Open language question against the semantic model. |

This keeps the two objections that did survive scrutiny. The budget stays
enforced on the server, because the function charges the cost before calling
Fabric IQ, so rule 2 holds. And the allow list keeps control of "how we know"
for ordinary questions, so the verification loop the game teaches stays intact.
Fabric IQ becomes a game mechanic with a price rather than a second UI, and it
appears during play rather than as an epilogue.

**Consequences**

- Section 6's notebook, the Lakehouse and the semantic model are all back in
  scope. Section 3 was right that the ledger lives in two places: the Lakehouse
  feeds the semantic model, the app database copy feeds the templates.
- `askTenant` changes meaning. It is the consult move now, and it must charge 2
  questions on the server before the Fabric IQ call.
- Schedule risk is real and was stated plainly to Anco: a notebook, a Lakehouse,
  a semantic model, a connector and a second UI path all return to the critical
  path, with 19 days to 14.12. Affordable because M0 landed four days early, but
  M4 is now the likeliest squeeze.

---

## 26.11.2026 - M1, the synthetic ledger generator

**Agent:** Claude Code (Opus 5)

**What the agent built**

`notebooks/ghost_rows/`, a pure Python generator with no Spark or Fabric
import, so the whole thing and its tests run on a laptop. The Fabric notebook
becomes a thin wrapper rather than the place the logic lives, which is what
makes section 6's "write tests that prove each pattern can be found" possible
at all.

- `ledger.py`, constants, the dataclasses and `generate_case(seed)`.
- `builder.py`, row generation and the four pattern planters.
- `queries.py`, reference implementations of the allow-listed templates from
  section 7. The real ones will be parameterized T-SQL in M3; these exist so
  the patterns can be proven findable before any SQL is written. **They must be
  kept in step with the T-SQL, and the tests are what will catch the drift.**
- `tests/test_ledger.py`, 68 tests across three seeds.

Output on seed 42: 16,259 invoices, inside section 5.1's 15,000 to 25,000
range, generated in 3.5 seconds.

**The design decision that makes the game fair**

Section 6 asks for two things that pull against each other: every pattern must
be findable by one template, and the culprit must not be findable from one
question. Both hold because **each pattern is carried by two vendors**, one
fraudulent and one with an innocent explanation. The template finds the
pattern; it cannot tell the twins apart. Only the corroborating link, the
approver who benefits, separates them. Each innocent twin has a written
explanation ready for the debrief, for example a sole trader who is also on the
payroll, or an emergency supplier whose purchase orders were raised
retrospectively.

**A defect the first test suite did not catch**

The first 53 tests passed immediately, which was suspicious. They measured
recall and ignored precision. A check of what the templates actually returned
showed two of them were useless as game mechanics:

| Template | Before | After |
| --- | --- | --- |
| `invoices_near_limit` (SPLIT) | 171 vendors, 169 innocent | 2 vendors, 0 innocent |
| `vendors_failing_benford` | 81 vendors, 79 innocent | 4 vendors, 0 to 1 innocent |
| `iban_matches` | 2 vendors, 0 innocent | unchanged |
| `vendors_without_po` | 2 vendors, 0 innocent | unchanged |

Two separate causes:

1. **SPLIT had no minimum count.** A single invoice brushing an approval limit
   was enough to qualify, and with five limit tiers that happens constantly.
   Measured separation: an honest vendor and approver pair reaches 3 near-limit
   invoices at most, a planted one reaches 38. Requiring 5 fixed it outright.
2. **Benford used the largest digit gap**, which does not know how many
   invoices it was measured on. A vendor with 40 invoices deviates 0.21 through
   pure sampling noise, against 0.26 for a vendor actually fabricating figures.
   Replaced with a chi-square statistic, which scales with sample size. The two
   populations then separate by an order of magnitude rather than overlapping.

The tests now assert precision, so neither can regress silently.

**Two findings worth keeping**

1. **An emergent cross signal, kept on purpose.** Invoices pinned at 92 to 99.9
   percent of one fixed approval limit have clustered leading digits, so a
   splitting vendor genuinely fails a Benford test. A player who runs the digit
   test finds the fabricators and the splitters together. That is a real
   forensic accounting result, not a quirk, and there is now a test asserting
   it stays true.
2. **One honest vendor fails the digit test on seed 2026.** 42 invoices,
   chi-square 45.8, against 124 and up for the planted ones. This was kept
   rather than tuned away. Structural tests (shared IBAN, missing purchase
   order, clustering under a limit) have no error rate and must return nothing
   innocent; a statistical test has one by definition. A vendor that looks
   anomalous until you check its purchase orders, approvers and bank account is
   the exact work the game teaches, and it is why no single question can name
   the culprit. The test suite now distinguishes structural from statistical
   templates and bounds the latter at 2.

**Determinism**

`Faker` is pinned exactly in `notebooks/requirements.txt`. Its name and company
generators change between releases, so an unpinned Faker would silently change
every name in a case that is meant to be reproducible. numpy's `default_rng`
(PCG64) is stable across versions, so that pin is an ordinary lower bound.
`test_same_seed_is_reproducible` compares every frame cell by cell.

**State at end of session**

Generator complete and tested. Still to do for M1: the Fabric notebook wrapper,
the Lakehouse tables, the semantic model that Fabric IQ reads, and the app
database copy. None of those can be finished without creating items in the
Fabric workspace, which needs Anco's go ahead.

---

## 26.11.2026 - M1 provisioning: Lakehouse and generator notebook live

**Agent:** Claude Code (Opus 5)

Anco approved provisioning. Everything below was created through the Fabric REST
API against FabricAppsPlayground.

**What exists now**

| Item | Type | Id |
| --- | --- | --- |
| `ghost_rows_ledger` | Lakehouse | `5deae0ff-8f1e-47d0-9a51-34407ba17731` |
| `ghost_rows_ledger` | SQLEndpoint (auto) | `42697227-8362-4496-a670-5ee1cbd22caf` |
| `ghost_rows_generate_ledger` | Notebook | `bdfe1869-b2af-4d2a-b1fe-1c918838afa4` |

Verified row counts through the SQL endpoint, matching the local generation
exactly: Department 8, Employee 120, Vendor 400, PurchaseOrder 14,152, Invoice
16,336, Approval 16,336, Payment 15,739, CaseSolution 1.

**The notebook is generated, not hand written**

`build_notebook.py` inlines the tested package into an `.ipynb`, because Fabric
cannot import a local package and a hand maintained copy would drift from the
one the tests run. `test_notebook_has_not_drifted_from_the_package` executes the
inlined source and compares the result, so editing the package without
rebuilding fails the suite rather than shipping a different game.

**First run failed. Faker was the cause, and removing it was the right fix
anyway.**

The first job failed in 18 seconds with `System_Cancelled_Session_Statements_Failed`.
Spark Advisor returned nothing, the driver stderr held only infrastructure
noise, and the Livy log was clean, so the statement error was never recovered
directly. The suspect was the `%pip install faker==37.1.0` cell.

Rather than probe it, Faker was removed outright, because that fix stood on its
own merits: the previous entry had already flagged that Faker's generators
change between releases, so "the same seed gives the same data" held only for
one pinned version. Names now come from `ghost_rows/names.py`, lists held in the
repository. The generator depends on nothing beyond numpy and pandas, both
present in every Fabric runtime, so there is no install step at all.

The rerun completed in 1 minute 41 seconds, which confirms the diagnosis after
the fact.

Quality check on the replacement: 120 unique employee names and 400 unique
company names per case, all Dutch, no collisions.

**Deviation from the spec, recorded deliberately.** Section 6 says "Use Python
with numpy and Faker (Dutch locale nl_NL)" and "All names are Faker output".
That is no longer true. The intent behind it, realistic Dutch names that belong
to nobody real, is met. The letter of it is not.

**Pattern survives into the Lakehouse**

The `iban_matches` template, written as real T-SQL against the SQL endpoint,
returns exactly two vendors: the fraud and its innocent twin. The pattern is
findable and the culprit still is not nameable from it. That is the first draft
of an M3 allow-listed template and it works against live data.

**Problems found, and the workarounds**

15. **`az rest` on Windows truncates URLs at `&`.** `az` is a batch file, so cmd
    re-parses the command line and treats `&` in a query string as a command
    separator. The URL is cut before `--resource` ever arrives, and the call
    fails with a misleading `Unauthorized` rather than a parse error. Cost
    several wrong turns while diagnosing the notebook failure. Use
    `Invoke-WebRequest` with an explicit bearer token for any Fabric URL
    carrying a query string.
16. **`Invoke-WebRequest` returns binary bodies as a byte array.** Writing
    `.Content` straight to a file produced 1.4 MB of space separated decimal
    byte values rather than a log. Use `-OutFile`.
17. **`updateDefinition?updateMetadata=True` requires a `.platform` part**, and
    returns HTTP 400 `"UpdateMetadata is true but .platform file was not
    provided"` without one. Drop the flag when only the content changes; a
    notebook's lakehouse attachment lives inside the `.ipynb` anyway.
18. **The Lakehouse SQL endpoint does not see new Delta tables immediately.**
    `INFORMATION_SCHEMA.TABLES` returned only system tables after a successful
    write. `POST /workspaces/{ws}/sqlEndpoints/{id}/refreshMetadata` syncs them
    on demand and reports per table status. This will matter again for the
    semantic model and for the app database copy.

**Benford floor retuned, with measurements**

Removing Faker shifted the RNG draw order, which changed which approval limits
the splitting vendors drew, and one test failed. The cause was not the change
itself: a SPLIT carrier with 26 invoices, **every one of them beginning with a
9**, chi-square 542, was being excluded by the `min_invoices=30` floor. Measured
across five seeds, floors of 25 and 30 produce the same number of false
positives while 30 misses that carrier, so the floor moved to 25. Strictly
better, not a trade.

**State at end of session**

M1 is two thirds done. The generator runs in Fabric and the Lakehouse holds a
verified, queryable ledger. Still open: the semantic model for Fabric IQ, and
the app database copy the allow-listed templates will query.

---

## 26.11.2026 - M1: the Direct Lake semantic model

**Agent:** Claude Code (Opus 5)

**What Fabric IQ actually needs, which was not what was assumed**

The `fabriciqmcp` connector is **itemless**. It takes no workspace, item,
profile or semantic-model companion, which is why `connector search` returned
zero all along and why the earlier M0 note that Fabric IQ was "blocked by having
no semantic model" was only half right. The connector itself needs nothing.

What does need a semantic model is the question. `assistant.ask(artifactId, ...)`
passes `artifactId` to an `AskPowerBI` tool, and that has to be a real Power BI
artifact GUID. So the model is required, just not where it was expected.

Source: `@microsoft/rayfin-connector-fabric-iq-mcp@2.0.1`, installed and read
through its `rayfinDocs`, as the capability router instructs.

**What exists now**

| Item | Id |
| --- | --- |
| `ghost_rows_ledger_model` (SemanticModel, Direct Lake) | `4d6e72a8-366e-4600-aa37-70ce027f9230` |

Generated by `semantic-model/build_model.py` from a declarative schema, for the
same reason the notebook is generated: eleven TMDL files are not worth hand
maintaining, and the schema should be stated once.

Seven tables, friendly names throughout (`Vendor Name`, not `name`), a
description on every table, column and measure, and fourteen measures. The
descriptions are not decoration: Fabric IQ reads a natural language question
against this metadata, so `Approval Limit EUR` carrying "invoices that sit just
under it are worth a second look" is part of making the game answerable.

**`casesolution` is not in the model.** It holds the answer. Rule 1 says it
never reaches a client and a semantic model is a client surface, so it is absent
rather than hidden.

**Tier 1 was unavailable.** The skill prefers the `powerbi-modeling-mcp` server
for authoring; it failed to connect at session start with
`FeatureNotAvailable` (HTTP 403). This took the Tier 2 path: author TMDL,
deploy through the Fabric Items API.

**Three failures, each a real lesson**

19. **`///` descriptions are not accepted on every TMDL object.** Putting one
    above a `relationship` and above an `expression` made the whole model fail
    to import with `Workload_FailedToParseFile`: "Property 'description' is
    unknown and is not expected in the situation it appears." Tables, columns
    and measures accept them; those two do not. Note that the skill's own
    `tmdl-guidelines.md` shows a `///` above a relationship, so the
    documentation is wrong on this point.
20. **`schemaName: dbo` breaks Direct Lake on a Lakehouse without schemas.**
    Deployment succeeded, then every DAX query failed with "Failed to resolve
    name 'Payment'", and the refresh failed with "one or multiple source tables
    either do not exist or access was denied". The `dbo` visible through the
    SQL endpoint is that endpoint's projection, not the OneLake layout, and
    this Lakehouse was created without schema support. Omit `schemaName`
    entirely. The misleading part is that creation reports success: only the
    refresh tells the truth.
21. **A Direct Lake model answers nothing until it is refreshed.** Creation
    succeeding is not enough; the tables resolve only after the first reframe.
    Always refresh, then query, before calling the model done.

**A modelling defect caught by validating rather than assuming**

The first working model returned the correct grand totals, and then returned
that same grand total for every single department. Measures were right, the
breakdown was meaningless.

Cause: filters travel from the one side to the many side.
`Department -> Employee -> Approval` flows, but `Approval -> Invoice` points the
wrong way, so the chain dies at Approval and Employee can never filter Invoice.
Every "by approver" and "by department" question would have silently returned
the grand total. Silently is the dangerous part: nothing errors.

Fix: `crossFilteringBehavior: bothDirections` on `Approval to Invoice`. Safe
here because the six active relationships form a spanning tree over the seven
tables, so there is exactly one path between any pair and making one edge
bidirectional creates no ambiguity. The three relationships that would have
closed a loop are declared `isActive: false` rather than dropped, so they stay
available to `USERELATIONSHIP`.

**Validated against live data**

| Check | Result |
| --- | --- |
| Totals | 16,336 invoices, EUR 47,208,855.74, 400 vendors, 15,739 payments, 120 employees. Matches the Lakehouse exactly. |
| Spend by department | Eight distinct values, no longer the grand total repeated. |
| Top approvers by spend | Returns name, role, spend and approval count through three relationships. |
| Top vendors by spend | Correct. |

**State at end of session**

M1 needs only the app database copy. The Lakehouse, the generator notebook and
the semantic model are all live and verified.

Fabric IQ itself is still untested end to end. The connector can be declared and
the artifact now exists, but the docs warn that "authoring support does not
guarantee that the backend adapter is enabled in your Fabric environment", and
the `powerbi-modeling-mcp` server already failed on this tenant with
`FeatureNotAvailable`. That is a live risk to the consult-the-analyst move and
should be tested before M4 builds UI for it.

---

## 26.11.2026 - M1 complete: the app database copy

**Agent:** Claude Code (Opus 5)

**The decision that shapes this: a `ledger` schema, not `dbo`**

Rayfin owns `dbo`. It compares the live database against its own recorded
schema on every `rayfin up`, so hand-made tables sitting in `dbo` are at best
noise in a drift report and at worst a blocked deploy. The schema-drift skill
states plainly that objects outside `dbo` are outside discovery and repair scope
entirely, so a separate schema is the documented way to keep the two apart.

**Verified rather than assumed:** `rayfin up` was run after loading and returned
`status: success`, `data: success`, no warnings and no drift. The `ledger`
schema is genuinely invisible to Rayfin.

**The ledger tables are deliberately not Rayfin entities.** Two reasons, and the
second is the one that matters:

1. `ctx.sql` runs raw SQL as the app and bypasses entity policies, so `ask` can
   read them without them being exposed anywhere.
2. Every entity becomes a GraphQL type, and an entity with no permission
   decorator silently grants full CRUD to any signed-in user. The only way to
   make `CaseSolution` genuinely unreachable from a client is for it not to be
   an entity at all. Rule 1 is satisfied by construction rather than by
   configuration, which is the difference between a guarantee and a setting
   somebody can change.

Every table carries `case_id`, keyed `(case_id, <entity>_id)`, so more than one
case can live in the database at once. Seven indexes, each chosen for a specific
allow-listed template from section 7 rather than speculatively.

**Loaded and verified**

| Table | Rows |
| --- | --- |
| Department | 8 |
| Employee | 120 |
| Vendor | 400 |
| PurchaseOrder | 14,152 |
| Invoice | 16,336 |
| Approval | 16,336 |
| Payment | 15,739 |
| CaseSolution | 1 |

Every count matches the Lakehouse and the local generation exactly. The
`iban_matches` template run as T-SQL against the app database returns the same
two planted vendors it returns against the Lakehouse.

**Problems found, and the workarounds**

22. **`Connection Timeout` is not a valid ODBC connection string keyword**, and
    getting it wrong produces a misleading failure. The driver reported
    `TCP Provider: Timeout error [258]` and `Login timeout expired`, with
    `Invalid connection string attribute` buried in the middle, which reads like
    a firewall problem. TCP 1433 was reachable the whole time and sqlcmd
    connected fine with `--authentication-method ActiveDirectoryAzCli`. Removing
    the keyword and using pyodbc's own `timeout` argument fixed it immediately.
23. **`sqlcmd` names the Azure CLI auth method `ActiveDirectoryAzCli`**, not
    `ActiveDirectoryAzureCli`. The error message lists every accepted value,
    which is how it was found.
24. **A Python f-string quoting bug nearly shipped broken DDL.** Writing
    `f'EXEC(''CREATE SCHEMA {SCHEMA}'')'` does not produce
    `EXEC('CREATE SCHEMA ledger')`; Python reads it as three adjacent literals
    and concatenates them into `EXEC(CREATE SCHEMA ledger)`. Caught by reading
    the code rather than by a test, because the statement only runs on a
    database that does not yet have the schema.

**M1 gate status: met**

| Deliverable | State |
| --- | --- |
| Generator notebook | Live, runs in Fabric in 1m41s |
| Lakehouse tables | 8 Delta tables, verified through the SQL endpoint |
| Semantic model | Direct Lake, validated with live DAX |
| App database copy | Loaded into the `ledger` schema, counts verified |
| Same seed gives same data | `test_same_seed_is_reproducible`, compares every frame cell by cell |
| All pattern tests pass | 69 tests across three seeds |

M1 is complete, three days ahead of its 29.11.2026 target.

---

## 26.11.2026 - Fabric IQ fails with HTTP 401, and why that is not a code problem

**Agent:** Claude Code (Opus 5)

Connector wired per its version-matched guide, deployed, and run from the
browser by Anco. Result: `Fabric IQ MCP connector invocation failed (HTTP 401)`.
The check calls `listTools()` before `ask()` on purpose, so the failure is at
discovery, which means the endpoint rejected the token rather than the question
failing against the artifact.

**What was ruled out, with evidence rather than assumption**

| Hypothesis | Verdict |
| --- | --- |
| Capacity SKU too small | **Wrong.** The agent assumed F64 from memory. Microsoft Learn says F2 or higher suffices; this capacity is F4. |
| Wrong region | **Wrong.** Fabric IQ needs a home region supporting all Fabric workloads. West Europe qualifies and is inside the EU data boundary where the service is deployed. |
| Semantic model not reachable | **Wrong.** The same model answers DAX through `executeQueries` as the same user. |
| CLI reproduction | **Not possible.** `rayfin connector invoke` uses a private `__private/connectors/.../invoke` route that returns 404 `ENDPOINT_NOT_FOUND` for this connector type, and `--transport deployed` needs an app-session token `rayfin login` cannot mint. The browser is the only path. |

**The actual cause, per the Fabric IQ MCP documentation**

Authentication is delegated OAuth 2.0, and "All clients require the delegated
`Item.Read.All` and `Item.Execute.All` permissions from the Power BI Service
API." Its troubleshooting table lists exactly this symptom: authentication
fails when the token "is missing, expired, has the wrong audience, lacks
`Item.Read.All` or `Item.Execute.All` permissions, or requires approval under
the tenant consent policy."

Service-principal and application-only authentication are explicitly
unsupported, which closes the obvious workaround: a Rayfin function cannot call
Fabric IQ as the app identity, because `ctx.Tokens.*` is application auth. There
is no delegated path through a function either. The browser connector is the
only route, and it is the one returning 401.

**A mismatch worth knowing about, found while reading both sets of docs**

The two documents describe different toolsets.

| Source | Toolset |
| --- | --- |
| Microsoft Learn, Fabric IQ MCP | `DiscoverArtifacts`, `ResolveFabricItem`, `GetReportMetadata`, `GetSemanticModelSchema`, `ValueSearch`, `ExecuteQuery`. Learn states plainly that "Fabric IQ MCP doesn't expose a natural-language answering tool". |
| Rayfin connector | `ask(artifactId, messages)`, documented as passing `artifactId` as an **`AskPowerBI`** tool argument. |

`AskPowerBI` is not in Learn's tool list. The reason is in the Rayfin connector
docs: every request carries the fixed header
`X-Variants: Fabric.Routing.M365.V1,Fabric.DisableMsitRedirect`, while Learn
documents the current public contract as `Fabric.Routing.FabricIQ.V2`. So the
Rayfin connector targets the **Microsoft 365 Copilot routing variant** of Fabric
IQ, not the generally available Fabric IQ toolset.

That matters twice over. The M365 variant's own documentation ties available
capability to each user's **Microsoft Copilot licence**, and the related tenant
setting "Users can access a standalone, cross-item Power BI Copilot experience
(preview)" is **disabled by default**. And the connector states that optional
headers "cannot override those defaults", so switching to the documented
`Fabric.Routing.FabricIQ.V2` toolset is not available to us.

**Why this cannot be fixed in code**

Every remaining lever is outside the repository: a delegated-permission consent
on the Power BI Service API, a tenant consent policy, a tenant setting, or a
Microsoft 365 Copilot licence. The agent is not a Fabric tenant admin either:
`GET /v1/admin/tenantsettings` returns `InsufficientScopes`, so the settings
cannot even be read to confirm which one is off.

**Recommendation recorded at the time**

Timebox it. M3 targets 05.12 and the submission is 14.12. Build the `ask`
function path now and keep `askTenant` behind a narrow interface so Fabric IQ
can slot in if the tenant unblocks. If it has not unblocked by M3, cut
consult-the-analyst and say so in the write up, which is a more honest result
than a mechanic that cannot be demonstrated.

### Correction, same day: the permissions diagnosis above was wrong

Anco checked the Entra sign-in logs and found **no failed sign-in events against
Power BI Service at all**. That negative result disproves the diagnosis rather
than supporting it: if the delegated scopes were the problem, there would be a
failed token request to show for it. There was none, so **no Power BI token was
ever requested**, and the call never reached Microsoft Entra.

The agent had recommended chasing `Item.Read.All` and `Item.Execute.All` with a
tenant admin. That advice was wrong and would have wasted an admin's time. It
came from reading Microsoft Learn's page for the **direct** Fabric IQ MCP
server, which is not what this app uses. The app goes through Rayfin's BaaS
connector adapter, and the failure happens before the part Learn describes.

**Where the 401 actually comes from.** The message text was traced to its
source, `rawInvoke.js` in the connector package:

```js
if (!response.ok) {
    throw new FabricIqMcpAdapterError(
        `Fabric IQ MCP connector invocation failed (HTTP ${response.status}).`);
}
```

The connector docs state that `FabricIqMcpAdapterError` is raised by "an outer
non-2xx BaaS response". So the 401 is **Rayfin's own connector invocation
endpoint rejecting the call**, not Fabric IQ. Everything downstream, including
the Entra token exchange and the Power BI scopes, never happens. The clean
sign-in log is exactly what that looks like.

**Why the adapter is the most likely cause.** The CLI connector guide documents
two categories and lists every type in each:

| Category | Types |
| --- | --- |
| A, GraphQL entity | `fabric-sqlanalytics`, `fabric-warehouse`, `fabric-sqldatabase` |
| B, function bridge | `fabric-semanticmodel`, `fabric-dataagent` (experimental), `eventhouse` (experimental) |

**`fabriciqmcp` is in neither**, and it is not mentioned anywhere in the
connector guide or the Category B contract page, even though `connector types`
offers it and `connector add` accepts it. The guide's pattern for the held types
is the giveaway: validation, deployment and invocation paths all keep working,
but "live use still requires the backend adapter". The connector's own package
doc says the same thing in its first paragraph: "Authoring support does not
guarantee that the backend adapter is enabled in your Fabric environment."

Supporting evidence from elsewhere in the session: the `powerbi-modeling-mcp`
server failed on this same tenant with `FeatureNotAvailable`.

**Conclusion: there is no lever here that Anco or an admin controls.** This is
not consent, not a tenant setting, not a licence and not a capacity SKU. The
Fabric IQ MCP backend adapter is not serving this environment. Nothing in the
repository is wrong, and nothing in the repository can fix it.

**Lesson for the write up.** The agent produced a confident, well-cited and
wrong diagnosis, and sent Anco to an admin with it. What broke the error was
Anco checking and reporting a **negative** result. A clean log looks like no
information and is often the most informative thing available: it eliminated an
entire branch. Worth saying in the write up, because it is the third time in
this build that the correction came from Anco pushing back rather than from the
agent checking itself.

**State**

Connector declared, deployed and wired; it is one working tenant setting away
from functioning, and nothing in the repository needs to change for it to start
working. The spike check stays in the app as the way to retest.

---

---

## 26.11.2026 - M2: the entity model

**Agent:** Claude Code (Opus 5)

**The problem that shaped the whole model**

Section 5.2 says Session, Question and Accusation are "write only through
functions". That looked impossible at first. A Rayfin function reaches the
database through `ctx.getDataClient()`, which keeps **the caller's** identity
and applies entity policies, and the guide states plainly that
`services.functions.auth.type: application` does not change that. So a function
writing a Session would hit exactly the same wall the browser does.

`ctx.sql` is the way through: it runs as the app and bypasses entity policies.
So the entities grant clients **read only**, with no create, update or delete
permission at all, and functions write them with raw SQL. The rule becomes
structural rather than a convention somebody has to honour.

**The model**

| Entity | Client permission | Why |
| --- | --- | --- |
| `Case` | `authenticated('read')` | Section 5.2's "read for all", now meaning all signed in players. |
| `Session` | `read` + owner policy | Holds `questions_left`, which is rule 2's budget. Server writes only. |
| `Question` | `read` + owner policy | Holds the template, parameters and evidence rows behind each answer. |
| `EvidenceCard` | `*` + owner policy | The player genuinely owns these. Pinning a card affects no budget and no verdict. |
| `CardLink` | `*` + owner policy | Same. Also the explicit join entity, because Rayfin has no many-to-many. |
| `Accusation` | `read` + owner policy | `correct` is derived against the solution. A client that could write this could declare itself correct. |
| `CaseSolution` | **not an entity** | Lives in the `ledger` schema. Unreachable by construction. |

`owner_id` is denormalised onto Question and Accusation deliberately: the row
level policy DSL compares fields on the row being read, so it cannot follow
`session_id` to another table to find the owner.

The `mode` field from section 5.2's Question was dropped. It distinguished
public from tenant mode, and both concepts are gone. An unused column is a lie
about the design.

**Verified, not asserted**

M2's gate is "schema apply succeeds; CaseSolution not reachable from the
client". Both halves were checked against the deployed app.

The generated DAB config exposes exactly six entities with the intended
permissions, and `CaseSolution` and all seven ledger tables are absent from it.
At the database level, `dbo` holds the six entity tables while `ledger` holds
all eight of its own, with row counts unchanged. That second check matters more
than it looks: it proves the schema separation survives a `rayfin up` that
applies a schema change, which is the operation most likely to disturb it.

**A guard that could not fail, caught by testing it**

Rule 1 is the project's first rule, so the boundary was made a compile-time
check rather than something to remember. The first version was:

```ts
const _ruleOneHolds: LeakedToTheBrowser[] = [];
```

It was tested by deliberately adding `CaseSolution` to the schema, and it
**passed**. An empty array is assignable to every array type, so the guard
compiled happily while an entity leaked. A guard that cannot fail is worse than
no guard, because it reads like protection.

Replaced with `type AssertNever<T extends never> = T`, and retested in both
directions: clean schema compiles, and a violation fails with
`Type '"CaseSolution"' does not satisfy the constraint 'never'`. The near miss
is the same shape as the pattern tests in M1 that passed on the first run while
measuring the wrong thing.

**Problems found, and the workarounds**

25. **The guide and the installed decorator disagree on optional text.** The
    guide says to declare nullable values as `description?: string | null`. The
    installed `@text({ optional: true })` signature rejects `| null`:
    `Type 'null' is not assignable to type 'string | undefined'`. The
    template's own starter entity uses the plain optional form. Follow the
    installed types.
26. **`rayfin up --gen-config-only` does not exist in 2.0.1**, though the
    in-project rayfin skill documents it for inspecting config before applying.
    `rayfin up db apply --help` lists no such flag either. Inspect
    `rayfin/.temp/dab-config.json` after a deploy instead.

**State**

M2 complete, five days ahead of its 01.12.2026 target. Deployed, schema
applied, no drift, 72 tests green. Next is M3: `newCase`, `ask` and `judge`,
with `askTenant` cut along with Fabric IQ.

---

---

## 26.11.2026 - M3: the game is playable

**Agent:** Claude Code (Opus 5)

**No API key was available, so the model's job was split rather than stubbed**

Section 3 gives a model two jobs: pick a template, then explain the rows. Both
now sit behind their own module, `planner.ts` and `narrate.ts`, with working
deterministic implementations. The Claude call is a drop-in at `plan()` and
`narrate()` when a key exists.

This is kept even after the key arrives. It makes the game playable with no
external dependency, and it is a real fallback if the model is unreachable
during the recorded demo. It is never presented as the model: the player is
shown which template answered them either way.

**The planner is treated as untrusted, exactly as the model will be.** Both go
through `validateChoice` before a parameter reaches the database, and a test
asserts the planner can never emit a choice that fails validation. That
contract is what makes swapping in the model a change of one function rather
than a change of trust boundary.

**M3's gates**

| Gate | How it is met |
| --- | --- |
| Budget enforced on server | One conditional `UPDATE` charges the question before any work, so two simultaneous questions cannot both pass. A read followed by a write would let them. |
| Invalid LLM output rejected | 58 tests, no network and no key. Unknown template ids, undeclared parameters, a smuggled `case_id`, SQL injection in identifiers, out-of-range numbers, malformed dates. |
| Full game playable without UI polish | Deployed. `Game.tsx` runs the loop: start, ask, see the evidence, accuse once. |

**One accusation per session is structural.** `judge` closes the session in the
same conditional update that authorises the accusation, so a second attempt
affects zero rows. It does not depend on the UI disabling a button.

`judge` performs the only read of `ledger.CaseSolution` anywhere in the app and
returns a boolean plus the method name, never the culprit. A wrong guess cannot
be turned into a right one by reading the response.

**A model detail that changed the design**

Thinking is deliberately left on for the eventual model call. The Claude API
reference records that on Opus 5 a thinking-disabled request can write a tool
call into its visible text instead of emitting a `tool_use` block: the turn
succeeds, the call never runs, and nothing errors. Since the entire function
depends on receiving a tool call, that failure would have been silent and
intermittent. Low effort keeps it cheap instead.

**Problems found, and the workarounds**

27. **Azure Functions Core Tools would not install via winget.** `winget
    install --id Microsoft.Azure.FunctionsCoreTools` downloaded, verified the
    hash, then failed with `0x8007029c`, "an assertion failure has occurred",
    and installed nothing. The npm distribution worked first time:
    `npm install -g azure-functions-core-tools@4 --unsafe-perm true`. Worth
    knowing because the Rayfin CLI prints only the winget command.
28. **`node --test test/` does not work on Node 24.** It resolves `test/` as a
    module and fails with `MODULE_NOT_FOUND`. Use a glob:
    `node --test "test/**/*.test.mjs"`.
29. **Type generation needs the local Functions host**, which needs the Core
    Tools. There is no standalone typegen command, and the skill forbids
    deploying to obtain types. `rayfin dev functions apply -y` regenerated them
    in 12 seconds once `func` existed.

**Two tests failed on the first run, and both were wrong, not the code**

`validateChoice` treats `null` as absent rather than malformed. That is
deliberate: optional parameters are declared `type: [x, "null"]` in the tool
schema, because `strict` requires every property to appear in `required`, so
`null` is exactly how a model says "not provided". The tests were corrected to
document the contract.

**The generated function contract did its job**

Removing `helloWorld` broke the frontend at compile time, because the generated
`AppFunctionsSchema` no longer contained it. That is the validator working as
designed, and it is why the spike check for function invocation is gone: the
game invokes three functions, so a separate hello button proves nothing.

**State**

Deployed and ready to play. 132 tests green: 74 frontend, 58 functions. The
Fabric IQ retest button is still there, so if the adapter is ever enabled,
consult-the-analyst returns without a code change.

---

---

## 26.11.2026 - M4: the five screens

**Agent:** Claude Code (Opus 5)

**Design direction**

Tone in one word: **forensic**. Signature detail: **the evidence table**.
Everything else gets out of its way.

* **Typography.** One family, three voices. IBM Plex Sans Condensed for
  headings, which reads like a label typed on a file tab; IBM Plex Sans for
  prose; IBM Plex Mono for every figure in the ledger. The mono is functional
  rather than decorative: players compare IBANs and amounts column by column,
  and proportional digits make that harder than it needs to be.
* **Colour.** Dark is the designed theme, as section 8 asks. Near-black with a
  blue cast, text in bone rather than white because white glares, and brass
  for anything the player can act on. The light theme is the same folder in
  daylight: paper, ink, a brass tab. Both are complete; neither is an
  afterthought.
* **Radius.** Effectively zero. Folders, index cards and ledger rules are
  rectangular, and a rounded corner reads as an app rather than a document.

**The five screens**

| Screen | What it does |
| --- | --- |
| Case file | Briefing, suspects, and the two limits stated before anything can be spent. |
| Interrogation | Ask, read the answer, open "How we know" for the template and the rows, pin as evidence. |
| Evidence board | Pinned cards and labelled connections between them. |
| Accusation | Who and how, with a confirmation that restates the choice in words. |
| Debrief | Verdict, and which lines of enquiry were never opened. |

**Decisions worth recording**

* **The budget is twelve marks, not a number.** Twelve is the whole game, and
  a bare counter is easy to ignore while twelve marks going out one at a time
  is not.
* **The accusation confirms in prose.** "You are accusing Marieke Jansen of
  split invoices. This ends the case." The server refuses a second attempt, so
  a misclicked dropdown would lose the case to the interface rather than to the
  ledger.
* **Rooms are local state, not routes.** A browser back button that appeared
  to undo a spent question would be a lie about what the server did.
* **The evidence board is a list of labelled connections, not a canvas.** A
  draggable canvas is a lot of code that works badly on a phone, and section
  12 names the board links as the first thing to cut. This is the honest small
  version.

**The debrief statistic that was cut rather than faked**

Section 8 asks the debrief to show "the questions that the best players
asked". There is no such data: nobody else has played this case. Inventing a
leaderboard would be a fabricated statistic in a game whose entire subject is
checking claims against evidence, so that part is cut, as section 12 permits.

What replaced it is derived from the player's own twelve questions: which of
the four lines of enquiry they opened, and which they never did. That is a
real answer to "where was I correct but incomplete", and it costs nothing to
be truthful about.

**Deviation from the template conventions, deliberately**

`AGENTS.md` asks for Radix primitives for interactive elements. Radix is not
installed, and this app needs buttons, a textarea, two selects and a radio
group, which native elements already do correctly and accessibly. Radix earns
its place on dialogs, menus and tabs with real keyboard semantics to get
wrong, and none of those appear here. Native elements with explicit
`focus-visible` rings were used instead.

**Lint caught a real problem, not a style nit**

Three `react-refresh/only-export-components` warnings: `ui.tsx` exported two
formatters alongside its components, and `Accusation.tsx` exported the method
list. Both break fast refresh. Split into `format.ts` and `methods.ts` rather
than silenced.

**State**

Deployed. 134 tests green, 76 frontend and 58 functions. Typecheck, lint and
build all clean.

M4's gate says "full flow works on desktop and mobile". The layout is built
mobile first and the evidence table scrolls inside its own container so a wide
ledger never breaks the page, but **that is a claim until someone looks at
it.** Browser validation on both widths is Anco's, per `app-validation`, and
the gate is not met until it runs.

---

**Gap to settle before M5, recorded now rather than discovered later**

The app database is keyed by `case_id` and can hold several cases. The Lakehouse
is not: the notebook writes with `mode: overwrite` and the Delta tables carry no
`case_id`, so generating a second case overwrites the first, and with it the
semantic model that Fabric IQ reads. M5 wants three seeded cases. Either the
notebook starts partitioning by `case_id` and the model filters on it, or each
case gets its own Lakehouse. This does not block M2 or M3.

---

## Lesson for the write up (running note)

The agent twice framed a recommendation more confidently than the evidence
supported, and both times the correction came from Anco pushing back rather than
from the agent checking itself. Worth saying out loud in the contest write up:
the useful part of working with an agent here was not the code it produced, it
was that every claim it made was written down somewhere Anco could challenge it.


---

# Session 26.11.2026 - English setting, and a flaw the rename uncovered

## What Anco asked for

> "Before playing, can we change the names to english names that way it speaks
> to a broader audience"

## What was built

The generated ledger is now set in an English speaking municipality, in
Ireland. The whole setting moved together, because changing one list and not
the others leaves a visible seam in every screenshot:

| Was | Is |
| --- | --- |
| Dutch given names and surnames | English given names and surnames |
| Dutch cities | Irish towns |
| `Ruimtelijke Ordening`, `Sociale Zaken`, ... | `Planning`, `Social Care`, ... |
| `B.V.`, `Groep`, `& Zn` | `Ltd`, `Group`, `& Sons` |
| `NL00GHST0000000123` | `IE00GHST0000000123` |
| `Vendor.kvk_number` | `Vendor.company_number` |

This is the **second** deviation from section 6's `nl_NL` Faker spec. The first
was dropping Faker itself; this one drops the locale. Both are recorded in
HANDOVER.md section 0.

`kvk_number` became `company_number` because it is a schema change, not a label
change: the column surfaces to the player in `vendor_details`, so leaving a
Dutch chamber-of-commerce field on an English supplier record would have been
the one Dutch word left on screen. It moved through `ledger.py`,
`app-db/load_ledger.py`, `templates.ts`, `narrate.ts`, `planner.ts`,
`semantic-model/build_model.py` and `Vendor.tmdl` together.

The live table was migrated with `sp_rename` rather than dropped. `load_ledger.py`
only creates a table when it does not exist, so without the rename the next load
would have inserted into a column that was not there.

## Finding 29: a reference query nobody ever called

`queries.py` holds the reference implementations that `templates.ts` is checked
against. `top_vendors_by_spend` used `groupby(as_index=False)` **and**
`reset_index()`, which produces four columns where the next line renames three.
It raised `ValueError: Length mismatch` on every call.

It had been broken for some time and 84 tests were green, because no test ever
called it. A reference implementation that cannot execute is worse than none:
it looks like coverage and provides none.

Fixed, and `test_every_reference_query_runs` now calls all eleven templates and
four scalar helpers on three seeds. The guard was verified the way every guard
in this project is verified: the fix was reverted, the test failed on all three
seeds with the original `ValueError`, and then it was restored.

## Finding 30: the last step of the game is a one in four guess

**This is the important one, and the rename only uncovered it by accident.**

Last session fixed solvability *within* a pattern: each innocent twin's written
explanation was made true in the data, so purchase-order coverage separates the
guilty carrier from the innocent one.
`test_the_actual_culprit_is_reachable_by_evidence` guards it.

That test asks whether the fraud carrier is separable from **its own twin**. It
never asked the next question: given four guilty-looking carriers, one per
pattern, does anything mark the true one?

It does not. Measured across eight seeds:

```
  seed   true method | per-pattern fraud carrier: invoices / PO% / distinct approvers
    42         SPLIT | *SPLIT  40/  0%/ 1   SHARE  23/  9%/ 1   BENFO  88/ 26%/ 1   GHOST  12/  0%/ 1
  1337       BENFORD |  SPLIT  34/  9%/ 1   SHARE  28/ 32%/ 1  *BENFO  95/ 36%/ 1   GHOST  15/  0%/ 1
     7   SHARED_IBAN |  SPLIT  38/  0%/ 1  *SHARE  24/ 21%/ 1   BENFO  95/ 47%/ 1   GHOST  17/  0%/ 1
    99         SPLIT | *SPLIT  46/  2%/ 1   SHARE  18/ 28%/ 1   BENFO 106/ 29%/ 1   GHOST  16/  0%/ 1
 31337   SHARED_IBAN |  SPLIT  37/  3%/ 1  *SHARE  21/ 19%/ 1   BENFO 105/ 33%/ 1   GHOST  10/  0%/ 1
```

The starred cell is the crime. It is indistinguishable from the other three.

This is not a tuning problem, it is structural, and the code says so plainly.
`plant_patterns` plants all four patterns identically, and its own docstring
admits the method is chosen by the caller afterwards:

```python
"""Plant all four patterns, twice each.

Index 0 of each carrier pair is the fraud shaped instance, index 1 is
the innocent twin. Which pattern is the actual crime is decided by the
caller; until then both look identical to a single query.
"""
```

`generate_case` then draws `method_code = rng.choice(METHOD_CODES)` **after**
the planting. The ledger is therefore byte-for-byte independent of which method
is the answer, so **no query could ever reveal it.** No measurement was needed
to know this; the measurement only confirmed it.

The player can reliably get from 8 suspects to 4. The last step is a 25% coin
flip, in a game whose premise is that evidence beats guessing.

HANDOVER.md section 6 says "one of the four is the real fraud and the others
are red herrings". The code does not implement that sentence. It plants four
frauds and then picks one to be scored.

### The fix, not yet applied

Make the three red herrings innocent **in the data**, so only the real crime
has a carrier that fails corroboration:

1. `generate_case` draws `method_code` **before** planting and passes it to
   `plant_patterns`.
2. For the three non-chosen methods, both carriers get the innocent treatment
   that currently only index 1 receives: good purchase-order coverage, spread
   approvers, repeated catalogue rates. The pattern still shows up in its
   detecting query, which is what keeps it a red herring.
3. Only the chosen method gets a carrier with 0% coverage and a sole approver.

This preserves both of section 6's requirements. The detecting query still
returns two carriers, so no single question names the culprit; and the
corroborating question now distinguishes not just which carrier but which
pattern.

It needs a test that fails today: across many seeds, exactly one of the four
patterns may contain a carrier that fails corroboration, and it must be the one
in `solution.method_code`.

### Why it was not applied in this session

Anco asked for English names and is about to play. Redesigning the generator is
a different piece of work with a different blast radius, and it is his call
whether it happens before the playtest or after. Both `docs/playthrough-*.md`
now state the gap in the open rather than narrating step 8 as deduction.

## Why Ireland and not Britain

The first pass used English towns and `GB00GHST` IBANs. That swapped one seam
for another: the ledger has always been denominated in euro, in the column
names (`amount_eur`, `budget_eur`, `approval_limit_eur`), in the semantic model
and in the UI formatter. A supplier in Yeovil paid in euro into a sterling
account is exactly the kind of detail a judge notices in a screenshot.

Ireland is the English speaking country that uses the euro, so the towns and
the IBAN country code moved there and nothing else had to.

This cost nothing, which is worth recording. `NameFactory._pick` draws
`rng.integers(0, len(pool))`, so replacing a tuple's **contents** at the same
length consumes exactly the same randomness. `TOWNS` stayed at 36 entries, the
IBAN prefix involves no draw at all, and seed 42 came back with the same
culprit, the same suppliers and the same people. Verified by regenerating and
diffing before reloading. There is now a comment on `TOWNS` saying so, because
the next person to add a town will not guess it.

## Where Anco was right

Asking for English names was presented as an audience decision, and it was one.
It also turned out to be the cheapest possible way to find finding 29 and 30,
because regenerating the case forced a fresh look at what the player can
actually see. Neither bug had anything to do with language.

## State

- 87 generator tests green (84 before, plus `test_every_reference_query_runs`
  on three seeds).
- 66 function tests green.
- Notebook rebuilt; the drift test confirms it still matches the package.
- Seed 42 reloaded into the app database, twice: once for the rename and again
  for the Ireland change. Play state (`Sessions`, `Questions`, `Accusations`,
  `EvidenceCards`, `CardLinks`) was already empty.
- Seed 42 is now: **Charlotte Ashcroft (EMP0021), SPLIT, via Bramley Logistics
  Holdings (VEN0382)**. The innocent twin is Marchant Transport & Sons
  (VEN0211), 95% purchase-order coverage.
- The Lakehouse is still stale relative to the app database. It only matters
  for the cut Fabric IQ path.

---

## 26.11.2026 - Submission folder (M5 preparation)

**Agent:** Claude Code (Fable 5.1)

**What Anco asked for**

> "Based on the handover file in this repo, create a folder with the
> documentation i need to deliver for this entry to be submitted to the
> contest"

**What was built**

`docs/submission/`, holding everything that goes to the judges and the
checklists that get it there. The deliverable list was taken from
`HANDOVER.md` sections 0, 2, 10 and 11: a write-up covering what it does,
how it works and how we built it; three or more screenshots; a short video
in place of a public link; the agent log; and a post in #contest-submissions
carrying both required tags.

| File | What it is |
| --- | --- |
| `README.md` | Index, deliverable status, the judging criteria mapped to where the entry answers them, and the order of work to finish. |
| `WRITEUP.md` | Complete draft of the write-up as the entry stood on 26.11.2026. |
| `SCREENSHOTS.md` | Twelve shot specification: screen, state, what must be visible, width, file name and caption. |
| `VIDEO.md` | Six scene script with narration, built on the two playthroughs. |
| `SUBMISSION_POST.md` | The post text, tags and attachment list. |
| `CHECKLIST.md` | Every gate before posting, with the evidence that closes it. |
| `screenshots/` | Empty, for the captures. |

The folder sits under the existing `docs/` rather than replacing it, because
`docs/playthrough-*.md` are spoiler-bearing recording scripts and must not be
shipped. The README says so.

**Decisions in the drafting**

- The write-up is written in the first person singular, because the entry is
  solo. The handover's "we" is kept where it quotes the plan.
- Everything not yet true is marked with a `> TODO` line rather than written
  as if done: the finding 30 fix, the three seeded cases, the planner choice,
  the Fabric IQ outcome, the final test counts. The README says to grep for
  `TODO` before posting.
- The write-up includes the four places Anco corrected the agent and the
  Rayfin findings another builder would hit, per the running note in this
  log. It includes a "planned next to learned" table, per section 0.
- The checklist leads with the finding 30 fix, because the video cannot be
  recorded honestly without it and the screenshots of the accusation depend
  on it.

**Where Anco corrected the agent**

- Nothing in this session.

**Problems found**

- None in Rayfin. The Git Bash tool failed with the known `add_item` error on
  six consecutive calls; the session switched to PowerShell and the file
  tools, per `CLAUDE.md`.

**State**

Submission folder drafted. Nothing deployed and no code changed. Three game
files (`EvidenceBoard.tsx`, `Game.tsx`, `Interrogation.tsx`) carried
uncommitted edits from Anco's own work at the start of the session and were
left untouched. The `CLAUDE.md` current state block still describes M0 and
should be refreshed before M5.


---

# Session 26.11.2026 (later) - M4 browser validation, first real bug

## What Anco did

Played the solved playthrough end to end in the browser, on the regenerated
seed 42 case. **It worked.** Every question routed, every answer carried its
template and rows, the accusation scored, and the debrief appeared.

That closes the part of M4's gate that no amount of unit testing could:
`app-validation` says a browser is the only thing that can validate a function,
and it was right again here.

Then:

> "only the button at the end 'Read back the case file' does nothing"

## Finding 31: a button wired to state nothing reads

`Debrief` has a "Read back the case file" button. `Game` passed it
`onReview={() => setRoom('interrogation')}`.

Every screen in `Game` is gated on `game.phase`, and `phase` stays `debrief`
for good once the accusation is judged:

```tsx
{game.phase === 'playing' && room === 'interrogation' && (<Interrogation .../>)}
```

So the click set `room`, nothing in the debrief phase read `room`, and the
button did literally nothing. No error, no console warning, no failed request.

**Nothing could have caught this but a person clicking it.** It typechecks:
`onReview` is a `() => void` and it is called. It lints clean: the handler is
used, the state is read elsewhere. The functions were never involved, so no
server test could see it. It is the precise failure mode that unit tests do not
cover and a playthrough does in one click.

### Why the game screens had no tests at all

81 frontend tests now, 76 before, and **not one of them touched
`src/game/`**. The suite covered the template's own scaffolding: the welcome
screen, the theme hook, the Rayfin client, the decorator spike. The five
screens that are the actual entry had nothing.

That is worth writing in the contest write-up plainly. The agent wrote a lot of
tests and reported a green suite at the end of M4, and the number was true
while the coverage was in the wrong place. A green count is not evidence about
the part you care about unless you check which part it covers.

### The fix

Review is now real state that the render reads:

- `const [review, setReview] = useState(false)` in `Game`.
- `reviewing = game.phase === 'debrief' && review` gates the interrogation and
  board screens alongside `playing`.
- The rooms nav appears while reviewing, minus Accusation: the case is closed,
  so there is nothing to accuse.
- A "Back to the verdict" bar returns to the debrief.
- `Interrogation` and `EvidenceBoard` take `readOnly`. In review the ask box,
  the pin buttons, Remove, Draw the line and Erase are **not rendered** rather
  than disabled. The session is closed on the server, so every one of those
  would be a call the server refuses, and a control that invites a rejected
  call is worse than no control.

`Game.spec.tsx` is new and tests the shell's own wiring: that the button
produces the transcript rather than merely changing a variable, that review
offers no way to spend a question, that the board is reachable and read only,
that the verdict is reachable again, and that a playing session still has every
control it had before.

Verified by putting the bug back. With `onReview={() => setRoom('interrogation')}`
restored, three of the five fail; with the fix, all five pass.

## State

- 81 frontend tests (76 before, plus 5 for the shell), 87 generator, 66
  function. Typecheck and lint clean.
- Deployed.
- M4's gate: the desktop flow is now **proven by a real playthrough**, not
  claimed. Mobile width is still unvalidated.
- Finding 30, the one in four guess on the method, is still open and still
  unfixed. It is the next decision.

## 02.12.2026 - M4 UI: full width and insights

Anco asked for the app to use the whole screen, look better and give insight
into the data. Installed the `frontend-design` skill (`npx skills add`), read
its SKILL.md, and applied it.

- Removed the `max-w-5xl` cap from the shell, so wide screens no longer show
  empty side bands.
- Interrogation: two panes on wide screens. New `Insights.tsx` rail with
  progress tiles, areas checked and a chart of the latest answer. It reports
  only what the player has seen, so it cannot leak `CaseSolution`.
- New `charts.tsx`: dependency free charts from evidence rows. First digit
  counts against the expected share, monthly spend columns, top N bars.
- Evidence board: cards show the answer and a chart, plus a `LinkMap.tsx`
  connection map where cards with two or more links stand out.
- Debrief: two columns, rows examined, and a strip of the twelve questions.

Not yet done: a browser check, tests for the new components, mobile width.
The room tabs still use all caps labels, which the skill calls a default.


---

## 08.12.2026 - Fabric IQ cut for good, semantic model connector works

**Agent:** Claude Code (Sonnet 5.5)

**Fabric IQ, the real answer.** Anco reran the retest from the deployed app. The
401 of 26.11 had become a 400. The step label added to the check showed it fails
at `listTools`. Reading the response body in the browser network tab gave the
platform's own words: `rayfin_fabriciq_mcp_v1`, `WorkloadException`,
`FeatureNotSupported`, "Please make sure you have access before trying this
feature." That is an entitlement gate, not code, a tenant setting or a licence we
can see. The 26.11 diagnoses (consent, then adapter) were both guesses; the body
was the evidence. Anco decided: **Fabric IQ is not happening.**

A note for the write-up: the adapter's error type deliberately hides the response
body, so the diagnosis needed the browser's network tab, not the app's own error.

**Replacement: the `ledger` connector.** `fabric-semanticmodel`, delegated auth,
`executeQuery`, added with `rayfin connector add`. Verified in the browser: one
DAX query returned as the signed in user. This is DAX chosen by the planner, not
a free text question, and the write-up should say so.

**What the check exposed: the Lakehouse was stale.** The first DAX result showed
Dutch vendor names. The Lakehouse and model had never been reloaded after the
rename and the Ireland change. Three separate faults sat behind that:

1. The Fabric copy of the notebook predated both changes. Pushed the local one
   with `updateDefinition` (REST, `.ipynb` part only).
2. The rerun failed in 60 seconds with `Session_Statements_Failed`: the Vendor
   column rename (`kvk_number` to `company_number`) is a Delta schema change, and
   `overwrite` refuses it. Added `overwriteSchema` to both write cells in
   `build_notebook.py`. Rerun completed in 1m42s. 87 generator tests pass.
3. The model could not reframe: its definition still mapped `kvk_number`.
   `build_model.py --deploy` fixed that, but it **deletes and recreates the
   model, so the item ID changed** (`4d6e72a8...` to `461ba852...`) and a first
   framing refresh was needed. `rayfin.yml` repointed and redeployed.

Result: the model now returns the English ledger, with Bramley Logistics Holdings
among the top vendors, matching seed 42.

**Also fixed:** a Dutch example string in the model's department description.

**Open:** the dead `assistant` (Fabric IQ) connector is still declared. The
analyst move itself (planner routing to DAX templates, 2 questions, server charge
before the browser call) is not built. The call runs in the browser, so a
tampered client could skip the charge; say so in the write-up.


---

## 08.12.2026 (later) - The analyst move, built and deployed

**Agent:** Claude Code (Sonnet 5.5)

Anco accepted `docs/analyst-design.md` with four decisions: cost 2, explicit
button, refund on failure, and the weakened rule 2 accepted.

**What was built**

- **The gate first.** `notebooks/ghost_rows/queries.py` gained the analyst
  references (`vendor_vs_peers`, `approver_vs_peers`, percentile helper) and
  `tests/test_analyst.py` has 31 tests: the planted fraud sits in the top 5
  percent on its own signal, an answer names no one but the id asked about, the
  analyst is not a search template in disguise, and it separates the real twins
  by the same second query as `ask`. They passed first time with no signal
  removed. 118 generator tests in total.
- **`packages/functions/src/analyst.ts`.** Three DAX templates
  (`vendor_vs_peers`, `approver_vs_peers`, `vendor_season`), strict id
  validation (`^VEN\d{4}$`, `^EMP\d{4}$`), a planner that rejects before any
  charge when no id is named, row validation and a narrator that reports and
  does not accuse. 39 new tests, 105 in the package.
- **`askAnalyst` and `recordAnalyst`** in `function_app.ts`. Charge 2 first, then
  hand the browser the DAX. `recordAnalyst` moves a question out of `paid`
  exactly once, with a conditional UPDATE, to `answered` or `refunded`. Refunds
  are capped at 2 per session, which was not in the design: a client can claim a
  failure and keep an answer it actually received, and the cap bounds that.
- **Frontend.** A second button with its price, an "Analyst" tag, the DAX in
  "How we know", and a chart per template. 88 frontend tests, 7 new.
- **`Question` gained `mode` and `status`.**

**Verifying the DAX needed the live model**

There is no local DAX engine. `scripts/verify-analyst.mjs` runs each template
through the Power BI `executeQueries` API and compares every number with the
pandas reference. It passes 6 of 6 on seed 42. It found four real defects that
no unit test could have:

1. `VAR topCount` is rejected as a variable name, "syntax for 'topCount' is
   incorrect", while `mx` is accepted. The message names the variable, not the
   rule, so it took a bisect to find.
2. `COUNTROWS` over an empty set is BLANK in DAX, not 0. Suppliers with no
   near-limit invoices dropped out of the peer group, which skewed every
   percentile. Fixed with `+ 0`.
3. `MEDIANX` counted the 110 suppliers with BLANK Benford values as zeros, giving
   a median of 5.55 against the true 7.62. Count, mean and minimum all matched,
   which is what pointed at the median function.
4. A season month with no spend came back BLANK, not 0.

Seeds 1337 and 2026 cannot be checked: the live model holds the seed 42 ledger
only. This is the one-case-in-the-model limit again.

**Schema drift on `rayfin up`**

`db apply` added `mode` and `status` as NOT NULL to a table that already held 11
rows, so it put a default of `''` on each in the database, outside Rayfin's own
record. The next `rayfin up` then refused with 409 "Schema drift detected".
Adding `default: ''` to the entity did not help: detection compares the live
database with Rayfin's recorded schema, not with the code. The fix was to
backfill the 11 rows as `ask` and `answered`, then drop the two default
constraints, so database, record and code all say "no default". `rayfin up`
then succeeded. Adding a NOT NULL column to a populated table is a trap worth
a line in the write-up.

**Not yet done**

- **Not played in a browser.** The two functions and the browser step are
  untested end to end, which is the only way to test them. Please play one
  analyst question and one forced failure.
- A question left `paid` by a closed tab is not refunded automatically.
- The query text is shown only for an answer received this visit, not on reload.
- The dead `assistant` (Fabric IQ) connector is still declared.
- The playthroughs gain no analyst step yet, and the write-up has no section on
  the two weakened rules.


### 08.12.2026 (later still) - Playthrough docs updated, and a correction

**Correction to my own earlier statement.** I told Anco that finding 30 had been
fixed by commit `9fc9876`. That was wrong, and I had not checked. That commit
made each innocent twin match its own story, which is real and tested. It did
not fix finding 30. Checking the data for the playthrough update: all four
patterns are still planted identically, so after step 7 the four fraud
suppliers still look equally guilty (purchase order coverage 0%, 9%, 26%, 0%,
one approver each). `CHECKLIST.md` was right to list it as open, and the "honest
gap" section in `playthrough-solved.md` is still accurate. The method choice at
the accusation remains a one in four guess.

**What changed in the docs**

- `playthrough-solved.md`: a new optional analyst section (A1 to A3) with the
  exact figures the screen shows, a budget table, and four new items under
  "What this run tests". The honest gap section now says the analyst does not
  close it.
- `playthrough-wrong.md`: the analyst as the move that would have shown the fork
  (VEN0341 91% without purchase order, VEN0316 5%).

**Stale facts found by checking every claim against the generator**

Both docs said the busiest approver was a Director, EMP0002, with 108 approvals.
The generator's own notes say it planted that red herring, but at 274 approvals
he ranks sixth. The top of `approvals_by_approver` is Rachel Rawlins (EMP0113,
392, not a suspect), then James Easterby (EMP0049, 357, a suspect). The "108" is
the count at planting time, before the ordinary approvals were added. The red
herring does not do its job. Documented, not fixed.

**A bug in my own narrator, caught while writing the figures.** A 99.5th
percentile read "Higher than 100% of its peers", because it rounded to nearest.
Now rounds down, with a test. Deployed.

**Open, found here**

- The debrief's lines of enquiry are keyed on template ids, so an analyst answer
  about a supplier does not count as having opened that line. A player who uses
  only the analyst would be told they never investigated.
- Finding 30 is still open and is now the largest gap between the game and what
  the write-up would claim.

### 08.12.2026 - Finding 30 fixed in the generator (not yet loaded into Fabric)

- `plant_patterns` now takes the real method. Only that pattern gets a guilty-shaped carrier. The other three patterns get two innocent carriers that pass corroboration, while the detecting queries still return both.
- `generate_case(seed, method_code=...)` can force the method, so every method is tested on every seed.
- New gate: `test_only_the_real_pattern_has_a_carrier_that_fails_corroboration` (it fails on the previous generator, which has no way to plant it).
- Twin separation by the analyst is now tested for SPLIT, SHARED_IBAN and GHOST_VENDOR. Rank gaps saturate when most peers sit at zero (100% vs 22% of approvals is only 6 points apart in rank), so the test counts the value gap for share signals too.
- BENFORD twins differ in amount repetition, which the analyst does not measure. A test pins that on purpose: for BENFORD the player must still ask for the invoices.
- Generator suite: 236 passed. Fabric still holds the old case. Lakehouse, model and app database reload, plus the playthrough rewrite, are still to do.

### 08.12.2026 - Finding 30 loaded and the playthroughs rewritten

- Notebook pushed and run, model fully refreshed, app database reloaded for seed 42. The notebook had not actually been pushed before: the live copy lacked `real_method`.
- `verify-analyst.mjs` first failed 2 of 10 on the new data. The percentile came back blank instead of 0 when nobody was below the value. Fixed with `+ 0` in the shared comparison DAX in `analyst.ts`. After the fix, 10 of 10 match the pandas reference.
- Seed 42 still has SPLIT as the crime (VEN0382, EMP0021), but the other three patterns are now innocent: the IBAN twins have 10 and 12 approvers and about 85% purchase orders, the digit twins are price lists (7% distinct amounts), and the ghost twins have 8 and 10 approvers.
- Both playthroughs rewritten against this data. The "honest gap" section is replaced by "Why the other three are not the crime". The losing run is now a fair loss: it ignores three answers that contradict its theory.
- Not yet done: a browser replay of both scripts, and the analyst and refund paths in a browser. The generator's busy-approver red herring (EMP0002) still ties for eighth, not first.
