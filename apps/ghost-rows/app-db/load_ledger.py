"""Load a generated ledger into the Ghost Rows app SQL database.

Section 3 of HANDOVER.md has the `ask` function run parameterized queries
against "the ledger copy in the app database". This puts it there.

**Everything lives in the `ledger` schema, not `dbo`, and that is load bearing.**
Rayfin owns `dbo`: it compares the live database against its own recorded
schema on every `rayfin up`, and tables it does not know about in `dbo` are at
best noise in a drift report. The schema-drift skill states that objects outside
`dbo` are outside discovery and repair scope entirely, so a separate schema is
the documented way to keep hand-made tables and Rayfin's entity management from
ever colliding.

The ledger tables are deliberately **not** Rayfin entities:

* `ctx.sql` runs raw SQL as the app and bypasses entity policies, so `ask` can
  read them without them being exposed anywhere.
* Every Rayfin entity becomes a GraphQL type. An entity with no permission
  decorator silently grants full CRUD to any signed-in user, so the only way to
  make `CaseSolution` genuinely unreachable from a client is for it not to be an
  entity at all. Rule 1 is satisfied by construction rather than by
  configuration.

Every table carries `case_id`, so more than one case can live here at once. The
primary key is `(case_id, <entity>_id)`.

Usage:
    py -3 app-db/load_ledger.py --seed 42
    py -3 app-db/load_ledger.py --seed 42 --verify-only
"""

from __future__ import annotations

import argparse
import json
import struct
import subprocess
import sys
from pathlib import Path

import pyodbc

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / 'notebooks'))

from ghost_rows import generate_case  # noqa: E402

SERVER = (
    't2e3vkx5rxou5dzh2nmtqqi2uq-msh7x5avcoouvkzxtnhr6lofgm'
    '.database.fabric.microsoft.com,1433'
)
DATABASE = 'ghost-rows-43f84b9d-e6d2-4067-98c3-48428b8b0624'
SCHEMA = 'ledger'

# The ODBC attribute that carries an Entra access token.
SQL_COPT_SS_ACCESS_TOKEN = 1256
TOKEN_RESOURCE = 'https://database.windows.net/'

DDL: dict[str, str] = {
    'Department': """
        case_id NVARCHAR(50) NOT NULL,
        department_id NVARCHAR(20) NOT NULL,
        name NVARCHAR(200) NOT NULL,
        budget_eur DECIMAL(18,2) NOT NULL,
        CONSTRAINT PK_ledger_Department PRIMARY KEY (case_id, department_id)
    """,
    'Employee': """
        case_id NVARCHAR(50) NOT NULL,
        employee_id NVARCHAR(20) NOT NULL,
        name NVARCHAR(200) NOT NULL,
        department_id NVARCHAR(20) NOT NULL,
        role NVARCHAR(50) NOT NULL,
        approval_limit_eur DECIMAL(18,2) NOT NULL,
        iban NVARCHAR(34) NOT NULL,
        CONSTRAINT PK_ledger_Employee PRIMARY KEY (case_id, employee_id)
    """,
    'Vendor': """
        case_id NVARCHAR(50) NOT NULL,
        vendor_id NVARCHAR(20) NOT NULL,
        name NVARCHAR(200) NOT NULL,
        city NVARCHAR(100) NOT NULL,
        company_number NVARCHAR(20) NOT NULL,
        iban NVARCHAR(34) NOT NULL,
        created_date DATE NOT NULL,
        CONSTRAINT PK_ledger_Vendor PRIMARY KEY (case_id, vendor_id)
    """,
    'PurchaseOrder': """
        case_id NVARCHAR(50) NOT NULL,
        po_id NVARCHAR(20) NOT NULL,
        department_id NVARCHAR(20) NOT NULL,
        vendor_id NVARCHAR(20) NOT NULL,
        requester_id NVARCHAR(20) NOT NULL,
        po_date DATE NOT NULL,
        amount_eur DECIMAL(18,2) NOT NULL,
        CONSTRAINT PK_ledger_PurchaseOrder PRIMARY KEY (case_id, po_id)
    """,
    'Invoice': """
        case_id NVARCHAR(50) NOT NULL,
        invoice_id NVARCHAR(20) NOT NULL,
        po_id NVARCHAR(20) NULL,
        vendor_id NVARCHAR(20) NOT NULL,
        invoice_date DATE NOT NULL,
        amount_eur DECIMAL(18,2) NOT NULL,
        description NVARCHAR(200) NOT NULL,
        CONSTRAINT PK_ledger_Invoice PRIMARY KEY (case_id, invoice_id)
    """,
    'Approval': """
        case_id NVARCHAR(50) NOT NULL,
        approval_id NVARCHAR(20) NOT NULL,
        invoice_id NVARCHAR(20) NOT NULL,
        approver_id NVARCHAR(20) NOT NULL,
        approved_at DATE NOT NULL,
        CONSTRAINT PK_ledger_Approval PRIMARY KEY (case_id, approval_id)
    """,
    'Payment': """
        case_id NVARCHAR(50) NOT NULL,
        payment_id NVARCHAR(20) NOT NULL,
        invoice_id NVARCHAR(20) NOT NULL,
        paid_date DATE NOT NULL,
        amount_eur DECIMAL(18,2) NOT NULL,
        to_iban NVARCHAR(34) NOT NULL,
        CONSTRAINT PK_ledger_Payment PRIMARY KEY (case_id, payment_id)
    """,
    # The answer. Never an entity, never in dbo, never sent to a browser.
    'CaseSolution': """
        case_id NVARCHAR(50) NOT NULL,
        culprit_id NVARCHAR(20) NOT NULL,
        method_code NVARCHAR(20) NOT NULL,
        seed INT NOT NULL,
        CONSTRAINT PK_ledger_CaseSolution PRIMARY KEY (case_id)
    """,
}

