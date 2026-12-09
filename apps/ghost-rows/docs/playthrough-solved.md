# Playthrough: the case solved

> **Spoilers.** This names the culprit for seed 42. It exists so the demo and
> the screenshots can be recorded without fishing, and so `judge` can be tested
> on a correct accusation. Do not read it before playing the case honestly: an
> honest run is the only thing that tells you whether the game works.

**Case:** seed 42, "The 400 Suppliers"
**Answer:** Charlotte Ashcroft (EMP0021), method `SPLIT`, through Bramley
Logistics Holdings (VEN0382)
**Expected result:** correct, score 65 after seven questions

Every question below is written in wording the planner routes correctly, and
each is listed with the template it lands on so you can check "How we know" on
screen.

> **The accusation is earned by the data.** Of the four patterns, only the
> split invoices carry a guilty-shaped supplier. The other three each have two
> suppliers that look wrong on the surface and have an ordinary explanation
> underneath. See "Why the other three are not the crime" at the bottom, and
> `AGENT_LOG.md` for 08.12.2026 (finding 30, fixed).

---

## 1. Get your bearings

> Who do we pay the most?

`top_vendors_by_spend`

Ranks suppliers by total invoiced. The top entry is VEN0310, 900 invoices and
2.2 million euro, a legitimately large supplier and one of three planted red
herrings. Volume is not evidence, and the answer says so.

Look at second place. **Bramley Logistics Holdings (VEN0382) is there with just
40 invoices and 1.9 million euro.** That is about 48,000 an invoice, against a
few thousand for most suppliers. It is the first thing in the ledger that
looks odd for its size, and it is the crime. Do not narrate it yet.

## 2. Follow the money

> Does any supplier share a bank account with an employee?

`iban_matches`

**Two** rows, not one:

- Tarrant Construction Group (VEN0316), paid into Rachel Rawlins's account
- Yardley Consulting Group (VEN0341), paid into James Easterby's account

Every pattern in this ledger is carried by two suppliers, so no single question
can name a culprit. Note both supplier ids. A supplier paid into an employee's
account is the most alarming-looking row in the ledger. Whether it is the
crime is a separate question, and the ledger can answer it.

## 3. Open the real line

> Is anyone splitting invoices?

`invoices_near_limit`

Supplier and approver **pairs** that repeatedly bill in the top eight percent
of that approver's own limit, with the limit shown. Two pairs come back:

- Bramley Logistics Holdings (VEN0382) with Charlotte Ashcroft, 40 times
- Marchant Transport & Sons (VEN0211) with Peter Irving, 39 times

One invoice near a limit is a coincidence. Forty against the same approver is
a mechanism. You still have two candidates.

## 4 and 5. Separate the twins

> List invoices from VEN0382

> List invoices from VEN0211

Both route to `invoices_by_vendor`. Put the two tables side by side and look at
the **po id** column.

| Supplier | Invoices | With a purchase order |
| --- | --- | --- |
| VEN0382 Bramley Logistics Holdings | 40 | **0** |
| VEN0211 Marchant Transport & Sons | 39 | **37 (95%)** |

This is the deduction the pair rests on. Both suppliers split invoices under a
signature limit. One did it against a framework contract billed per phase, and
every phase that was really delivered left a purchase order behind. The other
has not a single one.

Splitting with paperwork is procurement. Splitting without it is the crime.

## 6. Check the other lines before committing

> Are there any missing purchase orders?

`vendors_without_po`

Three suppliers: VEN0095, VEN0342 and VEN0382. Worth opening so the debrief
does not tell you that you ignored half the ledger, and it confirms VEN0382 has
no orders at all.

## 7. Confirm who benefits

> Who approved VEN0382 invoices?

`approvers_for_vendor`

One approver, every single time: Charlotte Ashcroft, a Manager with a 50,000
limit. A supplier approved by several people is doing business. A supplier
approved every time by one person has an owner.

