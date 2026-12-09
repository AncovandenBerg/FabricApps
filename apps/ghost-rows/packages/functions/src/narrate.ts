/**
 * Turns query rows into a sentence or two for the player.
 *
 * The second half of what section 3 gives the model: pick a template, then
 * explain the result. Like `planner.ts` this is a deterministic stand-in, and
 * the swap-in point is `narrate()`.
 *
 * Two rules hold whichever version is running, and they are the reason the
 * deterministic one is adequate rather than a placeholder:
 *
 * * **Say only what the rows say.** No figure appears here that was not
 *   returned by the query, which is the property the game is teaching the
 *   player to check.
 * * **Report, never accuse.** The game is the player's to solve. Pointing at a
 *   culprit in the answer text would hand them the ending.
 */

type Row = Record<string, unknown>;

function money(value: unknown): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  return `EUR ${amount.toLocaleString('en-GB', { maximumFractionDigits: 0 })}`;
}

function count(rows: Row[], noun: string): string {
  return `${rows.length} ${noun}${rows.length === 1 ? '' : 's'}`;
}

export function narrate(templateId: string, rows: Row[], rationale: string): string {
  if (rows.length === 0) {
    return `${rationale}\n\nNothing in the ledger matched. That is an answer too: it rules this line of enquiry out.`;
  }

  const body = describe(templateId, rows);
  return `${rationale}\n\n${body}`;
}

function describe(templateId: string, rows: Row[]): string {
  switch (templateId) {
    case 'top_vendors_by_spend': {
      const top = rows[0];
      return (
        `${top.vendor_name} is the largest at ${money(top.total_eur)} across `
        + `${top.invoice_count} invoices. The table below has the full ranking. `
        + `A supplier can be large for entirely ordinary reasons, so volume `
        + `alone is not a finding.`
      );
    }
    case 'invoices_by_vendor': {
      const total = rows.reduce((sum, r) => sum + Number(r.amount_eur ?? 0), 0);
      const withoutPo = rows.filter((r) => !r.po_id).length;
      return (
        `${count(rows, 'invoice')} totalling ${money(total)}. `
        + (withoutPo > 0
          ? `${withoutPo} of them arrived without a purchase order.`
          : 'Every one of them is covered by a purchase order.')
      );
    }
    case 'vendor_details': {
      const v = rows[0];
      return (
        `${v.vendor_name} is registered in ${v.city} under ${v.company_number}, `
        + `created on ${String(v.created_date).slice(0, 10)}, and is paid into `
        + `${v.iban}. Worth comparing that account against the staff list.`
      );
    }
    case 'invoices_near_limit': {
      const top = rows[0];
      return (
        `${count(rows, 'supplier and approver pair')} bill repeatedly in the top `
        + `eight percent of an approval limit. The strongest is ${top.vendor_name} `
        + `with ${top.approver_name}, ${top.near_limit_count} times against a `
        + `limit of ${money(top.approval_limit_eur)}. One invoice near a limit is `
        + `coincidence; this many is a pattern.`
      );
    }
    case 'iban_matches': {
      const names = rows
        .map((r) => `${r.vendor_name} shares an account with ${r.employee_name}`)
        .join('; ');
      return (
        `${count(rows, 'match')}. ${names}. A match is not proof of anything by `
        + `itself: a registered sole trader on the payroll would look exactly `
        + `like this.`
      );
    }
    case 'approvals_by_approver': {
      const top = rows[0];
      return (
        `${top.approver_name} (${top.role}) has approved the most, `
        + `${top.approval_count} invoices worth ${money(top.approved_eur)}. `
        + `A senior role approves a great deal as a matter of course.`
      );
    }
    case 'first_digit_distribution': {
      const total = rows.reduce((sum, r) => sum + Number(r.invoice_count ?? 0), 0);
      const ones = rows.find((r) => String(r.first_digit) === '1');
      const share = ones ? (Number(ones.invoice_count) / total) * 100 : 0;
      return (
        `Across ${total} invoices, ${share.toFixed(0)} percent begin with a 1. `
        + `Natural spending is near 30 percent. A long way below that means the `
        + `amounts are clustered somewhere they should not be.`
      );
    }
    case 'vendors_without_po': {
      const top = rows[0];
      return (
        `${count(rows, 'supplier')} invoice without ever having a purchase `
        + `order. The largest is ${top.vendor_name} at ${money(top.total_eur)} `
        + `across ${top.invoice_count} invoices, created on `
        + `${String(top.created_date).slice(0, 10)}.`
      );
    }
    case 'new_vendors_since': {
      return (
        `${count(rows, 'supplier')} created in that window, newest first. `
        + `New on its own is normal. New, unordered and paid by one person is not.`
      );
    }
    case 'spend_by_month': {
      const peak = rows.reduce((a, b) =>
        Number(a.total_eur ?? 0) >= Number(b.total_eur ?? 0) ? a : b
      );
      return (
        `${rows.length} months of spend. The peak is ${peak.month} at `
        + `${money(peak.total_eur)}. December runs high every year because of `
        + `year end budget spend, so a December peak is expected.`
      );
    }
    default:
      return `${count(rows, 'row')} returned. The table below has the detail.`;
  }
}
