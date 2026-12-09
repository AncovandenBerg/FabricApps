"""Tests for the analyst move: how unusual is this supplier or approver?

The analyst is a second kind of question. `ask` shows rows; the analyst says
how a row compares with every other supplier. These tests hold it to the same
two promises as the rest of the game: it is useful, and it cannot solve the
case alone.
"""

from __future__ import annotations

import math

import pytest

from ghost_rows import METHOD_CODES, generate_case
from ghost_rows import queries as q

SEEDS = (42, 1337, 2026)

_cache: dict[tuple[int, str | None], object] = {}


def case(seed: int, method: str | None = None):
    """The case for `seed`. With `method`, that pattern is made the real fraud."""
    if (seed, method) not in _cache:
        _cache[(seed, method)] = generate_case(seed, method_code=method)
    return _cache[(seed, method)]


# The signal a pattern is expected to light up for the guilty carrier.
PRIMARY_SIGNAL = {
    'SPLIT': 'near_limit_share',
    'SHARED_IBAN': 'top_approver_share',
    'BENFORD': 'benford_chi_square',
    'GHOST_VENDOR': 'no_po_share',
}


def _percentile(frame, signal: str) -> float:
    return float(frame.loc[frame['signal'] == signal, 'percentile'].iloc[0])


@pytest.mark.parametrize('seed', SEEDS)
@pytest.mark.parametrize('method', METHOD_CODES)
def test_the_analyst_confirms_what_the_pattern_looks_like(seed, method):
    """Useful: the planted fraud stands out against its peers."""
    data = case(seed, method)
    fraud = data.notes['patterns'][method]['fraud_vendor_id']
    signal = PRIMARY_SIGNAL[method]
    percentile = _percentile(q.vendor_vs_peers(data, fraud), signal)
    assert percentile >= 0.95, (
        f'{method}: {fraud} is only at the {percentile:.2f} percentile on '
        f'{signal}, so the analyst would not tell the player anything.'
    )


@pytest.mark.parametrize('seed', SEEDS)
def test_the_analyst_does_not_name_anyone(seed):
    """Safe: an answer holds the signals for the id asked about and nothing else.

    No other supplier, no employee, no method code. This is what keeps rule 1
    and the "no single question solves it" promise true for the analyst.
    """
    data = case(seed)
    carrier = data.notes['patterns'][data.solution.method_code]['fraud_vendor_id']
    frame = q.vendor_vs_peers(data, carrier)
    assert list(frame.columns) == ['signal', 'value', 'peer_median', 'percentile']
    assert list(frame['signal']) == list(q.VENDOR_SIGNALS)

    employee = data.solution.culprit_id
    frame = q.approver_vs_peers(data, employee)
    assert list(frame.columns) == ['signal', 'value', 'peer_median', 'percentile']
    assert list(frame['signal']) == list(q.APPROVER_SIGNALS)


@pytest.mark.parametrize('seed', SEEDS)
@pytest.mark.parametrize('method', METHOD_CODES)
def test_the_analyst_is_not_the_one_question_that_solves_it(seed, method):
    """Safe: the analyst cannot find a carrier, it can only judge one it is given.

    The player has to supply the supplier id, and the only way to get a
    candidate is a search template that returns both carriers. So asking the
    analyst about an arbitrary supplier must not reveal the guilty one: across
    all suppliers, the primary signal is high for more than the two carriers,
    or the analyst would be a search template in disguise.
    """
    data = case(seed)
    table = q.vendor_signal_table(data)
    signal = PRIMARY_SIGNAL[method]
    flagged = table.loc[
        table[signal].rank(pct=True, method='min') >= 0.95
    ]
    carriers = set(data.pattern_carriers[method])
    assert len(flagged) > len(carriers), (
        f'{method}: only the carriers sit in the top 5 percent on {signal}'
    )


# The twins of these patterns come apart on something the analyst measures.
ANALYST_CAN_SEPARATE = ('SPLIT', 'SHARED_IBAN', 'GHOST_VENDOR')


@pytest.mark.parametrize('seed', SEEDS)
@pytest.mark.parametrize('method', ANALYST_CAN_SEPARATE)
def test_the_analyst_separates_the_real_twins_like_the_second_query(seed, method):
    """Fair: for the real fraud, the analyst gives the same separator as `ask`.

    Not a shortcut past the second query, a second route to it. If the analyst
    separated twins by something `ask` cannot, the case would become easier
    than its design.
    """
    data = case(seed, method)
    gaps = _twin_gaps(data, method)
    assert max(gaps.values()) > 0.5, f'{method}: no signal separates the twins'


@pytest.mark.parametrize('seed', SEEDS)
def test_the_analyst_is_blind_to_what_separates_the_benford_twins(seed):
    """Honest: the BENFORD twins differ in repetition, and the analyst cannot see it.

    A price list repeats the same few amounts and invented figures do not, and
    that shows up when you list the invoices, not in any peer comparison. The
    analyst only sees a purchase order gap, which is real but weak. So for this
    pattern a player still has to ask for the invoices, which is the intended
    second query. Pinned here so that adding a repetition signal to the analyst
    is a decision, not an accident.
    """
    data = case(seed, 'BENFORD')
    gaps = _twin_gaps(data, 'BENFORD')
    assert gaps['benford_chi_square'] < 0.5
    assert 'distinct_amount_ratio' not in gaps


def _twin_gaps(data, method: str) -> dict[str, float]:
    """How far apart the twins look on each signal, as the player reads it.

    The player sees the value and the percentile. Percentiles saturate when
    most peers sit at zero, so a share of 100% against 22% can be only a few
    points apart in rank. The gap is the larger of the rank gap and, for the
    signals that are shares, the gap in the value itself.
    """
    detail = data.notes['patterns'][method]
    fraud = q.vendor_vs_peers(data, detail['fraud_vendor_id'])
    innocent = q.vendor_vs_peers(data, detail['innocent_vendor_id'])
    gaps: dict[str, float] = {}
    for row in fraud.itertuples():
        other = innocent.loc[innocent['signal'] == row.signal].iloc[0]
        if math.isnan(row.percentile) or math.isnan(other.percentile):
            continue
        gap = abs(row.percentile - other.percentile)
        if row.signal.endswith('_share'):
            gap = max(gap, abs(row.value - other.value))
        gaps[row.signal] = gap
    return gaps


def test_percentile_is_the_share_strictly_below():
    import pandas as pd

    values = pd.Series([1.0, 2.0, 2.0, 3.0, float('nan')])
    assert q.percentile_of(values, 2.0) == pytest.approx(0.25)
    assert q.percentile_of(values, 3.0) == pytest.approx(0.75)
    assert math.isnan(q.percentile_of(values, float('nan')))
