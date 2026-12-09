/**
 * The analyst move: how unusual is this supplier, or this approver?
 *
 * `ask` shows rows. The analyst compares one supplier or one approver with
 * every other, and says where it falls. The design is in
 * `docs/analyst-design.md`.
 *
 * **Why DAX, and why the browser runs it.** A semantic model is not reachable
 * from a function, so the DAX text is built and validated here and executed by
 * the `ledger` connector in the browser. See the design for the two hard rules
 * this weakens, rule 2 and rule 3, and what stands in their place.
 *
 * Rule 3 in particular. The connector takes a query string and no parameters,
 * so a value has to go into the text. That is safe here for one reason: **the
 * only value that is ever inserted is an id that has matched a strict pattern
 * first.** Nothing the player typed reaches the DAX. The text of every
 * template is fixed at author time, with one placeholder inside a string
 * literal, and `analyst.test.mjs` asserts both facts.
 *
 * The definitions of every signal must match
 * `notebooks/ghost_rows/queries.py`, and `scripts/verify-analyst.mjs` checks
 * that the live model returns the same numbers.
 */

export const ANALYST_COST = 2;

const ID_PLACEHOLDER = '@@ID@@';

export type AnalystParams = { vendor_id: string } | { employee_id: string };

export interface AnalystTemplate {
  readonly id: string;
  readonly description: string;
  /** The one parameter, and the pattern its value must match. */
  readonly param: { readonly name: 'vendor_id' | 'employee_id'; readonly pattern: RegExp };
  /** Fixed DAX with a single `@@ID@@` inside a string literal. */
  readonly dax: string;
  /** Columns the rows must carry, in order. Used to validate what comes back. */
  readonly columns: readonly string[];
}

const VENDOR_ID = /^VEN\d{4}$/;
const EMPLOYEE_ID = /^EMP\d{4}$/;

/** Invoice rows with the approver, the approver's limit and the leading digit. */
const INVOICE_PRELUDE = `DEFINE
VAR Base = SELECTCOLUMNS(Invoice,
    "vid", Invoice[Vendor Id], "iid", Invoice[Invoice Id],
    "po", Invoice[PO Id], "amt", Invoice[Amount EUR])
VAR WithApprover = ADDCOLUMNS(Base,
    "appr", LOOKUPVALUE(Approval[Approver Id], Approval[Invoice Id], [iid]))
VAR Inv = ADDCOLUMNS(WithApprover,
    "lim", LOOKUPVALUE(Employee[Approval Limit EUR], Employee[Employee Id], [appr]),
    "dig", INT([amt] / POWER(10, INT(LOG10([amt])))))`;

/** One row per signal: this value, the peer median, and the share of peers below it. */
function signalRow(signal: string): string {
  return `ROW("signal", "${signal}",
    "value", tv_${signal},
    "peer_median", MEDIANX(FILTER(Sig, NOT ISBLANK([${signal}])), [${signal}]),
    "percentile", IF(ISBLANK(tv_${signal}), BLANK(),
        DIVIDE(
            COUNTROWS(FILTER(Sig, NOT ISBLANK([${signal}]) && [${signal}] < tv_${signal})) + 0,
            COUNTROWS(FILTER(Sig, NOT ISBLANK([${signal}]))))))`;
}

function comparison(signals: readonly string[], key: string): string {
  const targets = signals
    .map((s) => `VAR tv_${s} = MAXX(Target, [${s}])`)
    .join('\n');
  return `VAR Target = FILTER(Sig, [${key}] = "${ID_PLACEHOLDER}")
${targets}
EVALUATE UNION(
${signals.map(signalRow).join(',\n')})`;
}

const VENDOR_SIGNALS = [
  'no_po_share',
  'near_limit_share',
  'top_approver_share',
  'benford_chi_square',
] as const;

const APPROVER_SIGNALS = [
  'approvals_made',
  'top_vendor_share',
  'near_limit_share',
] as const;

