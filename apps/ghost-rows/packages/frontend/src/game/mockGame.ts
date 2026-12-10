import { useCallback, useState } from 'react';

import { ANALYST_COST, QUESTION_BUDGET } from './useGame';
import type { Card, Link, Phase, Suspect, Turn, Verdict } from './useGame';

/**
 * A backend-free stand-in for `useGame`, for looking at the interface.
 *
 * Only reachable in dev with `?mock=1` (see `isMockMode`). Answers are canned
 * from the seed 42 case, so none of this reflects what the real planner would
 * say. It exists so the UI can be seen and clicked without Fabric sign-in.
 */
export const isMockMode =
  import.meta.env.DEV
  && typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('mock') === '1';

const SUSPECTS: Suspect[] = [
  { employee_id: 'EMP0021', name: 'Charlotte Ashcroft', role: 'Manager' },
  { employee_id: 'EMP0113', name: 'Rachel Rawlins', role: 'Manager' },
  { employee_id: 'EMP0049', name: 'James Easterby', role: 'Manager' },
  { employee_id: 'EMP0002', name: 'Neil Jepson', role: 'Director' },
  { employee_id: 'EMP0077', name: 'Peter Irving', role: 'Manager' },
];

const CANNED: { match: RegExp; templateId: string; answer: string; rows: Record<string, unknown>[] }[] = [
  {
    match: /pay the most|spend/i,
    templateId: 'top_vendors_by_spend',
    answer: 'Ranked by total invoiced. Volume is not evidence.',
    rows: [
      { vendor_id: 'VEN0310', name: 'Hallam Supplies', invoice_count: 900, total_eur: 2200000 },
      { vendor_id: 'VEN0382', name: 'Bramley Logistics Holdings', invoice_count: 40, total_eur: 1900000 },
      { vendor_id: 'VEN0211', name: 'Marchant Transport & Sons', invoice_count: 39, total_eur: 1500000 },
    ],
  },
  {
    match: /bank|iban/i,
    templateId: 'iban_matches',
    answer: 'Two suppliers are paid into an employee\'s account.',
    rows: [
      { vendor_id: 'VEN0316', vendor: 'Tarrant Construction Group', employee: 'Rachel Rawlins', iban: 'NL91ABNA0417164300' },
      { vendor_id: 'VEN0341', vendor: 'Yardley Consulting Group', employee: 'James Easterby', iban: 'NL02RABO0123456789' },
    ],
  },
  {
    match: /split|limit/i,
    templateId: 'invoices_near_limit',
    answer: 'Two supplier and approver pairs repeatedly bill just under a limit.',
    rows: [
      { vendor_id: 'VEN0382', approver: 'Charlotte Ashcroft', invoice_count: 40, limit_eur: 50000 },
      { vendor_id: 'VEN0211', approver: 'Peter Irving', invoice_count: 39, limit_eur: 50000 },
    ],
  },
  {
    match: /purchase order|po\b/i,
    templateId: 'vendors_without_po',
    answer: 'Three suppliers have invoices with no purchase order.',
    rows: [
      { vendor_id: 'VEN0095', invoice_count: 12 },
      { vendor_id: 'VEN0342', invoice_count: 9 },
      { vendor_id: 'VEN0382', invoice_count: 40 },
    ],
  },
  {
    match: /approved|approver/i,
    templateId: 'approvers_for_vendor',
    answer: 'One approver, every single time.',
    rows: [{ vendor_id: 'VEN0382', approver: 'Charlotte Ashcroft', invoice_count: 40 }],
  },
];

const FALLBACK = CANNED[0];

let counter = 0;

export function useMockGame() {
  const [phase, setPhase] = useState<Phase>('briefing');
  const [questionsLeft, setQuestionsLeft] = useState(QUESTION_BUDGET);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [error, setError] = useState<string | null>(null);

  const record = useCallback(
    (question: string, mode: Turn['mode'], cost: number) => {
      if (questionsLeft < cost) return;
      const hit = CANNED.find((entry) => entry.match.test(question)) ?? FALLBACK;
      setQuestionsLeft((left) => left - cost);
      setTurns((previous) => [
        {
          id: `mock-q-${++counter}`,
          question,
          answer: mode === 'analyst' ? `Analyst view: ${hit.answer}` : hit.answer,
          templateId: hit.templateId,
          paramsJson: '{}',
          rows: hit.rows,
          askedAt: new Date(),
          mode,
          dax: mode === 'analyst' ? 'EVALUATE ROW("mock", 1)' : undefined,
        },
        ...previous,
      ]);
    },
    [questionsLeft]
  );

  const reset = () => {
    setVerdict(null);
    setTurns([]);
    setCards([]);
    setLinks([]);
    setQuestionsLeft(QUESTION_BUDGET);
  };

  return {
    phase,
    error,
    busy: false,
    caseId: 'mock-case',
    title: 'The 400 Suppliers',
    story:
      'Four hundred suppliers, one ledger, and something in it is wrong.\n\n'
      + 'This is mock data: the answers are canned and nothing is saved.',
    suspects: SUSPECTS,
    sessionId: 'mock-session',
    questionsLeft,
    turns,
    cards,
    links,
    verdict,
    startCase: async () => setPhase('playing'),
    ask: async (question: string) => record(question, 'ask', 1),
    consult: async (question: string) => record(question, 'analyst', ANALYST_COST),
    pin: async (turn: Turn, title: string) =>
      setCards((previous) => [
        ...previous,
        { id: `mock-c-${++counter}`, questionId: turn.id, title },
      ]),
    unpin: async (cardId: string) => {
      setCards((previous) => previous.filter((card) => card.id !== cardId));
      setLinks((previous) =>
        previous.filter((l) => l.fromCardId !== cardId && l.toCardId !== cardId)
      );
    },
    connect: async (fromCardId: string, toCardId: string, label: string) =>
      setLinks((previous) => [
        ...previous,
        { id: `mock-l-${++counter}`, fromCardId, toCardId, label },
      ]),
    disconnect: async (linkId: string) =>
      setLinks((previous) => previous.filter((link) => link.id !== linkId)),
    accuse: async (suspectId: string, methodCode: string) => {
      const correct = suspectId === 'EMP0021' && methodCode === 'SPLIT';
      setVerdict({
        correct,
        score: correct ? 100 - 5 * (QUESTION_BUDGET - questionsLeft) : 0,
        questionsUsed: QUESTION_BUDGET - questionsLeft,
        methodExplanation: correct
          ? 'Forty invoices under her limit, no purchase orders, one signer.'
          : 'The evidence points elsewhere. This is a mock verdict.',
      });
      setPhase('debrief');
    },
    retry: async () => {
      reset();
      setPhase('playing');
    },
    clearError: () => setError(null),
  };
}
