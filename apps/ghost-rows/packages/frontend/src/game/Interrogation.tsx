import { useEffect, useState } from 'react';

import { AutoChart } from './charts';
import { Blackboard } from './Blackboard';
import { formatDate } from './format';
import { Insights } from './Insights';
import { Layover } from './Layover';
import { figureFor } from './gender';
import { METHODS } from './methods';
import { OfficeScene } from './OfficeScene';
import type { SheetInfo } from './OfficeScene';
import { buzz, creak, slam, step, tick, thud } from './sound';
import { Button, Citation, EvidenceTable, Panel, Stamp } from './ui';
import { ANALYST_COST, QUESTION_BUDGET } from './useGame';
import type { Card, Suspect, Turn } from './useGame';

/**
 * Questions the notepad offers. Each carries the template it lands on, so a
 * lead disappears once the player has asked it. The wording is the wording
 * the planner routes correctly.
 */
const LEADS: { text: string; template: string }[] = [
  { text: 'Who do we pay the most?', template: 'top_vendors_by_spend' },
  {
    text: 'Does any supplier share a bank account with an employee?',
    template: 'iban_matches',
  },
  {
    text: 'Is anyone splitting invoices under an approval limit?',
    template: 'invoices_near_limit',
  },
  {
    text: 'Which suppliers invoice without a purchase order?',
    template: 'vendors_without_po',
  },
  { text: 'Show the first digit distribution', template: 'first_digit_distribution' },
  { text: 'Show spend by month', template: 'spend_by_month' },
];

const norm = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * What to write on the pad next. Leads that follow from the newest answer
 * come first: if it listed suppliers, the obvious next move is to open them.
 * Ids are read straight off rows the player has already seen, so this never
 * reveals anything the ledger has not shown them.
 */
function suggestions(turns: Turn[]): string[] {
  const asked = new Set(turns.map((turn) => norm(turn.question)));
  const used = new Set(turns.map((turn) => turn.templateId));

  const ids: string[] = [];
  for (const row of turns[0]?.rows ?? []) {
    const id = row['vendor_id'];
    if (typeof id === 'string' && /^VEN\d+$/.test(id) && !ids.includes(id)) {
      ids.push(id);
    }
  }
  const followUps = ids.slice(0, 2).map((id) => `List invoices from ${id}`);
  if (ids[0]) followUps.push(`Who approved ${ids[0]} invoices?`);

  return [
    ...followUps,
    ...LEADS.filter((lead) => !used.has(lead.template)).map((l) => l.text),
  ]
    .filter((text) => !asked.has(norm(text)))
    .slice(0, 6);
}

/**
 * The office with nothing in it to use, for the starting screen to sit on.
 * Same room, same moving pieces, no notes and no handlers: the case file is
 * laid over it until the player starts.
 */
