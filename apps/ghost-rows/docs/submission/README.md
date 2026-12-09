# Ghost Rows: contest submission folder

Everything that goes to the judges, and the checklists that get it there.

Contest: Fabric Apps GA Challenge, Builder Track. Solo entry by Anco van den
Berg. Entries close 15.12.2026. Target submission date: 14.12.2026.

This folder was created on 26.11.2026 from the requirements in `HANDOVER.md`
(sections 0, 2, 10 and 11). The write-up is a complete draft of the state on
that date. Lines starting with `> TODO` mark what still has to change before it
ships. Grep for `TODO` in this folder before posting. There must be none left.

## What the contest asks for

| Deliverable | Source | Where it lives | Status on 26.11.2026 |
| --- | --- | --- | --- |
| Write-up: what it does, how it works, how we built it | Handover section 2 | `WRITEUP.md` | Draft complete, TODO markers open |
| Three or more screenshots | Handover section 2 and section 0 | `screenshots/`, shot list in `SCREENSHOTS.md` | Not yet captured |
| Short video | Handover section 0 and section 12 | Script in `VIDEO.md`, file to be added here | Not yet recorded |
| How coding agents were used | Handover section 2 and section 10 | `AGENT_LOG.md` at the repo root | Current to 26.11.2026 |
| Post in #contest-submissions with both tags | Handover section 11 | `SUBMISSION_POST.md` | Draft complete |
| Synthetic data only, stated in the app | Handover section 2 and section 6 | App footer, every screen | Done |

A public app link is not part of this entry. Functions in Rayfin 2.0.1 refuse
anonymous callers, so every player signs in, and judges outside the tenant
cannot play. Section 0 of `HANDOVER.md` records the decision to submit
screenshots and a video instead. The write-up says so plainly.

## Files in this folder

| File | What it is for |
| --- | --- |
| `WRITEUP.md` | The write-up the judges read. Paste it into the submission or attach it. |
| `SCREENSHOTS.md` | The shot list: which screen, which state, which width, file name and caption. |
| `screenshots/` | The captured images, named as the shot list says. |
| `VIDEO.md` | The video script, scene by scene, with the recording checklist. |
| `SUBMISSION_POST.md` | The text of the post, with the tags and the attachment list. |
| `CHECKLIST.md` | Every gate to pass before the post goes out, with its owner and its evidence. |

## What does not go to the judges

- `docs/playthrough-solved.md` and `docs/playthrough-wrong.md` name the
  culprit for seed 42. They are recording scripts, not deliverables. Do not
  attach them and do not screenshot them.
- `HANDOVER.md`, `CLAUDE.md` and `AGENTS.md` are working documents. The
  write-up quotes what matters from them.
- Anything under `rayfin/` or any `.env` file. See the secrets check in
  `CHECKLIST.md`.

## How the entry answers each judging criterion

The weights are from section 2 of the handover. This table is a self check for
the author. It is not part of the submission.

| Criterion | Weight | Where the entry answers it |
| --- | --- | --- |
| Idea and usefulness | 25 | Write-up, "What it does". A game that teaches the one habit that matters when an assistant answers from data: ask how it knows. |
| Craft | 20 | Write-up, "How it works" and the test table. Server enforced budget, one accusation by construction, the answer unreachable by construction, 229 tests. |
| Use of Fabric Apps | 20 | Write-up, "The Fabric items" and "One question, end to end". Auth, Data API with row policies, functions with `ctx.sql`, static hosting, a connector, a notebook, a Lakehouse, a Direct Lake model and the app SQL database. |
| Data story | 20 | Write-up, "The ledger" and the video. Four fraud patterns, each with an innocent twin, three red herrings, and a debrief that shows what was never asked. |
| Presentation | 15 | Screenshots, the video and the write-up itself. The forensic file look was designed for screenshots. |

## Order of work to finish the entry

1. Close the open items in `CHECKLIST.md` that change what the player sees.
   The generator fix comes first, because the video cannot be recorded
   honestly without it.
2. Capture the screenshots from `SCREENSHOTS.md`.
3. Record the video from `VIDEO.md`.
4. Remove every `TODO` from `WRITEUP.md` and read it once more against the
   deployed app.
5. Add the final `AGENT_LOG.md` entry, commit, and tag the commit `submission`.
6. Post using `SUBMISSION_POST.md`.
