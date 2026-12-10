import { useEffect } from 'react';

import { METHODS } from './methods';
import { buzz, thud } from './sound';
import { Button, Panel, Stamp } from './ui';
import { QUESTION_BUDGET } from './useGame';
import type { Turn, Verdict } from './useGame';

/**
 * Screen 5. What the player missed.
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
    <div className="grid gap-500 xl:grid-cols-2">
    <div className="flex flex-col gap-500">
      <Panel label="Verdict">
        <div className="absolute right-400 top-600">
          {verdict.correct ? (
            <Stamp tone="ok">Case closed</Stamp>
          ) : (
            <Stamp tone="no">Denied</Stamp>
          )}
        </div>
        <h1
          className={
            'font-heading text-hero-700 font-bold leading-hero-700 sm:text-hero-800 sm:leading-hero-800 '
            + (verdict.correct ? 'text-primary' : 'text-destructive')
          }
        >
          {verdict.correct ? 'You got them.' : 'Wrong person, or wrong method.'}
        </h1>
        <p className="mt-300 text-400 leading-500">{verdict.methodExplanation}</p>
        <dl className="mt-400 flex flex-wrap gap-600 border-t border-border pt-400">
          <div>
            <dt className="font-heading text-200 uppercase tracking-[0.14em] text-muted-foreground">
              Score
            </dt>
            <dd className="font-numeric text-hero-700 tabular-nums">
              {verdict.score}
            </dd>
          </div>
          <div>
            <dt className="font-heading text-200 uppercase tracking-[0.14em] text-muted-foreground">
              Questions used
            </dt>
            <dd className="font-numeric text-hero-700 tabular-nums">
              {verdict.questionsUsed}
            </dd>
          </div>
          <div>
            <dt className="font-heading text-200 uppercase tracking-[0.14em] text-muted-foreground">
              Rows examined
            </dt>
            <dd className="font-numeric text-hero-700 tabular-nums">
              {rowsSeen.toLocaleString('en-GB')}
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel label="Your twelve questions">
        <ol className="grid grid-cols-6 gap-200 sm:grid-cols-12">
          {Array.from({ length: QUESTION_BUDGET }, (_, index) => {
            const turn = chronological[index];
            return (
              <li
                key={index}
                title={turn ? `${turn.question} (${turn.templateId})` : 'Not used'}
                className={
                  'flex h-[48px] items-center justify-center font-numeric text-200 '
                  + (turn
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-dashed border-border text-muted-foreground')
                }
              >
                {index + 1}
              </li>
            );
          })}
        </ol>
        <ul className="mt-400 flex flex-col gap-200">
          {chronological.map((turn, index) => (
            <li key={turn.id} className="flex gap-300 text-300 leading-400">
              <span className="font-numeric text-primary">{index + 1}</span>
              <span className="min-w-0 flex-1">{turn.question}</span>
              <span className="font-mono text-200 text-muted-foreground">
                {turn.rows.length} rows
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
    <div className="flex flex-col gap-500">
      <Panel label="What you looked at">
        <p className="text-300 leading-400 text-muted-foreground">
          Four patterns in this ledger look like fraud. Here is how many of
          them you actually opened.
        </p>
        <ul className="mt-400 flex flex-col">
          {LINES.map((line) => {
            const wasOpened = opened.includes(line);
            return (
              <li
                key={line.code}
                className="flex items-center justify-between gap-300 border-b border-border py-300 last:border-b-0"
              >
                <span className="text-300">{line.label}</span>
                <span
                  className={
                    'font-heading text-200 font-semibold uppercase tracking-[0.14em] '
                    + (wasOpened ? 'text-primary' : 'text-muted-foreground')
                  }
                >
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
      </Panel>

      <Panel label="The four methods">
        <ul className="flex flex-col gap-300">
          {METHODS.map((method) => (
            <li key={method.code} className="border-b border-border pb-300 last:border-b-0 last:pb-0">
              <p className="text-300 font-semibold">{method.label}</p>
              <p className="text-200 leading-300 text-muted-foreground">
                {method.detail}
              </p>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="flex flex-wrap gap-300">
        <Button onClick={onRetry} disabled={busy}>
          {busy ? 'Opening a new file' : 'Try again'}
        </Button>
        <Button tone="quiet" onClick={onReview}>
          Read back the case file
        </Button>
      </div>
      <p className="text-200 leading-300 text-muted-foreground">
        Try again opens a new attempt at this case with twelve fresh questions.
        Your old attempt stays in the record.
      </p>
    </div>
    </div>
  );
}
