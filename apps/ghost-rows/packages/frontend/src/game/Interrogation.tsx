import { useState } from 'react';

import { AutoChart } from './charts';
import { formatDate } from './format';
import { Insights } from './Insights';
import { Button, EvidenceTable, Panel } from './ui';
import { ANALYST_COST, QUESTION_BUDGET } from './useGame';
import type { Card, Turn } from './useGame';

const PROMPTS = [
  'Does any supplier share a bank account with an employee?',
  'Is anyone splitting invoices under an approval limit?',
  'Which suppliers invoice without a purchase order?',
  'Who do we pay the most?',
];

/**
 * Screen 2. Where the game is actually played.
 *
 * Every answer carries the template that produced it and the rows it
 * returned, in an element the player can open. That is section 1's learning
 * goal made physical: the summary is a claim, the rows are the evidence, and
 * the game never asks to be taken on trust.
 */
export function Interrogation({
  turns,
  cards,
  questionsLeft,
  busy,
  onAsk,
  onConsult,
  onPin,
  readOnly = false,
}: {
  turns: Turn[];
  cards: Card[];
  questionsLeft: number;
  busy: boolean;
  onAsk: (question: string) => void;
  /** The analyst move. Costs two questions, so it is a separate, priced button. */
  onConsult: (question: string) => void;
  onPin: (turn: Turn, title: string) => void;
  /**
   * Reading the transcript back after the verdict. The session is closed on
   * the server, so asking or pinning would be a call the server refuses.
   * Better to not offer the control than to offer one that fails.
   */
  readOnly?: boolean;
}) {
  const [question, setQuestion] = useState('');
  const spent = questionsLeft === 0;
  const pinnedQuestionIds = new Set(cards.map((card) => card.questionId));

  function submit() {
    const trimmed = question.trim();
    if (trimmed.length < 3 || spent || readOnly) return;
    onAsk(trimmed);
    setQuestion('');
  }

  function consult() {
    const trimmed = question.trim();
    if (trimmed.length < 3 || questionsLeft < ANALYST_COST || readOnly) return;
    onConsult(trimmed);
    setQuestion('');
  }

  return (
    <div className="grid gap-500 xl:grid-cols-[minmax(0,1fr)_minmax(340px,28%)]">
    <div className="flex min-w-0 flex-col gap-500">
      {!readOnly && (
      <Panel label="Interrogation">
        <label
          htmlFor="question"
          className="font-heading text-200 font-semibold uppercase tracking-[0.14em] text-muted-foreground"
        >
          Ask the ledger
        </label>
        <textarea
          id="question"
          value={question}
          rows={3}
          disabled={spent || busy}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            // Enter sends, Shift+Enter adds a line. A question is one line of
            // thought, and reaching for a button each time breaks the rhythm.
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={
            spent
              ? 'You are out of questions. Make the accusation.'
              : 'Ask in plain English.'
          }
          className="mt-200 w-full resize-y rounded-lg border border-input bg-background p-300 text-300 leading-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
        />
        <div className="mt-300 flex flex-wrap items-center gap-300">
          <Button
            onClick={submit}
            disabled={busy || spent || question.trim().length < 3}
          >
            {busy ? 'Asking' : 'Ask (1 question)'}
          </Button>
          <Button
            tone="quiet"
            onClick={consult}
            disabled={
              busy || questionsLeft < ANALYST_COST || question.trim().length < 3
            }
          >
            Consult the analyst ({ANALYST_COST} questions)
          </Button>
          <span className="text-200 text-muted-foreground">
            Enter sends the ask. Shift and Enter for a new line.
          </span>
        </div>
        <p className="mt-200 text-200 text-muted-foreground">
          The analyst says how unusual one supplier or employee is, compared
          with all the others. Name one, for example VEN0123 or EMP0123.
        </p>

        {turns.length === 0 && !spent && (
          <div className="mt-400 flex flex-wrap gap-200">
            {PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => setQuestion(prompt)}
                className="rounded-lg border border-border px-300 py-200 text-left text-200 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
      </Panel>
      )}

      {turns.length === 0 ? (
        <p className="text-300 text-muted-foreground">
          {readOnly
            ? 'You closed this case without asking anything.'
            : 'Nothing asked yet. The ledger is waiting.'}
        </p>
      ) : (
        turns.map((turn) => (
          <Answer
            key={turn.id}
            turn={turn}
            pinned={pinnedQuestionIds.has(turn.id)}
            busy={busy}
            onPin={onPin}
            readOnly={readOnly}
          />
        ))
      )}
    </div>
    <Insights turns={turns} cards={cards} total={QUESTION_BUDGET} />
    </div>
  );
}

function Answer({
  turn,
  pinned,
  busy,
  onPin,
  readOnly,
}: {
  turn: Turn;
  pinned: boolean;
  busy: boolean;
  onPin: (turn: Turn, title: string) => void;
  readOnly: boolean;
}) {
  return (
    <Panel>
      {turn.mode === 'analyst' && (
        <p className="mb-200 font-heading text-200 font-semibold uppercase tracking-[0.14em] text-primary">
          Analyst
        </p>
      )}
      <p className="font-heading text-400 font-semibold leading-500">
        {turn.question}
      </p>
      <p className="mt-300 whitespace-pre-line text-300 leading-400 text-foreground">
        {turn.answer}
      </p>

      {turn.rows.length > 1 && (
        <div className="mt-400 max-w-2xl">
          <AutoChart templateId={turn.templateId} rows={turn.rows} />
        </div>
      )}

      <details className="mt-400 border-t border-border pt-300">
        <summary className="cursor-pointer font-heading text-200 font-semibold uppercase tracking-[0.14em] text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          How we know
        </summary>
        <p className="mt-300 font-mono text-200 text-muted-foreground">
          {turn.mode === 'analyst' ? 'analyst: ' : ''}
          {turn.templateId} {turn.paramsJson}
        </p>
        {turn.mode === 'analyst' && (
          <>
            <p className="mt-200 text-200 text-muted-foreground">
              Run against the semantic model as you, not by the server.
            </p>
            {turn.dax ? (
              <pre className="mt-200 max-h-72 overflow-auto rounded-lg bg-muted p-300 font-mono text-200 text-muted-foreground">
                {turn.dax}
              </pre>
            ) : (
              <p className="mt-200 text-200 text-muted-foreground">
                The query text is shown when the answer first arrives.
              </p>
            )}
          </>
        )}
        <div className="mt-300">
          <EvidenceTable rows={turn.rows} />
        </div>
      </details>

      <div className="mt-400 flex flex-wrap items-center justify-between gap-300">
        <span className="font-mono text-200 text-muted-foreground">
          {formatDate(turn.askedAt)}
        </span>
        {readOnly ? (
          pinned && (
            <span className="font-heading text-200 font-semibold uppercase tracking-[0.14em] text-primary">
              Pinned
            </span>
          )
        ) : (
          <Button
            tone="quiet"
            disabled={busy || pinned}
            onClick={() => onPin(turn, turn.question)}
          >
            {pinned ? 'Pinned' : 'Pin as evidence'}
          </Button>
        )}
      </div>
    </Panel>
  );
}
