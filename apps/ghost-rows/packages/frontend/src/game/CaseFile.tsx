import { Button, Panel } from './ui';
import type { Suspect } from './useGame';

/**
 * Screen 1. The briefing.
 *
 * It has one job beyond atmosphere: make the rules unmissable before the
 * player spends anything. Twelve questions and one accusation are not
 * difficulty settings, they are the game, and a player who discovers the
 * limit by hitting it has already lost to the interface rather than the case.
 */
export function CaseFile({
  title,
  story,
  suspects,
  onStart,
  busy,
  canStart,
}: {
  title: string;
  story: string;
  suspects: Suspect[];
  onStart: () => void;
  busy: boolean;
  canStart: boolean;
}) {
  return (
    <div className="flex flex-col gap-500">
      <Panel label="Ministry bulletin">
        <p className="font-typewriter text-300 leading-400">
          <span className="font-pixel text-500 uppercase tracking-[0.14em] text-primary">
            Glory to the Ledger.
          </span>{' '}
          The Ministry of Finance reminds all inspectors: one shift, twelve
          inquiries, one accusation. Numbers are not opinions. Cite your
          rows. Inspectors who accuse without evidence will be reassigned.
        </p>
      </Panel>

      <Panel label="Case file">
        <h1 className="font-heading text-hero-700 font-bold leading-hero-700 sm:text-hero-800 sm:leading-hero-800">
          {title || 'Ghost Rows'}
        </h1>
        <p className="mt-400 whitespace-pre-line text-400 leading-500 text-foreground">
          {story}
        </p>
      </Panel>

      <div className="grid gap-500 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel label={`Suspects (${suspects.length})`}>
          <ul className="flex flex-col">
            {suspects.map((suspect) => (
              <li
                key={suspect.employee_id}
                className="flex items-baseline justify-between gap-300 border-b border-border py-300 last:border-b-0"
              >
                <span className="text-300 font-medium">{suspect.name}</span>
                <span className="font-mono text-200 text-muted-foreground">
                  {suspect.role} · {suspect.employee_id}
                </span>
              </li>
            ))}
            {suspects.length === 0 && (
              <li className="py-300 text-300 text-muted-foreground">
                The suspect list has not been seeded.
              </li>
            )}
          </ul>
        </Panel>

        <Panel label="Rules">
          <ol className="flex flex-col gap-300 text-300 leading-400">
            <li>
              <strong className="font-semibold">Twelve questions.</strong> Ask
              in plain English. Every answer shows you the exact query behind
              it.
            </li>
            <li>
              <strong className="font-semibold">Check the evidence.</strong>{' '}
              The answer is a summary. The rows are the proof. They do not
              always say the same thing.
            </li>
            <li>
              <strong className="font-semibold">One accusation.</strong> Name a
              person and a method. You do not get a second try.
            </li>
            <li>
              <strong className="font-semibold">
                Four patterns look wrong.
              </strong>{' '}
              Three of them have an innocent explanation.
            </li>
          </ol>
          <Button
            onClick={onStart}
            disabled={busy || !canStart}
            className="mt-500 w-full"
          >
            {busy ? 'Opening the file' : 'Start the case'}
          </Button>
        </Panel>
      </div>
    
      <p className="border-t border-border pt-300 text-200 leading-300 text-muted-foreground">
        Synthetic data only. Every name, company, bank account and
        registration number in this ledger is generated. No real person or
        organisation appears here.
      </p>
    </div>
  );
}
