/**
 * The allow-listed query templates.
 *
 * Section 7 of HANDOVER.md: "The LLM **never writes raw SQL**." It chooses a
 * template from this list and supplies parameters, and nothing else reaches the
 * database. The SQL here is fixed at author time; the only thing that varies is
 * the parameter values, and those travel as `@name` bindings, never as string
 * concatenation. That is rule 3.
 *
 * Every template is scoped to one `case_id`, which comes from the player's
 * session on the server. A player cannot query another case even by asking.
 *
 * Each template is exposed to the model as its own tool with its own schema,
 * rather than as one generic `{template_id, params}` shape. Templates take
 * different parameters, and a single flat schema cannot say "vendor_id is
 * required, but only for these four". Per-tool schemas with `strict: true`
 * make the model's arguments schema-valid before they arrive, and the
 * validators below still run afterwards: section 7 requires server-side
 * validation, and an API guarantee is defence in depth, not a substitute.
 *
 * **Keep these in step with `notebooks/ghost_rows/queries.py`.** That module is
 * the reference implementation the M1 pattern tests run against, and it is what
 * proves each planted pattern is findable and that no single template names the
 * culprit. If a template's meaning changes here, change it there too.
 *
 * ## Why every non-string parameter is wrapped in CAST
 *
 * Do not remove these. They look redundant and are not.
 *
 * The Rayfin SQL bridge sends parameter values as strings. For most of SQL
 * Server that is invisible, because it implicitly converts: `>= '5'` against
 * an integer column works, and so does a date comparison against `'2026-05-01'`.
 * `TOP` is the exception. It demands a genuine integer and fails the whole
 * statement with "The number of rows provided for a TOP or FETCH clauses row
 * count parameter must be an integer", which surfaces through the function as
 * an opaque `SqlExecutionFailed`.
 *
 * This was found by Anco playing the game: `vendor_details` and `iban_matches`
 * worked while `approvals_by_approver` and `invoices_by_vendor` failed, and
 * the only thing the broken ones shared was `TOP (@limit)`. Confirmed against
 * the live database: the identical statement succeeds bound as `int` and fails
 * bound as `nvarchar`.
 *
 * `CAST(@limit AS INT)` fixes it while keeping the value bound, so rule 3
 * holds. Concatenating the number into the SQL would also have worked and is
 * exactly what rule 3 forbids.
 */

/** Rows returned to the player. Small on purpose: this is evidence, not a dump. */
const EVIDENCE_ROW_LIMIT = 25;

export interface TemplateParam {
  readonly name: string;
  readonly schema: Record<string, unknown>;
  readonly required: boolean;
  /** Returns the validated value, or throws with a player-safe reason. */
  readonly validate: (raw: unknown) => string | number;
}

export interface QueryTemplate {
  readonly id: string;
  /** Shown to the model when it chooses, and to the player as "how we know". */
  readonly description: string;
  readonly params: readonly TemplateParam[];
  readonly sql: string;
}

function intParam(
  name: string,
  min: number,
  max: number,
  description: string,
  required = false
): TemplateParam {
  return {
    name,
    required,
    schema: { type: 'integer', minimum: min, maximum: max, description },
    validate: (raw) => {
      const value = typeof raw === 'string' ? Number(raw) : raw;
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        throw new Error(`${name} must be a whole number.`);
      }
      if (value < min || value > max) {
        throw new Error(`${name} must be between ${min} and ${max}.`);
      }
      return value;
    },
  };
}

function idParam(name: string, prefix: string, description: string): TemplateParam {
  const pattern = new RegExp(`^${prefix}\\d{1,6}$`);
  return {
    name,
    required: true,
    schema: { type: 'string', pattern: `^${prefix}\\d{1,6}$`, description },
    validate: (raw) => {
      if (typeof raw !== 'string' || !pattern.test(raw)) {
        throw new Error(`${name} must look like ${prefix}0001.`);
      }
      return raw;
    },
  };
}

function dateParam(name: string, description: string): TemplateParam {
  return {
    name,
    required: true,
    schema: { type: 'string', format: 'date', description },
    validate: (raw) => {
      if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        throw new Error(`${name} must be a date like 2026-01-31.`);
      }
      if (Number.isNaN(Date.parse(raw))) {
        throw new Error(`${name} is not a real date.`);
      }
      return raw;
    },
  };
}

const LIMIT = intParam('limit', 1, EVIDENCE_ROW_LIMIT, 'How many rows to return.');

