# Screenshot shot list

The contest asks for three or more screenshots. This list captures twelve,
nine of the app and three of the Fabric workspace, so the post can use the
best five and the write-up can embed the rest.

Save every image in `docs/submission/screenshots/` under the file name given
here. PNG, no scaling, no browser chrome unless the shot says otherwise.

## Before you start

- Play seed 42 with `docs/playthrough-solved.md` open on a second screen. It
  names the questions that route cleanly and tells you which template each
  one lands on.
- Use the dark theme. It is the designed theme (handover section 8). Shot 8
  is the one exception.
- Desktop shots at 1440 pixels wide. Mobile shots at 390 pixels wide, using
  the browser's device toolbar.
- Sign in with an account whose display name you are happy to publish, or
  crop the header. No screenshot may show an email address.
- Dates on screen must read DD.MM.YYYY. If one does not, that is a bug to fix
  before the shot, not something to crop.
- The footer line "Synthetic data only" must be fully visible in at least two
  shots. Shots 1 and 5 are chosen for that.

> The generator fix for finding 30 landed on 08.12.2026 and the case is
> reloaded. Shots 4, 5 and 6 can rely on the accusation being earned by the
> evidence. Replay `docs/playthrough-solved.md` once in the browser before
> capture, because the numbers in it come from the generator, not from a run.

## The shots

| # | File name | Screen | State to reach | What must be visible | Width |
| --- | --- | --- | --- | --- | --- |
| 1 | `01-case-file.png` | Case File | Fresh case, before "Start case" | Title, briefing, suspect list, the two limits (twelve questions, one accusation), the synthetic data footer | 1440 |
| 2 | `02-interrogation-answer.png` | Interrogation | After question 3 of the solved playthrough, "Is anyone splitting invoices?" | The question, the plain language answer, the twelve marks with three spent, the "Pin as evidence" button | 1440 |
| 3 | `03-how-we-know.png` | Interrogation | Same answer, "How we know" opened | The template name `invoices_near_limit`, its parameters, and the evidence table with both supplier and approver pairs | 1440 |
| 4 | `04-evidence-board.png` | Evidence Board | At least three pinned cards and two labelled links | Card titles, the labels on the links, the note on one card | 1440 |
| 5 | `05-accusation-confirm.png` | Accusation | Suspect and method chosen, confirmation shown, not yet confirmed | The prose confirmation that restates the choice and says the case ends, the footer | 1440 |
| 6 | `06-debrief-correct.png` | Debrief | After the correct accusation from the solved playthrough | The verdict, the score, the four lines of enquiry with "Investigated" and "Never asked" | 1440 |
| 7 | `07-debrief-wrong.png` | Debrief | After the accusation from `playthrough-wrong.md`, in a second session | The wrong verdict, score 0, the lines of enquiry that were never opened, and no culprit named | 1440 |
| 8 | `08-case-file-light.png` | Case File | Same as shot 1, light theme | Proof both themes are complete | 1440 |
| 9 | `09-interrogation-mobile.png` | Interrogation | Same answer as shot 3, "How we know" open | The evidence table scrolling inside its own container, the page not scrolling sideways | 390 |

## Fabric workspace shots

These show the judges the Fabric side of the entry. Capture with browser
chrome so the Fabric address bar is visible. Crop out the account menu.

| # | File name | What to show |
| --- | --- | --- |
| 10 | `10-workspace-items.png` | The FabricAppsPlayground item list filtered to the five Ghost Rows items: the app, its SQL database, the Lakehouse, the notebook and the semantic model |
| 11 | `11-notebook-run.png` | The generator notebook's last successful run, showing the duration and the row counts it printed |
| 12 | `12-semantic-model.png` | The model view of `ghost_rows_ledger_model` with its seven tables and relationships, and no CaseSolution table |

## Captions

Use these captions in the post and the write-up. They are written to stand
alone.

1. The case file. Twelve questions, one accusation, and the limits stated
   before anything is spent.
2. An answer in the interrogation room. Every answer is plain language, and
   every one can be opened.
3. "How we know". The template that answered the question, its parameters,
   and the rows it ran on. The learning goal of the game in one panel.
4. The evidence board. Pinned answers and the labelled connections between
   them.
5. The accusation. The choice is restated in prose, because there is no
   second attempt.
6. The debrief after a correct accusation. The score, and which lines of
   enquiry were investigated or never asked.
7. The debrief after a wrong accusation. The verdict does not reveal the
   culprit, so a wrong guess cannot be turned into a right one.
8. The same file in daylight. Both themes are complete.
9. The interrogation room on a phone. The ledger scrolls inside its own
   frame.
10. The Fabric workspace behind the game.
11. The generator notebook. The same seed gives the same ledger, every time.
12. The Direct Lake semantic model. Seven tables, and the answer is not one of
    them.

## After capture

- Open every image once at full size. Check for an email address, a token in
  a URL, or a browser extension icon.
- Check that no screenshot shows the culprit's name next to the word
  "solution" or anything from `docs/playthrough-*.md`.
- Pick the five that go in the post and list them in `SUBMISSION_POST.md`.
