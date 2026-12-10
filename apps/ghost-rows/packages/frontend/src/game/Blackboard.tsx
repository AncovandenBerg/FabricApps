import { AREAS } from './areas';
import type { Card, Turn } from './useGame';

/**
 * The blackboard on the office wall: case progress, areas checked and the
 * latest answer, in chalk.
 *
 * Like `Insights`, it only reports what the player has already seen. It
 * counts their own questions and names the kinds of check they have run, so
 * it cannot leak the solution. Laid over the frame drawn in `OfficeScene`, and
 * sized in container units so it scales with the room.
 */
export function Blackboard({
  turns,
  cards,
  questionsLeft,
  total,
}: {
  turns: Turn[];
  cards: Card[];
  questionsLeft: number;
  total: number;
}) {
  const used = new Set(turns.map((turn) => turn.templateId));
  const rowsSeen = turns.reduce((sum, turn) => sum + turn.rows.length, 0);
  const checked = AREAS.filter((area) =>
    area.templates.some((template) => used.has(template))
  ).length;
  const latest = turns[0];

  return (
    <section aria-label="Case blackboard" className="blackboard">
      <h3 className="chalk-title">Case progress</h3>
      <dl className="chalk-stats">
        <div>
          <dd>
            {questionsLeft}/{total}
          </dd>
          <dt>left</dt>
        </div>
        <div>
          <dd>{rowsSeen.toLocaleString('en-GB')}</dd>
          <dt>rows seen</dt>
        </div>
        <div>
          <dd>{cards.length}</dd>
          <dt>pinned</dt>
        </div>
        <div>
          <dd>
            {checked}/{AREAS.length}
          </dd>
          <dt>areas</dt>
        </div>
      </dl>

      <h3 className="chalk-title">Areas checked</h3>
      <ul className="chalk-areas">
        {AREAS.map((area) => {
          const done = area.templates.some((template) => used.has(template));
          return (
            <li key={area.label} className={done ? 'chalk-done' : 'chalk-todo'}>
              <span aria-hidden="true">{done ? '✔' : '○'}</span> {area.label}
              <span className="sr-only">{done ? ', checked' : ', not yet'}</span>
            </li>
          );
        })}
      </ul>

      <h3 className="chalk-title">Latest answer</h3>
      {latest ? (
        <>
          <p className="chalk-q">{latest.question}</p>
          <p className="chalk-a">{latest.answer}</p>
        </>
      ) : (
        <p className="chalk-a">Nothing yet. Write a question on the pad.</p>
      )}
    </section>
  );
}
