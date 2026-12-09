"""Reference implementations of the allow-listed query templates.

Section 7 of HANDOVER.md lists the starter allow-list. The real templates are
parameterized T-SQL inside the `ask` function, running against the app database
copy. These pandas versions exist so the M1 pattern tests can prove, before any
SQL is written, that every planted pattern is findable and that no single
template names the culprit.

**Keep these and the T-SQL in step.** If a template's meaning changes in M3, it
changes here too, and the tests are what will catch the drift.
"""

from __future__ import annotations

import datetime as dt

import numpy as np
import pandas as pd

from .ledger import CaseData

# Expected share of each leading digit under Benford's law.
BENFORD_EXPECTED = {d: np.log10(1 + 1 / d) for d in range(1, 10)}


def _invoices_with_approver(data: CaseData) -> pd.DataFrame:
    return data.invoices.merge(
        data.approvals[['invoice_id', 'approver_id']],
        on='invoice_id',
        how='left',
    )


def top_vendors_by_spend(data: CaseData, limit: int = 20) -> pd.DataFrame:
    # `as_index=False` already puts vendor_id in a column. A `reset_index()`
    # on top of that adds a spurious one, which made the rename below fail
    # with a length mismatch. Nothing caught it because nothing called this
    # function; `test_every_reference_query_runs` now does.
    spend = data.invoices.groupby('vendor_id', as_index=False)['amount_eur'].agg(
        ['sum', 'count']
    )
    spend.columns = ['vendor_id', 'total_eur', 'invoice_count']
    return spend.sort_values('total_eur', ascending=False).head(limit)


def invoices_by_vendor(data: CaseData, vendor_id: str) -> pd.DataFrame:
    return data.invoices.loc[data.invoices['vendor_id'] == vendor_id]


def vendor_details(data: CaseData, vendor_id: str) -> pd.DataFrame:
    return data.vendors.loc[data.vendors['vendor_id'] == vendor_id]


def invoices_near_limit(
    data: CaseData,
    tolerance: float = 0.08,
    min_count: int = 5,
) -> pd.DataFrame:
    """Vendor and approver pairs that repeatedly bill just under the limit.

    This is what catches SPLIT, and `min_count` is what makes it useful. A
    single invoice near an approval limit is ordinary: with enough invoices and
    five limit tiers, hundreds of vendors brush a limit by chance. Measured on
    seed 42, an honest pair reaches 3 such invoices at most, while a planted
    one reaches 38. Requiring a repeated pattern is the difference between a
    template that returns 171 vendors and one that returns 2.
    """
    merged = _invoices_with_approver(data).merge(
        data.employees[['employee_id', 'approval_limit_eur']],
        left_on='approver_id',
        right_on='employee_id',
        how='left',
    )
    near = merged.loc[
        (merged['amount_eur'] >= merged['approval_limit_eur'] * (1 - tolerance))
        & (merged['amount_eur'] <= merged['approval_limit_eur'])
    ]
    grouped = (
        near.groupby(['vendor_id', 'approver_id'], as_index=False)
        .size()
        .rename(columns={'size': 'near_limit_count'})
    )
    grouped = grouped.loc[grouped['near_limit_count'] >= min_count]
    return grouped.sort_values('near_limit_count', ascending=False)


def iban_matches(data: CaseData) -> pd.DataFrame:
    """Vendors paid into an account that also belongs to an employee.

    This is what catches SHARED_IBAN.
    """
    return data.vendors.merge(
        data.employees[['employee_id', 'name', 'iban']].rename(
            columns={'name': 'employee_name'}
        ),
        on='iban',
        how='inner',
    )[['vendor_id', 'name', 'iban', 'employee_id', 'employee_name']]


def first_digit_distribution(data: CaseData, vendor_id: str) -> pd.DataFrame:
    """Leading digit shares for one vendor, next to what Benford expects."""
    amounts = invoices_by_vendor(data, vendor_id)['amount_eur']
    return _digit_frame(amounts)


def _digit_frame(amounts: pd.Series) -> pd.DataFrame:
    digits = (
        amounts.astype(float)
        .abs()
        .map(lambda a: int(str(a).lstrip('0.').lstrip('0')[:1]) if a > 0 else 0)
    )
    digits = digits.loc[digits.between(1, 9)]
    counts = digits.value_counts().reindex(range(1, 10), fill_value=0)
    share = counts / max(len(digits), 1)
    return pd.DataFrame(
        {
            'digit': list(range(1, 10)),
            'observed_share': share.to_numpy(),
            'benford_share': [BENFORD_EXPECTED[d] for d in range(1, 10)],
        }
    )