const VENDOR_VS_PEERS = `${INVOICE_PRELUDE}
VAR Vs = DISTINCT(SELECTCOLUMNS(Inv, "vk", [vid]))
VAR Sig = ADDCOLUMNS(Vs,
    "no_po_share",
        VAR k = [vk]
        VAR m = FILTER(Inv, [vid] = k)
        RETURN DIVIDE(COUNTROWS(FILTER(m, ISBLANK([po]))) + 0, COUNTROWS(m)),
    "near_limit_share",
        VAR k = [vk]
        VAR m = FILTER(Inv, [vid] = k)
        RETURN DIVIDE(
            COUNTROWS(FILTER(m, NOT ISBLANK([lim])
                && [amt] >= [lim] * (1 - 0.08) && [amt] <= [lim])) + 0,
            COUNTROWS(m)),
    "top_approver_share",
        VAR k = [vk]
        VAR ap = FILTER(Inv, [vid] = k && NOT ISBLANK([appr]))
        VAR mx = MAXX(DISTINCT(SELECTCOLUMNS(ap, "ak", [appr])),
            VAR a = [ak]
            RETURN COUNTROWS(FILTER(ap, [appr] = a)))
        RETURN DIVIDE(mx, COUNTROWS(ap)),
    "benford_chi_square",
        VAR k = [vk]
        VAR m = FILTER(Inv, [vid] = k)
        VAR n = COUNTROWS(m)
        RETURN IF(n >= 25,
            SUMX(GENERATESERIES(1, 9),
                VAR d = [Value]
                VAR e = n * LOG10(1 + 1 / d)
                VAR o = COUNTROWS(FILTER(m, [dig] = d))
                RETURN DIVIDE((o - e) ^ 2, e))))
${comparison(VENDOR_SIGNALS, 'vk')}`;

const APPROVER_VS_PEERS = `${INVOICE_PRELUDE}
VAR Approved = FILTER(Inv, NOT ISBLANK([appr]))
VAR Apprs = DISTINCT(SELECTCOLUMNS(Approved, "ak", [appr]))
VAR Sig = ADDCOLUMNS(Apprs,
    "approvals_made",
        VAR k = [ak]
        RETURN COUNTROWS(FILTER(Approved, [appr] = k)) + 0.0,
    "top_vendor_share",
        VAR k = [ak]
        VAR m = FILTER(Approved, [appr] = k)
        VAR mx = MAXX(DISTINCT(SELECTCOLUMNS(m, "vk2", [vid])),
            VAR v = [vk2]
            RETURN COUNTROWS(FILTER(m, [vid] = v)))
        RETURN DIVIDE(mx, COUNTROWS(m)),
    "near_limit_share",
        VAR k = [ak]
        VAR m = FILTER(Approved, [appr] = k)
        RETURN DIVIDE(
            COUNTROWS(FILTER(m, NOT ISBLANK([lim])
                && [amt] >= [lim] * (1 - 0.08) && [amt] <= [lim])) + 0,
            COUNTROWS(m)))
${comparison(APPROVER_SIGNALS, 'ak')}`;

const VENDOR_SEASON = `DEFINE
VAR Inv = SELECTCOLUMNS(Invoice,
    "vid", Invoice[Vendor Id], "amt", Invoice[Amount EUR],
    "mo", MONTH(Invoice[Invoice Date]))
VAR Mine = FILTER(Inv, [vid] = "${ID_PLACEHOLDER}")
VAR MineTotal = SUMX(Mine, [amt])
VAR AllTotal = SUMX(Inv, [amt])
EVALUATE SELECTCOLUMNS(ADDCOLUMNS(GENERATESERIES(1, 12),
    "vendor_share",
        VAR mm = [Value]
        RETURN DIVIDE(SUMX(FILTER(Mine, [mo] = mm), [amt]), MineTotal) + 0,
    "all_share",
        VAR mm = [Value]
        RETURN DIVIDE(SUMX(FILTER(Inv, [mo] = mm), [amt]), AllTotal) + 0),
    "month", [Value], "vendor_share", [vendor_share], "all_share", [all_share])
ORDER BY [month]`;