export const TEMPLATES: readonly QueryTemplate[] = [
  {
    id: 'top_vendors_by_spend',
    description:
      'The suppliers with the highest total invoiced amount. Use for "who '
      + 'do we pay the most" and for getting your bearings on a new case.',
    params: [LIMIT],
    sql: `
      SELECT TOP (CAST(@limit AS INT)) v.vendor_id, v.name AS vendor_name,
             SUM(i.amount_eur) AS total_eur, COUNT(*) AS invoice_count
      FROM ledger.Invoice i
      JOIN ledger.Vendor v ON v.vendor_id = i.vendor_id AND v.case_id = i.case_id
      WHERE i.case_id = @case_id
      GROUP BY v.vendor_id, v.name
      ORDER BY SUM(i.amount_eur) DESC`,
  },
  {
    id: 'invoices_by_vendor',
    description:
      'Individual invoices from one supplier, newest first. Use after you '
      + 'have a supplier in mind and want to see its actual billing.',
    params: [idParam('vendor_id', 'VEN', 'The supplier, for example VEN0123.'), LIMIT],
    sql: `
      SELECT TOP (CAST(@limit AS INT)) invoice_id, invoice_date, amount_eur, description, po_id
      FROM ledger.Invoice
      WHERE case_id = @case_id AND vendor_id = @vendor_id
      ORDER BY invoice_date DESC`,
  },
  {
    id: 'vendor_details',
    description:
      'Everything on one supplier record: city, registration, bank account '
      + 'and the date it was created.',
    params: [idParam('vendor_id', 'VEN', 'The supplier, for example VEN0123.')],
    sql: `
      SELECT vendor_id, name AS vendor_name, city, company_number, iban, created_date
      FROM ledger.Vendor
      WHERE case_id = @case_id AND vendor_id = @vendor_id`,
  },
  {
    id: 'invoices_near_limit',
    description:
      'Supplier and approver pairs that repeatedly bill just under that '
      + "approver's authorisation limit. This is how invoice splitting shows "
      + 'up. A single near-limit invoice is ordinary, so this only returns '
      + 'pairs that do it repeatedly.',
    params: [
      intParam('min_count', 2, 50, 'How many near-limit invoices before a pair counts.'),
    ],
    sql: `
      SELECT TOP (25) i.vendor_id, v.name AS vendor_name,
             a.approver_id, e.name AS approver_name,
             e.approval_limit_eur, COUNT(*) AS near_limit_count
      FROM ledger.Invoice i
      JOIN ledger.Approval a ON a.invoice_id = i.invoice_id AND a.case_id = i.case_id
      JOIN ledger.Employee e ON e.employee_id = a.approver_id AND e.case_id = i.case_id
      JOIN ledger.Vendor v ON v.vendor_id = i.vendor_id AND v.case_id = i.case_id
      WHERE i.case_id = @case_id
        AND i.amount_eur >= e.approval_limit_eur * 0.92
        AND i.amount_eur <= e.approval_limit_eur
      GROUP BY i.vendor_id, v.name, a.approver_id, e.name, e.approval_limit_eur
      HAVING COUNT(*) >= CAST(@min_count AS INT)
      ORDER BY COUNT(*) DESC`,
  },
  {
    id: 'iban_matches',
    description:
      'Suppliers paid into a bank account that also belongs to an employee. '
      + 'A direct link between a supplier and a member of staff.',
    params: [],
    sql: `
      SELECT TOP (25) v.vendor_id, v.name AS vendor_name,
             e.employee_id, e.name AS employee_name, e.role, v.iban
      FROM ledger.Vendor v
      JOIN ledger.Employee e ON e.iban = v.iban AND e.case_id = v.case_id
      WHERE v.case_id = @case_id
      ORDER BY v.vendor_id`,
  },
  {
    id: 'approvals_by_approver',
    description:
      'Who approves the most, and how much they have signed off in total. '
      + 'Remember that a senior role legitimately approves a great deal.',
    params: [LIMIT],
    sql: `
      SELECT TOP (CAST(@limit AS INT)) a.approver_id, e.name AS approver_name, e.role,
             e.approval_limit_eur, COUNT(*) AS approval_count,
             SUM(i.amount_eur) AS approved_eur
      FROM ledger.Approval a
      JOIN ledger.Employee e ON e.employee_id = a.approver_id AND e.case_id = a.case_id
      JOIN ledger.Invoice i ON i.invoice_id = a.invoice_id AND i.case_id = a.case_id
      WHERE a.case_id = @case_id
      GROUP BY a.approver_id, e.name, e.role, e.approval_limit_eur
      ORDER BY COUNT(*) DESC`,
  },
  {
    id: 'approvers_for_vendor',
    description:
      'Who signs off one supplier\'s invoices, and how often each of them '
      + 'does. This is the separating question. Finding a pattern tells you '
      + 'which suppliers to look at; this tells you which of them is actually '
      + 'wrong. A supplier approved by several people is doing business. A '
      + 'supplier approved every single time by one person has an owner.',
    params: [idParam('vendor_id', 'VEN', 'The supplier, for example VEN0123.')],
    sql: `
      SELECT TOP (25) a.approver_id, e.name AS approver_name, e.role,
             COUNT(*) AS approval_count, SUM(i.amount_eur) AS approved_eur
      FROM ledger.Invoice i
      JOIN ledger.Approval a ON a.invoice_id = i.invoice_id AND a.case_id = i.case_id
      JOIN ledger.Employee e ON e.employee_id = a.approver_id AND e.case_id = i.case_id
      WHERE i.case_id = @case_id AND i.vendor_id = @vendor_id
      GROUP BY a.approver_id, e.name, e.role
      ORDER BY COUNT(*) DESC`,
  },
  {
    id: 'first_digit_distribution',
    description:
      "The leading digit of every invoice amount for one supplier. Natural "
      + 'spending starts with 1 about 30 percent of the time and with 9 about '
      + '5 percent. A supplier that does not follow that may be inventing '
      + 'figures. Needs a reasonable number of invoices to mean anything.',
    params: [idParam('vendor_id', 'VEN', 'The supplier, for example VEN0123.')],
    sql: `
      SELECT LEFT(CAST(CAST(amount_eur AS BIGINT) AS VARCHAR(20)), 1) AS first_digit,
             COUNT(*) AS invoice_count
      FROM ledger.Invoice
      WHERE case_id = @case_id AND vendor_id = @vendor_id AND amount_eur >= 1
      GROUP BY LEFT(CAST(CAST(amount_eur AS BIGINT) AS VARCHAR(20)), 1)
      ORDER BY first_digit`,
  },
  {
    id: 'vendors_without_po',
    description:
      'Suppliers that invoice but have never had a purchase order. Not '
      + 'automatically wrong, but unusual for anything but small spend.',
    params: [],
    sql: `
      SELECT TOP (25) v.vendor_id, v.name AS vendor_name, v.created_date,
             COUNT(i.invoice_id) AS invoice_count, SUM(i.amount_eur) AS total_eur
      FROM ledger.Vendor v
      JOIN ledger.Invoice i ON i.vendor_id = v.vendor_id AND i.case_id = v.case_id
      WHERE v.case_id = @case_id
        AND NOT EXISTS (
          SELECT 1 FROM ledger.PurchaseOrder p
          WHERE p.vendor_id = v.vendor_id AND p.case_id = v.case_id)
      GROUP BY v.vendor_id, v.name, v.created_date
      ORDER BY SUM(i.amount_eur) DESC`,
  },
  {
    id: 'new_vendors_since',
    description:
      'Suppliers created on or after a date. Pair it with the purchase order '
      + 'question when a supplier looks like it appeared from nowhere.',
    params: [dateParam('since', 'Only suppliers created on or after this date.')],
    sql: `
      SELECT TOP (25) vendor_id, name AS vendor_name, city, created_date, iban
      FROM ledger.Vendor
      WHERE case_id = @case_id AND created_date >= CAST(@since AS DATE)
      ORDER BY created_date DESC`,
  },
  {
    id: 'spend_by_month',
    description:
      'Total invoiced per month across the whole ledger. December runs high '
      + 'because of year end budget spend, which is normal.',
    params: [],
    sql: `
      SELECT FORMAT(invoice_date, 'yyyy-MM') AS month,
             SUM(amount_eur) AS total_eur, COUNT(*) AS invoice_count
      FROM ledger.Invoice
      WHERE case_id = @case_id
      GROUP BY FORMAT(invoice_date, 'yyyy-MM')
      ORDER BY month`,
  },
];

const BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));

export interface ValidatedQuery {
  readonly template: QueryTemplate;
  readonly params: Record<string, string | number>;
}

/**
 * Turns a model-chosen template id and arguments into something safe to run.
 *
 * Throws on anything unrecognised. Section 7: "Reject everything else."
 */
export function validateChoice(
  templateId: unknown,
  rawParams: unknown,
  caseId: string
): ValidatedQuery {
  if (typeof templateId !== 'string' || !BY_ID.has(templateId)) {
    throw new Error(`Unknown query template: ${String(templateId)}`);
  }
  const template = BY_ID.get(templateId)!;

  const supplied: Record<string, unknown> =
    rawParams && typeof rawParams === 'object' && !Array.isArray(rawParams)
      ? (rawParams as Record<string, unknown>)
      : {};

  // Reject anything the template does not declare, rather than ignoring it.
  const allowed = new Set(template.params.map((p) => p.name));
  for (const key of Object.keys(supplied)) {
    if (!allowed.has(key)) {
      throw new Error(`${templateId} does not take a parameter called ${key}.`);
    }
  }

  const params: Record<string, string | number> = { case_id: caseId };
  for (const param of template.params) {
    const raw = supplied[param.name];
    if (raw === undefined || raw === null) {
      if (param.required) {
        throw new Error(`${templateId} needs ${param.name}.`);
      }
      // Optional and absent: fall back to a sensible bound rather than
      // leaving the binding undefined, which would fail at the database.
      params[param.name] = param.name === 'limit' ? 10 : 5;
      continue;
    }
    params[param.name] = param.validate(raw);
  }
  return { template, params };
}

/** The tool definitions handed to the model, one per template. */
export function toolDefinitions(): Record<string, unknown>[] {
  return TEMPLATES.map((template) => {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const param of template.params) {
      properties[param.name] = param.schema;
      // `strict` requires every property to be listed in `required`, so
      // optional parameters are modelled as nullable instead.
      required.push(param.name);
      if (!param.required) {
        properties[param.name] = {
          ...param.schema,
          type: [param.schema.type, 'null'],
        };
      }
    }
    return {
      name: template.id,
      description: template.description,
      strict: true,
      input_schema: {
        type: 'object',
        properties,
        required,
        additionalProperties: false,
      },
    };
  });
}

export { EVIDENCE_ROW_LIMIT };
