/**
 * Display formatting, kept out of the component files.
 *
 * Exporting these from a module that also exports components breaks React
 * fast refresh, which the linter flags. Separating them is the fix rather
 * than silencing the rule.
 */

/** Dates are DD.MM.YYYY everywhere in the UI. Rule 6. */
export function formatDate(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** Numbers are grouped so monospaced columns compare by eye. */
export function formatNumber(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value ?? '');
  return n.toLocaleString('en-GB', { maximumFractionDigits: 2 });
}