export const ANALYST_TEMPLATES: readonly AnalystTemplate[] = [
  {
    id: 'vendor_vs_peers',
    description:
      'How one supplier compares with all others on purchase order coverage, '
      + 'invoices just under an approval limit, reliance on one approver, and '
      + 'how natural its leading digits are.',
    param: { name: 'vendor_id', pattern: VENDOR_ID },
    dax: VENDOR_VS_PEERS,
    columns: ['signal', 'value', 'peer_median', 'percentile'],
  },
  {
    id: 'approver_vs_peers',
    description:
      'How one approver compares with all others on volume approved, '
      + 'concentration on one supplier, and invoices just under their limit.',
    param: { name: 'employee_id', pattern: EMPLOYEE_ID },
    dax: APPROVER_VS_PEERS,
    columns: ['signal', 'value', 'peer_median', 'percentile'],
  },
  {
    id: 'vendor_season',
    description:
      'A supplier\'s spend by calendar month as a share of its year, beside '
      + 'the same shape for all suppliers.',
    param: { name: 'vendor_id', pattern: VENDOR_ID },
    dax: VENDOR_SEASON,
    columns: ['month', 'vendor_share', 'all_share'],
  },
];

const BY_ID = new Map(ANALYST_TEMPLATES.map((t) => [t.id, t]));

export interface ValidatedAnalyst {
  readonly template: AnalystTemplate;
  readonly params: Record<string, string>;
  /** The text the browser runs. The id is the only thing substituted. */
  readonly dax: string;
}

/**
 * Turns a planned choice into DAX that is safe to hand to the browser.
 *
 * Same stance as `validateChoice`: the input is untrusted, so reject anything
 * unrecognised, and never reach the DAX text with an unchecked value.
 */
export function validateAnalystChoice(
  templateId: unknown,
  rawParams: unknown
): ValidatedAnalyst {
  if (typeof templateId !== 'string' || !BY_ID.has(templateId)) {
    throw new Error(`Unknown analyst template: ${String(templateId)}`);
  }
  const template = BY_ID.get(templateId)!;

  const supplied: Record<string, unknown> =
    rawParams && typeof rawParams === 'object' && !Array.isArray(rawParams)
      ? (rawParams as Record<string, unknown>)
      : {};

  for (const key of Object.keys(supplied)) {
    if (key !== template.param.name) {
      throw new Error(`${templateId} does not take a parameter called ${key}.`);
    }
  }
  const value = supplied[template.param.name];
  if (typeof value !== 'string' || !template.param.pattern.test(value)) {
    const example = template.param.name === 'vendor_id' ? 'VEN0123' : 'EMP0123';
    throw new Error(`${template.param.name} must look like ${example}.`);
  }
  return {
    template,
    params: { [template.param.name]: value },
    // split/join, not replace: a replacement string is interpreted for `$`
    // sequences, and the habit of avoiding that is worth having even when the
    // value has already been checked.
    dax: template.dax.split(ID_PLACEHOLDER).join(value),
  };
}

export interface PlannedAnalyst {
  readonly templateId: string;
  readonly params: Record<string, string>;
  readonly rationale: string;
}

const VENDOR_MENTION = /\bVEN\d{4}\b/i;
const EMPLOYEE_MENTION = /\bEMP\d{4}\b/i;
const SEASON_WORDS = [
  'month', 'season', 'december', 'year end', 'year-end', 'spike', 'timing',
  'when do', 'over the year',
];

/**
 * Picks an analyst template from the player's words.
 *
 * Unlike `plan`, this **throws when no id is named**, and it runs before the
 * budget is charged. The ordinary planner can fall back to a ranking that
 * still tells the player something. There is no such fallback here: a
 * comparison needs a subject, and spending two questions to be told to name
 * one would be a bad trade.
 */
export function planAnalyst(question: string): PlannedAnalyst {
  const text = (question ?? '').toLowerCase();
  const vendor = question?.match(VENDOR_MENTION)?.[0]?.toUpperCase();
  const employee = question?.match(EMPLOYEE_MENTION)?.[0]?.toUpperCase();

  if (!vendor && !employee) {
    throw new Error(
      'The analyst compares one supplier or one employee with all the others. '
      + 'Name one, for example VEN0123 or EMP0123. No questions were spent.'
    );
  }

  if (vendor && SEASON_WORDS.some((w) => text.includes(w))) {
    return {
      templateId: 'vendor_season',
      params: { vendor_id: vendor },
      rationale:
        `You asked about timing, so I laid ${vendor}'s spend by calendar month `
        + 'next to the same shape for all suppliers.',
    };
  }
  // An employee named alone goes to the approver comparison. A supplier named
  // alone goes to the supplier comparison. When both are named, the supplier
  // wins, because the second query that separates a matched pair is about the
  // supplier.
  if (vendor) {
    return {
      templateId: 'vendor_vs_peers',
      params: { vendor_id: vendor },
      rationale: `You asked how ${vendor} compares, so I measured it against every other supplier.`,
    };
  }
  return {
    templateId: 'approver_vs_peers',
    params: { employee_id: employee! },
    rationale: `You asked how ${employee} compares, so I measured them against every other approver.`,
  };
}

