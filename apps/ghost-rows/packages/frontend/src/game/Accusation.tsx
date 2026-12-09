import { useState } from 'react';

import { METHODS } from './methods';
import { Button, Panel } from './ui';
import type { Suspect } from './useGame';

/**
 * Screen 4. One attempt.
 *
 * The confirmation step is not politeness. The accusation ends the game, the
 * server refuses a second one, and a player who fires it by misclicking a
 * dropdown has lost the case to the interface. So the button only appears
 * once both halves are chosen, and it restates the choice in words before it
 * can be pressed.
 */
export function Accusation({
  suspects,
  busy,
  onAccuse,
}: {
  suspects: Suspect[];
  busy: boolean;
  onAccuse: (suspectId: string, methodCode: string) => void;
}) {
  const [suspectId, setSuspectId] = useState('');
  const [methodCode, setMethodCode] = useState('');
  const [confirming, setConfirming] = useState(false);

  const suspect = suspects.find((entry) => entry.employee_id === suspectId);
  const method = METHODS.find((entry) => entry.code === methodCode);
  const ready = Boolean(suspect && method);

  return (
    <Panel label="Accusation">
      <p className="text-300 leading-400 text-muted-foreground">
        Name the person and the method. You get one attempt, and the case
        closes either way.
      </p>

      <div className="mt-400 flex flex-col gap-400">
        <div className="flex flex-col gap-200">
          <label
            htmlFor="suspect"
            className="font-heading text-200 font-semibold uppercase tracking-[0.14em] text-muted-foreground"
          >
            Who
          </label>
          <select
            id="suspect"
            value={suspectId}
            onChange={(event) => {
              setSuspectId(event.target.value);
              setConfirming(false);
            }}
            className="rounded-lg border border-input bg-background p-300 text-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="">Choose a suspect</option>
            {suspects.map((entry) => (
              <option key={entry.employee_id} value={entry.employee_id}>
                {entry.name} ({entry.role})
              </option>
            ))}
          </select>
        </div>

        <fieldset className="flex flex-col gap-200">
          <legend className="font-heading text-200 font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            How
          </legend>
          {METHODS.map((entry) => (
            <label
              key={entry.code}
              className="flex cursor-pointer gap-300 border border-border p-300 hover:bg-accent has-[:checked]:border-primary"
            >
              <input
                type="radio"
                name="method"
                value={entry.code}
                checked={methodCode === entry.code}
                onChange={() => {
                  setMethodCode(entry.code);
                  setConfirming(false);
                }}
                className="mt-100 accent-primary"
              />
              <span className="flex flex-col gap-100">
                <span className="text-300 font-semibold">{entry.label}</span>
                <span className="text-200 leading-300 text-muted-foreground">
                  {entry.detail}
                </span>
              </span>
            </label>
          ))}
        </fieldset>

        {ready && !confirming && (
          <Button tone="danger" onClick={() => setConfirming(true)}>
            Make the accusation
          </Button>
        )}

        {ready && confirming && (
          <div
            role="alert"
            className="flex flex-col gap-300 border border-destructive p-400"
          >
            <p className="text-300 leading-400">
              You are accusing{' '}
              <strong className="font-semibold">{suspect?.name}</strong> of{' '}
              <strong className="font-semibold">
                {method?.label.toLowerCase()}
              </strong>
              . This ends the case.
            </p>
            <div className="flex flex-wrap gap-300">
              <Button
                tone="danger"
                disabled={busy}
                onClick={() => onAccuse(suspectId, methodCode)}
              >
                {busy ? 'Filing' : 'Yes, accuse them'}
              </Button>
              <Button tone="quiet" onClick={() => setConfirming(false)}>
                Wait
              </Button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
