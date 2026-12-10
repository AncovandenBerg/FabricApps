import { useState } from 'react';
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
  id,
}: {
  id?: string;
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        'paper relative border border-border bg-card',
        // The brass rule along the top is the file tab. It is the one piece
        // of decoration in the whole interface and it earns its place by
        // making a panel read as a document rather than a card.
        'before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-primary before:content-[""]',
        className
      )}
    >
      {label && (
        <h2 className="border-b border-border px-400 pb-300 pt-400 font-pixel text-400 uppercase tracking-[0.18em] text-muted-foreground">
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
 * A rubber stamp. Decorative only (aria-hidden), so the words it carries must
 * also exist as real text or controls elsewhere. Thuds in once on mount.
 */
export function Stamp({
  tone,
  small = false,
  className,
  children,
}: {
  tone: 'ok' | 'no';
  small?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'stamp stamp-thud',
        tone === 'ok' ? 'stamp-ok' : 'stamp-no',
        small && 'stamp-sm',
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * A citation slip, the booth's way of saying you broke procedure. Printed
 * line by line, dismissed by the player. Used for mistakes that cost nothing
 * but are worth naming, such as asking the same question twice.
 */
export function Citation({
  title,
  children,
  onDismiss,
}: {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      className="citation relative border-2 border-dashed border-destructive bg-card p-400 font-typewriter"
    >
      <Stamp tone="no" small className="absolute right-400 top-300">
        Citation
      </Stamp>
      <p className="font-pixel text-500 uppercase tracking-[0.12em] text-destructive">
        {title}
      </p>
      <p className="mt-200 pr-800 text-300 leading-400">{children}</p>
      <p className="mt-200 text-200 text-muted-foreground">
        No penalty this time. Procedure is procedure.
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="mt-300 font-pixel text-300 uppercase tracking-[0.14em] text-muted-foreground underline hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Acknowledge
      </button>
    </div>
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
              index < left ? 'bg-primary' : 'tick-spent bg-border'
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
  const [flag, setFlag] = useState<string | null>(null);
  if (rows.length === 0) {
    return (
      <p className="py-300 font-mono text-200 text-muted-foreground">
        No rows. That is an answer too.
      </p>
    );
  }
  const columns = Object.keys(rows[0]);
  // Click a cell to flag it, and every other cell in the table holding the
  // same value lights up. It is the booth's "mark the discrepancy" move: the
  // player compares an IBAN or a supplier id across rows by eye, and this
  // does the matching for them once they have picked the thing to follow.
  return (
    <div className="-mx-400 overflow-x-auto px-400">
      <p className="mb-200 font-pixel text-300 text-muted-foreground">
        {flag === null
          ? 'Click a cell to flag it and find matches.'
          : `Flagged: ${flag}`}
      </p>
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
                  onClick={() => {
                    const text = render(column, row[column]);
                    setFlag((current) =>
                      text === '' || current === text ? null : text
                    );
                  }}
                  className={cn(
                    'cursor-crosshair whitespace-nowrap border-b border-border px-200 py-200 tabular-nums',
                    NUMERIC_COLUMN.test(column) ? 'text-right' : 'text-left',
                    flag !== null && render(column, row[column]) === flag && 'flagged'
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