Compare that with the two suppliers from step 2. VEN0341 has **ten**
approvers and VEN0316 has **twelve**, and both have purchase orders for about
85% of their invoices. That is what a genuine sole trader on the payroll looks
like, and it is why the bank-account lead is a red herring. It takes one
question each to see it (`approvers_for_vendor`), so spend them only if you
want to rule the lead out in front of the camera.

## Optional: consult the analyst

The analyst is the second kind of question. **Ask** shows rows. **Consult the
analyst** says how unusual one supplier or one employee is compared with all
the others, as a position among peers. It costs **2 questions** and needs an
id in the question, such as `VEN0382` or `EMP0021`. A question that names no
one is refused and costs nothing.

Use it after step 5, once you have the two candidates. Type the question, then
**click the Consult the analyst (2 questions) button**. **Do not press Enter.**
Enter always sends a plain Ask, which costs 1 question and does not know the
analyst templates. "How normal is VEN0382?" sent that way matches no ordinary
template, so you get the `top_vendors_by_spend` ranking with a note that the
question was not recognised. The right answer carries an "Analyst" tag, and
"How we know" shows the DAX that ran, with a note that your browser ran it, not
the server.

### A1. Put the two splitters side by side

> How normal is VEN0382?

> How normal is VEN0211?

`vendor_vs_peers`, 2 questions each, so 4 in total.

| Signal | VEN0382 Bramley | VEN0211 Marchant | Typical supplier |
| --- | --- | --- | --- |
| Invoices with no purchase order | **100%**, above 99% of peers | 5%, above 8% of peers | 12% |
| Invoices just under an approval limit | **100%**, above 99% of peers | **100%**, above 99% of peers | 0% |
| Invoices signed by the busiest approver | **100%**, above 98% of peers | **100%**, above 98% of peers | 13% |
| Leading digits from a natural spread | 373, above 98% | 813, above 99% | 7.6 |

Read it as the same deduction as steps 4 and 5, from a different side. Both
suppliers are extreme on the splitting signal, so the analyst cannot choose
between them there. The purchase order row separates them: one is far above
every peer, the other is below most of them.

The leading digit row is a trap worth narrating. **VEN0211 looks worse than
VEN0382**, and the answer ends with "unusual, not guilty". A supplier billed
per phase from a price list fails a digit test honestly.

### A2. Check the person

> Is EMP0021 unusual?

`approver_vs_peers`, 2 questions.

| Signal | Charlotte Ashcroft | Typical approver |
| --- | --- | --- |
| Invoices approved | 195, above 87% of peers | 121 |
| Approvals going to one supplier | 20%, above 90% of peers | 5% |
| Invoices just under her own limit | 20%, above 98% of peers | 1% |

She is not the busiest approver. What stands out is that one in five of her
approvals goes to a single supplier, and that the same fifth sits just under
her own limit.

### A3. Optional: timing

> Does VEN0382 spike in December?

`vendor_season`, 2 questions. Spend by calendar month as a share of the
supplier's total, beside the same shape for all suppliers. It is the analyst
version of step 10, and it shows whether a supplier follows the year-end spike
or only invoices at odd times.

### What the analyst costs

Steps 1 to 7 use 7 questions. The analyst moves above are priced against the
extended run below, not on top of it:

| Run | Questions used | Score if correct |
| --- | --- | --- |
| Steps 1 to 7 only | 7 | 65 |
| Steps 1 to 7, then A1 | 11 | 45 |
| Steps 1 to 7, then A1 and A2 | 13 | not possible, only 12 exist |
| Steps 1 to 7, then A2 only | 9 | 55 |
| Steps 1 to 7, then the extended run (steps 8 to 11) | 11 | 45 |

So the analyst and the extended run are alternatives. Choose A1 if you want to
show the analyst on camera, because it makes the best single comparison.

## Pin and connect as you go

The seven steps above are the questions. This is the note taking that goes
with them, and it is worth doing on camera, because the Evidence Board is where
four separate answers become one argument.

