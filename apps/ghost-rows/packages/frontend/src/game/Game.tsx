import { Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';

import { useTheme } from '@/hooks/theme.context';

import { CaseFile } from './CaseFile';
import { Debrief } from './Debrief';
import { EvidenceBoard } from './EvidenceBoard';
import { Interrogation, OfficeBackdrop } from './Interrogation';
import { Layover } from './Layover';
import { isMuted, setMuted, thud } from './sound';
import { isMockMode, useMockGame } from './mockGame';
import { Button } from './ui';
import { useGame } from './useGame';

// Fixed for the life of the page, so the hook order never changes.
const useGameState = isMockMode ? useMockGame : useGame;

/** What is laid over the office. The notes and the accusation are the office's own. */
type Panel = 'board';

/**
 * The shell: header, the office, and the screens from section 8.
 *
 * The evidence board and the accusation are laid over the office rather than
 * being pages. That state is local rather than a route. The game is one continuous
 * session with a budget that can only go down, and a browser back button that
 * appeared to undo a spent question would be a lie about what the server did.
 */
export function Game() {
  const game = useGameState();
  const { isDark, toggleTheme } = useTheme();
  const [muted, setMutedState] = useState(isMuted);
  const [panel, setPanel] = useState<Panel | null>(null);
  // Reading the case file back after the verdict. Every screen below is gated
  // on `game.phase`, and the phase stays `debrief` for good once judged, so
  // this needs its own flag: without it "Read back the case file" changes
  // state that nothing renders, which is exactly the bug it fixes.
  const [review, setReview] = useState(false);

  const playing = game.phase === 'playing';
  const reviewing = game.phase === 'debrief' && review;
  // The office is always on screen. The case file and the verdict are laid
  // over it, and once judged it stays behind the verdict, read only.
  const judged = game.phase === 'debrief';

  return (
    <div
      className="bg-background text-foreground min-h-screen md:flex md:h-screen md:flex-col md:overflow-hidden"
    >
      {/* No header band: it covered the wall. The two switches float in the corner. */}
      <div className="fixed right-300 top-300 z-[60] flex items-center gap-200">
        <button
          type="button"
          onClick={() => {
            setMuted(!muted);
            setMutedState(!muted);
            if (muted) thud();
          }}
          aria-label={muted ? 'Turn the booth sounds on' : 'Mute the booth sounds'}
          className="rounded-lg border border-border bg-card/80 p-200 text-muted-foreground backdrop-blur hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {muted ? (
            <VolumeX className="icon-size-200" aria-hidden="true" />
          ) : (
            <Volume2 className="icon-size-200" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Use the light theme' : 'Use the dark theme'}
          className="rounded-lg border border-border bg-card/80 p-200 text-muted-foreground backdrop-blur hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {isDark ? (
            <Sun className="icon-size-200" aria-hidden="true" />
          ) : (
            <Moon className="icon-size-200" aria-hidden="true" />
          )}
        </button>
      </div>

      <main
        className="w-full px-400 pb-400 pt-[3.5rem] md:relative md:min-h-0 md:flex-1 md:p-0"
      >
        {game.error && (
          <div
            role="alert"
            className={
              'mb-500 flex items-start justify-between gap-300 border border-destructive bg-card p-400 '
              + 'md:absolute md:left-0 md:right-[7rem] md:top-0 md:z-[60] md:mb-0'
            }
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

        {(game.phase === 'loading' || game.phase === 'briefing') && (
          <OfficeBackdrop />
        )}

        {/* One overlay for both, so the heading does not remount when the case arrives. */}
        {(game.phase === 'loading' || game.phase === 'briefing') && (
          <Layover title="Case file">
            {game.phase === 'loading' ? (
              <p role="status" className="text-300">
                Opening the case file.
              </p>
            ) : (
              <CaseFile
                title={game.title}
                story={game.story}
                suspects={game.suspects}
                onStart={game.startCase}
                busy={game.busy}
                canStart={Boolean(game.caseId)}
              />
            )}
          </Layover>
        )}

        {reviewing && (
          <div className={
              'mb-500 flex flex-wrap items-center justify-between gap-300 border border-border bg-card p-400 '
              + 'md:absolute md:inset-x-0 md:bottom-0 md:z-40 md:mb-0'
            }>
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
                  setPanel(null);
                  await game.retry();
                }}
              >
                Try again
              </Button>
            </div>
          </div>
        )}

        {(playing || judged) && (
          <Interrogation
            turns={game.turns}
            cards={game.cards}
            questionsLeft={game.questionsLeft}
            busy={game.busy}
            onAsk={game.ask}
            onConsult={game.consult}
            onPin={game.pin}
            onOpenBoard={judged && !review ? undefined : () => setPanel('board')}
            suspects={game.suspects}
            onAccuse={game.accuse}
            readOnly={judged}
          />
        )}

        {(playing || reviewing) && panel === 'board' && (
          <Layover title="Evidence board" onClose={() => setPanel(null)}>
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
          </Layover>
        )}

        {judged && !review && game.verdict && (
          <Layover title="Final report">
            <Debrief
              verdict={game.verdict}
              turns={game.turns}
              busy={game.busy}
              onRetry={async () => {
                setReview(false);
                setPanel(null);
                await game.retry();
              }}
              onReview={() => {
                setReview(true);
                setPanel(null);
              }}
            />
          </Layover>
        )}
      </main>
    </div>
  );
}