# Indexes chosen for the allow-listed templates in section 7, not speculatively.
INDEXES: list[tuple[str, str, str]] = [
    ('IX_Invoice_vendor', 'Invoice', 'case_id, vendor_id'),
    ('IX_Invoice_date', 'Invoice', 'case_id, invoice_date'),
    ('IX_Approval_approver', 'Approval', 'case_id, approver_id'),
    ('IX_Approval_invoice', 'Approval', 'case_id, invoice_id'),
    ('IX_Payment_iban', 'Payment', 'case_id, to_iban'),
    ('IX_Vendor_iban', 'Vendor', 'case_id, iban'),
    ('IX_Employee_iban', 'Employee', 'case_id, iban'),
]

# Frame name on CaseData -> (table, ordered columns)
LOAD_ORDER: list[tuple[str, str, list[str]]] = [
    ('departments', 'Department',
     ['department_id', 'name', 'budget_eur']),
    ('employees', 'Employee',
     ['employee_id', 'name', 'department_id', 'role',
      'approval_limit_eur', 'iban']),
    ('vendors', 'Vendor',
     ['vendor_id', 'name', 'city', 'company_number', 'iban', 'created_date']),
    ('purchase_orders', 'PurchaseOrder',
     ['po_id', 'department_id', 'vendor_id', 'requester_id', 'po_date',
      'amount_eur']),
    ('invoices', 'Invoice',
     ['invoice_id', 'po_id', 'vendor_id', 'invoice_date', 'amount_eur',
      'description']),
    ('approvals', 'Approval',
     ['approval_id', 'invoice_id', 'approver_id', 'approved_at']),
    ('payments', 'Payment',
     ['payment_id', 'invoice_id', 'paid_date', 'amount_eur', 'to_iban']),
]


def access_token() -> bytes:
    """An Entra token packed the way the ODBC driver expects it."""
    raw = subprocess.run(
        ['az', 'account', 'get-access-token', '--resource', TOKEN_RESOURCE,
         '--query', 'accessToken', '-o', 'tsv'],
        capture_output=True, text=True, shell=True, check=True,
    ).stdout.strip()
    encoded = raw.encode('utf-16-le')
    return struct.pack('<i', len(encoded)) + encoded


def connect() -> pyodbc.Connection:
    # No "Connection Timeout" keyword here. It is not valid in an ODBC
    # connection string, and the driver reports it as
    # "Invalid connection string attribute" buried inside what otherwise looks
    # like a plain network timeout. Use pyodbc's own `timeout` argument.
    connection_string = (
        'Driver={ODBC Driver 17 for SQL Server};'
        f'Server={SERVER};Database={DATABASE};'
        'Encrypt=yes;TrustServerCertificate=no;'
    )
    return pyodbc.connect(
        connection_string,
        attrs_before={SQL_COPT_SS_ACCESS_TOKEN: access_token()},
        timeout=60,
    )


def create_schema(cursor: pyodbc.Cursor) -> None:
    # CREATE SCHEMA must be the first statement in its batch, hence EXEC.
    cursor.execute(
        f"IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = '{SCHEMA}') "
        f"EXEC('CREATE SCHEMA {SCHEMA}')"
    )
    for table, body in DDL.items():
        cursor.execute(
            f"IF OBJECT_ID('{SCHEMA}.{table}', 'U') IS NULL "
            f'CREATE TABLE {SCHEMA}.{table} ({body})'
        )
    for name, table, columns in INDEXES:
        cursor.execute(
            f"IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = '{name}') "
            f'CREATE INDEX {name} ON {SCHEMA}.{table} ({columns})'
        )