export type AnalystRow = Record<string, string | number | null>;

/**
 * Checks what the browser sent back, and keeps only the expected columns.
 *
 * The rows come from the client, so they are data to be validated, not facts.
 * Nothing here can raise a score: the score depends on questions used and a
 * correct accusation, never on evidence. A made up row can only mislead the
 * player who made it up.
 */
export function validateAnalystRows(
  template: AnalystTemplate,
  raw: unknown
): AnalystRow[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 12) {
    throw new Error('The analyst returned an unexpected number of rows.');
  }
  return raw.map((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error('The analyst returned a row that is not an object.');
    }
    const out: AnalystRow = {};
    for (const column of template.columns) {
      const cell = (row as Record<string, unknown>)[column];
      if (cell === null || cell === undefined) {
        out[column] = null;
      } else if (typeof cell === 'number' && Number.isFinite(cell)) {
        out[column] = cell;
      } else if (typeof cell === 'string' && cell.length <= 60) {
        out[column] = cell;
      } else {
        throw new Error(`The analyst returned a bad value for ${column}.`);
      }
    }
    return out;
  });
}

/**
 * A position among peers, rounded down. Rounding to nearest turned a 99.5th
 * percentile into "higher than 100% of its peers", which is a claim about
 * everyone, not about almost everyone.
 */
function rank(value: unknown): string {
  const n = Number(value);
  // The small term guards against 0.29 * 100 being 28.999999999999996.
  return Number.isFinite(n) ? `${Math.floor(n * 100 + 1e-9)}%` : 'no figure';
}

function pct(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) ? `${Math.round(n * 100)}%` : 'no figure';
}

function num(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return 'no figure';
  return Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(2);
}

const LABELS: Record<string, string> = {
  no_po_share: 'invoices with no purchase order',
  near_limit_share: 'invoices just under an approval limit',
  top_approver_share: 'invoices signed by its busiest approver',
  benford_chi_square: 'distance of its leading digits from a natural spread',
  approvals_made: 'invoices approved',
  top_vendor_share: 'approvals going to one supplier',
};

/**
 * Reports the comparison and nothing else.
 *
 * Same two rules as `narrate`: say only what the rows say, and never accuse. A
 * percentile is a position among peers, not a verdict, and the text says so
 * once rather than hinting at a conclusion on every line.
 */
export function narrateAnalyst(
  templateId: string,
  rows: AnalystRow[],
  rationale: string
): string {
  if (templateId === 'vendor_season') {
    const peak = [...rows].sort(
      (a, b) => Number(b.vendor_share ?? 0) - Number(a.vendor_share ?? 0)
    )[0];
    return (
      `${rationale}\n\nThis supplier's busiest month is month ${num(peak?.month)}, `
      + `with ${pct(peak?.vendor_share)} of its spend. Across all suppliers `
      + `that month holds ${pct(peak?.all_share)}. A gap between the two shapes `
      + 'is worth a question. A shape that matches the rest is a reason to look elsewhere.'
    );
  }

  const lines = rows.map((row) => {
    const label = LABELS[String(row.signal)] ?? String(row.signal);
    if (row.value === null) {
      return `- ${label}: not enough invoices to compare.`;
    }
    const isShare = String(row.signal).endsWith('_share');
    const shown = isShare ? pct(row.value) : num(row.value);
    const median = isShare ? pct(row.peer_median) : num(row.peer_median);
    return `- ${label}: ${shown}, where the typical figure is ${median}. `
      + `Higher than ${rank(row.percentile)} of its peers.`;
  });
  return (
    `${rationale}\n\n${lines.join('\n')}\n\n`
    + 'A high position means unusual, not guilty. Check what could explain it.'
  );
}
