"""Prints the analyst reference answers for one seed as JSON.

Read by `scripts/verify-analyst.mjs`, which compares them with what the live
semantic model returns. Usage: python analyst_reference.py SEED VENDOR... EMPLOYEE...
"""

import json
import sys

import pandas as pd

from ghost_rows import generate_case
from ghost_rows import queries as q


def season(data, vendor_id: str) -> list[dict]:
    frame = data.invoices.copy()
    frame['month'] = pd.to_datetime(frame['invoice_date']).dt.month
    mine = frame.loc[frame['vendor_id'] == vendor_id]
    mine_total = mine['amount_eur'].sum()
    all_total = frame['amount_eur'].sum()
    return [
        {
            'month': m,
            'vendor_share': float(mine.loc[mine['month'] == m, 'amount_eur'].sum() / mine_total),
            'all_share': float(frame.loc[frame['month'] == m, 'amount_eur'].sum() / all_total),
        }
        for m in range(1, 13)
    ]


def main() -> None:
    seed = int(sys.argv[1])
    ids = sys.argv[2:]
    data = generate_case(seed)
    out: dict[str, object] = {}
    for key in ids:
        if key.startswith('VEN'):
            out[f'vendor_vs_peers:{key}'] = json.loads(
                q.vendor_vs_peers(data, key).to_json(orient='records')
            )
            out[f'vendor_season:{key}'] = season(data, key)
        else:
            out[f'approver_vs_peers:{key}'] = json.loads(
                q.approver_vs_peers(data, key).to_json(orient='records')
            )
    print(json.dumps(out))


if __name__ == '__main__':
    main()
