"""Pattern and determinism tests for the Ghost Rows generator.

Section 6 of HANDOVER.md asks for two things, and they pull against each other:

1. Every planted pattern must be findable with at least one allow-listed query.
2. The culprit must not be findable from one single question.

Both hold because each pattern is carried by two vendors. The query finds the
pattern; it cannot tell the fraud from its innocent twin.

Run from the `notebooks` directory: `py -3 -m pytest tests -q`
"""

from __future__ import annotations

import datetime as dt

import pandas as pd
import pytest

from ghost_rows import METHOD_CODES, generate_case
from ghost_rows import queries as q
from ghost_rows.ledger import LEDGER_END

SEEDS = (42, 1337, 2026)

_cache: dict[int, object] = {}


def case(seed: int):
    if seed not in _cache:
        _cache[seed] = generate_case(seed)
    return _cache[seed]


_forced: dict[tuple[int, str], object] = {}


def forced(seed: int, method: str):
    """The case for `seed` with `method` made the real fraud.

    A seed draws its own method, so on three seeds only three of the four
    patterns are ever the crime. Forcing covers all four everywhere.
    """
    if (seed, method) not in _forced:
        _forced[(seed, method)] = generate_case(seed, method_code=method)
    return _forced[(seed, method)]


# Wider than SEEDS, for the one property that has to hold on any seed at all.
WIDE_SEEDS = (1, 7, 42, 99, 123, 555, 1337, 2026, 4242, 9001, 31337, 8675309)


def detect(data, method: str) -> set[str]:
    """Vendors a single allow-listed template surfaces for this pattern."""
    if method == 'SPLIT':
        return set(q.invoices_near_limit(data)['vendor_id'])
    if method == 'SHARED_IBAN':
        return set(q.iban_matches(data)['vendor_id'])
    if method == 'BENFORD':
        return set(q.vendors_failing_benford(data)['vendor_id'])
    if method == 'GHOST_VENDOR':
        return set(q.vendors_without_po(data)['vendor_id'])
    raise AssertionError(f'unknown method {method}')


# ------------------------------------------------------------- determinism


def test_same_seed_is_reproducible():
    a = generate_case(7)
    b = generate_case(7)
    assert a.solution == b.solution
    for name, frame in a.tables().items():
        other = b.tables()[name]
        assert frame.equals(other), f'{name} differs between two runs'


def test_different_seeds_give_different_ledgers():
    a = generate_case(1)
    b = generate_case(2)
    assert not a.invoices.equals(b.invoices)


# ------------------------------------------------------------------- shape


@pytest.mark.parametrize('seed', SEEDS)
def test_invoice_volume_is_in_spec_range(seed):
    data = case(seed)
    assert 15_000 <= len(data.invoices) <= 25_000


@pytest.mark.parametrize('seed', SEEDS)
def test_referential_integrity(seed):
    data = case(seed)
    vendors = set(data.vendors['vendor_id'])
    employees = set(data.employees['employee_id'])
    invoices = set(data.invoices['invoice_id'])

    assert set(data.invoices['vendor_id']) <= vendors
    assert set(data.approvals['invoice_id']) <= invoices
    assert set(data.approvals['approver_id']) <= employees
    assert set(data.payments['invoice_id']) <= invoices
    assert set(data.purchase_orders['vendor_id']) <= vendors

    linked = data.invoices['po_id'].dropna()
    assert set(linked) <= set(data.purchase_orders['po_id'])


@pytest.mark.parametrize('seed', SEEDS)
def test_identifiers_cannot_be_real(seed):
    """Rule 4. No real IBANs, no real company registrations, ever."""
    data = case(seed)
    for iban in list(data.vendors['iban']) + list(data.employees['iban']):
        assert iban.startswith('IE00GHST'), iban
        # A real IE IBAN is 22 characters. 18 cannot be one.
        assert len(iban) == 18, iban
    for number in data.vendors['company_number']:
        # A real registration is 8 bare digits. This must never be that.
        assert number.startswith('GHST-'), number
        assert not number.isdigit(), number


@pytest.mark.parametrize('seed', SEEDS)
def test_december_spike_is_present(seed):
    """Red herring that must always be there."""
    data = case(seed)
    monthly = q.spend_by_month(data)
    monthly['month_num'] = monthly['month'].str.slice(5, 7).astype(int)
    december = monthly.loc[monthly['month_num'] == 12, 'amount_eur'].mean()
    rest = monthly.loc[monthly['month_num'] != 12, 'amount_eur'].mean()
    assert december > rest * 1.5