def load(cursor: pyodbc.Cursor, case, case_id: str) -> None:
    cursor.fast_executemany = True

    for table in list(DDL):
        cursor.execute(
            f'DELETE FROM {SCHEMA}.{table} WHERE case_id = ?', case_id
        )

    for frame_name, table, columns in LOAD_ORDER:
        frame = getattr(case, frame_name)
        placeholders = ', '.join(['?'] * (len(columns) + 1))
        sql = (
            f'INSERT INTO {SCHEMA}.{table} '
            f'(case_id, {", ".join(columns)}) VALUES ({placeholders})'
        )
        rows = [
            (case_id, *[_clean(value) for value in record])
            for record in frame[columns].itertuples(index=False, name=None)
        ]
        cursor.executemany(sql, rows)
        print(f'  {table:16s} {len(rows):>7,} rows')

    cursor.execute(
        f'INSERT INTO {SCHEMA}.CaseSolution '
        '(case_id, culprit_id, method_code, seed) VALUES (?, ?, ?, ?)',
        case_id, case.solution.culprit_id, case.solution.method_code,
        case.seed,
    )
    print('  CaseSolution          1 rows (never leaves the server)')


def _clean(value):
    """pandas NaN and NaT do not survive the ODBC round trip."""
    if value is None:
        return None
    if isinstance(value, float) and value != value:
        return None
    return value


STORY = (
    'The auditor who flagged this ledger has retired, and her note said only '
    '"the December figures do not sit right". Nobody has looked since.\n\n'
    'Somewhere in {invoices:,} invoices across {vendors} suppliers, one person '
    'has been taking money out of this municipality. Four patterns in this '
    'ledger look like fraud. Three of them have an innocent explanation.\n\n'
    'You have twelve questions. The data never lies, but it does not '
    'volunteer either.'
)


def seed_case(cursor: pyodbc.Cursor, case, case_id: str) -> str:
    """Write the playable Case row into dbo.Cases.

    `dbo` belongs to Rayfin, but writing rows is not a schema change, so this
    does not create drift. The suspects are the eight employees attached to the
    four planted patterns: one of them did it, and the other seven are standing
    close enough to look like they might have.

    The case id is a UUID derived from the seed, so reloading the same case
    updates the same row instead of creating a second one.
    """
    import uuid

    namespace = uuid.UUID('6ba7b810-9dad-11d1-80b4-00c04fd430c8')
    case_uuid = str(uuid.uuid5(namespace, case_id))

    by_id = case.employees.set_index('employee_id')
    suspect_ids: list[str] = []
    for detail in case.notes['patterns'].values():
        # Both carriers of every pattern, whichever one is real. A red herring
        # has no `fraud_*` key, and the list must not reveal which pattern does.
        suspect_ids.extend(detail['employee_ids'])

    # Sorted so the list order never hints at which one is the culprit.
    suspects = [
        {
            'employee_id': employee_id,
            'name': str(by_id.loc[employee_id, 'name']),
            'role': str(by_id.loc[employee_id, 'role']),
            'department_id': str(by_id.loc[employee_id, 'department_id']),
        }
        for employee_id in sorted(set(suspect_ids))
    ]

    story = STORY.format(
        invoices=len(case.invoices), vendors=len(case.vendors)
    )
    title = f'The {len(case.vendors)} Suppliers'

    cursor.execute('DELETE FROM dbo.Cases WHERE id = ?', case_uuid)
    cursor.execute(
        'INSERT INTO dbo.Cases (id, seed, title, story, suspect_list, status) '
        'VALUES (?, ?, ?, ?, ?, ?)',
        case_uuid,
        case.seed,
        title,
        story,
        json.dumps(suspects),
        'open',
    )
    print(f'  Case             {case_uuid} ({len(suspects)} suspects)')
    return case_uuid


def verify(cursor: pyodbc.Cursor, case_id: str) -> None:
    print(f'\nRow counts in {SCHEMA} for case {case_id}:')
    for table in DDL:
        cursor.execute(
            f'SELECT COUNT(*) FROM {SCHEMA}.{table} WHERE case_id = ?',
            case_id,
        )
        print(f'  {table:16s} {cursor.fetchone()[0]:>7,}')

    print('\nTemplate check, iban_matches:')
    cursor.execute(
        f'SELECT v.vendor_id, v.name, e.employee_id, e.name '
        f'FROM {SCHEMA}.Vendor v '
        f'JOIN {SCHEMA}.Employee e '
        f'  ON e.iban = v.iban AND e.case_id = v.case_id '
        f'WHERE v.case_id = ? ORDER BY v.vendor_id',
        case_id,
    )
    for row in cursor.fetchall():
        print(f'  {row[0]} {row[1]} <-> {row[2]} {row[3]}')


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--seed', type=int, default=42)
    parser.add_argument('--verify-only', action='store_true')
    args = parser.parse_args()

    case_id = f'case-{args.seed}'

    with connect() as connection:
        cursor = connection.cursor()
        if not args.verify_only:
            print(f'generating {case_id} ...')
            case = generate_case(args.seed)
            print('creating schema and tables ...')
            create_schema(cursor)
            connection.commit()
            print('loading ...')
            load(cursor, case, case_id)
            seed_case(cursor, case, case_id)
            connection.commit()
        verify(cursor, case_id)


if __name__ == '__main__':
    main()
