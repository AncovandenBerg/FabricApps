"""Deterministic synthetic municipal procurement ledger for Ghost Rows.

Section 6 of HANDOVER.md is the spec. The same seed must give the same ledger,
so every random draw goes through one numpy Generator, in a fixed order. Do not introduce `random`, `np.random` module level calls, set
iteration, or dict ordering that depends on hashing.

Identifiers are deliberately not real. IBANs use an invalid checksum and a bank
code that does not exist, and company registration numbers are not the 8 bare
digits a real one would be. See `fake_iban` and `fake_company_number`.

On the planted patterns. Section 6 says one of the four is the real fraud and
the others are red herrings, so all four are planted in every case. Each one is
carried by **two** vendors, which is what makes the game fair: any single
allow-listed query returns at least two candidates, so no one question can name
the culprit. Only the corroborating link, the approver who benefits, separates
the fraud from its innocent twin. `tests/test_ledger.py` proves both halves of
that claim.
"""

from __future__ import annotations

import calendar
import datetime as dt
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from .names import NameFactory

METHOD_CODES: tuple[str, ...] = (
    'SPLIT',
    'SHARED_IBAN',
    'BENFORD',
    'GHOST_VENDOR',
)

N_DEPARTMENTS = 8
N_EMPLOYEES = 120
N_VENDORS = 400

# Section 5.1 wants roughly 15,000 to 25,000 invoices per case.
MIN_INVOICES_PER_VENDOR = 8
MAX_INVOICES_PER_VENDOR = 70
HIGH_VOLUME_INVOICES = 900

LEDGER_START = dt.date(2024, 1, 1)
LEDGER_END = dt.date(2026, 10, 31)

# December year end spend. A red herring that is always present.
DECEMBER_BOOST = 2.3

DEPARTMENT_NAMES = (
    'Planning',
    'Social Care',
    'Public Works',
    'Education',
    'Finance',
    'Community Safety',
    'Culture and Leisure',
    'IT Services',
)

# Role, approval limit in euro, relative frequency.
ROLES: tuple[tuple[str, int, float], ...] = (
    ('Clerk', 2_500, 0.42),
    ('Team Lead', 10_000, 0.30),
    ('Manager', 50_000, 0.18),
    ('Director', 150_000, 0.08),
    ('CFO', 500_000, 0.02),
)

INVOICE_SUBJECTS = (
    'Road maintenance',
    'Office supplies',
    'IT support hours',
    'Consultancy',
    'Cleaning services',
    'Printed materials',
    'Software licences',
    'Catering',
    'Legal advice',
    'Grounds maintenance',
    'Security services',
    'Training course',
    'Equipment hire',
    'Translation work',
)


def fake_iban(n: int) -> str:
    """An IBAN shaped string that cannot be a real account.

    The two check digits are 00, which no valid IBAN uses, GHST is not an
    allocated bank code, and at 18 characters the string is too short to be a
    valid IE IBAN, which is 22.
    """
    return f'IE00GHST{n:010d}'


def fake_company_number(n: int) -> str:
    """A company registration shaped string that cannot be a real one.

    A real registration number is 8 bare digits. This is deliberately not
    that shape.
    """
    return f'GHST-{n:08d}'


@dataclass(frozen=True)
class CaseSolution:
    """The answer. Never leaves the server. See rule 1 in HANDOVER.md."""

    case_id: str
    culprit_id: str
    method_code: str


@dataclass
class CaseData:
    """Everything one case needs, as plain pandas frames."""

    seed: int
    case_id: str
    solution: CaseSolution
    departments: pd.DataFrame
    employees: pd.DataFrame
    vendors: pd.DataFrame
    purchase_orders: pd.DataFrame
    invoices: pd.DataFrame
    approvals: pd.DataFrame
    payments: pd.DataFrame
    # method_code -> the two vendor ids carrying that pattern.
    pattern_carriers: dict[str, list[str]] = field(default_factory=dict)
    # Debrief material. Safe to show after the accusation, never before.
    notes: dict[str, Any] = field(default_factory=dict)

    def tables(self) -> dict[str, pd.DataFrame]:
        """The seven ledger tables, keyed by their table name."""
        return {
            'Department': self.departments,
            'Employee': self.employees,
            'Vendor': self.vendors,
            'PurchaseOrder': self.purchase_orders,
            'Invoice': self.invoices,
            'Approval': self.approvals,
            'Payment': self.payments,
        }