@pytest.mark.parametrize('seed', SEEDS)
def test_ordinary_spend_follows_benford(seed):
    """Normal vendors must look natural, or the fabricated one is not a tell."""
    data = case(seed)
    carriers = {v for ids in data.pattern_carriers.values() for v in ids}
    ordinary = data.invoices.loc[~data.invoices['vendor_id'].isin(carriers)]
    frame = q._digit_frame(ordinary['amount_eur'])
    deviation = (frame['observed_share'] - frame['benford_share']).abs().max()
    assert deviation < 0.025, f'baseline deviates from Benford by {deviation:.3f}'


# ---------------------------------------------------- every pattern is findable


@pytest.mark.parametrize('seed', SEEDS)
@pytest.mark.parametrize('method', METHOD_CODES)
def test_pattern_is_findable_by_a_template(seed, method):
    """Section 6: each planted pattern is found by at least one template."""
    data = case(seed)
    found = detect(data, method)
    planted = set(data.pattern_carriers[method])
    missing = planted - found
    assert not missing, f'{method} carriers not found by its template: {missing}'


@pytest.mark.parametrize('seed', SEEDS)
def test_ghost_vendors_are_recent_and_have_no_purchase_orders(seed):
    data = case(seed)
    cutoff = LEDGER_END - dt.timedelta(days=180)
    recent = set(q.new_vendors_since(data, cutoff)['vendor_id'])
    no_po = set(q.vendors_without_po(data)['vendor_id'])
    for vendor_id in data.pattern_carriers['GHOST_VENDOR']:
        assert vendor_id in recent
        assert vendor_id in no_po


# ------------------------------------------ and the twins can be told apart

@pytest.mark.parametrize('seed', SEEDS)
def test_split_twins_are_separable_by_purchase_orders(seed):
    """The innocent splitter's story is true in the data, or it is not a story.

    A framework contract billed per phase leaves a purchase order behind for
    each phase. Invoices engineered to stay under a signature limit do not.
    Without this the two splitters are identical and the player can only
    guess, which is exactly what a live playthrough found on 26.11.2026.
    """
    data = forced(seed, 'SPLIT')
    detail = data.notes['patterns']['SPLIT']
    fraud = q.po_coverage(data, detail['fraud_vendor_id'])
    innocent = q.po_coverage(data, detail['innocent_vendor_id'])
    assert innocent - fraud > 0.5, (
        f'purchase order coverage: fraud {fraud:.2f}, innocent {innocent:.2f}. '
        'The twins are not separable.'
    )


@pytest.mark.parametrize('seed', SEEDS)
def test_shared_iban_twins_are_separable_by_approver_spread(seed):
    """The sole trader is approved by whoever normally approves that spend."""
    data = forced(seed, 'SHARED_IBAN')
    detail = data.notes['patterns']['SHARED_IBAN']
    fraud = len(q.approvers_for_vendor(data, detail['fraud_vendor_id']))
    innocent = len(q.approvers_for_vendor(data, detail['innocent_vendor_id']))
    assert fraud == 1, 'the fraud should be approved by exactly one person'
    assert innocent >= 3, f'the sole trader has only {innocent} approver(s)'


@pytest.mark.parametrize('seed', SEEDS)
def test_benford_twins_are_separable_by_repetition(seed):
    """A price list repeats. Invented figures do not."""
    data = forced(seed, 'BENFORD')
    detail = data.notes['patterns']['BENFORD']
    fraud = q.distinct_amount_ratio(data, detail['fraud_vendor_id'])
    innocent = q.distinct_amount_ratio(data, detail['innocent_vendor_id'])
    # Assert the gap, not absolutes. Invented figures do repeat somewhat,
    # because `_fabricated_amounts` rounds many of them to round hundreds,
    # which is itself part of the tell. What matters for the player is that
    # one list is obviously a price list and the other obviously is not.
    assert innocent < 0.2, f'the catalogue is not repetitive enough ({innocent:.2f})'
    assert fraud - innocent > 0.5, (
        f'distinct amount ratio: fraud {fraud:.2f}, catalogue {innocent:.2f}. '
        'Not visibly different when listing the invoices.'
    )


@pytest.mark.parametrize('seed', SEEDS)
def test_ghost_twins_are_separable_by_approver_spread(seed):
    """A real emergency involves several people. A front involves one."""
    data = forced(seed, 'GHOST_VENDOR')
    detail = data.notes['patterns']['GHOST_VENDOR']
    fraud = len(q.approvers_for_vendor(data, detail['fraud_vendor_id']))
    innocent = len(q.approvers_for_vendor(data, detail['innocent_vendor_id']))
    assert fraud == 1, 'the ghost should be approved by exactly one person'
    assert innocent >= 3, f'the emergency supplier has only {innocent} approver(s)'