def benford_deviation(data: CaseData, vendor_id: str) -> float:
    """Largest absolute gap between observed and expected leading digit share."""
    frame = first_digit_distribution(data, vendor_id)
    return float(
        np.max(np.abs(frame['observed_share'] - frame['benford_share']))
    )


# Chi-square critical value, 8 degrees of freedom, p = 0.001.
# Nine leading digits give 8 degrees of freedom. A vendor above this would
# occur by chance in about one honest supplier in a thousand.
BENFORD_CHI2_CRITICAL = 26.124


def benford_chi_square(data: CaseData, vendor_id: str) -> float:
    """Goodness of fit of one vendor's leading digits against Benford.

    Chi-square rather than the largest gap, because the largest gap does not
    know how many invoices it was measured on. A vendor with 40 invoices can
    deviate 0.21 through pure sampling noise, which is most of the way to the
    0.26 a fabricating vendor shows. Chi-square scales with the sample, so the
    two separate by an order of magnitude instead of overlapping.
    """
    amounts = invoices_by_vendor(data, vendor_id)['amount_eur']
    frame = _digit_frame(amounts)
    n = len(amounts)
    if n == 0:
        return 0.0
    observed = frame['observed_share'].to_numpy() * n
    expected = frame['benford_share'].to_numpy() * n
    return float(np.sum((observed - expected) ** 2 / expected))


def vendors_failing_benford(
    data: CaseData,
    min_invoices: int = 25,
    critical: float = BENFORD_CHI2_CRITICAL,
) -> pd.DataFrame:
    """Vendors whose leading digits are too far from Benford to be natural.

    `min_invoices` suppresses small sample noise, and 25 was measured rather
    than guessed. Across five seeds, a floor of 30 missed a splitting vendor
    whose 26 invoices every single one began with a 9, chi-square 542. Floors
    of 25 and 30 produce the same number of false positives, so 25 is strictly
    better: it costs no precision and stops hiding a blatant result behind an
    arbitrary threshold.
    """
    counts = data.invoices.groupby('vendor_id').size()
    candidates = counts.loc[counts >= min_invoices].index
    rows = [
        {
            'vendor_id': str(v),
            'invoice_count': int(counts[v]),
            'chi_square': benford_chi_square(data, str(v)),
            'max_deviation': benford_deviation(data, str(v)),
        }
        for v in candidates
    ]
    frame = pd.DataFrame(rows)
    if frame.empty:
        return frame
    return frame.loc[frame['chi_square'] >= critical].sort_values(
        'chi_square', ascending=False
    )


def vendors_without_po(data: CaseData) -> pd.DataFrame:
    """Vendors that invoice but never against a purchase order.

    Half of what catches GHOST_VENDOR. On its own it also catches anyone whose
    spend is genuinely too small to need one.
    """
    invoiced = set(data.invoices['vendor_id'].unique())
    with_po = set(data.purchase_orders['vendor_id'].unique())
    missing = sorted(invoiced - with_po)
    return data.vendors.loc[data.vendors['vendor_id'].isin(missing)]


def new_vendors_since(data: CaseData, since: dt.date) -> pd.DataFrame:
    return data.vendors.loc[
        pd.to_datetime(data.vendors['created_date']) >= pd.Timestamp(since)
    ]


def approvers_for_vendor(data: CaseData, vendor_id: str) -> pd.DataFrame:
    """Who signs off one supplier's invoices, and how often.

    The separating question. Finding a pattern tells the player which
    suppliers are worth looking at; this tells them which of a matched pair is
    actually wrong. A supplier approved by half a department is a supplier
    doing business. A supplier approved every single time by one person is a
    supplier with an owner.
    """
    merged = _invoices_with_approver(data)
    mine = merged.loc[merged['vendor_id'] == vendor_id]
    grouped = (
        mine.groupby('approver_id', as_index=False)
        .agg(approval_count=('invoice_id', 'size'),
             approved_eur=('amount_eur', 'sum'))
    )
    return grouped.sort_values('approval_count', ascending=False)


def po_coverage(data: CaseData, vendor_id: str) -> float:
    """Share of a supplier's invoices that sit against a purchase order."""
    mine = invoices_by_vendor(data, vendor_id)
    if len(mine) == 0:
        return 0.0
    return float(mine['po_id'].notna().mean())


def distinct_amount_ratio(data: CaseData, vendor_id: str) -> float:
    """Distinct invoice amounts over total invoices.

    Near 1.0 means every invoice is its own figure. Near zero means a price
    list billed repeatedly, which is the innocent reason to fail a leading
    digit test.
    """
    mine = invoices_by_vendor(data, vendor_id)
    if len(mine) == 0:
        return 0.0
    return float(mine['amount_eur'].nunique() / len(mine))


