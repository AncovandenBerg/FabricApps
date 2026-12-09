import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';

import { useTheme } from '@/hooks/theme.context';

import { Accusation } from './Accusation';
import { CaseFile } from './CaseFile';
import { Debrief } from './Debrief';
import { EvidenceBoard } from './EvidenceBoard';
import { Interrogation } from './Interrogation';
import { Budget, Button } from './ui';
import { QUESTION_BUDGET, useGame } from './useGame';

type Room = 'interrogation' | 'board' | 'accusation';

const ROOMS: { id: Room; label: string }[] = [
  { id: 'interrogation', label: 'Interrogation' },
  { id: 'board', label: 'Evidence board' },
  { id: 'accusation', label: 'Accusation' },
];

/**
 * The shell: header, rooms, and the five screens from section 8.
 *
 * Rooms are local state rather than routes. The game is one continuous
 * session with a budget that can only go down, and a browser back button that
 * appeared to undo a spent question would be a lie about what the server did.
 */
export function Game() {
  const game = useGame();
  const { isDark, toggleTheme } = useTheme();
  const [room, setRoom] = useState<Room>('interrogation');
  // Reading the case file back after the verdict. Every screen below is gated
  // on `game.phase`, and the phase stays `debrief` for good once judged, so
  // this needs its own flag: without it "Read back the case file" sets a room
  // that nothing renders, which is exactly the bug it fixes.
  const [review, setReview] = useState(false);

  const playing = game.phase === 'playing';
  const reviewing = game.phase === 'debrief' && review;
  // The case is closed, so there is nothing to accuse.
  const rooms = reviewing
    ? ROOMS.filter((entry) => entry.id !== 'accusation')
    : ROOMS;

  const pinnedCount = game.cards.length;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="flex w-full flex-wrap items-center justify-between gap-300 px-400 py-300 lg:px-800">
          <p className="font-heading text-300 font-bold uppercase tracking-[0.2em] text-primary">
            Ghost Rows
          </p>
          <div className="flex items-center gap-400">
            {game.phase === 'playing' && (
              <Budget left={game.questionsLeft} total={QUESTION_BUDGET} />
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Use the light theme' : 'Use the dark theme'}
              className="rounded-lg border border-border p-200 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {isDark ? (
                <Sun className="icon-size-200" aria-hidden="true" />
              ) : (
                <Moon className="icon-size-200" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {(playing || reviewing) && (
          <nav
            aria-label="Case rooms"
            className="flex w-full gap-100 overflow-x-auto px-400 lg:px-800"
          >
            {rooms.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setRoom(entry.id)}
                aria-current={room === entry.id ? 'page' : undefined}
                className={
                  'whitespace-nowrap border-b-2 px-300 py-300 font-heading text-200 font-semibold uppercase tracking-[0.14em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring '
                  + (room === entry.id
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground')
                }
              >
                {entry.label}
                {entry.id === 'board' && pinnedCount > 0 && (
                  <span className="ml-200 font-numeric tabular-nums text-primary">
                    {pinnedCount}
                  </span>
                )}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="w-full px-400 py-600 lg:px-800">
        {game.error && (
          <div
            role="alert"
            className="mb-500 flex items-start justify-between gap-300 border border-destructive bg-card p-400"
          >
            <p className="text-300 leading-400">{game.error}</p>
            <button
              type="button"
              onClick={game.clearError}
              aria-label="Dismiss"
              className="font-heading text-200 uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Close
            </button>
          </div>
        )}

        {game.phase === 'loading' && (
          <p role="status" className="text-300 text-muted-foreground">
            Opening the case file.
          </p>
        )}

        {game.phase === 'briefing' && (
          <CaseFile
            title={game.title}
            story={game.story}
            suspects={game.suspects}
            onStart={game.startCase}
            busy={game.busy}
            canStart={Boolean(game.caseId)}
          />
        )}

        {reviewing && (
          <div className="mb-500 flex flex-wrap items-center justify-between gap-300 border border-border bg-card p-400">
            <p className="text-300 leading-400 text-muted-foreground">
              The case is closed. This is your case file, read only.
            </p>
            <div className="flex flex-wrap gap-300">
              <Button tone="quiet" onClick={() => setReview(false)}>
                Back to the verdict
              </Button>
              <Button
                disabled={game.busy}
                onClick={async () => {
                  setReview(false);
                  setRoom('interrogation');
                  await game.retry();
                }}
              >
                Try again
              </Button>
            </div>
          </div>
        )}

        {(playing || reviewing) && room === 'interrogation' && (
          <Interrogation
            turns={game.turns}
            cards={game.cards}
            questionsLeft={game.questionsLeft}
            busy={game.busy}
            onAsk={game.ask}
            onConsult={game.consult}
            onPin={game.pin}
            readOnly={reviewing}
          />
        )}

        {(playing || reviewing) && room === 'board' && (
          <EvidenceBoard
            cards={game.cards}
            links={game.links}
            turns={game.turns}
            busy={game.busy}
            onUnpin={game.unpin}
            onConnect={game.connect}
            onDisconnect={game.disconnect}
            readOnly={reviewing}
          />
        )}

        {playing && room === 'accusation' && (
          <Accusation
            suspects={game.suspects}
            busy={game.busy}
            onAccuse={game.accuse}
          />
        )}

        {game.phase === 'debrief' && !review && game.verdict && (
          <Debrief
            verdict={game.verdict}
            turns={game.turns}
            busy={game.busy}
            onRetry={async () => {
              setReview(false);
              setRoom('interrogation');
              await game.retry();
            }}
            onReview={() => {
              setReview(true);
              setRoom('interrogation');
            }}
          />
        )}
      </main>

      <footer className="w-full px-400 pb-600 lg:px-800">
        <p className="border-t border-border pt-300 text-200 leading-300 text-muted-foreground">
          Synthetic data only. Every name, company, bank account and
          registration number in this ledger is generated. No real person or
          organisation appears here.
        </p>
      </footer>
    </div>
  );
}
