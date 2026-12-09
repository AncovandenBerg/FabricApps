import { cn } from '@/lib/utils';

import { formatNumber } from './format';

/**
 * Small charts drawn from evidence rows.
 *
 * Plain markup, no chart library. The data is at most a few dozen rows and the
 * chart has to read in both themes, so CSS variables do the colouring. Every
 * chart is a summary of rows that are still shown in the table beneath it.
 */

const NUMERIC = /(_eur|count|total|digit)$/i;
const BENFORD = [30.1, 17.6, 12.5, 9.7, 7.9, 6.7, 5.8, 5.1, 4.6];

type Row = Record<string, unknown>;

function numericColumn(rows: Row[], preferred: RegExp[]): string | undefined {
  const keys = Object.keys(rows[0] ?? {});
  for (const pattern of preferred) {
    const hit = keys.find((key) => pattern.test(key));
    if (hit) return hit;
  }
  return keys.find((key) => rows.every((row) => Number.isFinite(Number(row[key])) && NUMERIC.test(key)));
}

function labelColumn(rows: Row[], skip: string | undefined): string | undefined {
  const keys = Object.keys(rows[0] ?? {});
  return (
    keys.find((key) => /name$/i.test(key) && key !== skip) ??
    keys.find((key) => key !== skip && !NUMERIC.test(key))
  );
}

/** First digit counts against what a natural ledger would show. */
function Benford({ rows }: { rows: Row[] }) {
  const counts = new Map<number, number>();
  for (const row of rows) counts.set(Number(row.first_digit), Number(row.invoice_count));
  const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
  const max = Math.max(35, ...[...counts.values()].map((n) => (n / total) * 100));
  return (
    <figure>
      <div className="flex h-[140px] items-end gap-200" role="img" aria-label="First digit share against the expected share">
        {BENFORD.map((expected, index) => {
          const digit = index + 1;
          const share = ((counts.get(digit) ?? 0) / total) * 100;
          const off = Math.abs(share - expected) > 4;
          return (
            <div key={digit} className="relative flex h-full flex-1 flex-col justify-end">
              <div
                className={cn('w-full', off ? 'bg-destructive' : 'bg-primary')}
                style={{ height: `${(share / max) * 100}%` }}
                title={`Digit ${digit}: ${share.toFixed(1)} percent, expected ${expected} percent`}
              />
              <div
                className="absolute inset-x-0 border-t-2 border-dashed border-foreground/70"
                style={{ bottom: `${(expected / max) * 100}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-100 flex gap-200 font-mono text-200 text-muted-foreground">
        {BENFORD.map((_, index) => (
          <span key={index} className="flex-1 text-center">
            {index + 1}
          </span>
        ))}
      </div>
      <figcaption className="mt-200 text-200 leading-300 text-muted-foreground">
        Bars are the share of invoices starting with each digit. The dashed line is what a natural ledger shows. Red bars sit far from it.
      </figcaption>
    </figure>
  );
}

function Columns({ rows, x, y }: { rows: Row[]; x: string; y: string }) {
  const values = rows.map((row) => Number(row[y]));
  const max = Math.max(...values, 1);
  const peak = values.indexOf(Math.max(...values));
  return (
    <figure>
      <div className="flex h-[140px] items-end gap-100" role="img" aria-label={`${y.replace(/_/g, ' ')} by ${x}`}>
        {rows.map((row, index) => (
          <div
            key={index}
            className={cn('flex-1', index === peak ? 'bg-primary' : 'bg-primary/45')}
            style={{ height: `${(values[index] / max) * 100}%` }}
            title={`${String(row[x])}: ${formatNumber(values[index])}`}
          />
        ))}
      </div>
      <div className="mt-100 flex justify-between font-mono text-200 text-muted-foreground">
        <span>{String(rows[0][x])}</span>
        <span>{String(rows[rows.length - 1][x])}</span>
      </div>
      <figcaption className="mt-200 text-200 leading-300 text-muted-foreground">
        Highest: {String(rows[peak][x])}, {formatNumber(values[peak])}.
      </figcaption>
    </figure>
  );
}

function Bars({ rows, label, value }: { rows: Row[]; label: string; value: string }) {
  const shown = rows.slice(0, 8);
  const max = Math.max(...shown.map((row) => Number(row[value])), 1);
  return (
    <ul className="flex flex-col gap-200">
      {shown.map((row, index) => (
        <li key={index} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-300 text-200">
          <span className="truncate" title={String(row[label])}>
            {String(row[label])}
          </span>
          <span className="h-300 bg-muted">
            <span className="block h-full bg-primary" style={{ width: `${(Number(row[value]) / max) * 100}%` }} />
          </span>
          <span className="font-mono tabular-nums text-muted-foreground">{formatNumber(row[value])}</span>
        </li>
      ))}
    </ul>
  );
}

/** Picks the right chart for an answer, or nothing when rows do not chart. */
export function AutoChart({ templateId, rows }: { templateId: string; rows: Row[] }) {
  if (rows.length < 2) return null;
  if (templateId === 'first_digit_distribution' && 'first_digit' in rows[0]) {
    return <Benford rows={rows} />;
  }
  // The analyst's comparisons: where each signal sits among all the peers.
  if (
    (templateId === 'vendor_vs_peers' || templateId === 'approver_vs_peers')
    && 'percentile' in rows[0]
  ) {
    const placed = rows.filter((row) => row.percentile !== null);
    return placed.length > 1
      ? <Bars rows={placed} label="signal" value="percentile" />
      : null;
  }
  if (templateId === 'vendor_season' && 'month' in rows[0]) {
    return <Columns rows={rows} x="month" y="vendor_share" />;
  }
  if (templateId === 'spend_by_month' && 'month' in rows[0]) {
    return <Columns rows={rows} x="month" y="total_eur" />;
  }
  const value = numericColumn(rows, [/total_eur$/, /approved_eur$/, /count$/, /_eur$/]);
  const label = labelColumn(rows, value);
  if (!value || !label) return null;
  return <Bars rows={rows} label={label} value={value} />;
}
