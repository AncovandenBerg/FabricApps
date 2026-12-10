import { useEffect } from 'react';

import { METHODS } from './methods';
import { buzz, thud } from './sound';
import { Button, Stamp } from './ui';
import { QUESTION_BUDGET } from './useGame';
import type { Turn, Verdict } from './useGame';

/**
 * Screen 5. What the player missed, as a typed report on the desk.
 *
 * Section 8 also asks for "the questions that the best players asked". There
 * is no such data: nobody else has played this case, and inventing a
 * leaderboard would be a fabricated statistic in a game whose entire subject
 * is checking claims against evidence. Section 12 lists the debrief
 * statistics as cuttable, so that part is cut and this is the honest version.
 *
 * What is here is derived from the player's own twelve questions: which lines
 * of enquiry they opened, and which they never did. That is a real answer to
 * "where was I correct but incomplete", and it is the most useful thing the
 * game can say at the end.
 */

/** Which template counts as having investigated which pattern. */
const LINES: { code: string; label: string; templates: string[] }[] = [
  {
    code: 'SHARED_IBAN',
    label: 'Bank accounts',
    templates: ['iban_matches'],
  },
  {
    code: 'SPLIT',
    label: 'Approval limits',
    templates: ['invoices_near_limit'],
  },
  {
    code: 'BENFORD',
    label: 'Leading digits',
    templates: ['first_digit_distribution'],
  },
  {
    code: 'GHOST_VENDOR',
    label: 'Missing purchase orders',
    templates: ['vendors_without_po', 'new_vendors_since'],
  },
];

/**
 * The mark in red ink in the corner. It is the score, folded into a letter,
 * and a wrong accusation is a fail whatever the questions cost.
 */
function grade(verdict: Verdict): string {
  if (!verdict.correct) return 'F';
  if (verdict.score >= 85) return 'A';
  if (verdict.score >= 65) return 'B';
  if (verdict.score >= 45) return 'C';
  return 'D';
}

export function Debrief({
  verdict,
  turns,
  onReview,
  onRetry,
  busy = false,
}: {
  verdict: Verdict;
  turns: Turn[];
  onReview: () => void;
  onRetry: () => void;
  busy?: boolean;
}) {
  useEffect(() => {
    if (verdict.correct) thud();
    else buzz();
  }, [verdict.correct]);

  const used = new Set(turns.map((turn) => turn.templateId));
  const opened = LINES.filter((line) =>
    line.templates.some((template) => used.has(template))
  );
  const missed = LINES.filter(
    (line) => !line.templates.some((template) => used.has(template))
  );

  const chronological = [...turns].reverse();
  const rowsSeen = turns.reduce((sum, turn) => sum + turn.rows.length, 0);

  return (
    <article className="report">
      <header className="report-head">
        <span>Ministry of Finance</span>
        <span>Investigation report</span>
      </header>

      <div className="grid gap-600 xl:grid-cols-2">
        <div className="flex flex-col gap-600">
          <section className="report-verdict">
            <div className="report-stamp">
              {verdict.correct ? (
                <Stamp tone="ok">Case closed</Stamp>
              ) : (
                <Stamp tone="no">Denied</Stamp>
              )}
            </div>
            <h1
              className={
                'report-result '
                + (verdict.correct ? 'text-[#2f6a38]' : 'text-[#9e2b22]')
              }
            >
              {verdict.correct ? 'You got them.' : 'Wrong person, or wrong method.'}
            </h1>
            <p className="mt-300 text-400 leading-500">
              {verdict.methodExplanation}
            </p>
            <dl className="report-fields">
              <div>
                <dt>Score</dt>
                <dd>{verdict.score}</dd>
              </div>
              <div>
                <dt>Questions used</dt>
                <dd>{verdict.questionsUsed}</dd>
              </div>
              <div>
                <dt>Rows examined</dt>
                <dd>{rowsSeen.toLocaleString('en-GB')}</dd>
              </div>
            </dl>
            <p className="report-grade" aria-label={`Grade ${grade(verdict)}`}>
              <span aria-hidden="true">{grade(verdict)}</span>
            </p>
          </section>

          <section>
            <h2 className="report-h">Your twelve questions</h2>
            <ol className="report-tickets">
              {Array.from({ length: QUESTION_BUDGET }, (_, index) => {
                const turn = chronological[index];
                return (
                  <li
                    key={index}
                    title={turn ? `${turn.question} (${turn.templateId})` : 'Not used'}
                    className={turn ? 'is-used' : undefined}
                  >
                    {index + 1}
                  </li>
                );
              })}
            </ol>
            <ul className="mt-400 flex flex-col gap-200">
              {chronological.map((turn, index) => (
                <li key={turn.id} className="flex gap-300 text-300 leading-400">
                  <span className="font-numeric text-[#8a2a1e]">{index + 1}</span>
                  <span className="min-w-0 flex-1">{turn.question}</span>
                  <span className="font-mono text-200 opacity-70">
                    {turn.rows.length} rows
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex flex-col gap-600">
          <section>
            <h2 className="report-h">What you looked at</h2>
            <p className="text-300 leading-400 opacity-80">
              Four patterns in this ledger look like fraud. Here is how many
              of them you actually opened.
            </p>
            <ul className="mt-300 flex flex-col">
              {LINES.map((line) => {
                const wasOpened = opened.includes(line);
                return (
                  <li key={line.code} className="report-line">
                    <span className="text-300">{line.label}</span>
                    <span
                      className={wasOpened ? 'report-yes' : 'report-no'}
                    >
                      <span aria-hidden="true">{wasOpened ? '✔' : '✘'}</span>{' '}
                      {wasOpened ? 'Investigated' : 'Never asked'}
                    </span>
                  </li>
                );
              })}
            </ul>
            {missed.length > 0 && (
              <p className="mt-400 text-300 leading-400">
                {missed.length === LINES.length
                  ? 'You accused someone without opening a single line of enquiry.'
                  : `You never looked at ${missed
                      .map((line) => line.label.toLowerCase())
                      .join(', ')}. An answer can be right about what it shows and still miss the case.`}
              </p>
            )}
          </section>

          <section>
            <h2 className="report-h">The four methods</h2>
            <ul className="flex flex-col gap-300">
              {METHODS.map((method) => (
                <li key={method.code} className="report-line block">
                  <p className="text-300 font-semibold">{method.label}</p>
                  <p className="text-200 leading-300 opacity-75">
                    {method.detail}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          <div className="flex flex-wrap gap-300">
            <Button onClick={onRetry} disabled={busy}>
              {busy ? 'Opening a new file' : 'Try again'}
            </Button>
            <Button tone="quiet" onClick={onReview}>
              Read back the case file
            </Button>
          </div>
          <p className="text-200 leading-300 opacity-70">
            Try again opens a new attempt at this case with twelve fresh
            questions. Your old attempt stays in the record.
          </p>
        </div>
      </div>
    </article>
  );
}
