# CLAUDE.md

Project guidance for Claude Code in this repo.

## The brief

@HANDOVER.md

Read it fully before writing code. It is the single source of truth for scope,
architecture, data model, milestones and fallbacks. If something here and in
`HANDOVER.md` disagree, `HANDOVER.md` wins. Do not restate its content in this
file.

## Project

Ghost Rows: a data detective game built as a Microsoft Fabric App with Rayfin 2.0,
for the Fabric Apps GA Challenge (Builder Track). Solo entry by Anco van den Berg.
Entries close 15.12.2026, target submission 14.12.2026.

## Hard rules (section 9 of the handover, always in force)

1. `CaseSolution` never reaches the browser and is never exposed through the Data API.
2. The question budget is counted and enforced on the server only.
3. Parameterized queries only. Never build SQL by string concatenation.
4. Synthetic data only. No real personal data, no valid IBANs or company registration numbers, no real company names.
5. No em dashes in code comments, UI text or docs.
6. Dates in the UI are DD.MM.YYYY.
7. UI text is plain English in short sentences.
8. Deploy after each milestone. Connectors do not run under `rayfin dev`.
9. When a Rayfin API detail is uncertain, check the docs or ask. Never guess.
10. Update `AGENT_LOG.md` at the end of each work session.

## Commands

| Task | Command |
| --- | --- |
| Scaffold | `npm create @microsoft/rayfin@latest` |
| Local dev | `npx rayfin dev` |
| Deploy | `npx rayfin up` |
| Apply schema | `npx rayfin up db apply` |
| Connectors | `rayfin connector add \| search \| invoke \| inspect` |
| Secrets | `rayfin secret set` |

Pin every `@microsoft/rayfin-*` package to `2.0.x`.

## Repo layout (actual)

Section 13 of the handover sketches `app/`, `entities/` and `functions/` at the
root. Rayfin does not scaffold that. The real layout, which wins, is:

```
HANDOVER.md
CLAUDE.md
AGENT_LOG.md
AGENTS.md              template capability router, read before app code
rayfin/rayfin.yml      Fabric services and package paths
rayfin/.deployments.json
packages/frontend/     @rayfin-app/frontend, React and Vite
packages/data/         @rayfin-app/data, decorated entities
packages/shared/       @rayfin-app/shared, browser-safe contracts
packages/functions/    @rayfin-app/functions, newCase, ask, askTenant, judge
.agents/skills/        version-locked in-project Rayfin skills
```

Still to add as the handover calls for them: `notebooks/` for the generator and
`docs/` for screenshots and the write-up. Allow-listed query templates belong
with the functions that run them.

## Reading order before writing Rayfin code

Rayfin specifics are version-locked. Never answer them from memory.

1. `AGENTS.md`, the capability router, before any application code.
2. `.agents/skills/<topic>/SKILL.md` for the owning capability.
3. `node_modules/@microsoft/<package>/assets/docs/` for the installed API. The
   CLI and deployment are documented in `@microsoft/rayfin-guide`.
4. `node_modules/@microsoft/rayfin-guide/assets/docs/known-limitations.md`
   before designing any entity.

Template guidance beats the generic skill where they differ. Two cases already
found: do not run `npx rayfin functions init` here, use
`npm run pack:add -- functions`; and entities live in `packages/data`, not
`rayfin/data`.

## Current state (25.11.2026)

M0 Spike deployed and healthy.

| Item | Value |
| --- | --- |
| Workspace | FabricAppsPlayground, `f4fb8f64-1315-4a9d-ab37-9b4f1f2dc533` |
| App item | `ghost-rows`, `763b6bea-9274-4291-9783-f4116c802504` |
| SQL database | `ghost-rows`, `43f84b9d-e6d2-4067-98c3-48428b8b0624` |
| Static app | https://green-glade-5db0594aa0-westeurope.webapp.fabricapps.net |

Deployed: runtime, data, static hosting and functions, all reporting success.
A seeded `helloWorld` function is live. `Case` is the only entity. No connectors.

