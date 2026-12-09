"""Row generation and pattern planting for the Ghost Rows ledger.

Split out of `ledger.py` so the planting rules stay readable. Every method here
draws from the one `rng` it is handed, in a fixed order, so the whole thing
stays reproducible.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

import numpy as np
import pandas as pd

from .names import NameFactory
from .ledger import (
    HIGH_VOLUME_INVOICES,
    INVOICE_SUBJECTS,
    LEDGER_END,
    LEDGER_START,
    MAX_INVOICES_PER_VENDOR,
    MIN_INVOICES_PER_VENDOR,
    METHOD_CODES,
    _benford_amounts,
    _catalogue_amounts,
    _fabricated_amounts,
    _sample_dates,
)


class _LedgerBuilder:
    """Accumulates invoices, purchase orders and approvals, then emits frames."""

    def __init__(
        self,
        rng: np.random.Generator,
        names: NameFactory,
        departments: pd.DataFrame,
        employees: pd.DataFrame,
        vendors: pd.DataFrame,
    ) -> None:
        self.rng = rng
        self.names = names
        self.departments = departments
        self.employees = employees
        self.vendors = vendors.copy()

        self._rows: list[dict[str, Any]] = []
        self._pos: list[dict[str, Any]] = []
        self.red_herrings: dict[str, Any] = {}

        self._dept_ids = departments['department_id'].to_numpy()
        self._emp_ids = employees['employee_id'].to_numpy()
        self._emp_limits = employees['approval_limit_eur'].to_numpy()
        self._emp_depts = employees['department_id'].to_numpy()

        self._tiers = np.array(sorted(set(self._emp_limits.tolist())))
        self._eligible: dict[float, np.ndarray] = {
            float(t): np.flatnonzero(self._emp_limits >= t) for t in self._tiers
        }
        self._eligible_by_dept: dict[tuple[str, float], np.ndarray] = {}
        for dept in self._dept_ids:
            for tier in self._tiers:
                mask = (self._emp_limits >= tier) & (self._emp_depts == dept)
                self._eligible_by_dept[(str(dept), float(tier))] = np.flatnonzero(
                    mask
                )

    # ---------------------------------------------------------------- helpers

    def _tier_for(self, amount: float) -> float:
        """Smallest approval limit that still covers this amount."""
        idx = int(np.searchsorted(self._tiers, amount, side='left'))
        if idx >= len(self._tiers):
            idx = len(self._tiers) - 1
        return float(self._tiers[idx])

    def _pick_approver(self, amount: float, department_id: str | None) -> str:
        tier = self._tier_for(amount)
        pool = self._eligible[tier]
        if department_id is not None and self.rng.random() < 0.7:
            local = self._eligible_by_dept.get((department_id, tier))
            if local is not None and local.size:
                pool = local
        if pool.size == 0:
            pool = self._eligible[float(self._tiers[-1])]
        return str(self._emp_ids[int(pool[self.rng.integers(0, pool.size)])])

    def _add_invoice(
        self,
        vendor_id: str,
        invoice_date: dt.date,
        amount: float,
        department_id: str,
        approver_id: str | None = None,
        with_po: bool = True,
        requester_id: str | None = None,
    ) -> dict[str, Any]:
        n = len(self._rows) + 1
        po_id: str | None = None

        if with_po:
            po_id = f'PO{n:06d}'
            if requester_id is None:
                requester_id = str(
                    self._emp_ids[self.rng.integers(0, len(self._emp_ids))]
                )
            # A purchase order is raised shortly before the invoice lands.
            lead = int(self.rng.integers(3, 45))
            po_date = max(invoice_date - dt.timedelta(days=lead), LEDGER_START)
            self._pos.append(
                {
                    'po_id': po_id,
                    'department_id': department_id,
                    'vendor_id': vendor_id,
                    'requester_id': requester_id,
                    'po_date': po_date,
                    'amount_eur': amount,
                }
            )

        if approver_id is None:
            approver_id = self._pick_approver(amount, department_id)

        subject = INVOICE_SUBJECTS[
            int(self.rng.integers(0, len(INVOICE_SUBJECTS)))
        ]
        row = {
            'invoice_id': f'INV{n:06d}',
            'po_id': po_id,
            'vendor_id': vendor_id,
            'invoice_date': invoice_date,
            'amount_eur': amount,
            'description': f'{subject} {invoice_date.strftime("%m.%Y")}',
            'department_id': department_id,
            'approver_id': approver_id,
        }
        self._rows.append(row)
        return row

    def _random_department(self) -> str:
        return str(self._dept_ids[self.rng.integers(0, len(self._dept_ids))])

    # ---------------------------------------------------------------- baseline

    def build_baseline(self, carriers: dict[str, list[str]]) -> None:
        """Ordinary trading for every vendor that is not carrying a pattern."""
        carrier_ids = {v for ids in carriers.values() for v in ids}
        vendor_ids = [
            str(v) for v in self.vendors['vendor_id'].to_numpy()
            if str(v) not in carrier_ids
        ]

        counts = self.rng.integers(
            MIN_INVOICES_PER_VENDOR,
            MAX_INVOICES_PER_VENDOR,
            size=len(vendor_ids),
        )

        # Red herring: one supplier legitimately does a great deal of business.
        high_volume_idx = int(self.rng.integers(0, len(vendor_ids)))
        counts[high_volume_idx] = HIGH_VOLUME_INVOICES
        self.red_herrings['high_volume_vendor_id'] = vendor_ids[high_volume_idx]

        for vendor_id, count in zip(vendor_ids, counts):
            count = int(count)
            dates = _sample_dates(self.rng, count)
            amounts = _benford_amounts(self.rng, count)
            department_id = self._random_department()
            for invoice_date, amount in zip(dates, amounts):
                # Most spend is covered by a purchase order. Some is not, which
                # is ordinary and keeps the ghost vendor from being obvious.
                with_po = bool(self.rng.random() < 0.88)
                self._add_invoice(
                    vendor_id=vendor_id,
                    invoice_date=invoice_date,
                    amount=float(amount),
                    department_id=department_id,
                    with_po=with_po,
                )

        self._plant_busy_approver()

    def _plant_busy_approver(self) -> None:
        """Red herring: a senior approver who signs a lot because of the job."""
        senior = np.flatnonzero(self._emp_limits >= 150_000)
        if senior.size == 0:
            return
        chosen = str(self._emp_ids[int(senior[self.rng.integers(0, senior.size)])])
        # Hand them a slice of the existing high value approvals.
        reassigned = 0
        for row in self._rows:
            if row['amount_eur'] > 20_000 and self.rng.random() < 0.55:
                row['approver_id'] = chosen
                reassigned += 1
        self.red_herrings['busy_approver_id'] = chosen
        self.red_herrings['busy_approver_count'] = reassigned

    # ---------------------------------------------------------------- patterns

    def plant_patterns(
        self,
        carriers: dict[str, list[str]],
        vendors: pd.DataFrame,
        real_method: str,
    ) -> dict[str, dict[str, Any]]:
        """Plant all four patterns, twice each, and make exactly one of them real.

        Every pattern is planted so that its detecting query returns both of
        its carriers. That is what keeps the case from being solved by one
        question, and it holds for all four.

        What differs is corroboration, the second question a player asks about
        a carrier: does it have purchase orders, several approvers, a price
        list. For `real_method`, index 0 of the pair fails corroboration (the
        fraud) and index 1 passes it (the innocent twin). For the other three
        patterns **both** carriers pass it. They look alike in the detecting
        query and come apart in the second, in the innocent direction, so they
        are red herrings in the data and not just in the label.

        Until this took `real_method`, all four patterns were planted with a
        guilty shaped carrier and the answer was drawn afterwards. The ledger
        was byte for byte independent of which method was the crime, so no
        query could have revealed it, and the last step of the game was a one
        in four guess. See finding 30 in `AGENT_LOG.md`.
        """
        if real_method not in METHOD_CODES:
            raise ValueError(f'unknown method {real_method}')
        notes: dict[str, dict[str, Any]] = {}
        used_employees: set[str] = set()

        for method in METHOD_CODES:
            pair = carriers[method]
            planter = {
                'SPLIT': self._plant_split,
                'SHARED_IBAN': self._plant_shared_iban,
                'BENFORD': self._plant_benford,
                'GHOST_VENDOR': self._plant_ghost_vendor,
            }[method]
            notes[method] = planter(
                pair, used_employees, real=(method == real_method)
            )

        return notes

    @staticmethod
    def _record(
        detail: dict[str, Any],
        real: bool,
        position: int,
        vendor_id: str,
        employee_id: str,
    ) -> None:
        """Note who carries a pattern, without naming a culprit where there is none.

        `employee_ids` lists both carriers of every pattern, in pair order, so
        the suspect list can be built without knowing which one is real. The
        `fraud_*` keys exist only for the real method. A red herring has no
        fraud, so it has no such key rather than a misleading one.
        """
        detail.setdefault('employee_ids', []).append(employee_id)
        if real:
            key = 'fraud' if position == 0 else 'innocent'
            detail[f'{key}_vendor_id'] = vendor_id
            detail[f'{key}_employee_id'] = employee_id
        else:
            detail.setdefault('innocent_vendor_ids', []).append(vendor_id)
            detail.setdefault('innocent_employee_ids', []).append(employee_id)

    def _reserve_approver(
        self,
        used: set[str],
        min_limit: float = 10_000.0,
    ) -> str:
        pool = np.flatnonzero(self._emp_limits >= min_limit)
        for _ in range(200):
            candidate = str(self._emp_ids[int(pool[self.rng.integers(0, pool.size)])])
            if candidate not in used:
                used.add(candidate)
                return candidate
        # Fall back rather than loop forever on a pathological seed.
        candidate = str(self._emp_ids[int(pool[0])])
        used.add(candidate)
        return candidate

    def _employee_row(self, employee_id: str) -> pd.Series:
        match = self.employees.loc[self.employees['employee_id'] == employee_id]
        return match.iloc[0]

    def _plant_split(
        self,
        pair: list[str],
        used: set[str],
        real: bool,
    ) -> dict[str, Any]:
        """Invoices broken up to sit just under one approver's limit."""
        detail: dict[str, Any] = {'vendors': list(pair)}
        for position, vendor_id in enumerate(pair):
            innocent = position == 1 or not real
            approver_id = self._reserve_approver(used, min_limit=10_000.0)
            limit = float(self._employee_row(approver_id)['approval_limit_eur'])
            department_id = str(self._employee_row(approver_id)['department_id'])

            # What separates the twins. The innocent one's story is a framework
            # contract billed per phase, and phases that were really delivered
            # and tendered leave purchase orders behind. Invoices engineered to
            # stay under a signature limit do not. Without this both suppliers
            # are identical in the data and the player can only guess.
            po_chance = 0.95 if innocent else 0.04

            groups = int(self.rng.integers(9, 16))
            for _ in range(groups):
                group_size = int(self.rng.integers(2, 5))
                start = _sample_dates(self.rng, 1)[0]
                for offset in range(group_size):
                    fraction = float(self.rng.uniform(0.92, 0.999))
                    amount = round(limit * fraction, 2)
                    invoice_date = min(
                        start + dt.timedelta(days=offset), LEDGER_END
                    )
                    self._add_invoice(
                        vendor_id=vendor_id,
                        invoice_date=invoice_date,
                        amount=amount,
                        department_id=department_id,
                        approver_id=approver_id,
                        with_po=bool(self.rng.random() < po_chance),
                    )
            self._record(detail, real, position, vendor_id, approver_id)

        detail['innocent_explanation'] = (
            'A framework contract billed per phase. The phases really were '
            'delivered separately and each one was competitively tendered.'
        )
        return detail

    def _plant_shared_iban(
        self,
        pair: list[str],
        used: set[str],
        real: bool,
    ) -> dict[str, Any]:
        """A vendor paid into an account that belongs to a member of staff."""
        detail: dict[str, Any] = {'vendors': list(pair)}
        for position, vendor_id in enumerate(pair):
            innocent = position == 1 or not real
            employee_id = self._reserve_approver(used, min_limit=10_000.0)
            employee = self._employee_row(employee_id)
            department_id = str(employee['department_id'])

            mask = self.vendors['vendor_id'] == vendor_id
            self.vendors.loc[mask, 'iban'] = employee['iban']

            count = int(self.rng.integers(14, 30))
            dates = _sample_dates(self.rng, count)
            amounts = _benford_amounts(self.rng, count)
            for invoice_date, amount in zip(dates, amounts):
                # What separates the twins. The innocent one is a registered
                # sole trader who also happens to be on the payroll, so their
                # invoices are approved by whoever normally approves that kind
                # of spend. The fraud is approved every single time by the one
                # person whose account the money lands in.
                approver_id = employee_id
                if innocent and self.rng.random() < 0.75:
                    approver_id = self._pick_approver(
                        float(amount), department_id
                    )
                self._add_invoice(
                    vendor_id=vendor_id,
                    invoice_date=invoice_date,
                    amount=float(amount),
                    department_id=department_id,
                    approver_id=approver_id,
                    with_po=bool(self.rng.random() < (0.9 if innocent else 0.2)),
                )
            self._record(detail, real, position, vendor_id, employee_id)

        detail['innocent_explanation'] = (
            'A registered sole trader who is also on the payroll for a '
            'separate part time role. One person, one bank account, two '
            'entirely declared relationships.'
        )
        return detail

    def _plant_benford(
        self,
        pair: list[str],
        used: set[str],
        real: bool,
    ) -> dict[str, Any]:
        """Amounts that were invented rather than earned."""
        detail: dict[str, Any] = {'vendors': list(pair)}
        for position, vendor_id in enumerate(pair):
            innocent = position == 1 or not real
            approver_id = self._reserve_approver(used, min_limit=50_000.0)
            department_id = str(self._employee_row(approver_id)['department_id'])

            count = int(self.rng.integers(70, 120))
            dates = _sample_dates(self.rng, count)
            # What separates the twins. Both fail a leading digit test, which
            # is what makes the pattern findable. But the innocent one fails it
            # because every line is one of a handful of catalogue rates, and
            # that is visible the moment you list its invoices: the same few
            # amounts, over and over. Invented figures do not repeat.
            if innocent:
                amounts = _catalogue_amounts(self.rng, count)
            else:
                amounts = _fabricated_amounts(self.rng, count)
            for invoice_date, amount in zip(dates, amounts):
                self._add_invoice(
                    vendor_id=vendor_id,
                    invoice_date=invoice_date,
                    amount=float(amount),
                    department_id=department_id,
                    approver_id=approver_id,
                    with_po=bool(self.rng.random() < (0.9 if innocent else 0.35)),
                )
            self._record(detail, real, position, vendor_id, approver_id)

        detail['innocent_explanation'] = (
            'A fixed price list. Every line is one of a handful of catalogue '
            'rates, so the leading digits cluster for an innocent reason.'
        )
        return detail

    def _plant_ghost_vendor(
        self,
        pair: list[str],
        used: set[str],
        real: bool,
    ) -> dict[str, Any]:
        """Recently created, no purchase orders, one approver."""
        detail: dict[str, Any] = {'vendors': list(pair)}
        for position, vendor_id in enumerate(pair):
            innocent = position == 1 or not real
            approver_id = self._reserve_approver(used, min_limit=10_000.0)
            department_id = str(self._employee_row(approver_id)['department_id'])

            created = LEDGER_END - dt.timedelta(days=int(self.rng.integers(40, 150)))
            mask = self.vendors['vendor_id'] == vendor_id
            self.vendors.loc[mask, 'created_date'] = created

            count = int(self.rng.integers(10, 20))
            amounts = _benford_amounts(self.rng, count)
            for amount in amounts:
                offset = int(self.rng.integers(0, (LEDGER_END - created).days + 1))
                invoice_date = created + dt.timedelta(days=offset)
                # What separates the twins. Both are recent and neither has a
                # purchase order, which is what makes the pattern findable.
                # But the innocent one was a real emergency: half the
                # department dealt with it, so its invoices are approved by
                # several people. A supplier that exists to move money is
                # approved by exactly one.
                this_approver = approver_id
                if innocent and self.rng.random() < 0.7:
                    this_approver = self._pick_approver(
                        float(amount), department_id
                    )
                self._add_invoice(
                    vendor_id=vendor_id,
                    invoice_date=invoice_date,
                    amount=float(amount),
                    department_id=department_id,
                    approver_id=this_approver,
                    with_po=False,
                )
            self._record(detail, real, position, vendor_id, approver_id)

        detail['innocent_explanation'] = (
            'An emergency supplier engaged after a burst water main. The '
            'purchase orders were raised retrospectively and then voided.'
        )
        return detail

    # ------------------------------------------------------------------ frames

    def invoices_frame(self) -> pd.DataFrame:
        frame = pd.DataFrame(self._rows)
        return frame[
            [
                'invoice_id',
                'po_id',
                'vendor_id',
                'invoice_date',
                'amount_eur',
                'description',
            ]
        ].copy()

    def purchase_orders_frame(self) -> pd.DataFrame:
        if not self._pos:
            return pd.DataFrame(
                columns=[
                    'po_id',
                    'department_id',
                    'vendor_id',
                    'requester_id',
                    'po_date',
                    'amount_eur',
                ]
            )
        return pd.DataFrame(self._pos)

    def approvals_frame(self) -> pd.DataFrame:
        records = []
        for i, row in enumerate(self._rows, start=1):
            # Approval follows the invoice by a day or two.
            lag = int(self.rng.integers(0, 6))
            approved = min(
                row['invoice_date'] + dt.timedelta(days=lag), LEDGER_END
            )
            records.append(
                {
                    'approval_id': f'APR{i:06d}',
                    'invoice_id': row['invoice_id'],
                    'approver_id': row['approver_id'],
                    'approved_at': approved,
                }
            )
        return pd.DataFrame(records)

    def payments_frame(self) -> pd.DataFrame:
        """Built last, so it sees the final vendor IBANs.

        This matters: the shared IBAN pattern rewrites a vendor's account after
        the invoices exist, and the payment has to follow the money to where it
        actually went.
        """
        iban_by_vendor = dict(
            zip(
                self.vendors['vendor_id'].to_numpy(),
                self.vendors['iban'].to_numpy(),
            )
        )
        records = []
        for i, row in enumerate(self._rows, start=1):
            if self.rng.random() >= 0.96:
                continue  # A few invoices are still outstanding.
            delay = int(self.rng.integers(14, 51))
            paid = min(row['invoice_date'] + dt.timedelta(days=delay), LEDGER_END)
            records.append(
                {
                    'payment_id': f'PAY{i:06d}',
                    'invoice_id': row['invoice_id'],
                    'paid_date': paid,
                    'amount_eur': row['amount_eur'],
                    'to_iban': iban_by_vendor[row['vendor_id']],
                }
            )
        return pd.DataFrame(records)
