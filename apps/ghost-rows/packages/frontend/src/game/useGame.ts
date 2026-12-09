import { useCallback, useEffect, useState } from 'react';

import { getRayfinClient } from '@/lib/rayfin-client';

/**
 * All game state and every server call, in one place.
 *
 * The screens are presentational. Keeping the data path here means there is
 * exactly one spot where an entity write or a function invocation happens, and
 * exactly one place to look when something does not persist.
 *
 * Two asymmetries are deliberate and reflect the security model rather than
 * convenience:
 *
 * * Sessions, questions and the verdict are written **only** by functions.
 *   Those entities are read-only to the browser, so there is no client write
 *   path to get wrong.
 * * Evidence cards and links are written **directly** by the browser through
 *   the data client, scoped to the owner by row-level policy. The player owns
 *   their own board, and nothing on it affects the budget or the verdict.
 */

export interface Suspect {
  employee_id: string;
  name: string;
  role: string;
  department_id?: string;
}

export interface Turn {
  id: string;
  question: string;
  answer: string;
  templateId: string;
  paramsJson: string;
  rows: Record<string, unknown>[];
  askedAt: Date;
  /** "ask" is the SQL templates, "analyst" is DAX over the semantic model. */
  mode: 'ask' | 'analyst';
  /** The DAX the analyst ran. Only known for an answer received this visit. */
  dax?: string;
}

export interface Card {
  id: string;
  questionId: string;
  title: string;
  note?: string;
}

export interface Link {
  id: string;
  fromCardId: string;
  toCardId: string;
  label: string;
}

export interface Verdict {
  correct: boolean;
  score: number;
  methodExplanation: string;
  questionsUsed: number;
}

export type Phase = 'loading' | 'briefing' | 'playing' | 'debrief';

export const QUESTION_BUDGET = 12;

/** What the analyst move costs. The server charges the same amount. */
export const ANALYST_COST = 2;

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseRows(json: string): Record<string, unknown>[] {
  try {
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) return parsed as Record<string, unknown>[];
    // The server truncates oversized evidence into { truncated, shown }.
    if (parsed && Array.isArray(parsed.shown)) {
      return parsed.shown as Record<string, unknown>[];
    }
    return [];
  } catch {
    return [];
  }
}