**Anonymous data access is allowed on this tenant. Public mode is viable.**
Proven on 25.11.2026: the schema applied with `@anonymous('read')` and no 403,
and an unauthenticated query returned HTTP success rather than 401 or 403. Rerun
`node scripts/verify-anonymous.mjs` after any permission change. Row visibility
is still unproven, because no `Case` row exists yet; confirm it once M3 can seed
one.

**Anonymous callers cannot invoke functions.** An anonymous invoke returns HTTP
403, "You don't have access to run this function." Rayfin 2.0.1 has an explicit
anonymous opt in for the data API and none for functions: `FunctionsAuthType` is
the single value `'application'`, which governs the function's outbound identity,
not who may call it. Reproduce with `node scripts/verify-function.mjs`.

Settled on 25.11.2026: the entry is submitted as **screenshots plus a video**,
every player signs in, and only the `ask` function path gets built. See section 0
of `HANDOVER.md`.

**Authenticated invocation works.** Proven in the browser on 25.11.2026: a
signed in user invoked `helloWorld` and read `Case` successfully. The rule is
simply that **functions require an authenticated caller**, and the `ask` path is
viable.

Keep this in mind when testing: neither the CLI nor a Node script can stand in
for a browser. A raw Entra token is not a Rayfin token, so `suppliedToken`
returns 401; `externalEntraExchange` needs the brokered exchange that
`ensureSignedInWithFabric` performs in a browser. Validate function behaviour
through the deployed app, per `.agents/skills/app-validation/SKILL.md`.

**M0 is complete**, ahead of its 26.11.2026 target. Every gate is met or
consciously dropped; `AGENT_LOG.md` has the final table.

## Traps in this repo

- **Functions live in `packages/functions`, never `rayfin/functions`.**
  `rayfin init --services functions` scaffolds the CLI default path
  (`rayfin/functions`), then the functions pack repoints
  `services.functions.path` to `packages/functions`. That orphan was deleted on
  25.11.2026. Do not run `npx rayfin functions init`, which recreates it; the
  functions-capability skill forbids it in this template.
- **The Git Bash tool fails intermittently** on this machine with
  `add_item ... errno 1`. Use absolute paths, and prefer PowerShell or the
  dedicated file tools. A failed `cd` silently leaves the directory unchanged.

## Version control

Local git only, branch `main`, no remote. Commit at each milestone, because
`AGENT_LOG.md` is a contest deliverable and its history is the evidence of how
the app was built. Add a remote when there is one.

Secrets stay out of git through the template `.gitignore`: `rayfin/.env*`,
`rayfin/.deployments.json`, `.env.local`, `*.local`, `rayfin/.temp/` and
`packages/functions/local.settings.json` are all ignored. Check `git status`
before committing anything that touches configuration.

## Settled decisions

- **Rayfin version pin:** the template wrote `^2.0.1` and that stands. Section 4
  of the handover says pin to `2.0.x`; it is superseded for this repo, because
  `AGENTS.md` forbids changing a version the template or a pack pinned.
- **Deploy target:** FabricAppsPlayground, confirmed by Anco on 25.11.2026.
- **`Case` permissions:** authenticated read, no client writes. Cases get seeded
  server side.
- **Submission format:** screenshots plus a video, not a public link. Anonymous
  play was dropped on 25.11.2026 because functions refuse anonymous callers.
- **Two question paths, different jobs.** `ask` runs an LLM chosen allow listed
  template and costs 1 question; Fabric IQ is the "consult the analyst" move,
  an open language question costing 2. Both charge the budget on the server
  before doing any work. This reversed an earlier same day decision to drop
  Fabric IQ; section 0 of `HANDOVER.md` records why.
- **The ledger lives in two places on purpose.** Lakehouse for the semantic
  model that Fabric IQ reads, app SQL database for the allow listed templates.
  That is not duplication to be tidied away.
- **Session identity is `claims.sub`.** The random session token in section 5.2
  was only needed for anonymous players and is dropped.

## Working notes

- Verify Rayfin facts against https://rayfin.ai/docs and
  https://learn.microsoft.com/fabric/apps/overview before relying on them. The
  handover's section 4 list was written on 24.11.2026 and says to re-check.
- Known reporting bug from earlier Rayfin work: `rayfin up status` shows the
  oldest SQL Database in the workspace instead of the item's own child. Use
  `rayfin connector search --json` to see the real per-item databases.
