# Submission checklist

Every gate to pass before the post goes out on 14.12.2026. Each row names
the evidence that closes it. Tick the box only when the evidence exists.

State on 09.12.2026: M0 to M4 delivered, five rooms deployed, the analyst
move built and deployed. Tests last run on 09.12.2026: 88 frontend, 107
functions (the generator suite was 236 on 08.12.2026 and has not been rerun
since). Open items are listed first because they change what the judges see.

## A. Open items that change what the player sees

| Done | Item | Why it matters | Evidence that closes it | Source |
| --- | --- | --- | --- | --- |
| [x] | Done 08.12.2026, replay in the browser still to do. Apply the generator fix for finding 30: draw the method before planting, give the three red herrings innocent carriers on both sides | Today the last step of the game is a one in four guess. The video and the write-up cannot claim the evidence decides it until this lands. | A new test that fails on the old generator and passes on the new one, across many seeds. Playthrough replayed and rewritten. | `AGENT_LOG.md` finding 30, `docs/playthrough-solved.md` |
| [ ] | Browser validation on desktop and mobile width | M4's gate is "full flow works on desktop and mobile" and it is unmet until someone looks. Also never played in a browser: the analyst move, its refund path, and the replay of both playthroughs after the generator fix. | Both playthroughs completed at 1440 and at 390 wide, dates DD.MM.YYYY, evidence table scrolls inside its frame. One analyst question, and one forced failure that refunds. | `HANDOVER.md` section 11, `.agents/skills/app-validation/SKILL.md` |
| [x] | Decided 09.12.2026 by the write-up: one case ships, seed 42. Three seeded cases is dropped unless time allows | The Lakehouse and model hold one ledger and are overwritten on every run, so the analyst move is verifiable on seed 42 only. The write-up says so. | The write-up and this row agree. Reopen only if a second `Case` row is loaded and the Lakehouse decision is made. | `docs/submission/WRITEUP.md` |
| [x] | Planner is deterministic: written into the write-up | No API key was ever set. `planner.ts` is a keyword router. | The write-up says the deterministic planner shipped and why. | `docs/submission/WRITEUP.md` |
| [x] | Fabric IQ cut for good 08.12.2026, replaced by the `ledger` semantic model connector and the analyst move | `FeatureNotSupported`, an entitlement gate. Nothing in the repo changes it. | Write-up section "Consult the analyst" says so. `verify-analyst.mjs` passes 10 of 10. | `AGENT_LOG.md` 08.12.2026 |
| [ ] | The dead `assistant` (Fabric IQ) connector is still declared | It still deploys and can only fail. A judge reading `rayfin/connectors` sees it. | Remove it and redeploy, or keep it and say why in the write-up. | `AGENT_LOG.md` 08.12.2026 |
| [ ] | Debrief lines of enquiry ignore analyst answers | They are keyed on template ids. A player who uses only the analyst is told they never investigated. | Fix and test, or list it as a known gap in the write-up. | `AGENT_LOG.md` 08.12.2026 later still |
| [ ] | The busy-approver red herring does not do its job | EMP0002 ties for eighth in approvals, not first. The write-up says three red herrings are always present. | Fix the generator, or soften the sentence in the write-up. | `AGENT_LOG.md` 08.12.2026 |
| [ ] | Confirm row visibility for a signed in player | Authenticated read of a seeded `Case` is proven in the browser. Re-check after any permission change. | `node scripts/verify-anonymous.mjs` reports not authorized, and the Case File loads in the browser. | `CLAUDE.md` current state |

## B. Security and rules, re-verified on the final build

| Done | Item | Evidence | Source |
| --- | --- | --- | --- |
| [ ] | `CaseSolution` is not reachable from the browser | `rayfin/.temp/dab-config.json` after the final deploy lists six entities and no `CaseSolution` and no ledger table. `npm run typecheck` passes with the guard in `packages/shared/src/index.ts`. | Rule 1 |
| [ ] | Budget enforced on the server only | Ask a thirteenth question through the deployed app. The server refuses. Ask two at once. Only one is charged. | Rule 2 |
| [ ] | Parameterized queries only | `packages/functions/test/templates.test.mjs` "never interpolates a value into the SQL text" passes. | Rule 3 |
| [ ] | Synthetic data only | `test_identifiers_cannot_be_real` passes on all seeds. Footer visible in shots 1 and 5. | Rule 4 |
| [ ] | No em dashes in docs, UI text or code comments | Search the repository for the character. Zero hits outside `node_modules`. | Rule 5 |
| [ ] | Dates DD.MM.YYYY in the UI | Checked on every screenshot. | Rule 6 |
| [ ] | One accusation per session | Second accusation refused by `judge` after a reload. | `HANDOVER.md` section 7 |
| [ ] | No secrets in git | `git status` clean of `rayfin/.env*`, `rayfin/.deployments.json`, `.env.local`, `packages/functions/local.settings.json`. `git log --all -p -- '*.env*'` shows nothing. | `CLAUDE.md` version control |

## C. The deliverables

| Done | Item | Evidence | Source |
| --- | --- | --- | --- |
| [ ] | Screenshots captured per `SCREENSHOTS.md` | Twelve files in `screenshots/`, each opened once at full size and checked for personal data. | `HANDOVER.md` section 2 |
| [ ] | Video recorded per `VIDEO.md` | `ghost-rows-demo.mp4` in this folder, under four and a half minutes, watched once. | `HANDOVER.md` section 0 |
| [ ] | Write-up final. Counts and the analyst section refreshed 09.12.2026; three `TODO` lines remain (header, M5 date, repository link) | Zero `TODO` lines in `WRITEUP.md`. Read once against the deployed app. Every number matches the final `AGENT_LOG.md` entry. | `HANDOVER.md` section 2 |
| [ ] | Agent log final | A closing entry dated the day of submission, with the final test counts, the final finding count and the post link. | `HANDOVER.md` section 10 |
| [ ] | Post text final. Still has TODOs: how to attach the write-up, `[N]` build days, test and finding counts (88 frontend, 107 functions, 236 generator, 31 findings as of 09.12.2026) | Zero `TODO` lines in `SUBMISSION_POST.md`. Both tags present. | `HANDOVER.md` section 11 |
| [ ] | Commit and tag | All of the above committed on `main`, tagged `submission`. | `CLAUDE.md` version control |

## D. Posting

| Done | Item | Evidence |
| --- | --- | --- |
| [ ] | Posted in #contest-submissions | The post exists. |
| [ ] | Tags "Fabric Apps GA" and "GA Builder Track" both render | Viewed as another user. |
| [ ] | Video plays from the post | Played from the post, not from disk. |
| [ ] | Post link recorded | In the final `AGENT_LOG.md` entry. |

## Dates

| What | When |
| --- | --- |
| M5 Polish target | 12.12.2026 |
| Target submission | 14.12.2026 |
| Entries close | 15.12.2026 |