**Where to pin.** Every answer in the Interrogation room ends with a **Pin as
evidence** button, bottom right of the answer. Click it and the button changes
to "Pinned". The tab **Evidence board** shows a count of what you have pinned.
Pin these five answers and skip the rest:

| Pin after step | Card to keep | Why it earns a card |
| --- | --- | --- |
| 2 | Bank account matches | Both supplier ids are in this answer |
| 3 | Invoices near an approval limit | Shows both pairs and the 40 against 39 |
| 4 | VEN0382 invoices | The 40 invoices with no purchase order |
| 5 | VEN0211 invoices | The 37 of 39 that have one |
| 7 | Approvers for VEN0382 | One approver, every time |

Step 1 and step 6 are context, not proof. Leave them unpinned on purpose: a
board with everything on it says nothing.

**Where to connect.** Open **Evidence board**. The panel **Connect two cards**
appears once you have two cards. Choose **From**, choose **To**, write the
reason in **Why are these connected**, then press **Draw the line**. The line
appears under **Connections** and on the **Connection map** on the right.

Draw these four. The wording is a suggestion, because writing your own reason
is the point of the mechanic:

| From | To | Why are these connected |
| --- | --- | --- |
| Invoices near an approval limit | VEN0382 invoices | Same supplier, 40 times |
| VEN0382 invoices | VEN0211 invoices | Both split, only one has orders |
| VEN0382 invoices | Approvers for VEN0382 | One person signed all 40 |
| Bank account matches | Approvers for VEN0382 | Red herring, 10 to 12 approvers elsewhere |

On the map, **VEN0382 invoices** now has three lines, so it is drawn as a
filled dot. That is the hub of the case, and it is the image to screenshot.

---

## Extended run: use more of the twelve

The efficient run above needs seven questions and scores best. A real player
uses more, because they are not sure yet. These extra questions are all sound,
each opens a line the debrief would otherwise call ignored, and none changes
the answer. Ask them before the accusation.

Each costs one question and costs five points (the rule is 100 minus five per
question, so 7 questions score 65, 11 score 45 and 12 score 40). Ask them for
the demo of the learning loop, not for the best score.

### 8. Close the fourth line: leading digits

> Show the first digit distribution

`first_digit_distribution`

With no supplier named this runs over the whole ledger. The new chart plots the
share of invoices starting with each digit against the dashed line a natural
ledger would follow. A healthy ledger sits close to the line, which tells you
the ledger as a whole is clean and the problem is local.

### 9. Look at one supplier's digits

> Show the first digit distribution for VEN0383

`first_digit_distribution` with a supplier

VEN0383 is the supplier planted for this pattern, and it is the one to read.
Expect red bars: too many 5s to 9s, and round numbers. Compare it with the
chart from step 8. This is the clearest example in the game of a chart showing
something a table of 26 rows would hide.

Note that VEN0383 is **not** the crime here, even though its digits look as
wrong as VEN0382's. It has a purchase order for 89% of its invoices, and only
7% of its amounts are distinct: a few prices repeated, which is what a price
list looks like. Invented figures do not repeat. See "Why the other three are
not the crime".

### 10. Rule out seasonality

> Show spend by month

`spend_by_month`

One column stands out in December. That is year-end budget spend, and it is a
planted red herring. The point of the question is to learn what a normal spike
looks like, so you do not mistake it for a scheme later.

### 11. Check who is new

> Which suppliers are new since 01.07.2026?

`new_vendors_since`

Recently created suppliers, 17 of them. VEN0342 and VEN0095 are the two with
no purchase orders at all, and either looks like a ghost supplier. Neither is
the crime: each is approved by eight to ten different people. Pin
this answer too, and go back and pin step 6 (missing purchase orders), which
you skipped earlier. Connect the two with the reason "New, and never had an
order". That makes seven cards.

