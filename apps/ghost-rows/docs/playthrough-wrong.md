# Playthrough: the case lost

> **Spoilers.** This names the culprit for seed 42 in order to avoid them.

**Case:** seed 42, "The 400 Suppliers"
**Accusation this script makes:** James Easterby (EMP0049), method
`SHARED_IBAN`
**Expected result:** wrong, score 0

This is not a script of someone playing badly. Every question below is a
reasonable one. It fails because a supplier paid into an employee's personal
account is the most incriminating-looking thing in the ledger, and it is not
the crime this time. **The ledger does say so**: three answers in this run
contradict the theory, and the player explains each one away. That is the
lesson, and it is why this loss is worth recording.

If you only record one losing run, record this one.

---

## 1. Find the most damning thing in the ledger

> Does any supplier share a bank account with an employee?

`iban_matches`

Two rows. One is Yardley Consulting Group (VEN0341), paid into an account
belonging to James Easterby, a Manager with a 50,000 limit. The other is
Tarrant Construction Group (VEN0316), paid into Rachel Rawlins's account.

A supplier paid into a manager's own bank account. It is hard to look at that
row and not feel the case is closed.

## 2. Build the case

> Tell me about VEN0341

`vendor_details`

The supplier record: town, company number, the account, and a creation date of
27.08.2021. Nothing here contradicts the theory, which is how a wrong theory
survives its first test.

## 3. Mistake volume for evidence

> Who approved the most invoices?

`approvals_by_approver`

Rachel Rawlins (EMP0113) tops this list with 397 approvals, and **James
Easterby is second with 343**. The player's own suspect is one of the busiest
people in the building. That feels like corroboration. It is not.

Read the **role** and **approval limit** columns in the result. Approving a
great deal is what a manager does all day. The person at the top, Rachel
Rawlins, is the other half of the bank account pair, so volume cannot tell the
two apart, and it cannot be the crime. A player who reads the list as "my
suspect is near the top" has mistaken volume for evidence.

## 4. The question that would have saved the run

> Who approved VEN0341 invoices?

`approvers_for_vendor`

**This is the fork in the road.** The answer shows VEN0341 approved by **ten
different people**. James Easterby signed 8 of the 23 invoices, more than
anyone else, and the next person signed 5. The player reads "he signs more of
it than anyone" as support. A supplier run by an approver would be approved by
that approver every time. Here the other nine approvers have signed 15 invoices
between them.

The theory should have taken a hit here, and it does not. The answer is the
opposite of a single signer who has an owner. Asking the same question about
the **other** IBAN match would have shown Tarrant Construction Group (VEN0316)
with **twelve** distinct approvers, Rachel Rawlins among them with 3 of 20. Both
look like genuine sole traders on the payroll, which is what a shared account
usually is.

One signal is never enough in this game, and one signal that the next answer
weakens is worse than none.

### The analyst would have shown the same fork

The analyst is not used in this run, which is part of why it loses. For
2 questions each it would have put the two IBAN suppliers side by side. Type
each question and click **Consult the analyst**. Enter would send a plain Ask
instead:

> How normal is VEN0341?

> How normal is VEN0316?

| Signal | VEN0341 Yardley | VEN0316 Tarrant | Typical supplier |
| --- | --- | --- | --- |
| Invoices with no purchase order | **91%**, above 99% of peers | 5%, above 8% | 12% |
| Invoices signed by the busiest approver | **100%**, above 98% of peers | 25%, above 94% | 13% |

Yardley is extreme on both. Tarrant is ordinary on purchase orders and has
several approvers. That is the contrast the run never looked for. It also
costs 4 questions, which is why a player who has spent eight on confirming one
theory has nothing left to test it with.

## 5. Check the money trail

> Show invoices from VEN0341

`invoices_by_vendor`

Of the 23 invoices, 20 have a purchase order, which is 87%. A player who is
looking for support reads this as "mostly normal, so the fraud must be in the
three that do not". That is the second half of the confirmation bias: every
question from here is asked to support the theory, not to test it. Compare
the guilty supplier in `playthrough-solved.md`, which has 40 invoices and not
one purchase order.

## 6. Rule out the obvious defence

> Show spend by month

`spend_by_month`

A player wants to be sure the supplier is not simply a December spender. The
chart shows the year-end spike is ledger wide. It does not point at VEN0341,
so the player reads it as "nothing to explain away" and moves on.

## 7. Look at the suppliers that are new

