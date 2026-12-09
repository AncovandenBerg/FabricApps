/**
 * Turns a player's plain English question into an allow-listed template choice.
 *
 * **This is a stand-in for the LLM, not a replacement for it.** Section 3 has a
 * model read the question and pick the template; that call is a drop-in at
 * `plan()` below and arrives with the API key. Until then this keyword router
 * does the same job deterministically, which has two real advantages worth
 * keeping even afterwards:
 *
 * 1. The whole game is playable with no external dependency and no key, so the
 *    rest of M3 can be proven end to end today.
 * 2. It is a genuine fallback. If the model is unreachable mid-demo, the game
 *    degrades to something that still answers rather than erroring out.
 *
 * It must never be passed off as the model in the UI or the write-up. What
 * routes a question is a fact about the game, and the player is told which
 * template answered them either way.
 *
 * The output of this module is deliberately treated as untrusted by `ask`,
 * exactly as the model's output is: both go through `validateChoice` before a
 * single parameter reaches the database.
 */

export interface PlannedQuery {
  readonly templateId: string;
  readonly params: Record<string, unknown>;
  /** Shown to the player as the reason this query was chosen. */
  readonly rationale: string;
}

interface Rule {
  readonly templateId: string;
  /** Any match scores; more specific phrases are listed first and score higher. */
  readonly phrases: readonly string[];
  readonly needsVendor?: boolean;
  readonly rationale: string;
}

const RULES: readonly Rule[] = [
  {
    templateId: 'iban_matches',
    phrases: [
      'same bank account', 'shared bank', 'shared account', 'same iban',
      'iban match', 'matching iban', 'employee bank', 'staff bank account',
      'bank account', 'iban',
    ],
    rationale: 'You asked about bank accounts, so I compared supplier accounts against employee accounts.',
  },
  {
    templateId: 'invoices_near_limit',
    phrases: [
      'just under', 'just below', 'near the limit', 'near limit',
      'approval limit', 'splitting', 'split invoice', 'split invoices',
      'broken up', 'threshold', 'avoid approval', 'under the limit',
    ],
    rationale: 'You asked about invoices close to an approval limit, so I looked for suppliers that do it repeatedly with the same approver.',
  },
  {
    templateId: 'first_digit_distribution',
    phrases: [
      'benford', 'first digit', 'leading digit', 'digit distribution',
      'made up', 'fabricated', 'invented', 'round numbers', 'suspicious amounts',
    ],
    needsVendor: true,
    rationale: 'You asked whether the amounts look natural, so I counted the leading digit of every invoice for that supplier.',
  },
  {
    templateId: 'vendors_without_po',
    phrases: [
      'without a purchase order', 'missing purchase order', 'without purchase order',
      'no purchase order', 'missing po', 'no po', 'without po',
      'unordered', 'never ordered',
      // The bare phrase last, so a more specific one always outscores it.
      // There is no template that lists purchase orders, so any question
      // about them is best served here.
      'purchase order',
    ],
    rationale: 'You asked about missing purchase orders, so I listed suppliers that invoice without ever having one.',
  },
  {
    templateId: 'new_vendors_since',
    phrases: [
      'new supplier', 'new vendor', 'recently created', 'recently added',
      'newly created', 'appeared recently', 'created since', 'new suppliers',
      'new vendors',
    ],
    rationale: 'You asked about recent suppliers, so I listed the ones created most recently.',
  },
  {
    templateId: 'approvers_for_vendor',
    // Never matched by phrase. Reached only when an approver question also
    // names a supplier, which is handled after scoring.
    phrases: [],
    needsVendor: true,
    rationale: 'You asked who signs this supplier off, so I listed its approvers and how often each of them does it.',
  },
  {
    templateId: 'approvals_by_approver',
    phrases: [
      'who approved', 'who approves', 'who signs', 'who signed',
      'approver', 'approvals', 'approved',
      'signs off', 'signed off', 'sign off',
      'authorised', 'authorized', 'most approvals',
    ],
    rationale: 'You asked about approvers, so I ranked them by how much they have signed off.',
  },
  {
    templateId: 'spend_by_month',
    phrases: [
      'by month', 'per month', 'monthly', 'over time', 'trend', 'seasonal',
      'december', 'year end', 'spike',
    ],
    rationale: 'You asked about spending over time, so I totalled invoices per month.',
  },
  {
    templateId: 'vendor_details',
    phrases: [
      'tell me about', 'details of', 'details for', 'who is', 'what do we know',
      'registration', 'company number', 'which city', 'based',
    ],
    needsVendor: true,
    rationale: 'You asked about one supplier, so I pulled its full record.',
  },
  {
    templateId: 'invoices_by_vendor',
    phrases: [
      'invoices from', 'invoices for', 'invoices by', 'billed', 'billing',
      'what did they invoice', 'their invoices', 'list invoices',
    ],
    needsVendor: true,
    rationale: 'You asked what one supplier billed, so I listed its invoices newest first.',
  },
  {
    templateId: 'top_vendors_by_spend',
    phrases: [
      'most money', 'paid the most', 'highest spend', 'biggest supplier',
      'largest supplier', 'top suppliers', 'top vendors', 'most spend',
      'who do we pay', 'biggest', 'highest', 'top', 'spend', 'total',
    ],
    rationale: 'You asked where the money goes, so I ranked suppliers by total invoiced.',
  },
];