export function useGame() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [caseId, setCaseId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [story, setStory] = useState('');
  const [suspects, setSuspects] = useState<Suspect[]>([]);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questionsLeft, setQuestionsLeft] = useState(QUESTION_BUDGET);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  const run = useCallback(async <T,>(work: () => Promise<T>) => {
    setBusy(true);
    setError(null);
    try {
      return await work();
    } catch (caught) {
      setError(describe(caught));
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);

  // Load the open case once. Nothing is started until the player says so.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const client = await getRayfinClient();
        const cases = await client.data.Case.select([
          'id',
          'title',
          'story',
          'suspect_list',
          'status',
        ]).execute();
        if (cancelled) return;
        const open = cases.find((entry) => entry.status === 'open') ?? cases[0];
        if (!open) {
          setError('No case has been seeded yet.');
          setPhase('briefing');
          return;
        }
        setCaseId(open.id);
        setTitle(open.title);
        setStory(open.story);
        setSuspects(JSON.parse(open.suspect_list) as Suspect[]);
        setPhase('briefing');
      } catch (caught) {
        if (cancelled) return;
        setError(describe(caught));
        setPhase('briefing');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Reads back everything the player has already done in this session. */
  const restore = useCallback(async (session: string) => {
    const client = await getRayfinClient();
    const [questionRows, cardRows, linkRows] = await Promise.all([
      client.data.Question.select([
        'id',
        'session_id',
        'text',
        'answer',
        'template_id',
        'params_json',
        'evidence_rows_json',
        'mode',
        'status',
        'asked_at',
      ]).execute(),
      client.data.EvidenceCard.select([
        'id',
        'session_id',
        'question_id',
        'title',
        'note',
      ]).execute(),
      client.data.CardLink.select([
        'id',
        'from_card_id',
        'to_card_id',
        'label',
      ]).execute(),
    ]);

    setTurns(
      questionRows
        .filter(
          (row) => row.session_id === session && row.status === 'answered'
        )
        .map((row) => ({
          id: row.id,
          question: row.text,
          answer: row.answer,
          templateId: row.template_id,
          paramsJson: row.params_json,
          rows: parseRows(row.evidence_rows_json),
          askedAt: new Date(row.asked_at as unknown as string),
          mode: (row.mode === 'analyst' ? 'analyst' : 'ask') as Turn['mode'],
        }))
        .sort((a, b) => b.askedAt.getTime() - a.askedAt.getTime())
    );
    setCards(
      cardRows
        .filter((row) => row.session_id === session)
        .map((row) => ({
          id: row.id,
          questionId: row.question_id,
          title: row.title,
          note: row.note ?? undefined,
        }))
    );
    setLinks(
      linkRows.map((row) => ({
        id: row.id,
        fromCardId: row.from_card_id,
        toCardId: row.to_card_id,
        label: row.label,
      }))
    );
  }, []);

  const startCase = useCallback(async () => {
    if (!caseId) return;
    await run(async () => {
      const client = await getRayfinClient();
      const started = await client.functions.newCase.invoke({ caseId });
      setSessionId(started.sessionId);
      setQuestionsLeft(started.questionsLeft);
      setTitle(started.title);
      setStory(started.story);
      // Resuming is normal: a reload must not hand out a fresh budget, so the
      // server returns the existing session and we read its history back.
      await restore(started.sessionId);
      setPhase('playing');
    });
  }, [caseId, restore, run]);

  const ask = useCallback(
    async (question: string) => {
      if (!sessionId) return;
      await run(async () => {
        const client = await getRayfinClient();
        const result = await client.functions.ask.invoke({
          sessionId,
          question,
        });
        setTurns((previous) => [
          {
            id: result.questionId,
            question,
            answer: result.answer,
            templateId: result.templateId,
            paramsJson: result.paramsJson,
            rows: result.evidenceRows,
            askedAt: new Date(),
            mode: 'ask',
          },
          ...previous,
        ]);
        setQuestionsLeft(result.questionsLeft);
      });
    },
    [run, sessionId]
  );

  /**
   * The analyst move. The server charges first and hands back the DAX. The
   * browser runs it through the ledger connector, because a semantic model is
   * not reachable from a function. Then the server records the rows. If the
   * browser step fails, the server is told so and returns the questions.
   */
  const consult = useCallback(
    async (question: string) => {
      if (!sessionId) return;
      await run(async () => {
        const client = await getRayfinClient();
        const asked = await client.functions.askAnalyst.invoke({
          sessionId,
          question,
        });
        setQuestionsLeft(asked.questionsLeft);

        let rows: Record<string, unknown>[] = [];
        let failed = false;
        try {
          const result = await client.connectors.ledger.executeQuery({
            query: asked.dax,
          });
          if (result.status !== 'success') {
            throw new Error(result.error.message);
          }
          // The connector names columns like [signal] or Vendor[Name].
          const names = result.table.columns.map((column) =>
            column.name.replace(/^.*\[|\]$/g, '')
          );
          rows = result.table.rows.map((row) =>
            Object.fromEntries(names.map((name, i) => [name, row[i] ?? null]))
          );
        } catch {
          failed = true;
        }

        const recorded = await client.functions.recordAnalyst.invoke({
          sessionId,
          questionId: asked.questionId,
          failed,
          rows,
        });
        setQuestionsLeft(recorded.questionsLeft);
        if (recorded.refunded) {
          throw new Error(
            'The analyst could not be reached. Your 2 questions were returned. Try again.'
          );
        }
        setTurns((previous) => [
          {
            id: asked.questionId,
            question,
            answer: recorded.answer,
            templateId: asked.templateId,
            paramsJson: asked.paramsJson,
            rows: recorded.evidenceRows,
            askedAt: new Date(),
            mode: 'analyst',
            dax: asked.dax,
          },
          ...previous,
        ]);
      });
    },
    [run, sessionId]
  );

  const pin = useCallback(
    async (turn: Turn, title_: string) => {
      if (!sessionId) return;
      await run(async () => {
        const client = await getRayfinClient();
        const session = client.auth.getSession();
        const owner = session?.user?.id;
        if (!owner) throw new Error('Sign in again to pin evidence.');
        const created = await client.data.EvidenceCard.create({
          session_id: sessionId,
          question_id: turn.id,
          owner_id: owner,
          title: title_.slice(0, 120),
        });
        setCards((previous) => [
          ...previous,
          { id: created.id, questionId: turn.id, title: title_ },
        ]);
      });
    },
    [run, sessionId]
  );

  const unpin = useCallback(
    async (cardId: string) => {
      await run(async () => {
        const client = await getRayfinClient();
        await client.data.EvidenceCard.delete({ id: cardId });
        setCards((previous) => previous.filter((card) => card.id !== cardId));
        setLinks((previous) =>
          previous.filter(
            (link) => link.fromCardId !== cardId && link.toCardId !== cardId
          )
        );
      });
    },
    [run]
  );

  const connect = useCallback(
    async (fromCardId: string, toCardId: string, label: string) => {
      await run(async () => {
        const client = await getRayfinClient();
        const session = client.auth.getSession();
        const owner = session?.user?.id;
        if (!owner) throw new Error('Sign in again to draw a link.');
        const created = await client.data.CardLink.create({
          owner_id: owner,
          from_card_id: fromCardId,
          to_card_id: toCardId,
          label: label.slice(0, 80),
        });
        setLinks((previous) => [
          ...previous,
          { id: created.id, fromCardId, toCardId, label },
        ]);
      });
    },
    [run]
  );

  const disconnect = useCallback(
    async (linkId: string) => {
      await run(async () => {
        const client = await getRayfinClient();
        await client.data.CardLink.delete({ id: linkId });
        setLinks((previous) => previous.filter((link) => link.id !== linkId));
      });
    },
    [run]
  );

  const accuse = useCallback(
    async (suspectId: string, methodCode: string) => {
      if (!sessionId) return;
      await run(async () => {
        const client = await getRayfinClient();
        const result = await client.functions.judge.invoke({
          sessionId,
          suspectId,
          methodCode,
        });
        setVerdict(result);
        setPhase('debrief');
      });
    },
    [run, sessionId]
  );

  /**
   * Another attempt at the same case. The judged session is closed on the
   * server, so `newCase` hands back a brand new one with a full budget. Nothing
   * is carried over, because every question and card belongs to the old session.
   */
  const retry = useCallback(async () => {
    setVerdict(null);
    setTurns([]);
    setCards([]);
    setLinks([]);
    setSessionId(null);
    setQuestionsLeft(QUESTION_BUDGET);
    await startCase();
  }, [startCase]);

  return {
    phase,
    error,
    busy,
    caseId,
    title,
    story,
    suspects,
    sessionId,
    questionsLeft,
    turns,
    cards,
    links,
    verdict,
    startCase,
    ask,
    consult,
    pin,
    unpin,
    connect,
    disconnect,
    accuse,
    retry,
    clearError: () => setError(null),
  };
}
