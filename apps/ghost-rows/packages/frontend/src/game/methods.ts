/**
 * The four methods a player can accuse someone of.
 *
 * These codes are the contract with `judge`, which compares them against
 * `ledger.CaseSolution`. The wording is the player's only explanation of what
 * each pattern means, so it is written to be understood before the accusation
 * rather than after it.
 */
export interface Method {
  readonly code: string;
  readonly label: string;
  readonly detail: string;
}

export const METHODS: readonly Method[] = [
  {
    code: 'SPLIT',
    label: 'Split invoices',
    detail:
      'Several invoices just under one approver limit, so none of them ever '
      + 'needed a second signature.',
  },
  {
    code: 'SHARED_IBAN',
    label: 'Shared bank account',
    detail: 'A supplier paid into an account that belongs to a member of staff.',
  },
  {
    code: 'BENFORD',
    label: 'Fabricated amounts',
    detail:
      'Invoice amounts that were invented rather than earned, and whose '
      + 'leading digits give it away.',
  },
  {
    code: 'GHOST_VENDOR',
    label: 'Ghost supplier',
    detail:
      'A supplier created recently, with no purchase orders, paid by a single '
      + 'approver.',
  },
];
