import { AutoChart } from './charts';
import { Panel } from './ui';
import type { Card, Turn } from './useGame';

/**
 * The right hand rail of the interrogation room.
 *
 * It only ever reports what the player has already seen: counts of their own
 * questions and the rows they got back. It names the kinds of check they have
 * run, never what the answer to the case is, so it cannot leak the solution.
 */

const LEADS: { label: string; templates: string[] }[] = [
  { label: 'Bank accounts', templates: ['iban_matches', 'vendor_details'] },
  { label: 'Approval limits', templates: ['invoices_near_limit', 'approvals_by_approver', 'approvers_for_vendor'] },
  { label: 'Amount patterns', templates: ['first_digit_distribution', 'spend_by_month'] },
  { label: 'Supplier set-up', templates: ['vendors_without_po', 'new_vendors_since'] },
  { label: 'Spend and volume', templates: ['top_vendors_by_spend', 'invoices_by_vendor'] },
];

function Tile({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="border border-border bg-background p-300">
      <p className="font-numeric text-hero-700 leading-hero-700 tabular-nums text-foreground">{value}</p>
      <p className="mt-100 text-200 leading-200 text-muted-foreground">{label}</p>
    </div>
  );
}

export function Insights({
  turns,
  cards,
  total,
}: {
  turns: Turn[];
  cards: Card[];
  total: number;
}) {
  const rowsSeen = turns.reduce((sum, turn) => sum + turn.rows.length, 0);
  const used = new Set(turns.map((turn) => turn.templateId));
  const latest = turns[0];

  return (
    <aside aria-label="Insights" className="flex flex-col gap-500 xl:sticky xl:top-500 xl:self-start">
      <Panel label="Case progress">
        <div className="grid grid-cols-2 gap-300">
          <Tile value={`${turns.length}/${total}`} label="Questions used" />
          <Tile value={formatCount(rowsSeen)} label="Rows examined" />
          <Tile value={cards.length} label="Pinned as evidence" />
          <Tile value={LEADS.filter((l) => l.templates.some((t) => used.has(t))).length + '/' + LEADS.length} label="Areas checked" />
        </div>
      </Panel>

      <Panel label="Areas checked">
        <ul className="flex flex-col">
          {LEADS.map((lead) => {
            const done = lead.templates.some((t) => used.has(t));
            return (
              <li key={lead.label} className="flex items-center justify-between border-b border-border py-200 text-300 last:border-b-0">
                <span className={done ? 'text-foreground' : 'text-muted-foreground'}>{lead.label}</span>
                <span className={done ? 'font-semibold text-primary' : 'text-muted-foreground'}>
                  {done ? 'Checked' : 'Not yet'}
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel label="Latest answer, charted">
        {latest ? (
          <>
            <p className="mb-300 text-300 leading-400 text-muted-foreground">{latest.question}</p>
            <AutoChart templateId={latest.templateId} rows={latest.rows} />
            {latest.rows.length < 2 && (
              <p className="text-200 text-muted-foreground">Too few rows to chart. Check the table.</p>
            )}
          </>
        ) : (
          <p className="text-300 leading-400 text-muted-foreground">
            Ask a question. Charts of what comes back will appear here.
          </p>
        )}
      </Panel>
    </aside>
  );
}

function formatCount(n: number): string {
  return n.toLocaleString('en-GB');
}
