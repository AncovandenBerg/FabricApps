import { useState } from 'react';

import { useAuth } from '@/hooks/auth.context';
import { getRayfinClient } from '@/lib/rayfin-client';

/**
 * Deployment diagnostics, kept alongside the game rather than deleted.
 *
 * The original M0 function check is gone: the game itself invokes three
 * functions, so a separate `helloWorld` button proves nothing any more. Its
 * removal was forced by the generated function contract, which is the system
 * working as intended.
 *
 * Two checks remain and both still earn their place:
 *
 * * **Authenticated data read.** `Case` is authenticated read, so this
 *   separates "the data API refused me" from "the game has a bug".
 * * **Semantic model.** Fabric IQ was cut on 04.12.2026: the backend answers
 *   `FeatureNotSupported` for this tenant, which no code here can change. This
 *   check runs one DAX query through the `ledger` connector as the signed in
 *   user, which is the route the consult move would use.
 */

type CheckState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'pass'; detail: string }
  | { status: 'fail'; detail: string };

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function StatusBadge({ state }: { state: CheckState }) {
  const label = {
    idle: 'Not run',
    running: 'Running',
    pass: 'Pass',
    fail: 'Fail',
  }[state.status];

  const tone =
    state.status === 'pass'
      ? 'bg-primary text-primary-foreground'
      : state.status === 'fail'
        ? 'bg-destructive text-destructive-foreground'
        : 'bg-muted text-muted-foreground';

  return (
    <span
      className={`inline-flex items-center rounded-full px-300 py-100 text-200 font-semibold ${tone}`}
    >
      {label}
    </span>
  );
}

function CheckCard({
  title,
  question,
  state,
  onRun,
}: {
  title: string;
  question: string;
  state: CheckState;
  onRun: () => void;
}) {
  const isRunning = state.status === 'running';

  return (
    <section className="flex flex-col gap-300 rounded-xl border border-border bg-card p-500">
      <div className="flex items-start justify-between gap-300">
        <div className="flex flex-col gap-100">
          <h2 className="text-400 font-semibold text-card-foreground">
            {title}
          </h2>
          <p className="text-200 text-muted-foreground">{question}</p>
        </div>
        <StatusBadge state={state} />
      </div>

      <button
        type="button"
        onClick={onRun}
        disabled={isRunning}
        className="self-start rounded-lg bg-primary px-400 py-200 text-300 font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
      >
        {isRunning ? 'Running' : 'Run check'}
      </button>

      {(state.status === 'pass' || state.status === 'fail') && (
        <pre
          role={state.status === 'fail' ? 'alert' : 'status'}
          className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-300 text-200 text-muted-foreground"
        >
          {state.detail}
        </pre>
      )}
    </section>
  );
}

export function SpikeChecks() {
  const { session } = useAuth();
  const [dataState, setDataState] = useState<CheckState>({ status: 'idle' });
  const [iqState, setIqState] = useState<CheckState>({ status: 'idle' });

  async function runLedgerCheck() {
    setIqState({ status: 'running' });
    try {
      const client = await getRayfinClient();
      const result = await client.connectors.ledger.executeQuery({
        query:
          'EVALUATE TOPN(3, SUMMARIZECOLUMNS(Vendor[Vendor Name], '
          + '"Total", [Total Invoiced EUR]), [Total], DESC)',
      });
      if (result.status === 'success') {
        setIqState({
          status: 'pass',
          detail: JSON.stringify(result.table, null, 2),
        });
      } else {
        setIqState({
          status: 'fail',
          detail: `${result.error.category}: ${result.error.message}`,
        });
      }
    } catch (error) {
      setIqState({ status: 'fail', detail: describeError(error) });
    }
  }

  async function runDataCheck() {
    setDataState({ status: 'running' });
    try {
      const client = await getRayfinClient();
      const rows = await client.data.Case.select([
        'id',
        'title',
        'status',
      ]).execute();
      setDataState({
        status: 'pass',
        detail:
          rows.length === 0
            ? 'Read authorized. No cases seeded yet, so zero rows is expected.'
            : `Read authorized. ${rows.length} case(s): ${JSON.stringify(rows)}`,
      });
    } catch (error) {
      setDataState({ status: 'fail', detail: describeError(error) });
    }
  }

  return (
    <section className="flex flex-col gap-500">
      <header className="flex flex-col gap-200">
        <h2 className="text-500 font-bold">Deployment checks</h2>
        <p className="text-200 text-muted-foreground">
          Diagnostics, not part of the game. Signed in:{' '}
          {session?.isAuthenticated ? 'yes' : 'no'}
        </p>
      </header>

      <CheckCard
        title="Authenticated data read"
        question="Can a signed in user read the Case entity?"
        state={dataState}
        onRun={runDataCheck}
      />

      <CheckCard
        title="Semantic model, consult the analyst"
        question="Can the ledger semantic model answer a DAX query as the signed in user?"
        state={iqState}
        onRun={runLedgerCheck}
      />
    </section>
  );
}
