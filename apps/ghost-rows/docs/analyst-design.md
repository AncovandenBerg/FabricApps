# Design: consult the analyst (DAX over the semantic model)

Status: built and deployed 08.12.2026. Decisions taken: cost 2, explicit button, refund on failure, weakened rule 2 accepted. One addition to this design: refunds are capped at 2 per session.
Replaces: the Fabric IQ "consult the analyst" move in section 0 of `HANDOVER.md`.
Why it was replaced: Fabric IQ returns `FeatureNotSupported` on this tenant.
See `AGENT_LOG.md`, 08.12.2026.

## 1. The job of the move

The ordinary question (`ask`, 1 question) shows rows. Rows tell a player what
happened, not whether it is unusual. The eleven SQL templates already cover
Benford digits, purchase order gaps, approver load and IBAN matches, so a
second path that repeats them would only be a different engine.

The analyst has a different job: **it says how unusual something is.** Every
answer compares one supplier or one approver with all the others. That is the
step a good investigator takes after finding a suspicious row, and it is the
learning goal in a new form: do not trust a number until you know what normal
looks like.

This is also what the semantic model is good at. Percentile ranks over 400
suppliers are a few lines of DAX and an awkward window query in T-SQL.

## 2. Three templates

Each takes one id and returns one row per signal, with the value, the peer
median and the percentile.

| Template | Input | Signals returned |
| --- | --- | --- |
| `vendor_vs_peers` | `vendor_id` | Share of invoices without a purchase order. Share of invoices within 8 percent of an approver limit. Share of approvals by the busiest single approver. Leading digit distance from Benford. |
| `approver_vs_peers` | `employee_id` | Approvals made. Share of approvals going to the busiest single supplier. Share of approved invoices within 8 percent of this approver's own limit. |
| `vendor_season` | `vendor_id` | Monthly spend as a share of the year, next to the same shape for all suppliers. Separates the December spike from a supplier that only invoices at year end. |

They compare, they do not accuse. No template returns a culprit, a method code
or a ranked list of suspects.

## 3. The player flow

An explicit button, not a smarter text box. The ask box stays at 1 question. A
second button, "Consult the analyst (2 questions)", shows the price before it is
pressed. The player picks the mode, so nothing has to guess which one was
meant, and the cost is never a surprise.

The analyst box takes the same free text. The planner picks one of the three
templates and an id, exactly as it does for `ask`, but only from the analyst
list.

## 4. The server and browser sequence

A semantic model is not reachable from a function. The Rayfin docs say so in
`functions/connections/index.md`: use the `fabric-semanticmodel` connector. That
connector runs as the signed in user, in the browser. So the call has to be in
three steps, with the money taken first.

1. **`askAnalyst(sessionId, question)`, new function.** Loads the session,
   charges 2 with the same conditional UPDATE as `chargeBudget`, plans among the
   analyst templates, validates the choice, stores a `Question` row with the
   template id and parameters, and returns `{ questionId, templateId, paramsJson, dax }`.
2. **Browser.** Runs `client.connectors.ledger.executeQuery({ query: dax })` and
   gets the rows.
3. **`recordAnalyst(questionId, rows)`, new function.** Checks the question
   belongs to the caller and has no answer yet, narrates the rows, stores the
   evidence, and returns the answer. Idempotent: a second call returns the
   stored answer and does not change it.

If step 2 fails, the question has been paid for and has no answer. The player
gets the 2 questions back through `recordAnalyst` with an error flag, but only
once per question, and only when the row has no evidence yet.

## 5. Where this weakens the hard rules

Said plainly, because the write-up needs it.

**Rule 2 (budget on the server only).** The charge is on the server and comes
first. It cannot be made to hold completely. The browser holds a connector that
runs any DAX the signed in user is allowed to run, and the user is a member of
the workspace. A player who opens the developer tools can query the ledger
without paying. What the server guarantees is that the game offers no unpaid
route. It does not guarantee that no unpaid route exists.

Why this is acceptable here: the score is `100 - 5 * questions used`, so a free
query does improve a score. But it is the player's own data and the player's
own screenshot, nothing is shared, and the submission is screenshots and a
video. The SQL path has no such gap and stays the default.

**Rule 3 (parameterized queries only).** DAX over this connector takes a query
string and no parameters. The input type has `query` and a row limit, nothing
else. So the value has to go into the text. Controls that replace the usual
protection:

- The DAX text is fixed per template in the function, never built from player
  text.
- The only values inserted are ids, and each must match `^VEN\d{4}$` or
  `^EMP\d{4}$` before it is inserted. Nothing else can be inserted.
- The planner's output is untrusted and goes through the same
  `validateChoice` step as for `ask`.
- A unit test asserts that every template's DAX, with the longest possible
  valid id, contains no character outside a fixed set.

**Rule 1 (`CaseSolution`).** Not affected. The model has seven ledger tables and
no solution table. A test reads the model definition and fails if one appears.

## 6. Keeping the case solvable and not trivial

Each pattern has two carriers, one guilty and one innocent, and no single
question may name the culprit. The analyst must not break that.

- Run each template against both carriers for all four patterns, on several
  seeds, using the Python reference in `notebooks/ghost_rows/queries.py` style.
  Assert that for every template the culprit's carrier and its twin are not
  separated by the template alone.
- If a template does separate them, remove the signal that does it. The most
  likely one is the approver concentration in `vendor_vs_peers`.

This test is the gate. If it cannot pass, the analyst ships with fewer signals.

## 7. Verifying DAX

There is no local DAX engine, so a unit test cannot run the queries. Two checks
stand in for it:

- `scripts/verify-analyst.mjs` runs each template through the Power BI
  `executeQueries` API as the signed in user, for a known carrier, and compares
  the result with the pandas reference. This is the same call that verified the
  model on 08.12.2026.
- The diagnostics page gets one button per template, for the browser path.

## 8. Changes needed

| Area | Change |
| --- | --- |
| `packages/functions` | New `analyst.ts` with the three templates and `validateAnalystChoice`. New functions `askAnalyst` and `recordAnalyst`. Planner gets an analyst rule set. |
| `packages/shared` | Contract types for the two functions. |
| `packages/data` | `Question` gets `mode` and a `status` (`paid`, `answered`, `refunded`). Schema apply needed. |
| `packages/frontend` | Mode button on the interrogation screen with the price. Browser call and `recordAnalyst`. "How we know" shows the DAX text for analyst answers. |
| `rayfin/rayfin.yml` | Remove the dead `assistant` connector. |
| Tests | DAX character test, twin separation test, refund once test, concurrent charge test for `askAnalyst`. |
| Docs | Write-up section on the Fabric IQ attempt and the two weakened rules. Playthroughs gain one analyst step. |

## 9. Alternative: do it in SQL

The same three comparisons can be written in T-SQL with `PERCENT_RANK` over the
app database copy. That keeps rules 2 and 3 intact, runs inside one function,
and needs no browser step. It costs the Fabric story: the semantic model would
be unused, and "use of Fabric Apps" is a judged criterion.

Recommended: DAX, as designed above, with the weakening stated in the write-up.
Fallback if step 6 or the browser path proves unreliable: SQL.

## 10. Open decisions for Anco

1. Cost of the analyst move. 2 as agreed, or 3, since each answer replaces
   several SQL questions.
2. Explicit button, as recommended, or routing by keywords.
3. Refund on failure, as recommended, or no refund.
4. Whether the weakened rule 2 is acceptable for the submission, or the move
   goes to SQL.
