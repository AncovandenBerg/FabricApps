import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { formatDate, formatNumber } from './format';

/**
 * Shared pieces of the case file.
 *
 * Native elements with explicit focus rings rather than a primitive library.
 * The template conventions suggest Radix for interactive elements, which is
 * right for dialogs, menus and tabs with real keyboard semantics to get wrong.
 * This app needs buttons, a textarea and two selects, and native controls
 * already do those correctly, so a dependency tree would buy nothing.
 */

export function Panel({
  label,
  children,
  className,
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'relative border border-border bg-card',
        // The brass rule along the top is the file tab. It is the one piece
        // of decoration in the whole interface and it earns its place by
        // making a panel read as a document rather than a card.
        'before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-primary before:content-[""]',
        className
      )}
    >
      {label && (
        <h2 className="border-b border-border px-400 pb-300 pt-400 font-heading text-200 font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </h2>
      )}
      <div className="p-400">{children}</div>
    </section>
  );
}

type ButtonTone = 'primary' | 'quiet' | 'danger';

export function Button({
  tone = 'primary',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: ButtonTone }) {
  const tones: Record<ButtonTone, string> = {
    primary: 'bg-primary text-primary-foreground hover:opacity-90',
    quiet:
      'border border-border bg-transparent text-foreground hover:bg-accent',
    danger: 'bg-destructive text-destructive-foreground hover:opacity-90',
  };
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-200 rounded-lg px-400 py-200',
        'font-heading text-300 font-semibold uppercase tracking-[0.08em]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'disabled:cursor-not-allowed disabled:opacity-40',
        tones[tone],
        className
      )}
      {...props}
    />
  );
}

/**
 * The question budget, shown as spent and remaining rather than a number.
 *
 * Twelve is the whole game. A bare counter is easy to ignore; twelve marks
 * going out one at a time is not.
 */
export function Budget({ left, total }: { left: number; total: number }) {
  return (
    <div className="flex items-center gap-300">
      <span className="font-heading text-200 font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        Questions
      </span>
      <span
        className="flex gap-100"
        role="status"
        aria-label={`${left} of ${total} questions left`}
      >
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className={cn(
              'h-400 w-[3px]',
              index < left ? 'bg-primary' : 'bg-border'
            )}
          />
        ))}
      </span>
      <span className="font-numeric text-300 tabular-nums text-foreground">
        {left}
      </span>
    </div>
  );
}

const NUMERIC_COLUMN = /(_eur|count|seed|digit|limit)$/i;
const DATE_COLUMN = /(date|_at)$/i;

/**
 * The evidence table. The signature detail of the whole interface.
 *
 * Everything the game claims is visible here as rows. Monospaced because the
 * player compares IBANs and amounts column by column, right aligned for
 * figures so the digits line up, and horizontally scrollable so a wide ledger
 * never breaks the page on a phone.
 */
export function EvidenceTable({ rows }: { rows: Record<string, unknown>[] }) {
  if (rows.length === 0) {
    return (
      <p className="py-300 font-mono text-200 text-muted-foreground">
        No rows. That is an answer too.
      </p>
    );
  }
  const columns = Object.keys(rows[0]);
  return (
    <div className="-mx-400 overflow-x-auto px-400">
      <table className="w-full min-w-[32rem] border-collapse font-mono text-200">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className={cn(
                  'whitespace-nowrap border-b border-border px-200 py-200 font-semibold uppercase tracking-[0.08em] text-muted-foreground',
                  NUMERIC_COLUMN.test(column) ? 'text-right' : 'text-left'
                )}
              >
                {column.replace(/_/g, ' ')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="even:bg-muted/40 hover:bg-accent">
              {columns.map((column) => (
                <td
                  key={column}
                  className={cn(
                    'whitespace-nowrap border-b border-border px-200 py-200 tabular-nums',
                    NUMERIC_COLUMN.test(column) ? 'text-right' : 'text-left'
                  )}
                >
                  {render(column, row[column])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function render(column: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (DATE_COLUMN.test(column)) return formatDate(value as string);
  if (NUMERIC_COLUMN.test(column)) return formatNumber(value);
  return String(value);
}
