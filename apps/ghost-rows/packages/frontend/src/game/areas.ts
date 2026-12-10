/** The lines of enquiry the case progress panels report on, by template. */
export const AREAS: { label: string; templates: string[] }[] = [
  { label: 'Bank accounts', templates: ['iban_matches', 'vendor_details'] },
  { label: 'Approval limits', templates: ['invoices_near_limit', 'approvals_by_approver', 'approvers_for_vendor'] },
  { label: 'Amount patterns', templates: ['first_digit_distribution', 'spend_by_month'] },
  { label: 'Supplier set-up', templates: ['vendors_without_po', 'new_vendors_since'] },
  { label: 'Spend and volume', templates: ['top_vendors_by_spend', 'invoices_by_vendor'] },
];