@pytest.mark.parametrize('seed', SEEDS)
@pytest.mark.parametrize('method', METHOD_CODES)
def test_the_actual_culprit_is_reachable_by_evidence(seed, method):
    """The case must be solvable, not guessable, whichever pattern is real.

    Whichever pattern is the real fraud, there must be a second query that
    separates its carrier from the innocent twin. This is the test that would
    have caught the coin flip between twins before a playthrough did.
    """
    data = forced(seed, method)
    detail = data.notes['patterns'][method]
    fraud_v = detail['fraud_vendor_id']
    innocent_v = detail['innocent_vendor_id']

    separators = {
        'SPLIT': lambda v: q.po_coverage(data, v),
        'SHARED_IBAN': lambda v: len(q.approvers_for_vendor(data, v)),
        'BENFORD': lambda v: q.distinct_amount_ratio(data, v),
        'GHOST_VENDOR': lambda v: len(q.approvers_for_vendor(data, v)),
    }
    measure = separators[method]
    assert measure(fraud_v) != measure(innocent_v), (
        f'{method}: nothing separates {fraud_v} from {innocent_v}, so the '
        'final choice is a coin flip'
    )


def corroboration_fails(data, method: str, vendor_id: str) -> bool:
    """Does the second question about this carrier come back guilty?

    Finding the pattern tells a player which suppliers are worth a look. The
    second question is the one that decides: does it have purchase orders,
    several approvers, a price list. These are the same measures the twin tests
    use, with a threshold, so "fails" means "looks like the fraud".
    """
    if method == 'SPLIT':
        return q.po_coverage(data, vendor_id) < 0.5
    if method in ('SHARED_IBAN', 'GHOST_VENDOR'):
        return len(q.approvers_for_vendor(data, vendor_id)) <= 1
    if method == 'BENFORD':
        return q.distinct_amount_ratio(data, vendor_id) > 0.5
    raise AssertionError(f'unknown method {method}')


@pytest.mark.parametrize('seed', WIDE_SEEDS)
@pytest.mark.parametrize('method', METHOD_CODES)
def test_only_the_real_pattern_has_a_carrier_that_fails_corroboration(seed, method):
    """Finding 30: the last step of the game must not be a coin flip.

    Four patterns are planted and the detecting query returns both carriers of
    each. If all four also had a carrier that fails corroboration, the ledger
    would be the same whichever pattern was the crime and no query could say
    which. So exactly one pattern may hold such a carrier, it must be the
    one in `solution.method_code`, and within it only the fraud may fail.

    Before the fix this failed for every seed and method: all four patterns had
    a guilty shaped carrier.
    """
    data = forced(seed, method)
    failing = {
        m: [v for v in data.pattern_carriers[m] if corroboration_fails(data, m, v)]
        for m in METHOD_CODES
    }
    assert {m for m, vs in failing.items() if vs} == {method}, failing
    assert failing[method] == [data.notes['patterns'][method]['fraud_vendor_id']], failing


@pytest.mark.parametrize('seed', SEEDS)
@pytest.mark.parametrize('real', METHOD_CODES)
@pytest.mark.parametrize('method', METHOD_CODES)
def test_every_pattern_is_findable_whichever_one_is_real(seed, real, method):
    """Red herrings must still show up in their detecting query, both carriers.

    A pattern that went quiet when it stopped being the crime would give the
    answer away by its absence.
    """
    data = forced(seed, real)
    found = detect(data, method)
    planted = set(data.pattern_carriers[method])
    assert planted <= found, (
        f'{method} (real is {real}): the template found {found & planted}, '
        f'but both of {sorted(planted)} should show up'
    )


@pytest.mark.parametrize('seed', SEEDS)
def test_forcing_the_drawn_method_changes_nothing(seed):
    """`method_code` is a test lever. Passing the drawn value must be a no-op."""
    drawn = case(seed).solution.method_code
    again = generate_case(seed, method_code=drawn)
    assert again.invoices.equals(case(seed).invoices)
    assert again.solution.culprit_id == case(seed).solution.culprit_id


def test_an_unknown_method_is_refused():
    with pytest.raises(ValueError):
        generate_case(42, method_code='STEAL_THE_TOWN_HALL')


# --------------------------------------------- but no single question solves it


