# Video script

One short video, three to four minutes, no music, one voice. It shows a
player solving seed 42 honestly, and ends on the debrief of a player who lost
while playing well. Save the result as `docs/submission/ghost-rows-demo.mp4`.

The questions, the templates and the expected rows come from
`docs/playthrough-solved.md` and `docs/playthrough-wrong.md`. Keep both open
while recording. Do not show them on screen.

> The generator fix for finding 30 landed on 08.12.2026. The evidence now
> separates the real crime from the three red herrings, so scene 5 may say the
> accusation is earned. Replay the solved script in the browser first to
> confirm the numbers on screen match `docs/playthrough-solved.md`.

## Before recording

- Dark theme, desktop, 1440 by 900 or larger. Hide the bookmarks bar.
- A fresh session on seed 42. Close every other tab. Turn notifications off.
- Sign in with an account whose display name may be published, or keep the
  header out of frame.
- Rehearse once with the timer running. The questions below are worded so the
  planner routes them to the template named. Do not improvise the wording.
- No cuts in the middle of a question. One take per scene is fine; join them
  afterwards.

## Scenes

### Scene 1. The case file (0:00 to 0:30)

Screen: Case File, before "Start case".

Narration:

> This is Ghost Rows. A procurement ledger, a municipality, and a problem.
> Somebody has manipulated the books. I have twelve questions to find out
> who, and how. Then I get one accusation. The data never lies, but it does
> not volunteer either.

Action: scroll slowly past the briefing and the suspect list. Pause on the two
limits. Click "Start case".

### Scene 2. Two questions, two leads (0:30 to 1:20)

Screen: Interrogation.

Ask: **Who do we pay the most?**

Narration, while the answer loads:

> Every answer is plain language. And under every answer there is a panel
> called "How we know".

Action: open "How we know". Point at the template name and the rows.

> This is the query that answered me, the parameters it ran with, and the
> rows it came back with. The sentence is not the evidence. The rows are.
> The biggest supplier is just big. Volume is not evidence, and the answer
> says so.

Ask: **Does any supplier share a bank account with an employee?**

Action: open "How we know". Let the two rows sit on screen.

> Two suppliers, not one. A supplier paid into an employee's own account is
> the most incriminating thing in this ledger. But there are two of them, and
> this game never gives you the answer in a single question.

Pin the answer as evidence.

### Scene 3. The real line (1:20 to 2:20)

Ask: **Is anyone splitting invoices?**

Action: open "How we know".

> Supplier and approver pairs that keep billing just under the approver's
> own signature limit. Forty times for one pair, thirty nine for another.
> One invoice near a limit is a coincidence. Forty against the same approver
> is a mechanism. Still two candidates.

Ask: **List invoices from VEN0382**

Ask: **List invoices from VEN0211**

Action: open both evidence tables. Point at the purchase order column.

> Same pattern, two suppliers. One has a purchase order behind nearly every
> invoice: a framework contract billed per phase. The other has none. Not
> one. Splitting with paperwork is procurement. Splitting without it is the
> crime.

Pin both. Switch to the Evidence Board for a few seconds and add one link
labelled "no purchase orders".

### Scene 4. Who benefits (2:20 to 2:50)

Ask: **Who approved VEN0382 invoices?**

> One approver, every single time. A supplier approved by several people is
> doing business. A supplier approved every time by one person has an owner.

Show the twelve marks: seven spent, five left.

> Seven questions. Five to spare. I do not need them.

### Scene 5. The accusation and the debrief (2:50 to 3:30)

Screen: Accusation.

Action: choose the suspect and "Split invoices". Pause on the prose
confirmation.

> The game restates the accusation in words before I confirm, because there
> is no second attempt. The server refuses one, not the button.

Confirm. Screen: Debrief.

> Correct. And then the part I built this game for: which lines of enquiry I
> opened, and which I never did. I never looked at leading digits. The
> debrief says so.

### Scene 6. Losing well (3:30 to 4:00)

Cut to a second, pre-recorded session that follows
`docs/playthrough-wrong.md`. Show only the accusation and the debrief.

> Here is a different player. They found the shared bank account, built the
> case, and accused. They were wrong. The verdict does not name the culprit,
> so a wrong guess cannot be turned into a right one. And the debrief shows
> what they never asked: approval limits, leading digits. One signal is
> never enough. That is the lesson, and it lands harder from a loss.

### Closing card (4:00 to 4:10)

A still of the Case File with the footer visible.

> Ghost Rows. Built on Microsoft Fabric with Rayfin 2.0. Every name, account
> and amount is synthetic. Ask how it knows.

## After recording

- Watch it once at full size. Check for an email address, a token in a URL,
  or a notification.
- Check that no frame shows `docs/playthrough-*.md` or the word "solution".
- Check every date on screen reads DD.MM.YYYY.
- Export at 1080p, H.264, under 100 MB if the channel has an upload limit.
- Record the final length and the file name in `SUBMISSION_POST.md`.