You have now used 11 questions. Ask one more only if you want to put a question
to the ledger in your own words, for example "Who approved the most invoices?"
(`approvals_by_approver`). The top of that list is Rachel Rawlins (EMP0113), a
Manager with 397 approvals, and second comes James Easterby (EMP0049) with
343. Both are on the suspect list through the bank account lead. Volume is not
evidence.

> **Known mismatch.** The generator plants a busy approver as a red herring,
> Neil Jepson (EMP0002), a Director. At 274 approvals he ties for eighth, so the
> list does not point at him. The people who top it are ordinary
> managers. This does not break the case, but it is not the red
> herring the design describes. See `AGENT_LOG.md` for 08.12.2026.

## 12. The accusation

Go to **Accusation**.

- **Who:** Charlotte Ashcroft
- **How:** Split invoices

Confirm. The dialogue restates the choice in words first, because there is no
second attempt.

**Expected verdict:** correct. Score 65 after seven questions. Finish in fewer
and the score goes up by five a question. After the extended run of 11 questions it is 45,
by the same rule.

After the verdict, **Try again** opens a fresh attempt at the same case with
twelve new questions and an empty board. Use it to record a second run
without reloading the app.

---

## Why the other three are not the crime

Steps 1 to 7 narrow each pattern from two suppliers to one. The generator now
makes the three wrong patterns innocent on that evidence. Each wrong pattern has
two carriers, and both of them pass the corroboration test that the real crime
fails:

| Pattern | Suppliers | PO coverage | Distinct approvers | Why it is innocent |
| --- | --- | --- | --- | --- |
| SPLIT (the crime) | VEN0382 | **0%** | **1** | Splits, no orders, one signer |
| SPLIT (twin) | VEN0211 | 95% | 1 | Framework contract, billed per phase |
| SHARED_IBAN | VEN0341, VEN0316 | 87%, 85% | 10, 12 | Shared account, many approvers, real orders |
| BENFORD | VEN0383, VEN0031 | 89%, 95% | 1 | Digits are off, but amounts repeat: a price list |
| GHOST_VENDOR | VEN0342, VEN0095 | 0% | 10, 8 | New and without orders, but many approvers |

Only VEN0382 has no purchase order **and** a single signer **and** splits under
a limit. That is the deduction behind the accusation, and each row can be read
off a template the player has: `invoices_by_vendor`, `approvers_for_vendor`,
`vendors_without_po`.

Two cautions for the narration:

- A player can reach the accusation without proving every other row. Steps 1
  to 7 prove VEN0382 is guilty-shaped, and they show VEN0095 and VEN0342 have
  no orders. The approver spread of the ghost twins and the IBAN twins takes
  further questions, which is where the extended run helps.
- BENFORD is the one the analyst cannot separate. The twins differ in how often
  amounts repeat, and the analyst has no such signal. It is separated by
  listing the invoices (`invoices_by_vendor`) and seeing the same few amounts.
  Pinned by `test_the_analyst_is_blind_to_what_separates_the_benford_twins`.

## What the debrief should say

This line opens three of the four: bank accounts, approval limits and purchase
orders. It should tell you that you never looked at **leading digits**. That is
accurate, and it is the honest version of "where were you correct but
incomplete".

## What this run tests

- The budget decrements once per question and is enforced on the server.
- Every answer carries its template, its parameters and its rows.
- A correct accusation scores, and the session closes.
- The debrief's "never asked" list is derived from the player's own questions.
- **The analyst charges 2 before it answers.** Ask one, and the counter drops
  by two at once. With one question left the analyst button is disabled and
  **Ask** is not.
- **A question that names no one is refused for free.** Type "is anyone odd?" and
  press the analyst button. The counter does not move.
- **A reload keeps the answers and the budget.** The analyst answer stays in the
  transcript, but its DAX is replaced by a note that it is shown only when the
  answer first arrives.
- **A failed analyst call returns the questions.** To test it, block the
  connector request in the browser's network tab, ask, and expect "The analyst
  could not be reached. Your 2 questions were returned." This path has not been
  exercised in a browser yet. Refunds are capped at 2 per case.