@pytest.mark.parametrize('seed', SEEDS)
@pytest.mark.parametrize('method', METHOD_CODES)
def test_no_single_template_names_one_vendor(seed, method):
    """Section 6: the culprit cannot be found from one single question.

    The template that detects a pattern must return both of its carriers, so
    the player is left with a choice rather than an answer.
    """
    data = case(seed)
    found = detect(data, method)
    planted = set(data.pattern_carriers[method])
    assert len(found & planted) >= 2, (
        f'{method} is solvable in one question: template returned '
        f'{found & planted}'
    )


# Structural tests ask a yes or no question of the data: does this IBAN appear
# twice, did this vendor ever have a purchase order, did these invoices cluster
# under one limit. They have no error rate, so they must return nothing but
# planted vendors.
STRUCTURAL_METHODS = ('SPLIT', 'SHARED_IBAN', 'GHOST_VENDOR')

# BENFORD is a statistical test, so it has a false positive rate by definition.
# At p = 0.001 across roughly 200 eligible vendors, the odd honest supplier
# will fail by chance. That is kept rather than tuned away: a vendor that looks
# anomalous until you check its purchase orders, approvers and bank account is
# exactly the work the game is teaching, and it is why section 6 insists the
# culprit cannot be found from a single question.
MAX_STATISTICAL_FALSE_POSITIVES = 2


@pytest.mark.parametrize('seed', SEEDS)
@pytest.mark.parametrize('method', STRUCTURAL_METHODS)
def test_structural_templates_surface_nothing_innocent(seed, method):
    """Recall is not enough. A template that returns 171 vendors is useless.

    This caught a real defect: the first version of `invoices_near_limit` had
    no minimum count, so a single invoice brushing an approval limit was
    enough, and it returned 171 vendors of which 169 were innocent.
    """
    data = case(seed)
    all_carriers = {v for ids in data.pattern_carriers.values() for v in ids}
    noise = detect(data, method) - all_carriers
    assert not noise, f'{method} surfaced innocent vendors: {sorted(noise)}'


@pytest.mark.parametrize('seed', SEEDS)
def test_benford_false_positives_stay_bounded(seed):
    """The digit test may flag a few honest vendors, but only a few."""
    data = case(seed)
    all_carriers = {v for ids in data.pattern_carriers.values() for v in ids}
    noise = detect(data, 'BENFORD') - all_carriers
    assert len(noise) <= MAX_STATISTICAL_FALSE_POSITIVES, (
        f'Benford flagged {len(noise)} honest vendors: {sorted(noise)}. '
        'Above this the digit test stops being a usable lead.'
    )


@pytest.mark.parametrize('seed', SEEDS)
def test_split_vendors_also_fail_benford(seed):
    """An emergent cross signal, kept on purpose.

    Invoices pinned at 92 to 99.9 percent of one fixed approval limit have
    clustered leading digits, so a splitting vendor genuinely fails a Benford
    test. A player who runs the digit test finds the fabricators and the
    splitters together, which is a real forensic accounting result rather than
    a quirk of the generator.
    """
    data = case(seed)
    failing = set(q.vendors_failing_benford(data)['vendor_id'])
    for vendor_id in data.pattern_carriers['SPLIT']:
        assert vendor_id in failing


@pytest.mark.parametrize('seed', SEEDS)
def test_culprit_is_not_the_only_suspect_for_their_method(seed):
    """The real fraud has at least one innocent twin wearing the same pattern."""
    data = case(seed)
    method = data.solution.method_code
    found = detect(data, method)
    culprit_vendor = data.notes['culprit_vendor_id']
    assert culprit_vendor in found
    assert len(found) >= 2


# ----------------------------------------------------------------- solution


@pytest.mark.parametrize('seed', SEEDS)
def test_solution_is_internally_consistent(seed):
    data = case(seed)
    assert data.solution.method_code in METHOD_CODES
    assert data.solution.case_id == data.case_id

    employees = set(data.employees['employee_id'])
    assert data.solution.culprit_id in employees

    detail = data.notes['patterns'][data.solution.method_code]
    assert data.solution.culprit_id == detail['fraud_employee_id']
    assert data.notes['culprit_vendor_id'] == detail['fraud_vendor_id']


