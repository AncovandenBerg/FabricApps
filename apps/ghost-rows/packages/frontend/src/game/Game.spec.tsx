import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Card, Link, Suspect, Turn, Verdict } from './useGame';

/**
 * The shell's own wiring.
 *
 * Every screen in `Game` is gated on `game.phase`, and the phase stays
 * `debrief` for good once the accusation is judged. "Read back the case file"
 * used to call `setRoom('interrogation')`, which set state that nothing in the
 * debrief phase reads, so the button did nothing at all. Found by Anco playing
 * a real case to the end.
 *
 * A control wired to state nothing reads is invisible to a typecheck and to a
 * lint rule, so it needs a test that clicks it and asserts what appears.
 */

type GameState = ReturnType<typeof baseState>;

function turn(overrides: Partial<Turn> = {}): Turn {
  return {
    id: 'q1',
    question: 'Is anyone splitting invoices?',
    answer: 'Two supplier and approver pairs bill just under a limit.',
    templateId: 'invoices_near_limit',
    paramsJson: '{"min_count":5}',
    rows: [{ vendor_id: 'VEN0382', near_limit_count: 40 }],
    askedAt: new Date('2026-11-26T10:00:00Z'),
    mode: 'ask',
    ...overrides,
  };
}

function verdict(overrides: Partial<Verdict> = {}): Verdict {
  return {
    correct: true,
    score: 65,
    methodExplanation: 'Invoices split under an approval limit.',
    questionsUsed: 7,
    ...overrides,
  };
}

function baseState() {
  return {
    phase: 'playing' as 'loading' | 'briefing' | 'playing' | 'debrief',
    error: null as string | null,
    busy: false,
    caseId: 'case-42',
    title: 'The 400 Suppliers',
    story: 'Someone has been taking money out of this municipality.',
    suspects: [] as Suspect[],
    sessionId: 'session-1',
    questionsLeft: 5,
    turns: [turn()] as Turn[],
    cards: [] as Card[],
    links: [] as Link[],
    verdict: null as Verdict | null,
    startCase: vi.fn(),
    ask: vi.fn(),
    consult: vi.fn(),
    pin: vi.fn(),
    unpin: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    accuse: vi.fn(),
    retry: vi.fn(),
    clearError: vi.fn(),
  };
}

let state: GameState = baseState();

vi.mock('./useGame', () => ({
  QUESTION_BUDGET: 12,
  ANALYST_COST: 2,
  useGame: () => state,
}));

vi.mock('@/hooks/theme.context', () => ({
  useTheme: () => ({ isDark: true, toggleTheme: vi.fn() }),
}));

const { Game } = await import('./Game');

/** Answers are sheets of paper on the desk. Reading one means opening it. */
function openSheet() {
  fireEvent.click(screen.getAllByRole('button', { name: /open sheet/i })[0]);
}

