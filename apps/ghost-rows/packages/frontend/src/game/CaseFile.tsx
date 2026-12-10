import { Portrait } from './Portrait';
import { Button, Stamp } from './ui';
import type { Suspect } from './useGame';

/**
 * Screen 1. The briefing, as a dossier on the desk.
 *
 * It has one job beyond atmosphere: make the rules unmissable before the
 * player spends anything. Twelve questions and one accusation are not
 * difficulty settings, they are the game, and a player who discovers the
 * limit by hitting it has already lost to the interface rather than the case.
 * They are on a sticky note pinned to the folder for that reason.
 *
 * The suspects are ID cards with a photo, drawn the way they will look when
 * they walk into the office to be accused.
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
      <div className="grid gap-500 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="folder">
          <Stamp tone="no" className="folder-stamp">
            Confidential
          </Stamp>
          <p className="folder-kicker">Ministry of Finance &middot; Internal audit</p>
          <h1 className="folder-title">{title || 'Ghost Rows'}</h1>
          <p className="folder-story">{story}</p>
        </section>

        <aside className="memo">
          <span className="memo-pin" aria-hidden="true" />
          <h2 className="memo-title">Rules</h2>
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
        </aside>
      </div>

      <section aria-label="Suspects">
        <h2 className="font-pixel text-500 uppercase tracking-[0.18em] text-[#8a2a1e]">
          Persons of interest ({suspects.length})
        </h2>
        <ul className="id-cards">
          {suspects.map((suspect) => (
            <li key={suspect.employee_id} className="id-card">
              <span className="id-clip" aria-hidden="true" />
              <div className="id-photo">
                <Portrait name={suspect.name} seed={suspect.employee_id} />
              </div>
              <span className="id-name">{suspect.name}</span>
              <span className="id-meta">
                {suspect.role} &middot; {suspect.employee_id}
              </span>
            </li>
          ))}
          {suspects.length === 0 && (
            <li className="text-300 opacity-70">
              The suspect list has not been seeded.
            </li>
          )}
        </ul>
      </section>

      <div className="flex justify-end">
        <Button onClick={onStart} disabled={busy || !canStart}>
          {busy ? 'Opening the file' : 'Start the case'}
        </Button>
      </div>

      <p className="border-t border-border pt-300 text-200 leading-300 text-muted-foreground">
        Synthetic data only. Every name, company, bank account and
        registration number in this ledger is generated. No real person or
        organisation appears here.
      </p>
    </div>
  );
}