def test_notebook_has_not_drifted_from_the_package():
    """The generated notebook must still be the package it was built from.

    Fabric cannot import a local package, so `build_notebook.py` inlines the
    source. That is a copy, and copies drift. This runs the copy and checks it
    produces the same ledger, so editing the package without rebuilding fails
    here rather than silently shipping a different game.
    """
    import json
    from pathlib import Path

    notebook_path = Path(__file__).resolve().parents[1] / 'generate_ledger.ipynb'
    if not notebook_path.exists():
        pytest.skip('notebook not built yet; run build_notebook.py')

    notebook = json.loads(notebook_path.read_text(encoding='utf-8'))
    sources = [
        ''.join(cell['source'])
        for cell in notebook['cells']
        if cell['cell_type'] == 'code'
    ]
    # Cells 0 and 1 are the pip install and the parameter cell. The generator
    # source is everything between those and the Spark cells.
    generator_src = '\n\n'.join(sources[2:5])

    namespace: dict = {}
    exec(compile(generator_src, '<notebook>', 'exec'), namespace)

    from_notebook = namespace['generate_case'](42)
    from_package = case(42)

    # Compare field by field, not with ==. The exec'd source defines its own
    # CaseSolution class, and a dataclass only compares equal to its own type,
    # so identical values would still fail an object comparison.
    def as_fields(solution):
        return (solution.case_id, solution.culprit_id, solution.method_code)

    assert as_fields(from_notebook.solution) == as_fields(from_package.solution)
    assert len(from_notebook.invoices) == len(from_package.invoices)
    assert from_notebook.pattern_carriers == from_package.pattern_carriers
    assert from_notebook.invoices['amount_eur'].sum() == pytest.approx(
        from_package.invoices['amount_eur'].sum()
    )


@pytest.mark.parametrize('seed', SEEDS)
def test_every_pattern_has_an_innocent_explanation(seed):
    """The debrief has to be able to say why the red herrings looked bad."""
    data = case(seed)
    real = data.solution.method_code
    for method in METHOD_CODES:
        detail = data.notes['patterns'][method]
        assert detail['innocent_explanation'].strip()
        ids = detail['employee_ids']
        assert len(ids) == 2 and ids[0] != ids[1]
        if method == real:
            assert detail['fraud_vendor_id'] != detail['innocent_vendor_id']
            assert detail['fraud_employee_id'] != detail['innocent_employee_id']
        else:
            # A red herring has no fraud, so it must not claim to have one.
            assert 'fraud_vendor_id' not in detail
            assert 'fraud_employee_id' not in detail
            assert len(set(detail['innocent_vendor_ids'])) == 2


@pytest.mark.parametrize('seed', SEEDS)
def test_every_reference_query_runs(seed):
    """Every allow-listed template has a reference implementation here.

    They are the oracle `templates.ts` is checked against, so a reference
    query that cannot execute is worse than no reference at all: it looks
    like coverage and provides none. `top_vendors_by_spend` was broken by a
    stray `reset_index()` and nothing noticed, because nothing called it.

    This asserts only that each one runs and returns a sane shape. What the
    numbers mean is the subject of the tests above.
    """
    data = case(seed)
    vendor_id = data.notes['culprit_vendor_id']
    since = LEDGER_END - dt.timedelta(days=180)

    frames = {
        'top_vendors_by_spend': q.top_vendors_by_spend(data, limit=5),
        'invoices_by_vendor': q.invoices_by_vendor(data, vendor_id),
        'vendor_details': q.vendor_details(data, vendor_id),
        'invoices_near_limit': q.invoices_near_limit(data, min_count=5),
        'iban_matches': q.iban_matches(data),
        'first_digit_distribution': q.first_digit_distribution(data, vendor_id),
        'vendors_without_po': q.vendors_without_po(data),
        'new_vendors_since': q.new_vendors_since(data, since),
        'approvers_for_vendor': q.approvers_for_vendor(data, vendor_id),
        'approvals_by_approver': q.approvals_by_approver(data, limit=5),
        'spend_by_month': q.spend_by_month(data),
    }
    for name, frame in frames.items():
        assert isinstance(frame, pd.DataFrame), name
        # A duplicated or stray index column is the shape of the bug this
        # catches, and it only shows up on some pandas versions.
        assert len(set(frame.columns)) == len(frame.columns), name
        assert not any(str(c).startswith('index') for c in frame.columns), name

    assert list(frames['top_vendors_by_spend'].columns) == [
        'vendor_id',
        'total_eur',
        'invoice_count',
    ]

    for scalar in (
        q.benford_deviation(data, vendor_id),
        q.benford_chi_square(data, vendor_id),
        q.po_coverage(data, vendor_id),
        q.distinct_amount_ratio(data, vendor_id),
    ):
        assert isinstance(scalar, float)