function click(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

describe('reading the case file back after the verdict', () => {
  beforeEach(() => {
    state = baseState();
    state.phase = 'debrief';
    state.verdict = verdict();
  });

  afterEach(cleanup);

  it('shows the transcript when the button is clicked', () => {
    render(<Game />);

    // The verdict is what you land on.
    expect(screen.getByText('You got them.')).toBeInTheDocument();
    // The debrief lists the questions too, so the transcript is told apart
    // by its heading in the answer panel rather than by the question text.
    expect(screen.queryByText('How we know')).not.toBeInTheDocument();

    click(/read back the case file/i);
    openSheet();

    // This is the assertion the bug would have failed: the button has to
    // produce the transcript, not merely change a variable.
    expect(screen.getByText('How we know')).toBeInTheDocument();
    expect(screen.queryByText('You got them.')).not.toBeInTheDocument();
  });

  it('offers a retry on the verdict and while reading back', () => {
    render(<Game />);

    click(/try again/i);
    expect(state.retry).toHaveBeenCalledTimes(1);

    click(/read back the case file/i);
    click(/try again/i);
    expect(state.retry).toHaveBeenCalledTimes(2);
  });

  it('offers no way to spend a question on a closed case', () => {
    render(<Game />);
    click(/read back the case file/i);

    // The session is closed on the server. A control that invites a call the
    // server refuses is worse than no control.
    expect(screen.queryByLabelText(/ask the ledger/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^ask\b/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /consult the analyst/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /pin as evidence/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^accusation$/i })
    ).not.toBeInTheDocument();
  });

  it('gets back to the verdict again', () => {
    render(<Game />);

    click(/read back the case file/i);
    click(/back to the verdict/i);

    expect(screen.getByText('You got them.')).toBeInTheDocument();
  });

  it('still reaches the evidence board while reviewing', () => {
    state.cards = [
      { id: 'c1', questionId: 'q1', title: 'Forty split invoices' },
    ];
    render(<Game />);

    click(/read back the case file/i);
    click(/evidence board/i);

    // The card list and the connection map both carry the title.
    expect(screen.getAllByText('Forty split invoices').length).toBeGreaterThan(0);
    // Read only, so the board cannot be edited after the fact.
    expect(
      screen.queryByRole('button', { name: /^remove$/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /draw the line/i })
    ).not.toBeInTheDocument();
  });
});

describe('the rooms while the case is still open', () => {
  beforeEach(() => {
    state = baseState();
  });

  afterEach(cleanup);

  it('still lets a playing session ask, pin and accuse', () => {
    render(<Game />);
    openSheet();

    expect(screen.getByLabelText(/ask the ledger/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^accusation$/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /pin as evidence/i })
    ).toBeInTheDocument();
  });
});

describe('the analyst move', () => {
  beforeEach(() => {
    state = baseState();
  });

  afterEach(cleanup);

  function type(text: string) {
    fireEvent.change(screen.getByLabelText(/ask the ledger/i), {
      target: { value: text },
    });
  }

  it('shows its price before it is pressed', () => {
    render(<Game />);
    expect(
      screen.getByRole('button', { name: /consult the analyst \(2 questions\)/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /ask \(1 question\)/i })
    ).toBeInTheDocument();
  });

  it('sends the typed question to the analyst and not to the ordinary ask', () => {
    render(<Game />);
    type('How normal is VEN0382?');
    click(/consult the analyst/i);

    expect(state.consult).toHaveBeenCalledWith('How normal is VEN0382?');
    expect(state.ask).not.toHaveBeenCalled();
  });

  it('cannot be pressed with one question left, but ask still can', () => {
    state.questionsLeft = 1;
    render(<Game />);
    type('How normal is VEN0382?');

    expect(
      screen.getByRole('button', { name: /consult the analyst/i })
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /ask \(1 question\)/i })
    ).toBeEnabled();
  });

  it('cannot be pressed without a question', () => {
    render(<Game />);
    expect(
      screen.getByRole('button', { name: /consult the analyst/i })
    ).toBeDisabled();
  });

  it('labels an analyst answer and shows the query that produced it', () => {
    state.turns = [
      turn({
        mode: 'analyst',
        templateId: 'vendor_vs_peers',
        paramsJson: '{"vendor_id":"VEN0382"}',
        dax: 'EVALUATE UNION(ROW("signal", "no_po_share"))',
        rows: [{ signal: 'no_po_share', value: 1, peer_median: 0.12, percentile: 0.99 }],
      }),
    ];
    render(<Game />);
    openSheet();

    expect(screen.getByText('Analyst')).toBeInTheDocument();
    expect(screen.getByText(/EVALUATE UNION/)).toBeInTheDocument();
    expect(screen.getByText(/not by the server/i)).toBeInTheDocument();
  });

  it('says so when the query text is no longer known', () => {
    state.turns = [turn({ mode: 'analyst', templateId: 'vendor_vs_peers' })];
    render(<Game />);
    openSheet();
    expect(screen.getByText(/shown when the answer first arrives/i)).toBeInTheDocument();
  });
});