def approvals_by_approver(data: CaseData, limit: int = 20) -> pd.DataFrame:
    grouped = (
        data.approvals.groupby('approver_id', as_index=False)
        .size()
        .rename(columns={'size': 'approval_count'})
    )
    return grouped.sort_values('approval_count', ascending=False).head(limit)


def spend_by_month(data: CaseData) -> pd.DataFrame:
    frame = data.invoices.copy()
    frame['month'] = pd.to_datetime(frame['invoice_date']).dt.to_period('M')
    grouped = frame.groupby('month', as_index=False)['amount_eur'].sum()
    grouped['month'] = grouped['month'].astype(str)
    return grouped


# ------------------------------------------------------------------ analyst
#
# The analyst answers "how unusual is this?", so every function below compares
# one supplier or one approver with all the others. The DAX templates in
# `packages/functions/src/analyst.ts` must return the same numbers, and
# `scripts/verify-analyst.mjs` checks that against the live semantic model.
# Change a definition here and there together.

ANALYST_NEAR_LIMIT_TOLERANCE = 0.08
ANALYST_BENFORD_MIN_INVOICES = 25

VENDOR_SIGNALS = (
    'no_po_share',
    'near_limit_share',
    'top_approver_share',
    'benford_chi_square',
)
APPROVER_SIGNALS = (
    'approvals_made',
    'top_vendor_share',
    'near_limit_share',
)


def _approved_invoices(data: CaseData) -> pd.DataFrame:
    """One row per approved invoice, with the approver's own limit."""
    merged = _invoices_with_approver(data).merge(
        data.employees[['employee_id', 'approval_limit_eur']],
        left_on='approver_id',
        right_on='employee_id',
        how='left',
    )
    merged['near_limit'] = (
        merged['amount_eur']
        >= merged['approval_limit_eur'] * (1 - ANALYST_NEAR_LIMIT_TOLERANCE)
    ) & (merged['amount_eur'] <= merged['approval_limit_eur'])
    return merged


def vendor_signal_table(data: CaseData) -> pd.DataFrame:
    """Four signals for every supplier that has invoiced, indexed by vendor_id.

    `benford_chi_square` is NaN under 25 invoices, so a small supplier is not
    compared on a statistic that means nothing at that size.
    """
    merged = _approved_invoices(data)
    by_vendor = merged.groupby('vendor_id')
    approved = merged.loc[merged['approver_id'].notna()]

    top_approver = (
        approved.groupby(['vendor_id', 'approver_id']).size()
        .groupby('vendor_id').max()
        / approved.groupby('vendor_id').size()
    )
    table = pd.DataFrame(
        {
            'no_po_share': by_vendor['po_id'].apply(lambda s: s.isna().mean()),
            'near_limit_share': by_vendor['near_limit'].mean(),
            'top_approver_share': top_approver,
        }
    )
    counts = by_vendor.size()
    table['benford_chi_square'] = [
        benford_chi_square(data, str(v))
        if counts[v] >= ANALYST_BENFORD_MIN_INVOICES else np.nan
        for v in table.index
    ]
    return table[list(VENDOR_SIGNALS)]


def approver_signal_table(data: CaseData) -> pd.DataFrame:
    """Three signals for every employee who has approved something."""
    approved = _approved_invoices(data)
    approved = approved.loc[approved['approver_id'].notna()]
    by_approver = approved.groupby('approver_id')
    made = by_approver.size()
    top_vendor = (
        approved.groupby(['approver_id', 'vendor_id']).size()
        .groupby('approver_id').max() / made
    )
    return pd.DataFrame(
        {
            'approvals_made': made.astype(float),
            'top_vendor_share': top_vendor,
            'near_limit_share': by_approver['near_limit'].mean(),
        }
    )[list(APPROVER_SIGNALS)]


def percentile_of(values: pd.Series, value: float) -> float:
    """Share of the peer group strictly below `value`. NaN peers are ignored."""
    peers = values.dropna()
    if len(peers) == 0 or pd.isna(value):
        return float('nan')
    return float((peers < value).sum() / len(peers))


def vendor_vs_peers(data: CaseData, vendor_id: str) -> pd.DataFrame:
    """One row per signal: this supplier's value, the peer median, the percentile."""
    table = vendor_signal_table(data)
    return _compare(table, vendor_id)


def approver_vs_peers(data: CaseData, employee_id: str) -> pd.DataFrame:
    table = approver_signal_table(data)
    return _compare(table, employee_id)


def _compare(table: pd.DataFrame, key: str) -> pd.DataFrame:
    rows = []
    for signal in table.columns:
        value = table.loc[key, signal] if key in table.index else np.nan
        rows.append(
            {
                'signal': signal,
                'value': float(value) if pd.notna(value) else None,
                'peer_median': float(table[signal].median()),
                'percentile': percentile_of(table[signal], value),
            }
        )
    return pd.DataFrame(rows)