> Which suppliers are new since 01.07.2026?

`new_vendors_since`

VEN0341 is not on the list. It was created on 27.08.2021, so the player takes
it to be long established, a trusted supplier turned bad. The answer is read as
support when it could as easily be read as nothing. Plausible, and untested.

## 8. Ask about the person, not the supplier

> Who approved the most invoices?

`approvals_by_approver`

This is a repeat of step 3, asked again because the player wants the answer to
come back differently. It does not. Eight questions are now spent and not one
of them asked the question that mattered, which is what the **other** IBAN
match looks like. The game does not stop the player doing this. It only shows
them afterwards.

### The analyst would have shown the same fork

The analyst is not used in this run, which is part of why it loses. For
2 questions each it would have put the two IBAN suppliers side by side. Type
each question and click **Consult the analyst**. Enter would send a plain Ask
instead:

> How normal is VEN0341?

> How normal is VEN0316?

| Signal | VEN0341 Yardley | VEN0316 Tarrant | Typical supplier |
| --- | --- | --- | --- |
| Invoices with no purchase order | 13%, above 55% of peers | 15%, above 67% | 12% |
| Invoices signed by the busiest approver | 35%, above 98% of peers | 20%, above 87% | 13% |

Neither is extreme on purchase orders. Yardley is high on approver
concentration, which is the signal that tempted the player, and 35% is still a
long way from the 100% the guilty supplier shows. It costs 4 questions, which is
why a player who has spent eight confirming one theory has nothing left to test
it with.

## Pin and connect, to see a wrong theory on the board

A wrong run is also the best way to show the Evidence Board, because the board
makes a one sided case visible.

**Where to pin.** In the Interrogation room, press **Pin as evidence** at the
bottom right of an answer. Pin steps 1, 2, 4 and 5. They are all about
VEN0341 and James Easterby.

**Where to connect.** Open **Evidence board**, find **Connect two cards**,
choose **From** and **To**, write a reason under **Why are these connected**
and press **Draw the line**.

| From | To | Why are these connected |
| --- | --- | --- |
| Bank account matches | Approvers for VEN0341 | Paid to the man who signs |
| Approvers for VEN0341 | VEN0341 invoices | He signed them all |

Look at the **Connection map**. Every card hangs off one supplier and there is
no second candidate anywhere on it. That is the lesson in a picture: a board
with a single story and no rival is a board the player did not test. Compare it
with the board in `playthrough-solved.md`, which carries two suppliers side by
side.

The one pin that would have fixed it is the **other** IBAN match, Tarrant
Construction Group (VEN0316). It never gets a card here, and nothing on the
board asks why not. The guilty supplier, Bramley Logistics Holdings (VEN0382),
does not appear on the board at all.

## The accusation

Go to **Accusation**.

- **Who:** James Easterby
- **How:** Shared bank account

Confirm.

**Expected verdict:** wrong, score 0. The verdict says only that this was not
what happened. It deliberately does not reveal who did it, so a wrong
accusation cannot be turned into a right one by reading the response.

---

## Why this is the demo worth recording

Four patterns look like fraud. The player did nothing stupid. They found the
most incriminating signal in the ledger and kept confirming it, spending eight
questions and never testing it.

The debrief then shows the cost of stopping early: it lists which of the four
lines of enquiry were never opened. This run never asks about approval limits
or leading digits, so the debrief names both. Approval limits is the line that
would have found the guilty supplier.

That is the lesson the game is teaching, and it lands harder from a loss than
from a win.

> **This loss is fair.** The player could have found the right answer. The
> ledger has one supplier with no purchase orders and a single signer who
> bills under a limit, and this run never asks about limits. Unlike earlier
> versions of this case, the evidence decides the method, so the narration may
> say the player could have deduced it.

## What this run also tests

- A wrong accusation scores 0 and closes the case.
- The verdict withholds the culprit.
- A second accusation is refused by the server, not by a disabled button.
  Reload the page and try again: the session is already closed and `judge`
  rejects it.
- The debrief's "never asked" list is derived from the player's own questions.
- **Try again** on the verdict screen opens a fresh attempt at the same case.
  It needs no reload, because the closed session is replaced by a new one.
- **A run that skips the analyst is not penalised for it.** The debrief lists
  lines of enquiry, not the analyst. The analyst is a second route to the same
  evidence, never a required one.
- The board and the connection map work with a theory that is wrong. Nothing
  on them tells the player they are wrong, which is intentional.