const VENDOR_PATTERN = /\bVEN\d{1,6}\b/i;
const DATE_PATTERN = /\b(\d{4})-(\d{2})-(\d{2})\b/;
const COUNT_PATTERN = /\b(\d{1,3})\b/;

/** The fallback when nothing matches: orient the player rather than refuse. */
const DEFAULT_RULE = RULES[RULES.length - 1];

export function plan(question: string): PlannedQuery {
  const text = (question ?? '').toLowerCase();
  const vendorMatch = question?.match(VENDOR_PATTERN);
  const vendorId = vendorMatch ? vendorMatch[0].toUpperCase() : undefined;

  let best: { rule: Rule; score: number } | undefined;
  for (const rule of RULES) {
    for (let i = 0; i < rule.phrases.length; i += 1) {
      if (!text.includes(rule.phrases[i])) continue;
      // Earlier phrases are more specific, and longer matches beat shorter
      // ones, so "bank account" does not lose to a stray "top".
      const score = rule.phrases[i].length * 10 + (rule.phrases.length - i);
      if (!best || score > best.score) best = { rule, score };
      break;
    }
  }

  let rule = best?.rule ?? DEFAULT_RULE;
  let rationale = rule.rationale;

  // Nothing matched. Say so.
  //
  // This previously inherited the default rule's rationale, so a question the
  // planner did not understand came back claiming "you asked where the money
  // goes". That is a fabricated account of the player's own question, in a
  // game whose whole subject is not misrepresenting what the data says. A
  // fallback has to announce itself or it is a lie.
  if (!best) {
    rationale =
      'I did not recognise that question, so I ranked suppliers by total '
      + 'invoiced to give you something to work from. Try naming what you '
      + 'want to look at: bank accounts, approval limits, purchase orders, '
      + 'leading digits, or a supplier id such as VEN0123.';
  }

  // A supplier-specific template with no supplier named cannot run. Fall back
  // to something answerable and say why, rather than spending the player's
  // question on an error.
  if (rule.needsVendor && !vendorId) {
    rationale =
      'You asked about a specific supplier but did not name one, so I ranked '
      + 'suppliers by total invoiced instead. Ask again with a supplier id '
      + 'such as VEN0123.';
    rule = DEFAULT_RULE;
  }

  // "Who approved the most invoices" is a different question from "who
  // approved VEN0382's invoices", and the second one is how a player tells a
  // matched pair apart. Naming a supplier is the signal, so the same wording
  // routes to the narrower template when one is present.
  if (rule.templateId === 'approvals_by_approver' && vendorId) {
    rule = RULES.find((r) => r.templateId === 'approvers_for_vendor') ?? rule;
    rationale = rule.rationale;
  }

  const params: Record<string, unknown> = {};
  switch (rule.templateId) {
    case 'approvers_for_vendor':
      params.vendor_id = vendorId;
      break;
    case 'invoices_by_vendor':
      params.vendor_id = vendorId;
      params.limit = boundedCount(text, 10, 1, 25);
      break;
    case 'vendor_details':
    case 'first_digit_distribution':
      params.vendor_id = vendorId;
      break;
    case 'invoices_near_limit':
      params.min_count = boundedCount(text, 5, 2, 50);
      break;
    case 'new_vendors_since':
      params.since = extractDate(question) ?? defaultSince();
      break;
    case 'top_vendors_by_spend':
    case 'approvals_by_approver':
      params.limit = boundedCount(text, 10, 1, 25);
      break;
    default:
      break;
  }

  return { templateId: rule.templateId, params, rationale };
}

function boundedCount(text: string, fallback: number, min: number, max: number): number {
  const match = text.match(COUNT_PATTERN);
  if (!match) return fallback;
  const value = Number(match[1]);
  if (!Number.isInteger(value) || value < min || value > max) return fallback;
  return value;
}

function extractDate(question: string): string | undefined {
  const match = question?.match(DATE_PATTERN);
  return match ? match[0] : undefined;
}

/** Six months before the end of the ledger window, when no date was given. */
function defaultSince(): string {
  return '2026-05-01';
}