def _month_starts(start: dt.date, end: dt.date) -> list[dt.date]:
    months: list[dt.date] = []
    year, month = start.year, start.month
    while (year, month) <= (end.year, end.month):
        months.append(dt.date(year, month, 1))
        month += 1
        if month == 13:
            year, month = year + 1, 1
    return months


def _sample_dates(
    rng: np.random.Generator,
    n: int,
    start: dt.date = LEDGER_START,
    end: dt.date = LEDGER_END,
) -> list[dt.date]:
    """Dates across the ledger window, with a December spike."""
    if n == 0:
        return []
    months = _month_starts(start, end)
    weights = np.array(
        [DECEMBER_BOOST if m.month == 12 else 1.0 for m in months],
        dtype=float,
    )
    weights /= weights.sum()

    idx = rng.choice(len(months), size=n, p=weights)
    day_fraction = rng.random(n)

    out: list[dt.date] = []
    for i, frac in zip(idx, day_fraction):
        month = months[int(i)]
        span = calendar.monthrange(month.year, month.month)[1]
        day = 1 + int(frac * span)
        day = min(day, span)
        candidate = dt.date(month.year, month.month, day)
        # The window can end mid month. Keep every date inside it.
        out.append(min(candidate, end))
    return out


def _benford_amounts(rng: np.random.Generator, n: int) -> np.ndarray:
    """Ordinary invoice amounts.

    Log-normal as section 6 requires. A wide sigma spreads the values over
    enough orders of magnitude that the leading digits land close to Benford,
    which is what makes the fabricated vendor stand out later.
    """
    if n == 0:
        return np.array([], dtype=float)
    values = rng.lognormal(mean=np.log(1_200), sigma=1.25, size=n)
    return np.round(np.clip(values, 25.0, 400_000.0), 2)


def _catalogue_amounts(rng: np.random.Generator, n: int) -> np.ndarray:
    """A fixed price list: a handful of rates, billed over and over.

    This is the innocent explanation for failing a leading digit test, and it
    has to be true in the data or the player cannot tell it apart from
    invented figures. A catalogue repeats. Invention does not.
    """
    if n == 0:
        return np.array([], dtype=float)
    # Six rates, deliberately clustered in the high digits so the vendor still
    # fails Benford and the pattern stays findable.
    rates = np.round(rng.uniform(5_000, 9_500, size=6), 2)
    picks = rng.choice(rates, size=n, p=_rate_weights(rng))
    return np.round(picks, 2)


def _rate_weights(rng: np.random.Generator) -> np.ndarray:
    """Uneven demand across the price list, because real catalogues are."""
    weights = rng.uniform(1.0, 4.0, size=6)
    return weights / weights.sum()


def _fabricated_amounts(rng: np.random.Generator, n: int) -> np.ndarray:
    """Amounts a person made up.

    Leading digits skewed to 5 through 9, and a heavy bias to round hundreds.
    This is what BENFORD detects.
    """
    if n == 0:
        return np.array([], dtype=float)
    leading = rng.choice(
        np.array([5, 6, 7, 8, 9, 4, 3]),
        size=n,
        p=np.array([0.22, 0.20, 0.18, 0.16, 0.14, 0.06, 0.04]),
    )
    magnitude = rng.choice(np.array([100.0, 1_000.0]), size=n, p=[0.45, 0.55])
    rest = rng.random(n)
    values = (leading + rest * 0.999) * magnitude
    # Round numbers are the giveaway a careful auditor notices.
    round_mask = rng.random(n) < 0.55
    values = np.where(round_mask, np.round(values / 100.0) * 100.0, values)
    return np.round(np.clip(values, 100.0, 90_000.0), 2)