export function OfficeBackdrop() {
  return (
    <div className="relative md:absolute md:inset-0">
      <div className="office h-[300px] md:h-full">
        <div className="office-stage">
          <OfficeScene
            pinnedCount={0}
            sheets={[]}
            analystReady={false}
            onSheet={() => undefined}
          />
          <div className="blackboard-slot max-md:hidden">
            <Blackboard
              turns={[]}
              cards={[]}
              questionsLeft={QUESTION_BUDGET}
              total={QUESTION_BUDGET}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Screen 2. Where the game is actually played.
 *
 * The room is an investigator's office that fills the screen. The notepad on
 * the left is the interface for asking, the telephone calls the analyst, the
 * filing cabinet opens the evidence board and the door is the accusation. The
 * blackboard keeps the score. Each answer arrives as a sheet of paper on the
 * desk, and clicking it reads it.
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
  onOpenBoard,
  suspects,
  onAccuse,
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
  /** The filing cabinet: lays the evidence board over the office. */
  onOpenBoard?: () => void;
  suspects: Suspect[];
  /** The one attempt. Called after the table has been slammed. */
  onAccuse: (suspectId: string, methodCode: string) => void | Promise<void>;
  /**
   * Reading the transcript back after the verdict. The session is closed on
   * the server, so asking or pinning would be a call the server refuses.
   * Better to not offer the control than to offer one that fails.
   */
  readOnly?: boolean;
}) {
  const [question, setQuestion] = useState('');
  const [citation, setCitation] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  // The pad is a layover on a desktop. It starts open on an empty desk so the
  // first move is obvious, and the notepad on the desk brings it back.
  const [notesOpen, setNotesOpen] = useState(
    () => !readOnly && turns.length === 0
  );
  // The sheet being read, and the sheets that have been read at least once.
  // Whatever is already on the desk when the room opens counts as read, so
  // only answers that arrive while you are here are marked new.
  const [openId, setOpenId] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(
    () => new Set(turns.map((turn) => turn.id))
  );
  // Accusing: pick a suspect at the door, watch them walk in and sit down,
  // name the method, and slam the table. Picking opens a layover, the rest
  // happens in the room.
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState('');
  const [method, setMethod] = useState('');
  const [visit, setVisit] = useState<{
    suspect: Suspect;
    stage: 'walking' | 'sitting' | 'seated' | 'slamming';
  } | null>(null);
  const spent = questionsLeft === 0;
  const pinnedQuestionIds = new Set(cards.map((card) => card.questionId));
  const canAsk = question.trim().length >= 3;
  const analystReady = !readOnly && canAsk && questionsLeft >= ANALYST_COST;
  const leads = suggestions(turns);

  // Oldest first, so the pile on the desk fills from the left.
  const sheets: SheetInfo[] = [...turns].reverse().map((turn, index) => ({
    id: turn.id,
    n: index + 1,
    question: turn.question,
    isNew: !seen.has(turn.id),
    pinned: pinnedQuestionIds.has(turn.id),
  }));
  const open = turns.find((turn) => turn.id === openId) ?? null;

  // They walk in from the door with footsteps and stop beside the chair,
  // then sidestep into it, and the chair creaks.
  useEffect(() => {
    if (visit?.stage !== 'walking') return;
    const calm =
      typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const feet = calm ? undefined : window.setInterval(step, 330);
    const arrive = window.setTimeout(
      () => setVisit((current) => current && { ...current, stage: 'sitting' }),
      calm ? 0 : 1500
    );
    return () => {
      window.clearInterval(feet);
      window.clearTimeout(arrive);
    };
  }, [visit?.stage]);

  useEffect(() => {
    if (visit?.stage !== 'sitting') return;
    const calm =
      typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sit = window.setTimeout(
      () => {
        creak();
        setVisit((current) => current && { ...current, stage: 'seated' });
      },
      calm ? 0 : 480
    );
    return () => window.clearTimeout(sit);
  }, [visit?.stage]);

  function startAccusation() {
    if (visit || readOnly) return;
    setPicking(true);
  }

  function callIn() {
    const suspect = suspects.find((entry) => entry.employee_id === chosen);
    if (!suspect) return;
    setPicking(false);
    setNotesOpen(false);
    setMethod('');
    setVisit({ suspect, stage: 'walking' });
  }

  // The accusation ends the case and the server refuses a second one, so the
  // button only works once a method is chosen, and the form has already said
  // in words who is accused of what.
  function slamTheTable() {
    if (!visit || visit.stage !== 'seated' || !method) return;
    const { suspect } = visit;
    setVisit({ suspect, stage: 'slamming' });
    // The fist lands half a second in. The sound has to land with it.
    window.setTimeout(slam, 500);
    window.setTimeout(async () => {
      await onAccuse(suspect.employee_id, method);
      // Still here means the server said no. Let the player try again.
      setVisit((current) =>
        current?.stage === 'slamming' ? { ...current, stage: 'seated' } : current
      );
    }, 1800);
  }

  const chosenMethod = METHODS.find((entry) => entry.code === method);

  function openSheet(id: string) {
    setOpenId(id);
    setSeen((previous) => new Set(previous).add(id));
  }

  useEffect(() => {
    if (!openId) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenId(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [openId]);

  // A question asked word for word before would spend budget to learn
  // nothing, so the office stops it for free and names the rule instead.
  function isRepeat(text: string): boolean {
    if (!turns.some((turn) => norm(turn.question) === norm(text))) return false;
    buzz();
    setCitation(text);
    return true;
  }

  function pinWithSound(turn: Turn, title: string) {
    thud();
    onPin(turn, title);
  }

  function submit() {
    const trimmed = question.trim();
    if (trimmed.length < 3 || spent || readOnly) return;
    if (isRepeat(trimmed)) return;
    tick();
    setHint(null);
    onAsk(trimmed);
    setQuestion('');
  }

  function consult() {
    const trimmed = question.trim();
    if (trimmed.length < 3 || questionsLeft < ANALYST_COST || readOnly) return;
    if (isRepeat(trimmed)) return;
    tick();
    setHint(null);
    onConsult(trimmed);
    setQuestion('');
  }

  function ringAnalyst() {
    if (analystReady) {
      consult();
      return;
    }
    buzz();
    setHint(
      questionsLeft < ANALYST_COST
        ? `The analyst charges ${ANALYST_COST} questions and you do not have them.`
        : 'Write a question on the pad that names VEN or EMP, then ring the analyst.'
    );
  }

  return (
    <div className="relative flex min-w-0 flex-col gap-400 md:absolute md:inset-0 md:gap-0">
      {!readOnly && citation !== null && (
        <div className="z-30 md:absolute md:left-1/2 md:top-600 md:w-[min(92%,640px)] md:-translate-x-1/2">
          <Citation title="Duplicate inquiry" onDismiss={() => setCitation(null)}>
            You already asked &ldquo;{citation}&rdquo;. The answer is in your
            file on the desk. The question was not spent.
          </Citation>
        </div>
      )}

      <div className="office h-[300px] md:h-full">
        <div
          className={
            'office-stage ' + (visit?.stage === 'slamming' ? 'slamming' : '')
          }
        >
          <OfficeScene
            pinnedCount={cards.length}
            sheets={sheets}
            analystReady={analystReady}
            onSheet={openSheet}
            visitor={
              visit
                ? {
                    name: visit.suspect.name,
                    seed: visit.suspect.employee_id,
                    figure: figureFor(visit.suspect.name),
                    stage: visit.stage,
                  }
                : null
            }
            onDoor={readOnly ? undefined : startAccusation}
            onCabinet={onOpenBoard}
            onPhone={readOnly ? undefined : ringAnalyst}
            onNotes={readOnly ? undefined : () => setNotesOpen((open) => !open)}
          />
          <div
            className={
              'blackboard-slot max-md:hidden '
              + (visit ? 'is-covered' : '')
            }
          >
            <Blackboard
              turns={turns}
              cards={cards}
              questionsLeft={questionsLeft}
              total={QUESTION_BUDGET}
            />
          </div>
        </div>
      </div>

      <div
        className={
          'z-10 md:absolute md:bottom-0 md:left-[1.5%] md:top-[14%] md:w-[min(37%,560px)] '
          + (notesOpen || (visit && !readOnly) ? '' : 'md:hidden')
        }
      >
        <div className="notepad">
          <div className="notepad-rings" aria-hidden="true" />
          <button
            type="button"
            className="notepad-close max-md:hidden"
            onClick={() => setNotesOpen(false)}
          >
            Put the pad away
          </button>
          <div className="notepad-sheet">
            {visit && !readOnly ? (
              <>
                <p className="notepad-title">Interrogation</p>
                <p className="mt-200 text-300 leading-400">
                  {visit.stage === 'walking' || visit.stage === 'sitting'
                    ? `${visit.suspect.name} is coming in.`
                    : `${visit.suspect.name} (${visit.suspect.role}) sits down across the desk.`}
                </p>
                {(visit.stage === 'seated' || visit.stage === 'slamming') && (
                  <>
                    <fieldset className="mt-300">
                      <legend className="notepad-title">How did they do it?</legend>
                      {METHODS.map((entry) => (
                        <label key={entry.code} className="notepad-radio">
                          <input
                            type="radio"
                            name="accusation-method"
                            value={entry.code}
                            checked={method === entry.code}
                            disabled={visit.stage === 'slamming'}
                            onChange={() => setMethod(entry.code)}
                            className="mt-100 accent-[#8a2a1e]"
                          />
                          <span className="flex flex-col">
                            <span className="font-semibold">{entry.label}</span>
                            <span className="text-200 leading-300 opacity-75">
                              {entry.detail}
                            </span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                    {chosenMethod && (
                      <p className="mt-300 text-300 leading-400" role="alert">
                        You are accusing <strong>{visit.suspect.name}</strong>{' '}
                        of <strong>{chosenMethod.label.toLowerCase()}</strong>.
                        This ends the case.
                      </p>
                    )}
                    <div className="mt-300 flex flex-wrap gap-200">
                      <Button
                        tone="danger"
                        disabled={!method || visit.stage === 'slamming' || busy}
                        onClick={slamTheTable}
                      >
                        Slam the table
                      </Button>
                      <Button
                        tone="quiet"
                        className="notepad-quiet"
                        disabled={visit.stage === 'slamming'}
                        onClick={() => setVisit(null)}
                      >
                        Let them go
                      </Button>
                    </div>
                  </>
                )}
              </>
            ) : readOnly ? (
              <p className="notepad-line">
                The case is closed. Click a sheet on the desk to read your notes.
              </p>
            ) : (
              <>
                <p className="notepad-title">Leads</p>
                <ul className="flex flex-col">
                  {leads.map((lead) => (
                    <li key={lead}>
                      <button
                        type="button"
                        className="notepad-line"
                        disabled={spent || busy}
                        onClick={() => {
                          setQuestion(lead);
                          setHint(null);
                          document.getElementById('question')?.focus();
                        }}
                      >
                        {lead}
                      </button>
                    </li>
                  ))}
                  {leads.length === 0 && (
                    <li className="notepad-line">
                      No leads left on the pad. Time to walk through the door?
                    </li>
                  )}
                </ul>

                <label htmlFor="question" className="notepad-title mt-300">
                  Ask the ledger
                </label>
                <textarea
                  id="question"
                  value={question}
                  rows={2}
                  disabled={spent || busy}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    // Enter sends, Shift+Enter adds a line. A question is one
                    // line of thought, and reaching for a button each time
                    // breaks the rhythm.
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
                  className="notepad-input"
                />
                <div className="mt-200 flex flex-wrap items-center gap-200">
                  <Button onClick={submit} disabled={busy || spent || !canAsk}>
                    {busy ? 'Asking' : 'Ask (1 question)'}
                  </Button>
                  <Button
                    tone="quiet"
                    className="notepad-quiet"
                    onClick={consult}
                    disabled={busy || questionsLeft < ANALYST_COST || !canAsk}
                  >
                    Consult the analyst ({ANALYST_COST} questions)
                  </Button>
                </div>
                <p className="mt-200 text-200 leading-300 opacity-70">
                  {hint
                    ?? 'Enter sends the ask. The analyst says how unusual one supplier or employee is, compared with the rest. Name one, for example VEN0123 or EMP0123. The telephone does the same.'}
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Small screens have no room for a wall, so the score and the sheets
          sit below the office instead. */}
      <div className="flex flex-col gap-400 md:hidden">
        <div className="flex flex-wrap gap-200">
          <Button tone="quiet" onClick={onOpenBoard}>
            Evidence board
          </Button>
          {!readOnly && !visit && (
            <Button tone="danger" onClick={startAccusation}>
              Accusation
            </Button>
          )}
        </div>
        {sheets.length > 0 && (
          <Panel label="On the desk">
            <ul className="flex flex-col gap-200">
              {[...sheets].reverse().map((sheet) => (
                <li key={sheet.id}>
                  <button
                    type="button"
                    aria-label={`Read sheet ${sheet.n}`}
                    onClick={() => openSheet(sheet.id)}
                    className="paper flex w-full items-center justify-between gap-300 border border-border bg-card px-300 py-300 text-left"
                  >
                    <span className="truncate font-typewriter text-300">
                      №{sheet.n} {sheet.question}
                    </span>
                    {sheet.isNew && (
                      <span className="font-pixel text-300 text-[var(--stamp-no)]">NEW</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Insights turns={turns} cards={cards} total={QUESTION_BUDGET} />
      </div>

      {picking && (
        <Layover title="Who do you accuse?" onClose={() => setPicking(false)}>
          <p className="text-300 leading-400">
            Pick one person. They will be brought in, and you get one attempt.
          </p>
          <ul className="mt-400 grid gap-300 sm:grid-cols-2">
            {suspects.map((suspect) => (
              <li key={suspect.employee_id}>
                <button
                  type="button"
                  aria-pressed={chosen === suspect.employee_id}
                  onClick={() => setChosen(suspect.employee_id)}
                  className="suspect-card"
                >
                  <span className="font-pixel text-500 uppercase tracking-[0.08em]">
                    {suspect.name}
                  </span>
                  <span className="font-mono text-200 opacity-70">
                    {suspect.role} · {suspect.employee_id}
                  </span>
                </button>
              </li>
            ))}
            {suspects.length === 0 && (
              <li className="text-300 opacity-70">The suspect list has not been seeded.</li>
            )}
          </ul>
          <div className="mt-500 flex justify-end">
            <Button disabled={!chosen} onClick={callIn}>
              Call them in
            </Button>
          </div>
        </Layover>
      )}

      {open && (
        <div
          className="sheet-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Answer sheet"
          onClick={() => setOpenId(null)}
        >
          <div className="sheet-paper slide-in" onClick={(event) => event.stopPropagation()}>
            <Answer
              turn={open}
              pinned={pinnedQuestionIds.has(open.id)}
              busy={busy}
              onPin={pinWithSound}
              readOnly={readOnly}
            />
            <div className="mt-300 flex justify-end">
              <Button tone="quiet" className="sheet-close" onClick={() => setOpenId(null)}>
                Put it back on the desk
              </Button>
            </div>
          </div>
        </div>
      )}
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
    <Panel id={`answer-${turn.id}`}>
      {pinned && (
        <div className="absolute right-400 top-400">
          <Stamp tone="ok" small>
            Filed
          </Stamp>
        </div>
      )}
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