def generate_case(
    seed: int,
    case_id: str | None = None,
    method_code: str | None = None,
) -> CaseData:
    """Build one complete, reproducible case.

    The same seed always returns the same ledger and the same solution.

    `method_code` forces which pattern is the real fraud. It exists for tests,
    which need every method on seeds whose own draw picked another. The random
    draw is consumed either way, so forcing a method changes only what is
    planted for it and never shifts the rest of the stream.
    """
    # Imported here rather than at module scope: builder.py needs the
    # constants and helpers defined above, so a top level import would be
    # circular.
    from .builder import _LedgerBuilder

    rng = np.random.default_rng(seed)
    names = NameFactory(rng)

    case_id = case_id or f'case-{seed}'

    departments = _build_departments(rng)
    employees = _build_employees(rng, names, departments)
    vendors = _build_vendors(rng, names)

    carriers, vendors = _assign_pattern_carriers(rng, vendors)
    drawn = str(rng.choice(np.array(METHOD_CODES)))
    method_code = method_code or drawn
    if method_code not in METHOD_CODES:
        raise ValueError(f'unknown method {method_code}')

    builder = _LedgerBuilder(rng, names, departments, employees, vendors)
    builder.build_baseline(carriers)
    plant_notes = builder.plant_patterns(carriers, vendors, method_code)

    culprit_vendor_id = plant_notes[method_code]['fraud_vendor_id']
    culprit_id = plant_notes[method_code]['fraud_employee_id']

    data = CaseData(
        seed=seed,
        case_id=case_id,
        solution=CaseSolution(
            case_id=case_id,
            culprit_id=culprit_id,
            method_code=method_code,
        ),
        departments=departments,
        employees=employees,
        vendors=builder.vendors,
        purchase_orders=builder.purchase_orders_frame(),
        invoices=builder.invoices_frame(),
        approvals=builder.approvals_frame(),
        payments=builder.payments_frame(),
        pattern_carriers={m: list(v) for m, v in carriers.items()},
        notes={
            'patterns': plant_notes,
            'red_herrings': builder.red_herrings,
            'culprit_vendor_id': culprit_vendor_id,
        },
    )
    return data


def _build_departments(rng: np.random.Generator) -> pd.DataFrame:
    budgets = rng.integers(2_000_000, 20_000_000, size=N_DEPARTMENTS)
    return pd.DataFrame(
        {
            'department_id': [f'DEP{i + 1:03d}' for i in range(N_DEPARTMENTS)],
            'name': list(DEPARTMENT_NAMES[:N_DEPARTMENTS]),
            'budget_eur': budgets.astype(float),
        }
    )


def _build_employees(
    rng: np.random.Generator,
    names: NameFactory,
    departments: pd.DataFrame,
) -> pd.DataFrame:
    role_names = [r[0] for r in ROLES]
    role_limits = {r[0]: r[1] for r in ROLES}
    role_weights = np.array([r[2] for r in ROLES], dtype=float)
    role_weights /= role_weights.sum()

    roles = rng.choice(np.array(role_names), size=N_EMPLOYEES, p=role_weights)
    dept_idx = rng.integers(0, len(departments), size=N_EMPLOYEES)

    return pd.DataFrame(
        {
            'employee_id': [f'EMP{i + 1:04d}' for i in range(N_EMPLOYEES)],
            'name': [names.person() for _ in range(N_EMPLOYEES)],
            'department_id': departments['department_id'].to_numpy()[dept_idx],
            'role': roles,
            'approval_limit_eur': [float(role_limits[r]) for r in roles],
            'iban': [fake_iban(1_000_000 + i) for i in range(N_EMPLOYEES)],
        }
    )


def _build_vendors(
    rng: np.random.Generator,
    names: NameFactory,
) -> pd.DataFrame:
    # Most suppliers are long standing. A few are genuinely new, which is what
    # gives the ghost vendor somewhere to hide.
    age_days = rng.integers(30, 2_400, size=N_VENDORS)
    created = [LEDGER_END - dt.timedelta(days=int(d)) for d in age_days]

    return pd.DataFrame(
        {
            'vendor_id': [f'VEN{i + 1:04d}' for i in range(N_VENDORS)],
            'name': [names.company() for _ in range(N_VENDORS)],
            'city': [names.city() for _ in range(N_VENDORS)],
            'company_number': [fake_company_number(i + 1) for i in range(N_VENDORS)],
            'iban': [fake_iban(2_000_000 + i) for i in range(N_VENDORS)],
            'created_date': created,
        }
    )


def _assign_pattern_carriers(
    rng: np.random.Generator,
    vendors: pd.DataFrame,
) -> tuple[dict[str, list[str]], pd.DataFrame]:
    """Pick two vendors per pattern, all distinct.

    Two per pattern is the whole fairness mechanism. One would let a single
    query name the culprit.
    """
    needed = 2 * len(METHOD_CODES)
    chosen = rng.choice(len(vendors), size=needed, replace=False)
    carriers: dict[str, list[str]] = {}
    ids = vendors['vendor_id'].to_numpy()
    for i, method in enumerate(METHOD_CODES):
        pair = chosen[i * 2 : i * 2 + 2]
        carriers[method] = [str(ids[int(p)]) for p in pair]
    return carriers, vendors
